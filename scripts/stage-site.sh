#!/bin/sh
# Copia só o app para public/. Docs, testes, migrations e workflows ficam de fora.
set -eu

root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
out="${1:-$root/public}"

rm -rf "$out"
mkdir -p "$out"

cp "$root/index.html" "$out/index.html"
cp "$root/LICENSE" "$out/LICENSE"
cp "$root/_headers" "$out/_headers"
cp "$root/.nojekyll" "$out/.nojekyll"

for dir in css js data vendor; do
  cp -R "$root/$dir" "$out/$dir"
done
