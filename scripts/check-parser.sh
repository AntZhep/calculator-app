#!/usr/bin/env bash
# Fails when the committed parser differs from what the grammar generates.
set -euo pipefail

cd "$(dirname "$0")/../frontend"
generated=$(mktemp -d)
trap 'rm -rf "$generated"' EXIT

bun run --silent generate --output "$generated/expression.gen.js"

for file in expression.gen.js expression.gen.d.ts; do
  if ! diff -u "src/expression/$file" "$generated/$file"; then
    echo "src/expression/$file does not match expression.peggy. Edit the grammar, then run: make generate" >&2
    exit 1
  fi
done
