#!/usr/bin/env bash
# Runs only in the ephemeral GitHub runner. Never log or publish signing material.
set -euo pipefail
: "${ANDROID_HOME:?Android SDK missing}"
: "${RUNNER_TEMP:?Runner temp missing}"
apk=app/build/outputs/apk/debug/app-debug.apk
signer="$ANDROID_HOME/build-tools/36.0.0/apksigner"
test -s "$apk"
# With no Google client and no stable signing configuration, the trial stays
# debug-signed and cannot request a real Google login.
if [[ -z "${INVENTORY_GOOGLE_WEB_CLIENT_ID:-}" && -z "${INVENTORY_TRIAL_SIGNING_JKS_B64:-}" && -z "${INVENTORY_TRIAL_SIGNING_SHA1:-}" ]]; then
  echo "Ephemeral debug certificate; Google integration remains disabled."
  exit 0
fi
: "${INVENTORY_TRIAL_SIGNING_JKS_B64:?Stable signing keystore required}"
: "${INVENTORY_TRIAL_SIGNING_STORE_PASS:?Keystore password required}"
: "${INVENTORY_TRIAL_SIGNING_KEY_PASS:?Key password required}"
: "${INVENTORY_TRIAL_SIGNING_ALIAS:?Key alias required}"
: "${INVENTORY_TRIAL_SIGNING_SHA1:?Expected public certificate SHA-1 required}"
expected="$(printf '%s' "$INVENTORY_TRIAL_SIGNING_SHA1" | tr -d ':' | tr '[:upper:]' '[:lower:]')"
[[ "$expected" =~ ^[a-f0-9]{40}$ ]]
umask 077
tmp="$(mktemp -d "$RUNNER_TEMP/inventory-sign.XXXXXXXX")"
trap 'rm -rf "$tmp"' EXIT
printf '%s' "$INVENTORY_TRIAL_SIGNING_JKS_B64" | base64 --decode > "$tmp/key.jks"
"$signer" sign --ks "$tmp/key.jks" --ks-key-alias "$INVENTORY_TRIAL_SIGNING_ALIAS" --ks-pass env:INVENTORY_TRIAL_SIGNING_STORE_PASS --key-pass env:INVENTORY_TRIAL_SIGNING_KEY_PASS --out "$tmp/signed.apk" "$apk"
actual="$("$signer" verify --print-certs "$tmp/signed.apk" | awk -F': ' '/^Signer #1 certificate SHA-1 digest:/{print $2}')"
[[ "$actual" == "$expected" ]] || { echo "Certificate mismatch; refusing artifact."; exit 1; }
mv "$tmp/signed.apk" "$apk"
echo "Stable trial certificate verified. APK is still debug-only."
