#!/bin/sh
set -eu
dest=$1
work=$2
curl -fsSL https://www.lua.org/ftp/lua-5.4.8.tar.gz -o "$work/lua.tgz"
echo "4f18ddae154e793e46eeab727c59ef1c0c0c2b744e7b94219710d76f530629ae  $work/lua.tgz" | sha256sum -c -
tar xf "$work/lua.tgz" -C "$work"
emmake make -C "$work/lua-5.4.8/src" -s liblua.a CC=emcc AR="emar rcu" RANLIB=emranlib MYCFLAGS=-Os
em++ engines/cpp/match.cpp -I"$work/lua-5.4.8/src" "$work/lua-5.4.8/src/liblua.a" --bind -std=c++20 -Os -fexceptions -sALLOW_MEMORY_GROWTH -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=worker -sSINGLE_FILE -o "$dest"
