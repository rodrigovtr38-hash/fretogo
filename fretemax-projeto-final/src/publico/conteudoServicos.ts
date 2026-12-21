// =========================================================
// NOME DO ARQUIVO: src/publico/conteudoServicos.ts
// Etapa COM-4: textos das páginas /servicos (empresas) e /servicos/prestadores.
//
// Regra: o mercado de Serviços ainda não existe (Fase 3). Hoje existem só:
// cadastro da empresa (contratante e/ou prestadora, módulo Serviços),
// perfil do prestador (funções, região, distância, dias, transporte,
// alimentação, autônomo ou por empresa) e envio de documentos para a Torre.
// Publicação de vagas, candidatura, seleção, contrato, check-in, nota fiscal
// e pagamento aparecem como "como vai funcionar", nunca como disponíveis.
// Nada sobre taxas, valores ou prazos de pagamento (decisões pendentes).
// =========================================================

import type { PassoTexto, PerguntaTexto } from './conteudoFretes';

export interface EtapaPrevista extends PassoTexto { disponivel: boolean }

/** O que a empresa já pode fazer hoje. */
export const HOJE_EMPRESA: ReadonlyArray<PassoTexto> = Object.freeze([
  { titulo: 'Cadastrar a empresa', texto: 'Uma conta para Fretes e Serviços. Marque o módulo Serviços e se a empresa contrata, presta serviço ou as duas coisas.' },
  { titulo: 'Montar a equipe', texto: 'Convide quem já tem conta e defina o papel de cada pessoa: dono, gestor, operador ou financeiro.' },
  { titulo: 'Enviar os documentos', texto: 'A Torre de Controle analisa o cadastro. Os documentos ficam em área privada.' },
]);

/** Ciclo previsto do mercado de Serviços. Só o cadastro está disponível hoje. */
export const CICLO_SERVICOS: ReadonlyArray<EtapaPrevista> = Object.freeze([
  { titulo: 'Cadastro da empresa e dos prestadores', texto: 'Empresa, prestador autônomo ou empresa prestadora, com análise da Torre de Controle.', disponivel: true },
  { titulo: 'Publicar a necessidade', texto: 'Função, quantidade de pessoas, endereço, data, horário, duração e requisitos.', disponivel: false },
  { titulo: 'Receber candidatos', texto: 'Prestadores compatíveis com a região, a distância, a função e os dias mostram interesse.', disponivel: false },
  { titulo: 'Escolher e confirmar', texto: 'A empresa escolhe quem vai trabalhar e confirma a contratação.', disponivel: false },
  { titulo: 'Acompanhar o dia de trabalho', texto: 'Registro de chegada e de saída no local do serviço.', disponivel: false },
  { titulo: 'Validar e pagar', texto: 'A empresa confirma o serviço feito. Nota fiscal e pagamento seguem regras próprias de Serviços, separadas das de Fretes.', disponivel: false },
]);

/** O que o prestador define no perfil (campos que já existem em /perfil/prestador). */
export const PERFIL_PRESTADOR: ReadonlyArray<PassoTexto> = Object.freeze([
  { titulo: 'Funções', texto: 'Quais trabalhos você faz.' },
  { titulo: 'Região e distância', texto: 'Sua cidade e até quantos quilômetros você aceita ir.' },
  { titulo: 'Dias e horários', texto: 'Quando você pode trabalhar.' },
  { titulo: 'Transporte', texto: 'Se vai com transporte próprio, público ou precisa que a empresa forneça.' },
  { titulo: 'Alimentação', texto: 'Se leva a sua, precisa que a empresa forneça ou tanto faz.' },
]);

export const PASSOS_PRESTADOR: ReadonlyArray<PassoTexto> = Object.freeze([
  { titulo: 'Entre com a conta Google', texto: 'Sem senha nova. A mesma conta serve se você também for motorista.' },
  { titulo: 'Preencha o perfil', texto: 'Funções, região, distância, dias, transporte e alimentação. O CPF é opcional.' },
  { titulo: 'Envie os documentos', texto: 'Sugerimos documento com foto, comprovante de endereço e certificados, se tiver.' },
  { titulo: 'Aguarde a análise', texto: 'A Torre de Controle confere o cadastro e aprova ou explica o que falta.' },
]);

export const PERGUNTAS_EMPRESA_SERVICOS: ReadonlyArray<PerguntaTexto> = Object.freeze([
  {
    pergunta: 'Já posso solicitar ajudantes?',
    resposta: 'Ainda não. A publicação de vagas, a escolha dos candidatos e o acompanhamento do serviço estão em construção. Hoje a sua empresa já pode criar o cadastro, marcar o módulo Serviços e organizar a equipe.',
  },
  {
    pergunta: 'Preciso de outra conta para usar Fretes e Serviços?',
    resposta: 'Não. A mesma empresa, com a mesma equipe, usa os dois mercados.',
  },
  {
    pergunta: 'Minha empresa pode contratar e também prestar serviço?',
    resposta: 'Sim. No cadastro, marque as duas opções: contrata e presta serviços.',
  },
  {
    pergunta: 'Quanto vai custar?',
    resposta: 'Os valores do mercado de Serviços ainda não foram definidos. Eles serão informados antes de qualquer contratação, e são separados das regras de Fretes.',
  },
  {
    pergunta: 'Os prestadores passam por análise?',
    resposta: 'Sim. A Torre de Controle analisa o cadastro e os documentos enviados antes de aprovar o perfil.',
  },
]);

export const PERGUNTAS_PRESTADOR: ReadonlyArray<PerguntaTexto> = Object.freeze([
  {
    pergunta: 'Já existem serviços para eu me candidatar?',
    resposta: 'Ainda não. O mercado de Serviços está em construção. Criando o perfil agora, você já fica com o cadastro analisado quando as oportunidades começarem.',
  },
  {
    pergunta: 'Preciso ter CNPJ?',
    resposta: 'Não para criar o perfil. Você pode atuar como autônomo ou por uma empresa prestadora.',
  },
  {
    pergunta: 'Posso trabalhar por uma empresa prestadora?',
    resposta: 'Sim. No perfil, escolha a empresa prestadora da qual você faz parte. Ela precisa estar cadastrada como prestadora e ter você na equipe.',
  },
  {
    pergunta: 'Quais documentos vou enviar?',
    resposta: 'A tela sugere documento com foto, comprovante de endereço e certificados. A lista ainda pode mudar depois da validação jurídica.',
  },
  {
    pergunta: 'Posso ser motorista e prestador ao mesmo tempo?',
    resposta: 'Sim. A mesma conta pode ter as duas atividades, cada uma com o seu cadastro e a sua análise.',
  },
]);
