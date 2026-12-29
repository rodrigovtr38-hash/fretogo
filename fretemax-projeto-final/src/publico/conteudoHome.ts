// =========================================================
// NOME DO ARQUIVO: src/publico/conteudoHome.ts
// Etapa COM-2: textos e dados da Home pública.
//
// Regra: só afirmar o que o app faz hoje. Nada de números de clientes,
// depoimentos ou recursos que ainda não existem (esses aparecem como
// "Em breve", sem link).
// =========================================================

import { NOME_FUNCAO, FUNCOES_PRESTADOR } from '../lib/prestador';
import { linkCadastroEmpresa } from '../lib/capacidades';

/** Destinos reais dos botões da Home (todos existem no app). */
export const DESTINOS = Object.freeze({
  publicarFrete: '/cliente',
  areaMotorista: '/motorista',
  entrar: '/inicio',
  cadastrarEmpresa: '/entrar?voltar=/empresa/nova',
  // CAD-1: a opção "Minha equipe presta serviços" já vem marcada.
  cadastrarEmpresaPrestadora: linkCadastroEmpresa('prestaServico'),
  perfilPrestador: '/entrar?voltar=/perfil/prestador',
  perfilMotoristaSemVeiculo: '/entrar?voltar=/perfil/motorista-sem-veiculo',
  cookies: '/cookies',
  paginaFretes: '/fretes',
  paginaMotoristas: '/fretes/motoristas',
  paginaServicos: '/servicos',
  paginaPrestadores: '/servicos/prestadores',
  paginaEmpresas: '/empresas',
  paginaAjuda: '/ajuda',
  // UX-4a
  paginaAjudantes: '/servicos/ajudantes',
  paginaMotoristasSemVeiculo: '/servicos/motoristas',
  paginaSobre: '/sobre',
});

/**
 * Categorias de veículo e o peso máximo aceito pelo servidor.
 * Cópia de VEHICLE_WEIGHT_LIMITS (functions/index.js); o teste
 * tests/unit/home.test.tsx falha se divergirem.
 */
export const CATEGORIAS_VEICULO: ReadonlyArray<{ id: string; nome: string; pesoMaxKg: number; exemplo: string }> = Object.freeze([
  { id: 'moto', nome: 'Moto', pesoMaxKg: 30, exemplo: 'Documentos e pequenos volumes' },
  { id: 'carro', nome: 'Carro', pesoMaxKg: 250, exemplo: 'Caixas e entregas leves' },
  { id: 'utilitarios', nome: 'Utilitário', pesoMaxKg: 800, exemplo: 'Furgões e picapes' },
  { id: 'toco', nome: 'Toco', pesoMaxKg: 4000, exemplo: 'Cargas médias na cidade' },
  { id: 'truck', nome: 'Truck', pesoMaxKg: 12000, exemplo: 'Cargas grandes e regionais' },
  { id: 'carreta', nome: 'Carreta', pesoMaxKg: 30000, exemplo: 'Cargas pesadas e longas distâncias' },
  { id: 'bitrem', nome: 'Bitrem', pesoMaxKg: 45000, exemplo: 'Grandes volumes' },
]);

export const FUNCOES_SERVICOS: ReadonlyArray<string> = Object.freeze(FUNCOES_PRESTADOR.map(f => NOME_FUNCAO[f]));

export function formatarPeso(kg: number): string {
  return kg >= 1000 ? `até ${(kg / 1000).toLocaleString('pt-BR')} t` : `até ${kg} kg`;
}

export interface Destaque {
  id: string;
  selo: string;
  titulo: string;
  texto: string;
  principal: { rotulo: string; para: string };
  secundario: { rotulo: string; para: string };
}

/** Banner rotativo: três mensagens, cada uma com destino real. */
export const DESTAQUES: ReadonlyArray<Destaque> = Object.freeze([
  {
    id: 'plataforma',
    selo: 'Fretes e serviços operacionais',
    titulo: 'Fretes e equipes para a sua operação, em um só lugar.',
    texto: 'A FRETOGO conecta empresas a transportadores, motoristas sem veículo e ajudantes operacionais, com uma conta só.',
    principal: { rotulo: 'Publicar frete', para: DESTINOS.publicarFrete },
    // UX-4a: três perfis de profissional; o botão leva à escolha do perfil.
    secundario: { rotulo: 'Quero trabalhar', para: '/#titulo-caminhos' },
  },
  {
    id: 'empresas',
    selo: 'Para empresas',
    titulo: 'Publique a carga e acompanhe a entrega do começo ao fim.',
    texto: 'Preço calculado na hora, pagamento pelo Mercado Pago e entrega confirmada com PIN e foto.',
    principal: { rotulo: 'Publicar frete', para: DESTINOS.publicarFrete },
    secundario: { rotulo: 'Cadastrar minha empresa', para: DESTINOS.cadastrarEmpresa },
  },
  {
    id: 'motoristas',
    selo: 'Para motoristas',
    titulo: 'Fretes compatíveis com o seu veículo, direto no celular.',
    texto: 'Cadastre o veículo, passe pela análise da Torre de Controle e receba fretes da sua categoria.',
    principal: { rotulo: 'Encontrar fretes', para: DESTINOS.areaMotorista },
    secundario: { rotulo: 'Como funciona', para: '/fretes/motoristas' },
  },
]);

export const PERGUNTAS: ReadonlyArray<{ pergunta: string; resposta: string }> = Object.freeze([
  {
    pergunta: 'O que já está aberto ao público?',
    resposta: 'A nova plataforma está em homologação: os recursos já desenvolvidos passam pelos testes finais no ambiente oficial antes de abrir. Por isso, hoje cada recurso destas páginas aparece "Em homologação" (desenvolvido e em testes) ou "Em breve" (ainda em desenvolvimento). Cada um passa a "Disponível" quando a homologação no ambiente oficial terminar.',
  },
  {
    pergunta: 'Como publico um frete?',
    resposta: 'Entre com a sua conta Google, informe origem, destino, carga e categoria do veículo. A plataforma calcula o preço na hora e você paga pelo Mercado Pago. Depois do pagamento, o frete vai para os motoristas compatíveis.',
  },
  {
    pergunta: 'Quem recebe o meu frete?',
    resposta: 'Motoristas aprovados pela Torre de Controle e com veículo da categoria escolhida. O peso da carga é conferido contra a capacidade do veículo antes do aceite.',
  },
  {
    pergunta: 'Como sei que a carga foi entregue?',
    resposta: 'A coleta e a entrega são confirmadas com código PIN e com foto do comprovante. Você acompanha a viagem pelo mapa.',
  },
  {
    pergunta: 'Como começo como motorista?',
    resposta: 'Entre com a sua conta Google, envie o cadastro com os dados do veículo e os documentos. A Torre de Controle analisa e, depois da aprovação, você passa a ver os fretes da sua categoria.',
  },
  {
    pergunta: 'E a contratação de ajudantes e motoristas sem veículo?',
    resposta: 'É a contratação por período, por diária. O perfil dos profissionais, as vagas, a candidatura, o contrato digital e a presença já foram desenvolvidos e estão em homologação. Documento fiscal e pagamento ainda estão em desenvolvimento.',
  },
  {
    pergunta: 'Minha empresa pode usar fretes e serviços com a mesma conta?',
    resposta: 'Sim. Uma conta e um cadastro da empresa, com a equipe e os papéis de cada pessoa. A mesma pessoa também pode ser motorista ou prestador.',
  },
  {
    pergunta: 'Preciso baixar um aplicativo?',
    resposta: 'Não. O FRETOGO abre no navegador e pode ser instalado na tela inicial do Android e do iPhone.',
  },
]);
