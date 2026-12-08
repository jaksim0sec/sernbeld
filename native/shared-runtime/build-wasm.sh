#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build
em++ ../../engine/spatial/query.cpp -O3 -std=c++17 -fno-fast-math --no-entry \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sALLOW_MEMORY_GROWTH=1 \
  -sENVIRONMENT=web,node -sEXPORTED_FUNCTIONS='["_sb_runtime_version","_sb_query","_malloc","_free"]' \
  -o build/query.mjs
