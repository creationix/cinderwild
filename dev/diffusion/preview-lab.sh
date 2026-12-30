#!/bin/sh
# Reconnect a local browser to a staged copy of the workshop on ryze.
# Both ends listen only on loopback. Only the staged static files are served.
set -eu
case "${1:-}" in
  ''|.|..|*[!a-zA-Z0-9._-]*) echo 'Usage: sh dev/diffusion/preview-lab.sh <directory name under ~/work on ryze>' >&2; exit 2 ;;
esac
echo 'http://127.0.0.1:48269/schematics/?diffusion=live&grid=64&network=latest&mode=details&heights=varied&seed=bramble&passes=16&compare=original'
exec ssh -T -o ExitOnForwardFailure=yes -o ServerAliveInterval=45 \
  -L 127.0.0.1:48269:127.0.0.1:48269 ryze.local \
  "cd ~/work/$1 && test -s detail/wasm-preview/schematics/checkpoints/index.json && \
   exec python3 -u -m http.server 48269 --bind 127.0.0.1 --directory detail/wasm-preview"
