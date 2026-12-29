// =========================================================
// NOME DO ARQUIVO: src/publico/conteudoFretes.ts
// Etapa COM-3: textos das páginas /fretes (empresas) e /fretes/motoristas.
//
// Regra: descrever só o fluxo que existe hoje (frete rápido: preço do
// servidor, pagamento antecipado, despacho para motoristas compatíveis,
// PIN e foto). O mural com propostas é da Fase 2 e aparece "Em breve".
// Nada sobre prazos de repasse, taxas ou planos, que dependem de decisão.
// =========================================================

export interface PassoTexto { titulo: string; texto: string }
export interface PerguntaTexto { pergunta: string; resposta: string }

export const PASSOS_EMPRESA: ReadonlyArray<PassoTexto> = Object.freeze([
  { titulo: 'Entre com a conta Google', texto: 'Se a sua empresa já tem cadastro, escolha em nome de qual empresa vai publicar.' },
  { titulo: 'Informe a rota e a carga', texto: 'Endereço de coleta e de entrega, o que vai ser levado, o peso e a categoria do veículo.' },
  { titulo: 'Confira o preço', texto: 'O valor é calculado pela plataforma a partir da rota e da categoria, antes de qualquer pagamento.' },
  { titulo: 'Pague pelo Mercado Pago', texto: 'Com o pagamento aprovado, o frete é oferecido aos motoristas aprovados da categoria certa.' },
  { titulo: 'Acompanhe a viagem', texto: 'Veja o motorista no mapa, converse pelo chat do frete e receba a confirmação da coleta e da entrega.' },
]);

export const PASSOS_MOTORISTA: ReadonlyArray<PassoTexto> = Object.freeze([
  { titulo: 'Entre com a conta Google', texto: 'Sem senha nova. A mesma conta serve se um dia você quiser trabalhar também com serviços.' },
  { titulo: 'Envie o cadastro', texto: 'Nome, telefone, CPF, placa, a categoria e a descrição do veículo, e fotos da CNH e do documento do veículo.' },
  { titulo: 'Aguarde a análise', texto: 'A Torre de Controle confere o cadastro e aprova ou explica o que falta.' },
  { titulo: 'Fique on-line', texto: 'Com o app aberto e on-line, você recebe os fretes da sua categoria que cabem no seu veículo.' },
  { titulo: 'Veja o frete antes de aceitar', texto: 'Coleta, destino, carga, peso, empresa e o valor que fica para você.' },
  { titulo: 'Faça a viagem pelo app', texto: 'Confirme a coleta e a entrega com o PIN e registre a foto do comprovante.' },
]);

export const ACOMPANHAMENTO: ReadonlyArray<PassoTexto> = Object.freeze([
  { titulo: 'Situação do frete', texto: 'Aguardando pagamento, procurando motorista, a caminho da coleta, em viagem e entregue.' },
  { titulo: 'Mapa', texto: 'Posição do motorista durante a viagem.' },
  { titulo: 'Chat do frete', texto: 'Conversa entre a empresa e o motorista, registrada no próprio frete.' },
  { titulo: 'PIN de coleta e de entrega', texto: 'Códigos que só quem está no local tem, para confirmar cada etapa.' },
  { titulo: 'Foto do comprovante', texto: 'Registro feito pelo motorista na entrega.' },
]);

export const PERGUNTAS_EMPRESA: ReadonlyArray<PerguntaTexto> = Object.freeze([
  {
    pergunta: 'Como o preço é calculado?',
    resposta: 'Pela plataforma, a partir da rota e da categoria do veículo. Você vê o valor antes de pagar e não precisa negociar.',
  },
  {
    pergunta: 'E se o pagamento for recusado?',
    resposta: 'O frete continua aguardando pagamento e você pode tentar de novo pelo mesmo caminho.',
  },
  {
    pergunta: 'Posso publicar em nome da minha empresa?',
    resposta: 'Sim. Cadastre a empresa e a equipe. Dono, gestor e operador podem publicar; o papel financeiro só consulta. A equipe vê os fretes publicados em nome da empresa.',
  },
  {
    pergunta: 'Quem leva a minha carga?',
    resposta: 'Um motorista aprovado pela Torre de Controle, com veículo da categoria que você escolheu e capacidade para o peso informado.',
  },
  {
    pergunta: 'Dá para receber propostas de vários motoristas?',
    resposta: 'Ainda não. No frete rápido, o frete vai para os motoristas compatíveis pelo preço calculado. O mural com propostas ainda está em desenvolvimento.',
  },
]);

export const PERGUNTAS_MOTORISTA: ReadonlyArray<PerguntaTexto> = Object.freeze([
  {
    pergunta: 'Quais veículos podem se cadastrar?',
    resposta: 'Moto, carro, utilitário, toco, truck, carreta e bitrem. Você só recebe fretes da sua categoria e dentro da capacidade dela.',
  },
  {
    pergunta: 'Quanto tempo leva a análise?',
    resposta: 'Depende da fila da Torre de Controle. Você vê a situação do cadastro na própria área do motorista.',
  },
  {
    pergunta: 'Sei quanto vou receber antes de aceitar?',
    resposta: 'Sim. O valor que fica para você aparece no frete, junto com a coleta, o destino, a carga e o peso.',
  },
  {
    pergunta: 'O frete já está pago quando chega para mim?',
    resposta: 'Sim. O frete só é oferecido aos motoristas depois que o pagamento da empresa é aprovado.',
  },
  {
    pergunta: 'Preciso instalar algum aplicativo?',
    resposta: 'Não. Abra pelo navegador do celular e, se quiser, adicione à tela inicial. Para receber fretes, deixe o app aberto e on-line e permita a localização.',
  },
  {
    pergunta: 'Meu cadastro foi recusado. E agora?',
    resposta: 'Fale com o suporte pelo WhatsApp. Por enquanto, o reenvio do cadastro recusado é feito com a ajuda do suporte.',
  },
]);
