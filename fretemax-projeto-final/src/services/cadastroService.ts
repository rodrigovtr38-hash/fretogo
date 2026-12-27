// =========================================================
// NOME DO ARQUIVO: src/services/cadastroService.ts
// Etapa 1.4: perfil do prestador e documentos no Firebase.
// - Leitura: prestadores/{uid} (regras: só o dono e a Torre).
// - Gravações e arquivos: SEMPRE pelas Cloud Functions do cadastro único.
//   O app não grava no Storage para estes documentos e não recebe URL:
//   o arquivo vai em base64 para enviarDocumentoVerificacao, que guarda em
//   verificacoes/{uid}/ e devolve só o caminho interno.
// =========================================================

import { doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

import { app, auth, db } from '../firebase';
import { cidadeDemo, modoDemoAtivo } from '../lib/ambienteDemo';
import { lerPerfilPrestador, TAMANHO_MAXIMO_DOCUMENTO } from '../lib/prestador';
import type { ServicosCadastro } from '../context/cadastroContexto';

const chamar = async <T = any>(nome: string, dados: Record<string, unknown>): Promise<T> => {
  const resultado = await httpsCallable(getFunctions(app), nome)(dados);
  return resultado.data as T;
};

const lerComoBase64 = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const leitor = new FileReader();
  leitor.onload = () => resolve(String(leitor.result).split(',')[1] || '');
  leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
  leitor.readAsDataURL(blob);
});

/** Reduz fotos grandes (lado maior 1600 px, JPEG). PDF e imagens pequenas seguem como estão. */
async function prepararImagem(arquivo: File): Promise<{ blob: Blob; contentType: string }> {
  if (!arquivo.type.startsWith('image/') || arquivo.size <= 1.5 * 1024 * 1024) return { blob: arquivo, contentType: arquivo.type };
  const url = URL.createObjectURL(arquivo);
  try {
    const imagem = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Não foi possível abrir a foto.'));
      img.src = url;
    });
    const escala = Math.min(1, 1600 / Math.max(imagem.width, imagem.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(imagem.width * escala);
    canvas.height = Math.round(imagem.height * escala);
    canvas.getContext('2d')?.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Falha ao preparar a foto.'))), 'image/jpeg', 0.82));
    return { blob, contentType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const servicosCadastroFirebase: ServicosCadastro = {
  async lerPerfilPrestador() {
    const uid = auth.currentUser?.uid;
    if (!uid) throw Object.assign(new Error('Entre na sua conta.'), { code: 'unauthenticated' });
    const snap = await getDoc(doc(db, 'prestadores', uid));
    return lerPerfilPrestador(snap.exists() ? snap.data() : null);
  },

  async salvarPerfilPrestador(dados) {
    await chamar('salvarPerfilPrestador', { perfil: dados });
  },

  async enviarDocumento(tipo, arquivo) {
    const { blob, contentType } = await prepararImagem(arquivo);
    if (blob.size > TAMANHO_MAXIMO_DOCUMENTO) throw Object.assign(new Error('O arquivo passa de 4 MB.'), { code: 'invalid-argument' });
    const conteudoBase64 = await lerComoBase64(blob);
    const r = await chamar<{ caminho: string }>('enviarDocumentoVerificacao', { tipo, contentType, conteudoBase64 });
    return { tipo, caminho: r.caminho, nomeArquivo: arquivo.name };
  },

  async solicitarVerificacao(alvo, documentos) {
    await chamar('solicitarVerificacao', { alvo, documentos });
  },

  localizarAparelho() {
    return new Promise((resolve, reject) => {
      if (!('geolocation' in navigator)) {
        reject(new Error('Este aparelho não informa a localização.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => reject(new Error('Não foi possível usar sua localização. Confira a permissão do navegador.')),
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
      );
    });
  },

  async localizarCidade(cidade, uf) {
    // Modo demo (localhost + emuladores): sem chave do Maps, tabela fixa de cidades.
    if (modoDemoAtivo()) {
      const local = cidadeDemo(cidade, uf);
      if (!local) throw new Error('No modo demo, use São Paulo, Guarulhos, Campinas, Osasco, Curitiba, Rio de Janeiro ou Belo Horizonte.');
      return local;
    }
    // Carregado só quando usado, para não pesar a área da conta.
    const { mapsLoader } = await import('./mapsLoader');
    const google = await mapsLoader.load();
    const geocoder = new google.maps.Geocoder();
    const { results } = await geocoder.geocode({ address: `${cidade}, ${uf}, Brasil`, region: 'br' });
    const local = results?.[0]?.geometry?.location;
    if (!local) throw new Error('Cidade não encontrada. Confira o nome e o estado.');
    return { lat: local.lat(), lng: local.lng() };
  },
};
