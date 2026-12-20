# Proposta da Home pública e da comunicação (etapa 1.3)

Este documento é só uma proposta. **A Home não foi alterada.** A reconstrução fica para uma etapa própria, depois da sua aprovação.

Base: o que o app faz hoje (`src/pages/Home.tsx`, etapas 0.1 a 1.3) e os padrões funcionais públicos de mercados de frete e de serviços. Nenhum texto, marca ou layout de terceiros foi copiado.

## 1. Situação atual
- A Home fala só de fretes (empresa e motorista). Serviços operacionais não aparecem.
- O rodapé tem suporte por WhatsApp e o CNPJ, mas **não tem links para Termos de uso e Política de privacidade**. Essas páginas não existem; dependem do texto jurídico (J6).
- O número de suporte vem de `src/config/platformLinks.ts`. Pela decisão D8, deve passar a ser configurado pela Torre.
- O AdSense continua só na Home (D6). Ver a recomendação na seção 7.

## 2. Regra de comunicação
- Só anunciar como disponível o que já funciona em produção.
- O que está em implantação aparece com o selo "Em breve", nunca como promessa de data.
- Não citar taxas, prazos de pagamento, seguros ou garantias que não estejam aprovados (`docs/decisoes-comerciais.md`).

| Recurso | Situação hoje | Como comunicar |
|---|---|---|
| Publicar frete e pagar pelo Mercado Pago | Disponível | Disponível |
| Feed de fretes por categoria de veículo (7 categorias) | Disponível | Disponível |
| Coleta e entrega com PIN e acompanhamento no mapa | Disponível | Disponível |
| Conta única e cadastro de empresa com equipe | Disponível após publicar as regras e as funções da 1.1 a 1.3 | Disponível só depois da publicação |
| Solicitar ajudantes e equipes | Em implantação (Fase 3) | Em breve |
| Prestadores encontrarem serviços | Em implantação (Fase 3) | Em breve |
| Contratos, check-in, nota fiscal e repasse de serviços | Em implantação | Em breve, sem detalhar valores |

## 3. Mensagem principal

> **Fretes e equipes para a sua operação, em um só lugar.**
> Publique cargas, encontre motoristas compatíveis e, em breve, contrate ajudantes e equipes com a mesma conta.

Chamadas, nesta ordem:
- **Publicar frete:** leva a `/cliente`, o fluxo atual.
- **Quero trabalhar com fretes:** leva a `/motorista`.
- **Entrar:** leva a `/inicio`.

## 4. Benefícios por público

**Empresas**
- Um cadastro para Fretes e, em breve, para Serviços.
- Equipe com papéis: dono, gestor, operador e financeiro, cada um vendo só o que precisa.
- Frete pago antes de começar, pelo Mercado Pago.
- Acompanhamento da coleta à entrega, com confirmação por código (PIN).

**Motoristas**
- Só aparecem fretes compatíveis com o seu veículo.
- Informações do frete antes de aceitar.
- Registro das etapas pelo celular, sem papelada.

**Prestadores e empresas prestadoras (em breve)**
- Oportunidades perto de você, conforme a sua função, região e disponibilidade.
- Atuação como autônomo ou por uma empresa prestadora, como a RR Operações.
- Cadastro na mesma conta em que você já é motorista, se for o caso.

## 5. Como funciona (três passos por público)

| Empresa | Motorista | Prestador (em breve) |
|---|---|---|
| 1. Cadastre a empresa | 1. Cadastre-se e envie seus dados | 1. Crie seu perfil |
| 2. Publique o frete e pague | 2. Veja os fretes do seu veículo | 2. Veja serviços perto de você |
| 3. Acompanhe até a entrega | 3. Aceite, colete e entregue | 3. Candidate-se e trabalhe |

Visual: três colunas no computador; no celular, abas "Empresas", "Motoristas" e "Prestadores", para a página não ficar longa.

## 6. Perguntas frequentes

Só perguntas que o produto já responde.
- **Preciso de duas contas para fretes e serviços?** Não. A mesma conta e a mesma empresa usam os dois.
- **Quais veículos posso cadastrar?** Moto, carro, utilitário, toco, truck, carreta e bitrem.
- **Como pago o frete?** Pelo Mercado Pago, antes do início.
- **Minha equipe pode usar a mesma empresa?** Sim. O dono adiciona as pessoas e escolhe o papel de cada uma.
- **Quando chegam os serviços operacionais?** Estão em implantação. A Home mostra "Em breve" até estarem prontos.

**Fica de fora até haver decisão:** taxas, prazos de repasse, cancelamento e reembolso, seguro de carga e exigência de documentos por perfil (D3, J1 a J7, K1 a K7).

## 7. Rodapé
- Institucional: Sobre, Para empresas, Para motoristas, Para prestadores (em breve).
- Legal: Termos de uso, Política de privacidade e Política de cookies. **Exigem os textos jurídicos (J6).** Até lá, não publicar links quebrados.
- Suporte: canal configurado pela Torre (D8). O telefone nunca fica fixo no código.
- Empresa: razão social e CNPJ, como hoje.
- **Recomendação:** retirar o AdSense da Home quando ela virar página comercial. Anúncio de terceiros na página de venda compete com o cadastro. A decisão é sua (D6 manteve o AdSense na página pública).

## 8. Proposta de sequência
1. Aprovar esta mensagem e a tabela da seção 2.
2. Textos jurídicos (J6), para os links legais do rodapé.
3. Etapa visual: reconstruir a Home com os mesmos componentes e cores do app (fundo `#0f172a`, ciano). Teste em 320 px e Lighthouse.
4. Páginas `/empresas`, `/motoristas` e `/prestadores` só quando houver conteúdo próprio para cada uma.
