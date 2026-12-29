// =========================================================
// NOME DO ARQUIVO: src/publico/conteudoAjuda.ts
// Etapa COM-5: conteúdo de /ajuda e /empresas.
//
// A central de ajuda reaproveita as perguntas das páginas comerciais (uma só
// fonte por assunto) e acrescenta só as de conta e privacidade. O canal humano
// continua sendo o link atual de src/config/platformLinks.ts até a UX-6
// (suporte configurado pela Torre); nenhum telefone novo entra no código.
// =========================================================

import type { PerguntaTexto } from './conteudoFretes';
import { PERGUNTAS_EMPRESA, PERGUNTAS_MOTORISTA } from './conteudoFretes';
import { PERGUNTAS_EMPRESA_SERVICOS, PERGUNTAS_PRESTADOR } from './conteudoServicos';
import { DESTINOS } from './conteudoHome';

export const PERGUNTAS_CONTA: ReadonlyArray<PerguntaTexto> = Object.freeze([
  {
    pergunta: 'Como entro no FRETOGO?',
    resposta: 'Com a sua conta Google. Não existe senha do FRETOGO para lembrar ou trocar.',
  },
  {
    pergunta: 'O login deu erro. O que faço?',
    resposta: 'A tela de entrada mostra a mensagem e um código (por exemplo, "auth/popup-blocked"). Libere janelas pop-up para o site, confira a internet e tente de novo. Se continuar, fale com o suporte e informe o código.',
  },
  {
    pergunta: 'Posso ter mais de uma atividade na mesma conta?',
    resposta: 'Sim. A mesma conta pode ser motorista, prestador e fazer parte de uma ou mais empresas. Cada atividade tem o seu cadastro e a sua análise.',
  },
  {
    pergunta: 'Quem vê os meus documentos?',
    resposta: 'Só a Torre de Controle do FRETOGO, para analisar o cadastro. Os documentos ficam em área privada e não aparecem para empresas nem para outros usuários.',
  },
  {
    pergunta: 'Preciso instalar um aplicativo?',
    resposta: 'Não. O FRETOGO abre no navegador e pode ser instalado na tela inicial do Android e do iPhone.',
  },
  {
    pergunta: 'Como funcionam os cookies?',
    resposta: 'O site usa só o essencial para funcionar. Publicidade e análise só com a sua permissão, que você muda quando quiser em "Preferências de cookies", no rodapé.',
  },
]);

export interface AssuntoAjuda {
  id: string;
  titulo: string;
  resumo: string;
  pagina: { rotulo: string; para: string } | null;
  perguntas: ReadonlyArray<PerguntaTexto>;
}

/** Assuntos da central de ajuda, na ordem da página. */
export const ASSUNTOS_AJUDA: ReadonlyArray<AssuntoAjuda> = Object.freeze([
  { id: 'conta', titulo: 'Conta e acesso', resumo: 'Entrar, atividades da conta, documentos e privacidade.', pagina: null, perguntas: PERGUNTAS_CONTA },
  { id: 'fretes-empresas', titulo: 'Fretes para empresas', resumo: 'Publicar, pagar e acompanhar um frete.', pagina: { rotulo: 'Ver a página de Fretes', para: DESTINOS.paginaFretes }, perguntas: PERGUNTAS_EMPRESA },
  { id: 'motoristas', titulo: 'Motoristas', resumo: 'Cadastro, análise, categorias e viagem.', pagina: { rotulo: 'Ver a página de motoristas', para: DESTINOS.paginaMotoristas }, perguntas: PERGUNTAS_MOTORISTA },
  { id: 'servicos-empresas', titulo: 'Serviços para empresas', resumo: 'Ajudantes e motoristas sem veículo, por diária (em homologação).', pagina: { rotulo: 'Ver a página de Serviços', para: DESTINOS.paginaServicos }, perguntas: PERGUNTAS_EMPRESA_SERVICOS },
  { id: 'prestadores', titulo: 'Prestadores', resumo: 'Perfil, documentos e empresa prestadora.', pagina: { rotulo: 'Ver a página de prestadores', para: DESTINOS.paginaPrestadores }, perguntas: PERGUNTAS_PRESTADOR },
]);
