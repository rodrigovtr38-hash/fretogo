// =========================================================
// NOME DO ARQUIVO: src/lib/fotoPresenca.ts
// Fase E4 (E4-1): prepara a foto da presença no aparelho antes do envio:
// reduz para até 1280 px no lado maior, em JPEG, para caber no limite de 2 MB
// do servidor (functions/lib/contratos.js) e gastar menos dados móveis.
// Sem a redução (navegador sem canvas), envia o original se já couber.
// =========================================================

const LADO_MAXIMO = 1280;
const LIMITE_BYTES = 2 * 1024 * 1024;

export interface FotoPronta {
  contentType: 'image/jpeg' | 'image/png';
  conteudoBase64: string;
}

function lerComoDataUrl(arquivo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new Error('Não foi possível ler a foto.'));
    leitor.readAsDataURL(arquivo);
  });
}

function carregarImagem(url: string, tempoMs = 8000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // Alguns navegadores não avisam nem sucesso nem erro: não fica esperando para sempre.
    const espera = setTimeout(() => reject(new Error('Demorou para abrir a foto.')), tempoMs);
    img.onload = () => { clearTimeout(espera); resolve(img); };
    img.onerror = () => { clearTimeout(espera); reject(new Error('Não foi possível abrir a foto.')); };
    img.src = url;
  });
}

const semPrefixo = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

export async function prepararFotoPresenca(arquivo: File): Promise<FotoPronta> {
  if (!/^image\//.test(arquivo.type)) throw new Error('Escolha uma foto.');
  const original = await lerComoDataUrl(arquivo);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('sem canvas');
    const img = await carregarImagem(original);
    const escala = Math.min(1, LADO_MAXIMO / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * escala));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * escala));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const reduzida = canvas.toDataURL('image/jpeg', 0.72);
    if (!reduzida.startsWith('data:image/jpeg')) throw new Error('sem jpeg');
    return { contentType: 'image/jpeg', conteudoBase64: semPrefixo(reduzida) };
  } catch {
    if ((arquivo.type === 'image/jpeg' || arquivo.type === 'image/png') && arquivo.size <= LIMITE_BYTES) {
      return { contentType: arquivo.type, conteudoBase64: semPrefixo(original) };
    }
    throw new Error('Não foi possível preparar a foto. Tente outra, em JPG ou PNG.');
  }
}

/** Posição atual do aparelho, ou null se a pessoa negar ou demorar (a presença vale sem ela). */
export function lerPosicaoAtual(tempoMs = 10000): Promise<{ lat: number; lng: number; precisao: number | null } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, precisao: Number.isFinite(p.coords.accuracy) ? Math.round(p.coords.accuracy) : null }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: tempoMs, maximumAge: 60000 },
    );
  });
}
