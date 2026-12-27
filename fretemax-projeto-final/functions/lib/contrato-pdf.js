// =========================================================
// NOME DO ARQUIVO: functions/lib/contrato-pdf.js
// CONT-1: gera o PDF do contrato digital sem biblioteca externa.
//
// Por que sem biblioteca: o PDF precisa ser DETERMINÍSTICO. Os mesmos dados
// geram sempre os mesmos bytes e, portanto, o mesmo hash (SHA-256). Isso
// permite conferir, a qualquer momento, que o arquivo guardado é exatamente o
// que as partes assinaram. Bibliotecas comuns gravam data de criação e ids
// aleatórios, o que muda o hash a cada geração.
//
// Formato: PDF 1.4, A4, fontes padrão Helvetica (não embute fonte), texto em
// WinAnsiEncoding (cobre o português). Só texto, sem imagens.
// =========================================================

const LARGURA = 595;
const ALTURA = 842;
const MARGEM = 50;
const LARGURA_UTIL = LARGURA - 2 * MARGEM;

// Larguras aproximadas da Helvetica (em milésimos do corpo), para quebrar linha.
const LARGURA_CARACTER = (() => {
  const tabela = {};
  const grupo = (chars, w) => { for (const c of chars) tabela[c] = w; };
  grupo('iljI.,;:!|\'', 250);
  grupo('ftr()[]-"/', 333);
  grupo(' ', 278);
  grupo('abcdeghknopqsuvxyz0123456789$#?_', 556);
  grupo('mw', 833);
  grupo('ABCDEFGHKNOPQRSTUVXYZ&', 667);
  grupo('MW', 889);
  grupo('J', 500);
  return tabela;
})();

const SUBSTITUICOES = {
  '\u2013': '-', '\u2014': '-', '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"',
  '\u2026': '...', '\u2022': '\u0095', '\u00A0': ' ', '\u2192': '->', '\u20AC': 'EUR',
};

/** Texto → bytes WinAnsi (latin1), trocando o que não existe no conjunto. */
function paraWinAnsi(texto) {
  let saida = '';
  for (const c of String(texto)) {
    const trocado = SUBSTITUICOES[c] !== undefined ? SUBSTITUICOES[c] : c;
    for (const t of trocado) saida += t.charCodeAt(0) <= 0xff ? t : '?';
  }
  return saida;
}

function escapar(texto) {
  return texto.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function larguraTexto(texto, corpo, negrito) {
  let total = 0;
  for (const c of texto) total += LARGURA_CARACTER[c] || 556;
  return (total / 1000) * corpo * (negrito ? 1.06 : 1);
}

/** Quebra um parágrafo em linhas que cabem na largura. */
function quebrar(texto, corpo, negrito, largura = LARGURA_UTIL) {
  const linhas = [];
  for (const paragrafo of paraWinAnsi(texto).split('\n')) {
    const palavras = paragrafo.split(/\s+/).filter(Boolean);
    if (palavras.length === 0) { linhas.push(''); continue; }
    let atual = '';
    for (const palavra of palavras) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (larguraTexto(tentativa, corpo, negrito) <= largura || !atual) atual = tentativa;
      else { linhas.push(atual); atual = palavra; }
    }
    linhas.push(atual);
  }
  return linhas;
}

/**
 * Gera o PDF.
 * @param {{ titulo: string, subtitulo?: string, secoes: Array<{titulo: string, linhas: string[]}>, rodape: string }} doc
 * @returns {Buffer}
 */
function gerarPdfContrato(doc) {
  // 1) Diagramação: lista de linhas com fonte, corpo e posição, página a página.
  const paginas = [[]];
  let y = ALTURA - MARGEM;
  const LIMITE_INFERIOR = MARGEM + 30; // espaço do rodapé
  const novaPagina = () => { paginas.push([]); y = ALTURA - MARGEM; };
  const escrever = (texto, { corpo = 9.5, negrito = false, antes = 0, entrelinha = 1.38, recuo = 0 } = {}) => {
    const linhas = quebrar(texto, corpo, negrito, LARGURA_UTIL - recuo);
    y -= antes;
    for (const linha of linhas) {
      if (y - corpo < LIMITE_INFERIOR) novaPagina();
      y -= corpo * entrelinha;
      paginas[paginas.length - 1].push({ texto: linha, corpo, negrito, x: MARGEM + recuo, y });
    }
  };

  escrever(doc.titulo, { corpo: 15, negrito: true, entrelinha: 1.25 });
  if (doc.subtitulo) escrever(doc.subtitulo, { corpo: 9.5, antes: 2 });
  for (const secao of doc.secoes) {
    if (y - 60 < LIMITE_INFERIOR) novaPagina();
    escrever(secao.titulo, { corpo: 11, negrito: true, antes: 10 });
    for (const linha of secao.linhas) escrever(linha, { antes: 1, recuo: 0 });
  }

  // 2) Conteúdo de cada página (com rodapé "Página X de Y").
  const total = paginas.length;
  const fluxos = paginas.map((linhas, i) => {
    const partes = ['BT'];
    for (const l of linhas) {
      partes.push(`/${l.negrito ? 'F2' : 'F1'} ${l.corpo} Tf 1 0 0 1 ${l.x.toFixed(2)} ${l.y.toFixed(2)} Tm (${escapar(l.texto)}) Tj`);
    }
    const rodape = paraWinAnsi(`${doc.rodape} · Página ${i + 1} de ${total}`);
    partes.push(`/F1 7.5 Tf 1 0 0 1 ${MARGEM} ${MARGEM - 10} Tm (${escapar(rodape)}) Tj`);
    partes.push('ET');
    return partes.join('\n');
  });

  // 3) Objetos do PDF. 1: catálogo, 2: páginas, 3: Helvetica, 4: Helvetica-Bold, 5: info.
  const objetos = [];
  const idsPaginas = fluxos.map((_, i) => 6 + i * 2);
  objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objetos[2] = `<< /Type /Pages /Kids [${idsPaginas.map(id => `${id} 0 R`).join(' ')}] /Count ${total} >>`;
  objetos[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objetos[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objetos[5] = `<< /Title (${escapar(paraWinAnsi(doc.titulo))}) /Producer (FRETOGO) >>`;
  fluxos.forEach((fluxo, i) => {
    const idPagina = idsPaginas[i];
    objetos[idPagina] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGURA} ${ALTURA}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${idPagina + 1} 0 R >>`;
    objetos[idPagina + 1] = `<< /Length ${Buffer.byteLength(fluxo, 'latin1')} >>\nstream\n${fluxo}\nendstream`;
  });

  // 4) Montagem com a tabela de referências (deslocamentos em bytes).
  let corpo = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n';
  const deslocamentos = [];
  for (let id = 1; id < objetos.length; id++) {
    deslocamentos[id] = Buffer.byteLength(corpo, 'latin1');
    corpo += `${id} 0 obj\n${objetos[id]}\nendobj\n`;
  }
  const inicioXref = Buffer.byteLength(corpo, 'latin1');
  corpo += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objetos.length; id++) corpo += `${String(deslocamentos[id]).padStart(10, '0')} 00000 n \n`;
  corpo += `trailer\n<< /Size ${objetos.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return Buffer.from(corpo, 'latin1');
}

module.exports = { gerarPdfContrato, quebrar, paraWinAnsi };
