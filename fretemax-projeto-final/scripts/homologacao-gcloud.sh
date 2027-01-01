#!/usr/bin/env bash
# =========================================================
# Prepara o acesso do GitHub Actions e da API da Vercel ao projeto de
# HOMOLOGAÇÃO (fretogo-homologacao). Rodar no Cloud Shell (console do Google
# Cloud, já logado; sem senha e sem chave no chat).
#
#   bash homologacao-gcloud.sh            # só confere e mostra o que falta (não muda nada)
#   bash homologacao-gcloud.sh --aplicar  # cria o que falta (não apaga nem troca nada)
#   bash homologacao-gcloud.sh --chaves-maps [--aplicar]  # só as chaves do Google Maps
#   bash homologacao-gcloud.sh --torre-teste [--aplicar]  # admin só na conta fictícia torre-hml@exemplo.test
#   bash homologacao-gcloud.sh --qa-teste [--aplicar]     # isQA só nas contas fictícias empresa-hml e transportador-hml
#
# O que faz com --aplicar:
#   1. Liga as APIs que a publicação usa (a conta de publicação não pode ligar API).
#   2. Conta de publicação "deploy-homologacao" (nunca a firebase-adminsdk), com os
#      papéis mínimos; "Usuário da conta de serviço" só nas contas que as Functions usam.
#   3. Federação (Workload Identity Federation) só para este repositório, só para o
#      fluxo deploy-homologacao.yml e só no ambiente "homologacao" do GitHub:
#      o GitHub entra sem chave JSON guardada.
#   4. Conta "vercel-api-homologacao" só com "Usuário do Cloud Datastore" (a api/ só
#      lê e grava no Firestore e confere o login, que não exige papel).
# A chave JSON da conta da Vercel NÃO é criada aqui: o último bloco mostra o comando.
# Nunca roda em produção: recusa qualquer projeto que não seja o de homologação.
# =========================================================
set -euo pipefail

PROJETO="fretogo-homologacao"
NUMERO="1019790136177"
REPO="rodrigovtr38-hash/fretogo"
DONO_ID="277123832"          # id numérico do dono do repositório no GitHub
AMBIENTE_GH="homologacao"     # environment do job no deploy-homologacao.yml
FLUXO=".github/workflows/deploy-homologacao.yml"
POOL="github"
PROVEDOR="fretogo"
CONTA_DEPLOY="deploy-homologacao@${PROJETO}.iam.gserviceaccount.com"
CONTA_API="vercel-api-homologacao@${PROJETO}.iam.gserviceaccount.com"

APLICAR=0
MAPS=0
TORRE=0
QA=0
for arg in "$@"; do
  case "$arg" in
    --aplicar) APLICAR=1;;
    --chaves-maps) MAPS=1;;
    --torre-teste) TORRE=1;;
    --qa-teste) QA=1;;
    *) echo "Opção desconhecida: $arg"; exit 1;;
  esac
done
DOMINIO_PREVIEW="fretogo-git-claude-homologacao-rodrigovtr38-9391s-projects.vercel.app"

[[ "$PROJETO" == *fretemax* ]] && { echo "Recusado: este script nunca toca produção."; exit 1; }
gcloud config set project "$PROJETO" >/dev/null 2>&1
REAL=$(gcloud projects describe "$PROJETO" --format='value(projectNumber)')
[[ "$REAL" == "$NUMERO" ]] || { echo "Recusado: o número do projeto não confere."; exit 1; }

FALTA=0
ok()    { echo "  [ok]    $*"; }
falta() { echo "  [falta] $*"; FALTA=1; }
fazer() { if [[ $APLICAR -eq 1 ]]; then "$@" >/dev/null; echo "          feito."; fi; }

if [[ $TORRE -eq 1 ]]; then
  # Permissão da Torre só para a conta fictícia de testes, só neste projeto.
  CONTA_TORRE="torre-hml@exemplo.test"
  IDT="https://identitytoolkit.googleapis.com/v1/projects/${PROJETO}"
  TOKEN=$(gcloud auth print-access-token)
  CAB=(-H "Authorization: Bearer ${TOKEN}" -H "x-goog-user-project: ${PROJETO}" -H "Content-Type: application/json")
  echo "== Torre de teste em $PROJETO ($NUMERO)"
  CONTA=$(curl -s "${CAB[@]}" -X POST "${IDT}/accounts:lookup" -d "{\"email\":[\"${CONTA_TORRE}\"]}")
  UID_TORRE=$(python3 -c 'import json,sys; u=json.load(sys.stdin).get("users") or [{}]; print(u[0].get("localId",""))' <<<"$CONTA")
  if [[ -z "$UID_TORRE" ]]; then echo "A conta ${CONTA_TORRE} não existe neste projeto. Nada foi alterado."; exit 1; fi
  ATUAIS=$(python3 -c 'import json,sys; u=json.load(sys.stdin)["users"][0]; print(u.get("customAttributes","{}"))' <<<"$CONTA")
  echo "  conta: ${CONTA_TORRE} (uid ${UID_TORRE}); permissões atuais: ${ATUAIS}"
  if grep -q '"admin": *true' <<<"$ATUAIS"; then ok "já tem admin"; exit 0; fi
  falta "admin na conta de teste"
  if [[ $APLICAR -eq 0 ]]; then echo; echo "Simulação: nada foi alterado. Para aplicar: bash homologacao-gcloud.sh --torre-teste --aplicar"; exit 0; fi
  curl -s -o /dev/null -w "  resposta: HTTP %{http_code}\n" "${CAB[@]}" -X POST "${IDT}/accounts:update" \
    -d "{\"localId\":\"${UID_TORRE}\",\"customAttributes\":\"{\\\"admin\\\":true}\"}"
  echo "Feito. A Torre de teste entra de novo no aplicativo para a permissão valer."
  exit 0
fi

if [[ $QA -eq 1 ]]; then
  # Pagamento simulado do frete (sem dinheiro): a api/pagamento só simula para conta com isQA.
  # Só as duas contas fictícias, só neste projeto. As permissões que a conta já tem são mantidas.
  IDT="https://identitytoolkit.googleapis.com/v1/projects/${PROJETO}"
  TOKEN=$(gcloud auth print-access-token)
  CAB=(-H "Authorization: Bearer ${TOKEN}" -H "x-goog-user-project: ${PROJETO}" -H "Content-Type: application/json")
  echo "== Contas de teste de pagamento em $PROJETO ($NUMERO)"
  for CONTA_QA in empresa-hml@exemplo.test transportador-hml@exemplo.test; do
    CONTA=$(curl -s "${CAB[@]}" -X POST "${IDT}/accounts:lookup" -d "{\"email\":[\"${CONTA_QA}\"]}")
    UID_QA=$(python3 -c 'import json,sys; u=json.load(sys.stdin).get("users") or [{}]; print(u[0].get("localId",""))' <<<"$CONTA")
    if [[ -z "$UID_QA" ]]; then echo "A conta ${CONTA_QA} não existe neste projeto. Nada foi alterado."; exit 1; fi
    ATUAIS=$(python3 -c 'import json,sys; u=json.load(sys.stdin)["users"][0]; print(u.get("customAttributes","{}"))' <<<"$CONTA")
    echo "  conta: ${CONTA_QA}; permissões atuais: ${ATUAIS}"
    if grep -q '"isQA": *true' <<<"$ATUAIS"; then ok "já tem isQA"; continue; fi
    falta "isQA em ${CONTA_QA}"
    if [[ $APLICAR -eq 1 ]]; then
      NOVAS=$(python3 -c 'import json,sys; a=json.loads(sys.argv[1] or "{}"); a["isQA"]=True; print(json.dumps(json.dumps(a)))' "$ATUAIS")
      curl -s -o /dev/null -w "  resposta: HTTP %{http_code}\n" "${CAB[@]}" -X POST "${IDT}/accounts:update" \
        -d "{\"localId\":\"${UID_QA}\",\"customAttributes\":${NOVAS}}"
    fi
  done
  if [[ $APLICAR -eq 0 ]]; then echo; echo "Simulação: nada foi alterado. Para aplicar: bash homologacao-gcloud.sh --qa-teste --aplicar"; exit 0; fi
  echo "Feito. As duas contas entram de novo no aplicativo para a permissão valer."
  exit 0
fi

if [[ $MAPS -eq 1 ]]; then
  # Só APIs atuais (nenhuma legada):
  #   servidor  (Functions): Routes API (cotação e distância) e Geocoding (getCoords);
  #   navegador (preview):   Maps JavaScript (mapa), Geocoding (endereço digitado, cidade, contrato)
  #                          e Places (New) (autocompletar do /cliente, com VITE_MAPS_NOVO=true).
  echo "== Google Maps da homologação ($PROJETO, $NUMERO)"
  LIGADAS=$(gcloud services list --enabled --format='value(config.name)')
  for api in apikeys.googleapis.com routes.googleapis.com geocoding-backend.googleapis.com maps-backend.googleapis.com places.googleapis.com; do
    if grep -qx "$api" <<<"$LIGADAS"; then ok "$api"; else falta "$api"; fazer gcloud services enable "$api"; fi
  done
  CHAVES=$(gcloud services api-keys list --format='value(displayName)' 2>/dev/null || true)
  if grep -qx "FRETOGO homologação - servidor" <<<"$CHAVES"; then ok "chave do servidor"; else
    falta "chave do servidor (só Routes API e Geocoding)"
    fazer gcloud services api-keys create --display-name="FRETOGO homologação - servidor" \
      --api-target=service=routes.googleapis.com --api-target=service=geocoding-backend.googleapis.com
  fi
  ALVOS_NAVEGADOR=(--api-target=service=maps-backend.googleapis.com --api-target=service=geocoding-backend.googleapis.com --api-target=service=places.googleapis.com)
  if grep -qx "FRETOGO homologação - navegador" <<<"$CHAVES"; then
    NOME_NAV=$(gcloud services api-keys list --filter='displayName="FRETOGO homologação - navegador"' --format='value(name)' | head -1)
    RESTR=$(gcloud services api-keys describe "$NOME_NAV" --format=json 2>/dev/null || true)
    if grep -q 'places.googleapis.com' <<<"$RESTR"; then ok "chave do navegador (com Places New)"; else
      falta "Places (New) na chave do navegador (o domínio do preview continua a única origem aceita)"
      fazer gcloud services api-keys update "$NOME_NAV" --allowed-referrers="https://${DOMINIO_PREVIEW}/*" "${ALVOS_NAVEGADOR[@]}"
    fi
  else
    falta "chave do navegador (só o domínio do preview; Maps JavaScript, Geocoding e Places New)"
    fazer gcloud services api-keys create --display-name="FRETOGO homologação - navegador" \
      --allowed-referrers="https://${DOMINIO_PREVIEW}/*" "${ALVOS_NAVEGADOR[@]}"
  fi
  echo
  if [[ $APLICAR -eq 0 ]]; then echo "Simulação: nada foi alterado. Para criar: bash homologacao-gcloud.sh --chaves-maps --aplicar"; exit 0; fi
  echo "== Para ver cada chave (copie só para o destino indicado):"
  echo "  gcloud services api-keys list --format='table(displayName,name)'"
  echo "  gcloud services api-keys get-key-string <name da chave>"
  echo "  servidor  → GitHub, Settings > Secrets and variables > Actions: GOOGLE_MAPS_API_KEY_HOMOLOGACAO (não colar no chat)"
  echo "  navegador → pode colar no chat: vai dentro do site e só funciona no domínio do preview"
  exit 0
fi

echo "== Projeto $PROJETO ($NUMERO)"
echo "  Faturamento: $(gcloud billing projects describe "$PROJETO" --format='value(billingEnabled)' 2>/dev/null || echo '?')"
echo "  Região do Storage: $(gcloud storage buckets describe "gs://${PROJETO}.firebasestorage.app" --format='value(location)' 2>/dev/null || echo 'não encontrado')"
CONTA_FAT=$( (gcloud billing projects describe "$PROJETO" --format='value(billingAccountName)' 2>/dev/null || true) | sed 's#billingAccounts/##')
if [[ -n "$CONTA_FAT" ]]; then
  N=$(gcloud billing budgets list --billing-account="$CONTA_FAT" --format='value(name)' 2>/dev/null | wc -l || true)
  echo "  Alertas de orçamento na conta de faturamento: ${N:-0}"
fi

echo "== 1. APIs"
APIS=(cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
      cloudscheduler.googleapis.com pubsub.googleapis.com firestore.googleapis.com
      firebaserules.googleapis.com cloudbilling.googleapis.com iam.googleapis.com
      iamcredentials.googleapis.com sts.googleapis.com cloudresourcemanager.googleapis.com)
LIGADAS=$(gcloud services list --enabled --format='value(config.name)')
for api in "${APIS[@]}"; do
  if grep -qx "$api" <<<"$LIGADAS"; then ok "$api"; else falta "$api"; fazer gcloud services enable "$api"; fi
done

echo "== 2. Conta de publicação"
existe() { gcloud iam service-accounts describe "$1" >/dev/null 2>&1; }
if existe "$CONTA_DEPLOY"; then ok "$CONTA_DEPLOY"; else
  falta "$CONTA_DEPLOY"
  fazer gcloud iam service-accounts create deploy-homologacao --display-name="Publicação pela GitHub Actions (homologação)"
fi
POLITICA=$(gcloud projects get-iam-policy "$PROJETO" --format=json)
tem_papel() { python3 -c 'import json,sys;p=json.loads(sys.argv[1]);print(any(b["role"]==sys.argv[2] and sys.argv[3] in b["members"] for b in p.get("bindings",[])))' "$POLITICA" "$1" "$2"; }
for papel in roles/firebase.admin roles/artifactregistry.admin roles/cloudscheduler.admin roles/serviceusage.serviceUsageConsumer; do
  if [[ $(tem_papel "$papel" "serviceAccount:$CONTA_DEPLOY") == True ]]; then ok "$papel"; else
    falta "$papel"
    fazer gcloud projects add-iam-policy-binding "$PROJETO" --member="serviceAccount:$CONTA_DEPLOY" --role="$papel" --condition=None
  fi
done
# "Usuário da conta de serviço" só nas contas que executam as Functions v1 e o build.
for alvo in "${PROJETO}@appspot.gserviceaccount.com" "${NUMERO}-compute@developer.gserviceaccount.com"; do
  if ! existe "$alvo"; then
    falta "$alvo não existe"
    if [[ "$alvo" == *appspot* ]]; then
      echo "          As Functions v1 rodam com esta conta. Ela nasce com o App Engine (sem custo e sem"
      echo "          instância). Decida e rode: gcloud app create --region=southamerica-east1"
    else
      echo "          Aparece ao ligar a API do Compute/Cloud Build. Rode este script de novo depois."
    fi
    continue
  fi
  P=$(gcloud iam service-accounts get-iam-policy "$alvo" --format=json)
  if python3 -c 'import json,sys;p=json.loads(sys.argv[1]);sys.exit(0 if any(b["role"]=="roles/iam.serviceAccountUser" and sys.argv[2] in b["members"] for b in p.get("bindings",[])) else 1)' "$P" "serviceAccount:$CONTA_DEPLOY"; then
    ok "Usuário da conta de serviço em $alvo"
  else
    falta "Usuário da conta de serviço em $alvo"
    fazer gcloud iam service-accounts add-iam-policy-binding "$alvo" --member="serviceAccount:$CONTA_DEPLOY" --role=roles/iam.serviceAccountUser
  fi
done

echo "== 3. Federação (GitHub sem chave)"
if gcloud iam workload-identity-pools describe "$POOL" --location=global >/dev/null 2>&1; then ok "pool $POOL"; else
  falta "pool $POOL"
  fazer gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub Actions"
fi
CONDICAO="assertion.repository_owner_id=='${DONO_ID}' && assertion.repository=='${REPO}' && assertion.environment=='${AMBIENTE_GH}' && assertion.workflow_ref.startsWith('${REPO}/${FLUXO}@')"
if gcloud iam workload-identity-pools providers describe "$PROVEDOR" --location=global --workload-identity-pool="$POOL" >/dev/null 2>&1; then ok "provedor $PROVEDOR"; else
  falta "provedor $PROVEDOR"
  fazer gcloud iam workload-identity-pools providers create-oidc "$PROVEDOR" --location=global --workload-identity-pool="$POOL" \
    --display-name="FRETOGO homologação" --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.repository_owner_id=assertion.repository_owner_id,attribute.environment=assertion.environment,attribute.workflow_ref=assertion.workflow_ref" \
    --attribute-condition="$CONDICAO"
fi
SUJEITO="principal://iam.googleapis.com/projects/${NUMERO}/locations/global/workloadIdentityPools/${POOL}/subject/repo:${REPO}:environment:${AMBIENTE_GH}"
if existe "$CONTA_DEPLOY"; then
  P=$(gcloud iam service-accounts get-iam-policy "$CONTA_DEPLOY" --format=json)
  if python3 -c 'import json,sys;p=json.loads(sys.argv[1]);sys.exit(0 if any(b["role"]=="roles/iam.workloadIdentityUser" and sys.argv[2] in b["members"] for b in p.get("bindings",[])) else 1)' "$P" "$SUJEITO"; then
    ok "GitHub (ambiente $AMBIENTE_GH) pode usar a conta de publicação"
  else
    falta "GitHub (ambiente $AMBIENTE_GH) pode usar a conta de publicação"
    fazer gcloud iam service-accounts add-iam-policy-binding "$CONTA_DEPLOY" --role=roles/iam.workloadIdentityUser --member="$SUJEITO"
  fi
fi

echo "== 4. Conta da API da Vercel"
if existe "$CONTA_API"; then ok "$CONTA_API"; else
  falta "$CONTA_API"
  fazer gcloud iam service-accounts create vercel-api-homologacao --display-name="API da Vercel (homologação)"
fi
POLITICA=$(gcloud projects get-iam-policy "$PROJETO" --format=json)
if [[ $(tem_papel roles/datastore.user "serviceAccount:$CONTA_API") == True ]]; then ok "roles/datastore.user"; else
  falta "roles/datastore.user"
  fazer gcloud projects add-iam-policy-binding "$PROJETO" --member="serviceAccount:$CONTA_API" --role=roles/datastore.user --condition=None
fi

echo
if [[ $APLICAR -eq 0 && $FALTA -eq 1 ]]; then
  echo "Simulação: nada foi alterado. Para criar o que falta: bash homologacao-gcloud.sh --aplicar"
  exit 0
fi
echo "== Cadastrar no GitHub (Settings → Secrets and variables → Actions → aba Variables):"
echo "  FIREBASE_WIF_PROVIDER = projects/${NUMERO}/locations/global/workloadIdentityPools/${POOL}/providers/${PROVEDOR}"
echo "  FIREBASE_CONTA_DEPLOY_HOMOLOGACAO = ${CONTA_DEPLOY}"
echo "  FIREBASE_PROJETO_HOMOLOGACAO = ${PROJETO}"
echo "(São identificadores, não segredos. Nenhuma chave da conta de publicação foi criada.)"
echo
echo "== Chave da API da Vercel (só quando for colar na Vercel):"
echo "  gcloud iam service-accounts keys create ~/vercel-api.json --iam-account=${CONTA_API}"
echo "  cloudshell download ~/vercel-api.json   # baixa; depois: rm ~/vercel-api.json"
