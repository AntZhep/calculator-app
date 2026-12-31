#!/usr/bin/env bash
# Proves the guards behind `make check`: the current tree passes, and every planted violation is
# reported in a single run with a message that names the fix. Works on copies, never on the repo.
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0

copy_repo() {
  mkdir "$work/$1"
  (cd "$root" && git ls-files --cached --others --exclude-standard -z |
    tar --null --files-from=- --create) | tar --extract --directory="$work/$1"
  ln -s "$root/frontend/node_modules" "$work/$1/frontend/node_modules"
  ln -s "$root/e2e/node_modules" "$work/$1/e2e/node_modules"
}

plant_violations() {
  local backend=$work/planted/backend/internal frontend=$work/planted/frontend/src
  # Only package stubs stay, so a planted import cannot form a cycle, which would hide the lint message.
  find "$work/planted/backend" -name '*.go' ! -name doc.go -delete
  # The apd rule only fires on an import that resolves.
  (cd "$work/planted/backend" && go get github.com/cockroachdb/apd/v3@v3.2.3) >/dev/null 2>&1

  printf 'package domain\n\nimport _ "calculator/internal/transport"\n' >"$backend/domain/planted.go"
  printf 'package domain\n\nimport _ "net/http"\n' >"$backend/domain/planted_http.go"
  printf 'package service\n\nimport _ "calculator/internal/transport"\n' >"$backend/service/planted.go"
  printf 'package service\n\nimport _ "github.com/cockroachdb/apd/v3"\n' >"$backend/service/planted_apd.go"
  printf 'package transport\n\n// Planted is badly formatted.\nconst   Planted = 1\n' >"$backend/transport/planted.go"

  cat >"$frontend/planted.ts" <<'TS'
async function load(): Promise<number> {
  return 1;
}

load();
TS
  printf 'const names: string[] = [];\nexport const first: string = names[0];\n' >"$frontend/plantedIndex.ts"
  printf 'export const planted   = 1\n' >"$frontend/plantedFormat.ts"
  cp "$frontend/planted.ts" "$work/planted/e2e/planted.ts"
  cp "$frontend/plantedIndex.ts" "$work/planted/e2e/plantedIndex.ts"
  cp "$frontend/plantedFormat.ts" "$work/planted/e2e/plantedFormat.ts"
  printf '// edited by hand\n' >>"$frontend/expression/expression.gen.js"
}

# expect_report <what> <make target that must fail> <text that must be reported>
expect_report() {
  if grep -qE "\[[^]]*: $2\] Error" "$work/planted.log" && grep -qF -- "$3" "$work/planted.log"; then
    echo "ok   rejects $1"
  else
    echo "FAIL rejects $1: expected $2 to report \"$3\""
    failures=$((failures + 1))
  fi
}

copy_repo clean
copy_repo planted
plant_violations

make -C "$work/clean" check >"$work/clean.log" 2>&1 &
clean_pid=$!
make -C "$work/planted" check >"$work/planted.log" 2>&1 &
planted_pid=$!

if wait "$clean_pid"; then
  echo "ok   the current tree passes make check"
else
  echo "FAIL the current tree passes make check:"
  sed 's/^/     /' "$work/clean.log"
  failures=$((failures + 1))
fi
if wait "$planted_pid"; then
  echo "FAIL make check exits with an error when violations are planted"
  failures=$((failures + 1))
else
  echo "ok   make check exits with an error when violations are planted"
fi

expect_report "domain importing transport" check-go "domain must not import transport"
expect_report "net/http outside transport" check-go "only transport may import net/http"
expect_report "service importing transport" check-go "service must not import transport"
expect_report "apd outside domain" check-go "only domain may import apd"
expect_report "unformatted Go" check-go "File is not properly formatted (gofmt)"
expect_report "a floating promise" check-lint "typescript(no-floating-promises)"
expect_report "an unchecked array index" check-types "plantedIndex.ts(2,14): error TS2322"
expect_report "unformatted TypeScript" check-format "Format issues found in above 1 files"
expect_report "an unused file" check-dead-code "Unused files"
expect_report "a floating promise in e2e" check-e2e-lint "typescript(no-floating-promises)"
expect_report "an unchecked array index in e2e" check-e2e-types "plantedIndex.ts(2,14): error TS2322"
expect_report "unformatted TypeScript in e2e" check-e2e-format "Format issues found in above 1 files"
expect_report "an unused file in e2e" check-e2e-dead-code "Unused files"
expect_report "a hand-edited parser" check-parser "run: make generate"

if [ "$failures" -gt 0 ]; then
  echo "$failures guard tests failed"
  [ -n "${VERBOSE:-}" ] && cat "$work/planted.log"
  exit 1
fi
echo "all guard tests passed"
