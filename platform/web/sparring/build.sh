#!/usr/bin/env bash
set -eu
out=native/shared-runtime/build/sparring
mkdir -p "$out"
em++ -std=c++17 -O2 -I. game/sparring/duel.cpp game/action/arena.cpp game/action/field.cpp game/action/front.cpp --no-entry -sMODULARIZE=1 -sEXPORT_ES6=1 -sSINGLE_FILE=1 -sENVIRONMENT=web,node -o "$out/duel.mjs"
