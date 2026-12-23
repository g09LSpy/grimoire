#!/usr/bin/env bash
# Build an APK. Usage: android-build.sh [options for tauri android build]
# Gradle fetches its plugins from Maven Central, which sometimes answers "Too Many Requests". Only then it is tried again.
set -uo pipefail
log=$(mktemp)
for pause in 60 180 300 0; do
  npm run tauri -- android build --ci --apk "$@" 2>&1 | tee "$log" && exit 0
  grep -qE 'status code (429|50[234]) from server' "$log" && [ "$pause" -gt 0 ] || exit 1
  echo "The server of the build tools is busy. Next try in $pause seconds."
  sleep "$pause"
done
