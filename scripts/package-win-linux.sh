#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
npm run build
# npm normally skips Sharp's Windows-only optional native package on Linux.
# Pin it to the runtime's exact Sharp version, without changing the lockfile.
npm install --include=optional --no-save --force @img/sharp-win32-x64@0.35.6
npm run win
find release/win-unpacked/resources/app.asar.unpacked/node_modules/@img/sharp-win32-x64 -type f -name '*.node' | grep .
find release/win-unpacked/resources/app.asar.unpacked/node_modules/@img/sharp-win32-x64 -type f -name 'libvips*.dll' | grep .
