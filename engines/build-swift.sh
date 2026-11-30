#!/bin/sh
set -eu
: "${SWIFT_WASM_SDK:?Set SWIFT_WASM_SDK to the wasm32-unknown-wasip1 directory of the Swift SDK}"
swiftc -Osize -target wasm32-unknown-wasip1 -sdk "$SWIFT_WASM_SDK/WASI.sdk" -resource-dir "$SWIFT_WASM_SDK/swift.xctoolchain/usr/lib/swift_static" -Xclang-linker -resource-dir -Xclang-linker "$SWIFT_WASM_SDK/swift.xctoolchain/usr/lib/clang" engines/swift/main.swift -o "$1"
