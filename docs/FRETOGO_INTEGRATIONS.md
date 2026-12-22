# FRETOGO: integrações

Só **nomes** de variáveis; nenhum valor. "Acesso desta sessão" diz o que o agente consegue conferir sozinho.

| Integração | Onde no código | Variáveis | Situação | Acesso desta sessão |
|---|---|---|---|---|
| Firebase Auth (Google) | `src/firebase.ts`, `src/pages/Entrar.tsx` | `VITE_FB_API_KEY`, `VITE_FB_AUTH_DOMAIN`, `VITE_FB_PROJECT_ID`, `VITE_FB_APP_ID`, `VITE_FB_MESSAGING_SENDER_ID`, `VITE_FB_STORAGE_BUCKET` | Funciona em produção; em preview depende dos domínios autorizados (`auth/unauthorized-domain`) | Nenhum (painel Firebase) |
| Firestore (regras) | `firestore.rules` | — | As regras dos PRs #2, #4, #5, #9, #10 só valem depois de publicadas à mão | Emulador apenas |
| Índices do Firestore | (não há `firestore.indexes.json`) | — | O watchdog corrigido no #3 precisa de índice composto | Nenhum |
| Storage | Admin SDK em `functions/modulos/cadastro.js` | — | Regras do painel desconhecidas; o app não usa o Storage do navegador para documentos novos | Nenhum |
| Cloud Functions | `functions/index.js`, `functions/modulos/*` | `APP_SECRET`, `GOOGLE_MAPS_API_KEY`, `GEMINI_API_KEY`, `WHATSAPP_API_URL`, `WHATSAPP_TOKEN`, `PUBLIC_APP_URL` | 32 em produção; 46 no topo da pilha; nenhum merge apaga função | Status do deploy pelo GitHub Actions |
| Mercado Pago (Checkout Pro) | `api/pagamento.js`, `api/webhook.js`, `api/reembolso.js` | `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET`, `MERCADO_PAGO_WEBHOOK_EXIGIR_ASSINATURA`, `APP_BASE_URL`, `FIREBASE_ADMIN_CREDENTIAL` | Cobrança antecipada por frete; repasse manual pela Torre; split e custódia NÃO CONFIRMADOS | Nenhum |
| Google Maps | `src/services/mapsLoader.ts`, `src/components/MapaCliente.tsx`, `getCoords`/`getDistance`/`calcularRotaB` | `VITE_GOOGLE_MAPS_KEY` ou `VITE_GOOGLE_MAPS_API_KEY` (o código aceita as duas), `GOOGLE_MAPS_API_KEY` (servidor) | Restrição de domínio da chave nova precisa incluir os dois domínios | Nenhum |
| Push (FCM) | `src/pwa/sw.js`, `functions/modulos/dispositivos.js` | `VITE_FIREBASE_VAPID_KEY` | Precisa da variável na Vercel | Nenhum |
| IA (Gemini) | `askFTI` | `VITE_GEMINI_API_KEY`, `GEMINI_API_KEY` | Depende da decisão D5 (manter ou remover) | Nenhum |
| Vercel | `vercel.json`, Root Directory `fretemax-projeto-final` | — | Previews prontos a cada PR; produção = `main` | Status pelo GitHub |
| GitHub | `.github/workflows/` | — | CI verde em todos os PRs; push na `main` faz deploy das Functions | Leitura e escrita em branches |

## Google Cloud: o que o responsável precisa conferir

O agente **não** tem acesso ao Google Cloud nem ao status das contestações de API. Para o diagnóstico, conferir no Console (projeto `fretemax-4b257`):

1. **APIs e serviços → APIs ativadas**: anotar quais estão ativas. O código usa: Maps JavaScript API, Geocoding API, Distance Matrix ou Routes API (funções `getCoords`, `getDistance`, `calcularRotaB`), Firebase (Auth, Firestore, Functions, Storage, FCM) e Generative Language (Gemini, se D5 mantiver a IA).
2. **Credenciais**: para cada chave de API, o tipo de restrição (sites, IPs) e a lista de APIs permitidas. Não copiar o valor da chave.
3. **Cotas**: limites diários das APIs de mapas.
4. **Faturamento**: conta de faturamento vinculada e alertas de orçamento.
5. **Contestação ou revisão**: em que tela foi aberta (Suporte, Faturamento ou Console do Maps), o número do caso e a última resposta.

Com essas cinco respostas, o agente fecha a lista de APIs realmente necessárias e propõe as restrições mínimas. Nada é alterado sem aprovação.
