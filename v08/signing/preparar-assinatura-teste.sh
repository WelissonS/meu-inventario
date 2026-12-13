#!/usr/bin/env bash
# Run on the owner's trusted device, never on a CI runner or in a chat sandbox.
set -euo pipefail
set +x
umask 077
repo=WelissonS/meu-inventario
alias_name=inventory-trial
vault="$HOME/.meu-inventario-signing/trial-v08"
key="$vault/trial.jks"
mode="${1:-prepare}"
[[ "$mode" == prepare || "$mode" == configure ]] || { echo 'Uso: bash preparar-assinatura-teste.sh [prepare|configure]'; exit 1; }
command -v keytool >/dev/null || { echo 'Instale o Java (keytool) antes de continuar.'; exit 1; }
[[ -t 0 && -t 1 ]] || { echo 'Execute em um terminal interativo privado.'; exit 1; }
if [[ "$mode" == prepare ]]; then
  [[ ! -e "$vault" ]] || { echo 'Já existe uma pasta de assinatura. Não será substituída.'; exit 1; }
  mkdir -p "$vault"
  chmod 700 "$vault"
  keytool -genkeypair -storetype JKS -keystore "$key" -alias "$alias_name" -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Meu Inventario Teste'
else
  [[ -s "$key" ]] || { echo 'Prepare a chave primeiro.'; exit 1; }
  command -v gh >/dev/null || { echo 'Instale e autentique o GitHub CLI primeiro.'; exit 1; }
  [[ "$(gh api user --jq .login)" == WelissonS ]] || { echo 'Conta GitHub incorreta.'; exit 1; }
  existing_secrets=$(gh secret list --repo "$repo" --json name --jq '.[].name')
  existing_vars=$(gh variable list --repo "$repo" --json name --jq '.[].name')
  if grep -q '^INVENTORY_TRIAL_SIGNING_' <<< "$existing_secrets" || grep -q '^INVENTORY_TRIAL_SIGNING_' <<< "$existing_vars"; then
    echo 'Já existem configurações de assinatura. Não serão substituídas. Revise antes de continuar.'; exit 1
  fi
fi
read -r -s -p 'Senha do arquivo JKS (não será exibida): ' STORE_PASS; echo
export STORE_PASS
trap 'unset STORE_PASS KEY_PASS' EXIT
cert=$(LC_ALL=C keytool -list -v -keystore "$key" -storetype JKS -alias "$alias_name" -storepass:env STORE_PASS)
fingerprint=$(awk '/^[[:space:]]*SHA1:/{print $2}' <<< "$cert")
[[ "$fingerprint" =~ ^([0-9A-F]{2}:){19}[0-9A-F]{2}$ ]] || { echo 'Não foi possível obter SHA-1.'; exit 1; }
printf 'SHA-1 público: %s\n' "$fingerprint"
if [[ "$mode" == prepare ]]; then
  printf 'Chave privada em %s\n' "$key"
  echo 'Guarde uma cópia protegida da JKS e das senhas, separadamente, antes de configurar o GitHub.'
  exit 0
fi
read -r -s -p 'Senha da chave (a mesma da JKS se pressionou Enter na criação): ' KEY_PASS; echo
[[ -n "$KEY_PASS" ]] || KEY_PASS="$STORE_PASS"
export KEY_PASS
# A temporary CSR checks that the private key password works; no key is exported.
csr=$(mktemp "$vault/check.XXXXXXXX")
trap 'rm -f "$csr"; unset STORE_PASS KEY_PASS' EXIT
keytool -certreq -keystore "$key" -storetype JKS -alias "$alias_name" -storepass:env STORE_PASS -keypass:env KEY_PASS -file "$csr"
read -r -p 'Tem backup protegido e autoriza configurar os secrets do APK experimental? Digite SIM: ' answer
[[ "$answer" == SIM ]] || { echo 'Nenhuma configuração enviada.'; exit 0; }
# Send secrets through stdin to GitHub CLI; never use a command-line value or a public file.
printf '%s' "$STORE_PASS" | gh secret set INVENTORY_TRIAL_SIGNING_STORE_PASS --repo "$repo"
printf '%s' "$KEY_PASS" | gh secret set INVENTORY_TRIAL_SIGNING_KEY_PASS --repo "$repo"
printf '%s' "$alias_name" | gh secret set INVENTORY_TRIAL_SIGNING_ALIAS --repo "$repo"
base64 < "$key" | tr -d '\r\n' | gh secret set INVENTORY_TRIAL_SIGNING_JKS_B64 --repo "$repo"
printf '%s' "$fingerprint" | gh variable set INVENTORY_TRIAL_SIGNING_SHA1 --repo "$repo"
echo 'Configuração enviada. Falta validar a assinatura em um novo build. Nenhum build iniciado por este script.'
