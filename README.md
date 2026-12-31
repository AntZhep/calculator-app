# Calculator

An iOS-style calculator: a React and TypeScript frontend, a Go REST API and one Docker image.
The frontend parses the expression and calls the API once for each arithmetic operation.

It supports `+`, `-`, `*`, `/`, powers, square roots, percentages and parentheses.

- [Setup](#setup)
- [Run the frontend and backend](#run-the-frontend-and-backend)
- [Use the calculator](#use-the-calculator)
- [API](#api)
- [Design decisions](#design-decisions)
- [Assumptions](#assumptions)
- [Known limits](#known-limits)
- [Tests and checks](#tests-and-checks)

## Setup

There are two ways to run the project. Docker needs the least setup; a local run suits development.

| Tool | Docker | Local | Notes |
|---|---|---|---|
| Docker | Yes | No | |
| GNU Make 4 | Optional | Yes | macOS ships 3.81; install a newer one with `brew install make` and run `gmake` |
| Go 1.27.5 | No | Yes | Go 1.21 or later downloads this version itself |
| Bun 1.5.0 | No | Yes | The only JavaScript package manager used here |
| golangci-lint 2.16 | No | Only for `make check` | |

Clone the repository and run every command below from its root. For a local run, install the frontend
and e2e dependencies once:

```sh
make install
```

Go downloads the backend dependencies on the first run. There is no database, no `.env` file and no
API key to set up.

## Run the frontend and backend

### With Docker

```sh
make docker
```

Open <http://localhost:8080>. One container serves both the page and the API. The first build takes a
while. Press Ctrl+C to stop it.

Without Make, or to use another port, such as 3000:

```sh
docker build --tag calculator .
docker run --rm --publish 3000:8080 calculator
```

### Locally, for development

```sh
make dev
```

This starts both parts. Open <http://localhost:5173>.

| Part | Address | Changes to the code |
|---|---|---|
| Frontend (Vite) | <http://localhost:5173> | Appear at once |
| Backend (Go) | <http://localhost:8080> | Need a restart of `make dev` |

Vite forwards `/api` to the backend, so the browser sees one origin and CORS is not needed.

To run the parts separately, use two terminals:

```sh
cd backend && go run ./cmd/server
```

```sh
cd frontend && bun run dev
```

### Locally, as in production

```sh
make build
STATIC_DIR=frontend/dist backend/bin/server
```

Open <http://localhost:8080>. `STATIC_DIR` is the only setting: it names the folder with the built
frontend. Without it the server offers only the API.

### If it does not start

- **The port is in use.** Both `make dev` and `make docker` need 8080, and `make dev` also needs 5173.
  Stop the other process, or publish the container on another port as shown above.
- **The page says "Cannot reach the server".** The frontend is running without the backend. Use
  `make dev`, which starts both.

## Use the calculator

Type on the keyboard, press the keys on screen or paste an expression.

| Key | Action |
|---|---|
| `Enter` or `=` | Calculate |
| `Backspace` | Delete the last character |
| `Escape` | Clear |
| `sqrt` | Type the letters to get `√` |

| Input | Result | API calls, in order |
|---|---|---|
| `2+3*4` | `14` | multiply, add |
| `0.1+0.2` | `0.3` | add |
| `2^3^2` | `512` | power, power |
| `50+10%` | `55` | percentage, add |
| `200*10%` | `20` | percentage, multiply |
| `10/0` | Cannot divide by zero | none, rejected in the browser |
| `sqrt(-9)` | Cannot take the square root of a negative number | none, rejected in the browser |
| `2+*3` pasted | Invalid expression | none, rejected in the browser |

**`2+*3` can only be entered by pasting.** When it is typed, `*` replaces the `+`, as on iOS, so the
expression becomes `2×3`.

## API

| Method and path | Purpose |
|---|---|
| `POST /api/v1/operations/{operation}` | Runs one operation |
| `GET /healthz` | Returns 200 with an empty body while the server is up |

### Operations

| Operation | Operands | Computes |
|---|---|---|
| `add` | `[a, b]` | `a + b` |
| `subtract` | `[a, b]` | `a - b` |
| `multiply` | `[a, b]` | `a * b` |
| `divide` | `[a, b]` | `a / b` |
| `power` | `[base, exponent]` | `base ^ exponent` |
| `sqrt` | `[a]` | `√a` |
| `percentage` | `[base, rate]` | `base * rate / 100` |

### Request and response

The body is a JSON object with one field, `operands`. **Operands and results are strings, not JSON
numbers**, because many clients read JSON numbers as binary floating point and lose digits.

- An operand has at most 64 characters: an optional minus, digits with an optional decimal point, and an
  optional exponent, such as `"-12.5"` or `"1e-7"`. The exponent must be within ±300.
- The body is limited to 4 KiB, and unknown fields are rejected.
- Every result is a valid operand, so it can go straight into the next call. A result too long to write
  plainly in 34 digits uses an exponent: `"1E+40"`.

### Successful calls

These examples need the server on port 8080, from any way of running it:

```sh
curl http://localhost:8080/api/v1/operations/add \
  -H 'Content-Type: application/json' -d '{"operands":["0.1","0.2"]}'
# {"result":"0.3"}

curl http://localhost:8080/api/v1/operations/subtract \
  -H 'Content-Type: application/json' -d '{"operands":["5","8"]}'
# {"result":"-3"}

curl http://localhost:8080/api/v1/operations/multiply \
  -H 'Content-Type: application/json' -d '{"operands":["3","4"]}'
# {"result":"12"}

curl http://localhost:8080/api/v1/operations/divide \
  -H 'Content-Type: application/json' -d '{"operands":["1","3"]}'
# {"result":"0.3333333333333333333333333333333333"}

curl http://localhost:8080/api/v1/operations/power \
  -H 'Content-Type: application/json' -d '{"operands":["2","10"]}'
# {"result":"1024"}

curl http://localhost:8080/api/v1/operations/sqrt \
  -H 'Content-Type: application/json' -d '{"operands":["2"]}'
# {"result":"1.414213562373095048801688724209698"}
```

A whole expression takes several calls. For `50+10%` the frontend first asks for 10% of 50, then adds
the answer to 50:

```sh
curl http://localhost:8080/api/v1/operations/percentage \
  -H 'Content-Type: application/json' -d '{"operands":["50","10"]}'
# {"result":"5"}

curl http://localhost:8080/api/v1/operations/add \
  -H 'Content-Type: application/json' -d '{"operands":["50","5"]}'
# {"result":"55"}
```

### Errors

Every error from the API has the same shape:

```sh
curl http://localhost:8080/api/v1/operations/divide \
  -H 'Content-Type: application/json' -d '{"operands":["10","0"]}'
# {"error":{"code":"DIVISION_BY_ZERO","message":"Cannot divide by zero"}}

curl http://localhost:8080/api/v1/operations/add \
  -H 'Content-Type: application/json' -d '{"operands":["abc","1"]}'
# {"error":{"code":"INVALID_OPERAND","message":"Operand is not a valid number or is out of range"}}

curl http://localhost:8080/api/v1/operations/modulo \
  -H 'Content-Type: application/json' -d '{"operands":["1","2"]}'
# {"error":{"code":"NOT_FOUND","message":"Unknown operation"}}
```

Match on the `code`; the `message` is for people and may change.

| Status | Code | When |
|---|---|---|
| 400 | `INVALID_REQUEST` | Malformed JSON, an unknown field, an operand that is not a string, or a body over 4 KiB |
| 400 | `INVALID_OPERAND` | An operand is not a valid number or is out of range, or the number of operands is wrong |
| 404 | `NOT_FOUND` | Unknown operation or path |
| 405 | `METHOD_NOT_ALLOWED` | Wrong method, such as `GET` on an operation |
| 422 | `DIVISION_BY_ZERO` | `10/0`, `0/0` |
| 422 | `NEGATIVE_SQRT` | `sqrt(-9)` |
| 422 | `UNDEFINED_RESULT` | `0^0`, `0^-1`, `(-8)^0.5` |
| 422 | `RESULT_OUT_OF_RANGE` | The exponent of the result is beyond ±300, as in `9^99999` |
| 500 | `INTERNAL` | An unexpected failure. The details go to the server log only |

400 means that the request is wrong. 422 means that the request is fine but has no usable answer.

## Design decisions

### How the parts fit together

```
text -> parse() -> syntax tree -> evaluate() -> one API call per operation -> result
        \_____________ frontend ___________/    \________ backend ________/
```

```
backend/internal/transport/   HTTP routes, JSON, error codes to statuses, static files
backend/internal/service/     operation lookup, operand parsing and count
backend/internal/domain/      numbers, the seven operations, domain errors
frontend/src/expression/      grammar, parse(), validateOperation(), evaluate()
frontend/src/api/             the only code that calls fetch
frontend/src/calculator/      state reducer, hook, components, styles
contract/                     edge cases that both test suites run
e2e/                          Playwright tests
```

Backend dependencies point inward: transport to service to domain. The linter rejects an import in the
other direction. Each layer can be tested alone, and adding an operation to the backend takes one domain
function and one row in the service table.

### Main choices

**One endpoint per operation.** The brief asks for endpoints for arithmetic operations. The frontend
owns precedence and the backend stays small. The cost is one round trip per operation, and another
client would have to implement precedence itself.
[ADR 1](docs/adr/0001-one-endpoint-per-operation.md) compares this with a single endpoint for whole
expressions.

**The frontend does no arithmetic.** It decides which operations run and in what order, but every
computed value comes from the API. The rules of arithmetic exist in one place.

**Edge cases are validated on both sides.** The browser answers at once, and the backend never trusts
its caller. Both test suites run the same [contract file](contract/operation-cases.json), so the two
cannot drift apart unnoticed. See [ADR 2](docs/adr/0002-validate-on-both-sides.md).

**Decimals instead of floating point.** With `float64`, `0.1+0.2` is `0.30000000000000004`. The API
uses the [`apd`](https://github.com/cockroachdb/apd) decimal library with 34 significant digits. The
screen shows 12 digits, but the next calculation continues from the full result, so `1/3`, `=`, `×3`
gives `1`.

**A Peggy grammar validates expressions.** The grammar is short, reports where an error is and handles
`%` as described below. Peggy runs at build time and adds no runtime dependency. math.js, jsep and
expr-eval did not fit, mostly because of `%`;
[section 2.2 of PLAN.md](PLAN.md#22-expression-validation-peggy) has the comparison.

**One image, with the frontend served by Go.** One command starts everything on one origin, with no
nginx and no CORS. The cost is that both parts are released and scaled together. See
[ADR 3](docs/adr/0003-one-image-served-by-go.md).

**Few dependencies.** The backend uses the standard `net/http` and one library, `apd`. The frontend
needs only React at runtime; the input state is one pure reducer, tested without a browser.

## Assumptions

The brief left these cases open:

| Case | Behaviour |
|---|---|
| `%` alone after `+` or `-` | Taken of everything to its left: `50+10%` is `55`, `50+10%+10%` is `60.5` |
| `%` anywhere else | Divides by 100: `50+10%*2` is `50.2` |
| `%` after a power | Applies to the whole power: `2^10%` is `10.24` |
| Modulo | Does not exist, so `10%3` is invalid |
| Leading minus | Belongs to the number, as in Excel: `-2^2` is `4`, and `-(2^2)` is `-4` |
| Chained powers | Group from the right: `2^3^2` is `2^9` |
| `0^0`, `0^-1`, `(-8)^0.5` | Undefined. There are no complex numbers |
| `2(3)` typed | Becomes `2×(3)` |
| `2(3)` pasted | Invalid. Pasted text is trimmed but never corrected |

## Known limits

- `INVALID_EXPRESSION` never comes from the API. Only the frontend sees whole expressions.
- `±` has no keyboard shortcut. Type a negative exponent in parentheses: `2^(-1)`.
- `1/3*3-1` is not exactly `0`, because `1/3` is rounded to 34 digits. The screen shows `−1E-34`.
- Expressions are limited to 100 characters, and numbers to exponents within ±300.
- Pasting works on desktop only.
- History, memory keys, accounts and rate limiting are out of scope.

## Tests and checks

```sh
make test    # Go tests with the race detector, and Vitest
make e2e     # Playwright against the real server; downloads Chromium on the first run
make check   # format, lint, types and dead code; also needs golangci-lint 2.16
```

`make e2e` starts its own server on port 8080, so stop `make dev` or `make docker` first. It is the only
command that runs the parser and the API together, on desktop and phone screen sizes.

`make help` lists the other commands. [PLAN.md](PLAN.md) holds the full specification, including every
input rule and the test strategy, and [GLOSSARY.md](GLOSSARY.md) defines the terms used in the code.

### Test coverage

Measured on 31 December 2026 with `go test` and Vitest. Playwright runs are not counted, and neither is
the generated parser.

| Backend package | Statements |
|---|---|
| `internal/domain` | 96.7% (58 of 60) |
| `internal/service` | 100% (19 of 19) |
| `internal/transport` | 95.7% (89 of 93) |
| `cmd/server` | 0% (0 of 6) |
| **Total** | **93.3% (166 of 178)** |

| Frontend folder | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `src/api` | 100% | 100% | 100% | 100% |
| `src/expression` | 98.5% | 98.1% | 100% | 98.5% |
| `src/calculator` | 98.6% | 97.5% | 100% | 98.5% |
| `src` (`main.tsx`, `App.tsx`) | 28.6% | 0% | 100% | 28.6% |
| **Total** | **97.2%** | **97.0%** | **100%** | **97.0%** |

What the unit tests leave out:

- **The entry points**, `cmd/server/main.go` and `main.tsx`, and the line where the backend's `Run()`
  starts serving. They only connect the parts, and `make e2e` runs all of them.
- **Server failures**: the server stops unexpectedly, a shutdown times out or a response cannot be
  written.
- **Fallback branches**, such as an unexpected error from `apd` or from the generated parser.

To measure the backend again:

```sh
cd backend
go test -count=1 -coverpkg=./... -coverprofile=/tmp/calculator.cov ./...
go tool cover -func=/tmp/calculator.cov
```

For the frontend, Vitest needs a coverage package that is not a dependency of the project. `--no-save`
installs it without changing `package.json` or the lockfile:

```sh
cd frontend
bun add --no-save @vitest/coverage-v8@5.1.2
bunx vitest run --coverage --coverage.include='src/**/*.{ts,tsx}' \
  --coverage.exclude='src/**/*.{gen,test,testing}.*'
```
