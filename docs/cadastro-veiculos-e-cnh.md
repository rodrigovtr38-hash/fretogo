# FRETOGO: cadastro de veículos e habilitação

Legenda: CONFIRMADO · PROPOSTA · NÃO CONFIRMADO · DEPENDE DE VALIDAÇÃO JURÍDICA.

> **Implementado na T4 (PR #31)** para a frota da empresa: `functions/lib/habilitacao.js` (CNH exigida, quem atende quem, toxicológico) e `functions/lib/frota.js` (categorias, composições, eixos, placas, carrocerias, validação). Os veículos ficam em `organizacoes/{id}/veiculos` (não em `veiculos/{id}` na raiz, como proposto abaixo); o veículo do transportador autônomo continua no cadastro atual de `/motorista`. A hierarquia D × C continua DEPENDE DE VALIDAÇÃO JURÍDICA: hoje D não atende C.

## 1. Regra de ouro

O usuário escolhe **nomes simples** (as 7 categorias que já existem). O banco guarda **campos técnicos separados**. Nunca usar a letra da CNH como nome de categoria de frete.

| Camada | Exemplo | Para que serve | Onde fica (PROPOSTA) |
|---|---|---|---|
| A. Categoria comercial | `truck` | Filtro e linguagem do app | `veiculos/{id}.categoria` (já existe no frete e no cadastro do motorista) |
| B. Composição | `rigido`, `cavalo_semirreboque`, `bitrem`, `rodotrem` | Saber se é articulado | `veiculos/{id}.composicao` |
| C. Eixos | `3` (total da composição) | Piso da ANTT e pedágio | `veiculos/{id}.eixos` |
| D. Implemento e carroceria | `bau`, `sider`, `graneleira`, `cacamba`, `frigorifico`, `tanque`, `prancha`, `cegonha` | Compatibilidade com a carga | `veiculos/{id}.carroceria` |
| E. Capacidade | `capacidadeKg`, `volumeM3` | Limite de peso | `veiculos/{id}` (hoje o limite é por categoria: `VEHICLE_WEIGHT_LIMITS`) |
| F. Tipo de carga | `carga_geral`, `granel_solido`, `frigorificada`, `perigosa`... | Piso da ANTT, MOPP | No frete, não no veículo |
| G. CNH exigida | `C` | Validar o motorista | Calculada (seção 3), nunca digitada pela empresa |
| H. Regulatório | RNTRC, tabela ANTT aplicável | Validar o transportador | `veiculos/{id}.rntrc`, `organizacoes` ou cadastro da pessoa |

## 2. As 7 categorias atuais e o que cada uma costuma ser

CONFIRMADO no código: os nomes e os limites de peso (`functions/index.js`, `VEHICLE_WEIGHT_LIMITS`: moto 30 kg, carro 250 kg, utilitários 800 kg, toco 4.000 kg, truck 12.000 kg, carreta 30.000 kg, bitrem 45.000 kg).
PROPOSTA: a correspondência técnica abaixo (os limites do código são limites de carga útil do app, não de PBT).

| Categoria | Composição típica | Eixos típicos | CNH mínima para conduzir |
|---|---|---|---|
| moto | motocicleta | — | A |
| carro | automóvel | 2 | B |
| utilitários | furgão/VUC/picape (PBT até 3.500 kg) | 2 | B |
| toco | caminhão rígido | 2 | C |
| truck | caminhão rígido com eixo duplo traseiro | 3 | C |
| carreta | cavalo + semirreboque | 4 a 6 | E |
| bitrem | cavalo + 2 semirreboques | 7 a 9 | E |

Atenção: um utilitário acima de 3.500 kg de PBT exige CNH C. Por isso a CNH deve vir do **PBT e da composição** cadastrados, não só da categoria.

## 3. Regra de habilitação (Código de Trânsito, art. 143)

CONFIRMADO em fonte pública (resumo; o texto do CTB vigente é a referência):
- **B**: veículo até 3.500 kg de PBT.
- **C**: veículo de carga acima de 3.500 kg de PBT; também combinação cuja unidade acoplada tenha menos de 6.000 kg.
- **E**: combinação em que a unidade acoplada (reboque, semirreboque, articulada) tem 6.000 kg ou mais.
- Categorias **C, D e E** exigem exame toxicológico na obtenção, na renovação e periodicamente (CTB, art. 148-A).
- **EAR** ("exerce atividade remunerada") anotado na CNH: exigido de quem dirige profissionalmente. A PX exige CNH B, C, D ou E **com EAR** nos termos públicos.

PROPOSTA de regra no servidor (`functions/lib/habilitacao.js`, etapa 4):
```
cnhExigida(veiculo) =
  composicao articulada e acoplada >= 6.000 kg  -> 'E'
  PBT > 3.500 kg                               -> 'C'
  senão                                        -> 'B'
aceita(cnhMotorista, exigida) = ordem B < C < D < E  (E aceita tudo de C)
```
DEPENDE DE VALIDAÇÃO JURÍDICA: se a CNH D atende veículo de carga C (pela hierarquia do CTB, sim; confirmar), e cursos obrigatórios por carga (MOPP para perigosa, ver `classificacao-antt.md`).

## 4. Cadastro de veículo (PROPOSTA, etapa 4)

Coleção nova `veiculos/{veiculoId}`, só o servidor grava:
```
dono:        { tipo: 'pessoa' | 'organizacao', id }
categoria:   uma das 7 (normalizada por regras-operacionais.js)
composicao, eixos, carroceria, pbtKg, capacidadeKg, volumeM3
placas:      ['ABC1D23', ...]   (cavalo e reboques)
rntrc:       número e situação (conferido pela Torre; consulta automática fica para depois)
documentos:  caminhos internos em verificacoes/{uid}/ (nunca URL pública)
status:      'pendente' | 'aprovado' | 'recusado'
criadoEm, atualizadoEm
```
Compatibilidade: o motorista antigo continua com a categoria em `motoristas_cadastros`. Na primeira entrada depois da etapa 4, o app sugere "Cadastrar seu veículo" já preenchido com a categoria antiga; até lá, o aceite continua usando a categoria do cadastro (nada quebra). Sem migração automática.

## 5. Motoristas vinculados a uma transportadora (PROPOSTA)

`organizacoes/{id}/motoristas/{uid}`: vínculo (`ativo`/`removido`), CNH conferida, veículos que pode conduzir. O motorista precisa ter conta própria e aceitar o vínculo (mesma regra dos membros: a pessoa já precisa ter conta).

## 6. Documentos por tipo (lista técnica; exigência legal DEPENDE DE VALIDAÇÃO JURÍDICA)

| Quem | Documentos |
|---|---|
| Motorista sem veículo | CNH (categoria, EAR, validade), toxicológico, cursos (MOPP etc.), comprovante de experiência opcional |
| Transportador com veículo | Os acima + CRLV de cada placa + RNTRC |
| Transportadora | CNPJ, RNTRC da empresa, CRLV da frota, CNH dos motoristas vinculados |
| Ajudante | Já descrito em `documentos-por-perfil.md` |
