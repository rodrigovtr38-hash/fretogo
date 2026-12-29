// =========================================================
// NOME DO ARQUIVO: src/publico/conteudoProfissionais.ts
// Etapa UX-4a: as três páginas de profissional no mesmo formato (referência:
// páginas públicas da PX, docs/referencias-px-telas.md), cada uma com a
// oferta própria:
//   /servicos/ajudantes  ajudante operacional (contratação por período)
//   /servicos/motoristas motorista sem veículo (contratação por período)
//   /fretes/motoristas   transportador com veículo próprio (frete por viagem)
//
// Regras: só o que o app faz hoje; a situação de cada recurso vem de
// src/publico/disponibilidade.ts; nada de números, valores, taxas, prazos de
// pagamento, clientes ou depoimentos. Os endereços não começam com
// "/motorista", porque o robots.txt bloqueia esse prefixo (área logada).
// =========================================================

import { DESTINOS } from './conteudoHome';
import type { CenaId } from './componentes/Ilustracoes';
import type { PassoTexto, PerguntaTexto } from './conteudoFretes';
import { PERGUNTAS_MOTORISTA } from './conteudoFretes';

export type IdProfissional = 'ajudante' | 'motoristaSemVeiculo' | 'transportador';

export interface RecursoProfissional { titulo: string; funcionalidade: string }

export interface PaginaProfissional {
  id: IdProfissional;
  caminho: string;
  /** Nome curto do perfil (menu, cartões de "outros perfis"). */
  nome: string;
  mercado: 'Serviços' | 'Fretes';
  seo: { titulo: string; descricao: string };
  cena: CenaId;
  selo: string;
  titulo: string;
  texto: string;
  principal: { rotulo: string; para: string };
  secundario: { rotulo: string; para: string };
  /** "Como você ganha": o modelo comercial do perfil, sem valores. */
  ganho: { modelo: string; titulo: string; itens: ReadonlyArray<string> };
  vantagens: ReadonlyArray<PassoTexto>;
  /** Três passos para começar (formato da PX). */
  passos: ReadonlyArray<PassoTexto>;
  requisitos: { texto: string; itens: ReadonlyArray<string> };
  recursos: ReadonlyArray<RecursoProfissional>;
  perguntas: ReadonlyArray<PerguntaTexto>;
  chamada: { titulo: string; texto: string };
}

export const PAGINAS_PROFISSIONAIS: Readonly<Record<IdProfissional, PaginaProfissional>> = Object.freeze({
  ajudante: {
    id: 'ajudante',
    caminho: '/servicos/ajudantes',
    nome: 'Ajudante',
    mercado: 'Serviços',
    seo: {
      titulo: 'Trabalhe como ajudante por diária | FRETOGO Serviços',
      descricao: 'Carga, descarga, conferência e separação de pedidos perto de você. Você escolhe a região, a distância e os dias. Perfil analisado pela Torre de Controle.',
    },
    cena: 'ajudantes',
    selo: 'FRETOGO Serviços · para ajudantes',
    titulo: 'Diárias perto de você, nos dias que você escolhe.',
    texto: 'Monte o perfil com as funções que você faz, a sua região e os dias livres. Você só vê as vagas que combinam com você e fecha cada trabalho com contrato digital.',
    principal: { rotulo: 'Criar meu perfil de ajudante', para: DESTINOS.perfilPrestador },
    secundario: { rotulo: 'Como começar', para: '/servicos/ajudantes#como-comecar-ajudante' },
    ganho: {
      modelo: 'Contratação por período',
      titulo: 'Você trabalha por diária',
      itens: [
        'A empresa informa a diária, as datas, o turno e o local antes da candidatura.',
        'A diária combinada fica escrita no contrato que as duas partes assinam.',
        'Cada dia trabalhado fica registrado com a chegada e a saída.',
      ],
    },
    vantagens: [
      { titulo: 'Vagas perto de você', texto: 'Só aparecem vagas dentro da distância que você aceita ir.' },
      { titulo: 'Você escolhe os dias', texto: 'A vaga que choca com outro contrato seu aparece marcada. Nada de dois trabalhos no mesmo horário.' },
      { titulo: 'Tudo combinado por escrito', texto: 'Diária, datas, horário e local no contrato em PDF, assinado pelas duas partes.' },
      { titulo: 'Sua nota conta', texto: 'Depois de cada contrato, a empresa avalia você e você avalia a empresa.' },
    ],
    passos: [
      { titulo: 'Crie o perfil', texto: 'Entre com a conta Google e informe funções, região, distância, dias, transporte e alimentação.' },
      { titulo: 'Envie os documentos', texto: 'Fotografe um documento com foto. A Torre de Controle analisa e aprova ou explica o que falta.' },
      { titulo: 'Escolha as vagas', texto: 'Veja as vagas compatíveis, mostre interesse e aguarde a seleção da empresa.' },
    ],
    requisitos: {
      texto: 'Para criar o perfil e trabalhar pelo app:',
      itens: [
        'Conta Google.',
        'Documento com foto para fotografar.',
        'Celular com câmera e localização, para registrar a chegada no local.',
        'CPF é opcional. Não precisa de CNPJ para se cadastrar.',
      ],
    },
    recursos: [
      { titulo: 'Perfil e análise da Torre', funcionalidade: 'servico-perfil-ajudante' },
      { titulo: 'Vagas compatíveis e candidatura', funcionalidade: 'servico-candidatura' },
      { titulo: 'Contrato digital assinado', funcionalidade: 'servico-contrato' },
      { titulo: 'Chegada com foto, localização e PIN', funcionalidade: 'servico-presenca' },
      { titulo: 'Agenda sem choque de horário', funcionalidade: 'servico-agenda' },
      { titulo: 'Pagamento pela plataforma', funcionalidade: 'servico-pagamento' },
    ],
    perguntas: [
      { pergunta: 'Já existem vagas para eu me candidatar?', resposta: 'Ainda não. O feed de vagas, a candidatura, o contrato e o registro de presença já foram desenvolvidos e estão em homologação. Eles abrem ao público quando os testes terminarem.' },
      { pergunta: 'Preciso ter CNPJ ou MEI?', resposta: 'Não para criar o perfil. Você pode atuar como autônomo ou por uma empresa prestadora da qual faça parte.' },
      { pergunta: 'Quem vê o endereço exato do trabalho?', resposta: 'Só quem foi selecionado. Antes disso, a vaga mostra a cidade e a região.' },
      { pergunta: 'Como funciona a chegada no local?', resposta: 'No dia, você registra a chegada com foto, a sua localização perto do local e o PIN que a empresa mostra. Na saída, registra de novo.' },
      { pergunta: 'Posso ter mais de uma atividade?', resposta: 'Sim. A mesma conta pode ser ajudante, motorista sem veículo e transportador, cada atividade com o seu cadastro e as suas vagas.' },
    ],
    chamada: { titulo: 'Deixe o seu perfil pronto', texto: 'Crie o perfil e envie os documentos para a análise da Torre de Controle.' },
  },

  motoristaSemVeiculo: {
    id: 'motoristaSemVeiculo',
    caminho: '/servicos/motoristas',
    nome: 'Motorista sem veículo',
    mercado: 'Serviços',
    seo: {
      titulo: 'Motorista sem veículo: dirija o veículo da empresa | FRETOGO Serviços',
      descricao: 'Vagas por diária para dirigir o veículo de empresas. CNH analisada pela Torre de Controle e vagas só da sua categoria.',
    },
    cena: 'motoristaSemVeiculo',
    selo: 'FRETOGO Serviços · para motoristas sem veículo',
    titulo: 'Dirija o veículo da empresa, por diária.',
    texto: 'Você tem CNH e experiência, mas não tem caminhão? Cadastre a habilitação, passe pela análise da Torre e veja as vagas das empresas que precisam de motorista para a própria frota.',
    principal: { rotulo: 'Criar meu cadastro de motorista', para: DESTINOS.perfilMotoristaSemVeiculo },
    secundario: { rotulo: 'Como começar', para: '/servicos/motoristas#como-comecar-motoristaSemVeiculo' },
    ganho: {
      modelo: 'Contratação por período',
      titulo: 'Você é contratado por diária',
      itens: [
        'A empresa informa o veículo, a diária, as datas, o horário e o local antes da candidatura.',
        'O veículo é da empresa. Você não precisa ter caminhão.',
        'A diária combinada fica escrita no contrato que as duas partes assinam.',
      ],
    },
    vantagens: [
      { titulo: 'Vagas da sua categoria', texto: 'A CNH exigida é calculada pelo veículo da vaga. Você só vê o que pode dirigir.' },
      { titulo: 'Sem veículo próprio', texto: 'Trabalhe com o caminhão, a van ou o carro da empresa.' },
      { titulo: 'Contrato digital', texto: 'Diária, datas, horário, veículo e local no contrato em PDF, assinado pelas duas partes.' },
      { titulo: 'Agenda organizada', texto: 'O app não deixa você fechar dois contratos no mesmo horário.' },
    ],
    passos: [
      { titulo: 'Cadastre a CNH', texto: 'Entre com a conta Google e informe a categoria, a validade, se tem EAR, a experiência e a região.' },
      { titulo: 'Envie a foto da CNH', texto: 'A Torre de Controle confere a foto. A CNH só vale depois dessa análise.' },
      { titulo: 'Escolha as vagas', texto: 'Veja as vagas da sua categoria, mostre interesse e aguarde a seleção da empresa.' },
    ],
    requisitos: {
      texto: 'Para se cadastrar como motorista sem veículo:',
      itens: [
        'CNH válida, com foto nítida para a análise.',
        'Categoria da CNH e, se tiver, a observação EAR (atividade remunerada).',
        'Celular com câmera e localização, para registrar a chegada no local.',
        'Se mudar a categoria ou a validade, a CNH volta para análise com foto nova.',
      ],
    },
    recursos: [
      { titulo: 'Cadastro com CNH analisada', funcionalidade: 'servico-perfil-motorista' },
      { titulo: 'Vagas da sua categoria e candidatura', funcionalidade: 'servico-candidatura' },
      { titulo: 'Contrato digital assinado', funcionalidade: 'servico-contrato' },
      { titulo: 'Chegada com foto, localização e PIN', funcionalidade: 'servico-presenca' },
      { titulo: 'Agenda sem choque de horário', funcionalidade: 'servico-agenda' },
      { titulo: 'Pagamento pela plataforma', funcionalidade: 'servico-pagamento' },
    ],
    perguntas: [
      { pergunta: 'Qual a diferença para o transportador?', resposta: 'O transportador trabalha com o próprio veículo e recebe por frete. O motorista sem veículo dirige o veículo da empresa e é contratado por diária. São cadastros diferentes.' },
      { pergunta: 'Já existem vagas para eu me candidatar?', resposta: 'Ainda não. O cadastro, as vagas, a candidatura, o contrato e a presença já foram desenvolvidos e estão em homologação. Eles abrem ao público quando os testes terminarem.' },
      { pergunta: 'Quais vagas eu vejo?', resposta: 'Só as que a sua CNH permite dirigir, calculadas a partir do veículo de cada vaga, e as que pedem EAR só se a sua CNH tiver essa observação.' },
      { pergunta: 'Posso ser motorista sem veículo e ajudante?', resposta: 'Sim. A mesma conta pode ter as duas atividades, cada uma com o seu cadastro e as suas vagas.' },
      { pergunta: 'Quem vê os meus dados?', resposta: 'A foto da CNH fica em área privada e só a Torre de Controle abre. A empresa vê um resumo do seu perfil quando você se candidata.' },
    ],
    chamada: { titulo: 'Cadastre a sua CNH', texto: 'Envie a foto da habilitação para a análise da Torre de Controle.' },
  },

  transportador: {
    id: 'transportador',
    caminho: '/fretes/motoristas',
    nome: 'Transportador',
    mercado: 'Fretes',
    seo: {
      titulo: 'Fretes para transportadores com veículo próprio | FRETOGO',
      descricao: 'Receba fretes da sua categoria, já pagos, direto no celular. Moto, carro, utilitário, toco, truck, carreta e bitrem.',
    },
    cena: 'motoristas',
    selo: 'FRETOGO Fretes · para transportadores',
    titulo: 'Fretes do tamanho do seu veículo, já pagos.',
    texto: 'Para motorista autônomo, agregado ou transportadora com frota. Cadastre o veículo, passe pela análise da Torre de Controle e receba fretes da sua categoria, com o seu valor à vista antes de aceitar.',
    principal: { rotulo: 'Quero dirigir com o FRETOGO', para: DESTINOS.areaMotorista },
    secundario: { rotulo: 'Como começar', para: '/fretes/motoristas#como-comecar-transportador' },
    ganho: {
      modelo: 'Frete por viagem',
      titulo: 'Você recebe por frete',
      itens: [
        'O valor que fica para você aparece no frete antes de aceitar.',
        'O frete só chega a você depois que a empresa pagou pelo Mercado Pago.',
        'A coleta e a entrega são confirmadas com PIN e foto do comprovante.',
      ],
    },
    vantagens: [
      { titulo: 'Fretes compatíveis', texto: 'Só aparecem fretes da sua categoria e que cabem no seu veículo.' },
      { titulo: 'Frete já pago', texto: 'O frete só é oferecido depois que a empresa pagou. Você vê o seu valor antes de aceitar.' },
      { titulo: 'Tudo no celular', texto: 'Navegação até a coleta e a entrega, chat com a empresa, PIN e foto do comprovante.' },
      { titulo: 'Com frota também', texto: 'A transportadora cadastra veículos e motoristas e atende fretes em nome da empresa.' },
    ],
    passos: [
      { titulo: 'Envie o cadastro', texto: 'Entre com a conta Google e informe placa, categoria e descrição do veículo, com fotos da CNH e do documento do veículo.' },
      { titulo: 'Aguarde a análise', texto: 'A Torre de Controle confere o cadastro e aprova ou explica o que falta.' },
      { titulo: 'Fique on-line', texto: 'Com o app aberto, receba os fretes da sua categoria, veja o valor e aceite.' },
    ],
    requisitos: {
      texto: 'Tenha em mãos para fotografar:',
      itens: [
        'CNH válida.',
        'Documento do veículo (CRLV) e a placa.',
        'Categoria do veículo: moto, carro, utilitário, toco, truck, carreta ou bitrem.',
        'Celular com localização, para receber fretes e ser acompanhado na viagem.',
      ],
    },
    recursos: [
      { titulo: 'Fretes da sua categoria', funcionalidade: 'frete-motorista' },
      { titulo: 'Coleta e entrega com PIN, foto e mapa', funcionalidade: 'frete-acompanhar' },
      { titulo: 'Transportadora com frota', funcionalidade: 'frete-frota' },
      { titulo: 'Mural de cargas com propostas', funcionalidade: 'frete-mural' },
    ],
    perguntas: PERGUNTAS_MOTORISTA,
    chamada: { titulo: 'Pronto para rodar?', texto: 'Faça o cadastro e aguarde a aprovação da Torre de Controle.' },
  },
});

export const ORDEM_PROFISSIONAIS: ReadonlyArray<IdProfissional> = Object.freeze(['ajudante', 'motoristaSemVeiculo', 'transportador']);

/** Resumo de cada perfil para os cartões de entrada (Home e "outros perfis"). */
export const RESUMO_PROFISSIONAL: Readonly<Record<IdProfissional, string>> = Object.freeze({
  ajudante: 'Carga, descarga e operações por diária, perto de você.',
  motoristaSemVeiculo: 'Dirija o veículo da empresa, por diária, com a sua CNH.',
  transportador: 'Fretes da sua categoria com o seu próprio veículo.',
});
