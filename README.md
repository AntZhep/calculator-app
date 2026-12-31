# Calculator

An iOS-style calculator: a React and TypeScript frontend, a Go REST API and one Docker image.
The frontend parses the expression and calls the API once for each arithmetic operation.

## Run with Docker

Needs only Docker. From the repo root:

```sh
docker run --rm -p 8080:8080 $(docker build -q .)
```

Open <http://localhost:8080>. The first build takes a while and prints nothing until it is done.

## Run locally

Needs Go 1.27.5, Bun 1.5.0 and GNU Make 4. Go 1.21 or later downloads the right version itself.

```sh
make install
make dev
```

Open <http://localhost:5173>. Vite forwards `/api` to the Go server on port 8080.

## Test

```sh
make test    # Go tests with the race detector, and Vitest
make e2e     # Playwright against the real server; downloads Chromium on the first run
make check   # format, lint, types and dead code; also needs golangci-lint 2.16
```

`make e2e` starts its own server on port 8080, so stop `make dev` first.

## What it calculates

Type on the keyboard, press the keys on screen or paste an expression. Type `sqrt` for `√`.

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

`POST /api/v1/operations/{operation}`, with the operands as decimal strings:

| Operation | Operands | Computes |
|---|---|---|
| `add`, `subtract`, `multiply`, `divide` | `[a, b]` | `a + b`, `a - b`, `a * b`, `a / b` |
| `power` | `[base, exponent]` | `base ^ exponent` |
| `sqrt` | `[a]` | `√a` |
| `percentage` | `[base, rate]` | `base * rate / 100` |

These examples need the server on port 8080, from either way of running it:

```sh
curl http://localhost:8080/api/v1/operations/add \
  -H 'Content-Type: application/json' -d '{"operands":["0.1","0.2"]}'
# {"result":"0.3"}

curl http://localhost:8080/api/v1/operations/sqrt \
  -H 'Content-Type: application/json' -d '{"operands":["2"]}'
# {"result":"1.414213562373095048801688724209698"}

curl http://localhost:8080/api/v1/operations/divide \
  -H 'Content-Type: application/json' -d '{"operands":["10","0"]}'
# {"error":{"code":"DIVISION_BY_ZERO","message":"Cannot divide by zero"}}
```

Match on the error `code`; the `message` is for people.

| Status | Codes |
|---|---|
| 400 | `INVALID_REQUEST`, `INVALID_OPERAND` |
| 404 | `NOT_FOUND` |
| 405 | `METHOD_NOT_ALLOWED` |
| 422 | `DIVISION_BY_ZERO`, `NEGATIVE_SQRT`, `UNDEFINED_RESULT`, `RESULT_OUT_OF_RANGE` |
| 500 | `INTERNAL` |

`GET /healthz` returns 200 while the server is up. [Section 3 of PLAN.md](PLAN.md#3-api-contract) has
the full contract.

## Decisions

- [One endpoint per operation](docs/adr/0001-one-endpoint-per-operation.md). The brief asks for
  endpoints for arithmetic operations, so the frontend owns precedence and the backend stays small.
- [Validate edge cases on both sides](docs/adr/0002-validate-on-both-sides.md). The browser answers at
  once, and the backend never trusts its caller. Both test suites run the same
  [contract file](contract/operation-cases.json), so the two cannot drift apart unnoticed.
- [One image, with the frontend served by Go](docs/adr/0003-one-image-served-by-go.md). One command
  starts everything on one origin.
- **Exact decimals.** The API calculates with 34 significant digits and sends numbers as strings, so
  `0.1+0.2` is `0.3`. The screen shows 12 digits, but the next calculation continues from the exact
  result.
- **A Peggy grammar validates expressions.** It is short, reports where an error is and handles `%` as
  below. [Section 2.2 of PLAN.md](PLAN.md#22-expression-validation-peggy) compares the alternatives.

## Assumptions

The brief left these cases open:

- `%` alone after `+` or `-` is taken of everything to its left: `50+10%` is `55`, `50+10%+10%` is
  `60.5`. Anywhere else it divides by 100: `50+10%*2` is `50.2`. There is no modulo, so `10%3` is invalid.
- `%` applies after a power: `2^10%` is `10.24`.
- A leading minus belongs to the number, as in Excel: `-2^2` is `4`, and `-(2^2)` is `-4`.
- `0^0`, `0^-1` and `(-8)^0.5` are undefined. There are no complex numbers.
- Typing `2(3)` gives `2×(3)`. Pasted text is trimmed but never corrected, so a pasted `2(3)` is invalid.

## Limits

- `INVALID_EXPRESSION` never comes from the API. Only the frontend sees whole expressions.
- `±` has no keyboard shortcut. Type a negative exponent in parentheses: `2^(-1)`.
- `1/3*3-1` is not exactly `0`, because `1/3` is rounded to 34 digits. The screen shows `−1E-34`.
- Expressions are limited to 100 characters, and numbers to exponents within ±300.
- Pasting works on desktop only.
