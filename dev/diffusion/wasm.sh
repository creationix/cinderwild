#!/bin/sh
# Freestanding modules, no Emscripten runtime or browser-side dependencies.
# Rebuild with LLVM clang and wasm-ld 21.1.8. Commit the .wasm files.
set -eu
cd "$(dirname "$0")/../.."
compiler=${CC:-clang-21}
linker=$(command -v wasm-ld-21 || command -v wasm-ld)
for model in plan voxel repair field lot lot-global; do
  set -- "dev/diffusion/$model.c"
  if [ "$model" = lot-global ]; then set -- -DGLOBAL_CONTEXT dev/diffusion/lot.c; fi
  "$compiler" --target=wasm32 -fuse-ld="$linker" -std=c11 -Wall -Wextra -Werror -O3 \
    -ffreestanding -nostdlib -msimd128 -mbulk-memory -ffp-contract=off \
    -Wl,--no-entry,--strip-all,--export-memory \
    "$@" -o "schematics/$model.wasm"
done
