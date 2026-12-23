#!/usr/bin/env bash
# Align and sign an APK. Usage: sign-apk.sh unsigned.apk output.apk
# ANDROID_KEY holds "password:keystore in base64", from the repository secret of that name. It is never printed.
# An update installs only when it carries the same signature, so the certificate must be the one in
# src-tauri/android-certificate.sha256. GRIMOIRE_TEST_KEY=1 skips that comparison for the emulator test.
set -euo pipefail
unsigned=$1 output=$2
tools="$ANDROID_HOME/build-tools/36.0.0"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
[[ "${ANDROID_KEY:-}" == *:* ]] || { echo 'ANDROID_KEY is missing or incomplete.'; exit 1; }
printf '%s' "${ANDROID_KEY#*:}" | tr -d '[:space:]' | base64 -d > "$work/key.p12"
export KEY_PASSWORD="${ANDROID_KEY%%:*}"
KEY_PASSWORD="${KEY_PASSWORD//[[:space:]]/}"
"$tools/zipalign" -P 16 -f 4 "$unsigned" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$work/key.p12" --ks-type PKCS12 --ks-key-alias grimoire --ks-pass env:KEY_PASSWORD \
  --out "$output" "$work/aligned.apk"
found=$("$tools/apksigner" verify --print-certs "$output" | sed -n 's/.*certificate SHA-256 digest: //p' | sort -u)
if [ -z "${GRIMOIRE_TEST_KEY:-}" ]; then
  expected=$(tr -d '[:space:]' < "$(dirname "$0")/../src-tauri/android-certificate.sha256")
  if [ "$found" != "$expected" ]; then
    rm -f "$output"
    echo 'This is not the Grimoire key. Phones would refuse the update, so nothing was made.'
    exit 1
  fi
fi
echo "Signed. Certificate $found"
