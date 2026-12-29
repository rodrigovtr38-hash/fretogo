// =========================================================
// NOME DO ARQUIVO: src/publico/conteudoServicos.ts
// Etapa COM-4: textos das páginas /servicos (empresas) e /servicos/prestadores.
//
// COM-7: a situação de cada etapa vem de src/publico/disponibilidade.ts
// (Disponível só o que está homologado em produção; Em homologação o que já
// foi desenvolvido; Em breve o que não existe). Os textos não afirmam que um
// recurso já está aberto. Nada sobre taxas, valores ou prazos de pagamento.
// =========================================================

import type { PassoTexto, PerguntaTexto } from './conteudoFretes';

export interface EtapaPrevista extends PassoTexto { funcionalidade: string }

/** O que a empresa prepara primeiro, assim que a nova plataforma abrir. */
export const HOJE_EMPRESA: ReadonlyArray<PassoTexto> = Object.freeze([
  { titulo: 'Cadastrar a empresa', texto: 'Uma conta para Fretes e Serviços. Marque o que a empresa contrata: frete, motorista sem veículo, ajudantes, ou tudo.' },
  { titulo: 'Montar a equipe', texto: 'Inclua quem já tem conta e defina o papel de cada pessoa: dono, gestor, operador ou financeiro.' },
  { titulo: 'Enviar os documentos', texto: 'A Torre de Controle analisa o cadastro. Os documentos ficam em área privada.' },
]);

/** Ciclo da contratação por período. A situação de cada etapa vem da matriz de disponibilidade. */
export const CICLO_SERVICOS: ReadonlyArray<EtapaPrevista> = Object.freeze([
  { titulo: 'Cadastro da empresa e dos profissionais', texto: 'Empresa, ajudante, motorista sem veículo ou empresa prestadora, com análise da Torre de Controle.', funcionalidade: 'servico-cadastro-empresa' },
  { titulo: 'Publicar a vaga', texto: 'Função ou veículo, quantidade de pessoas, endereço, datas, turno, diária e requisitos.', funcionalidade: 'servico-publicar' },
  { titulo: 'Receber candidatos', texto: 'Só quem é compatível com a região, a distância, a função, a CNH e os dias vê a vaga e mostra interesse.', funcionalidade: 'servico-candidatura' },
  { titulo: 'Escolher e assinar', texto: 'A empresa escolhe quem vai trabalhar. O contrato é gerado e assinado pelas duas partes.', funcionalidade: 'servico-contrato' },
  { titulo: 'Acompanhar o dia de trabalho', texto: 'Chegada com foto, localização e PIN do dia, e saída registrada no local.', funcionalidade: 'servico-presenca' },
  { titulo: 'Concluir e avaliar', texto: 'A empresa conclui o contrato e as duas partes se avaliam.', funcionalidade: 'servico-avaliacao' },
  { titulo: 'Documento fiscal', texto: 'O profissional envia o documento fiscal aplicável para conferência.', funcionalidade: 'servico-fiscal' },
  { titulo: 'Pagamento', texto: 'Pagamento e repasse com regras próprias de Serviços, separadas das de Fretes.', funcionalidade: 'servico-pagamento' },
]);

/** Os três mercados que a FRETOGO conecta às empresas. */
export interface Mercado { id: string; titulo: string; modelo: string; texto: string; empresa: { rotulo: string; para: string }; profissional: { rotulo: string; para: string }; funcionalidade: string }
export const TRES_MERCADOS: ReadonlyArray<Mercado> = Object.freeze([
  {
    id: 'ajudantes',
    titulo: 'Ajudantes operacionais',
    modelo: 'Contratação por período',
    texto: 'Carga e descarga, conferência, separação de pedidos e outras funções, por diária, com datas e turnos definidos pela empresa.',
    empresa: { rotulo: 'Ver para empresas', para: '/servicos' },
    profissional: { rotulo: 'Sou ajudante', para: '/servicos/prestadores' },
    funcionalidade: 'servico-publicar',
  },
  {
    id: 'motoristas-sem-veiculo',
    titulo: 'Motoristas sem veículo',
    modelo: 'Contratação por período',
    texto: 'Motorista com CNH analisada para dirigir o veículo da empresa, por diária, com a categoria exigida calculada a partir do veículo.',
    empresa: { rotulo: 'Ver para empresas', para: '/servicos#motoristas-sem-veiculo' },
    profissional: { rotulo: 'Sou motorista sem veículo', para: '/servicos/prestadores#motorista-sem-veiculo' },
    funcionalidade: 'servico-publicar',
  },
  {
    id: 'transportadores',
    titulo: 'Transportadores com veículo próprio',
    modelo: 'Frete por viagem',
    texto: 'Autônomos, agregados e transportadoras com frota recebem fretes compatíveis com o veículo, com coleta e entrega acompanhadas.',
    empresa: { rotulo: 'Ver para empresas', para: '/fretes' },
    profissional: { rotulo: 'Sou transportador', para: '/fretes/motoristas' },
    funcionalidade: 'frete-motorista',
  },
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
    pergunta: 'Já posso contratar ajudantes ou motoristas sem veículo?',
    resposta: 'Ainda não. A publicação de vagas, a escolha dos candidatos, o contrato e o acompanhamento do dia já foram desenvolvidos e estão em homologação. Eles abrem ao público quando os testes terminarem. O documento fiscal e o pagamento ainda estão em desenvolvimento.',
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
    pergunta: 'Já existem vagas para eu me candidatar?',
    resposta: 'Ainda não. O feed de vagas, a candidatura, o contrato e o registro de presença já foram desenvolvidos e estão em homologação. Eles abrem ao público quando os testes terminarem.',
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
    pergunta: 'Sou motorista, mas não tenho veículo. Posso trabalhar?',
    resposta: 'Sim, como motorista sem veículo: você dirige o veículo da empresa, por diária. O perfil tem a sua CNH, que a Torre de Controle analisa pela foto. É um cadastro diferente do transportador, que trabalha com o próprio veículo.',
  },
  {
    pergunta: 'Posso ter mais de uma atividade?',
    resposta: 'Sim. A mesma conta pode ser ajudante, motorista sem veículo e transportador, cada atividade com o seu cadastro, a sua análise e as suas vagas.',
  },
]);
