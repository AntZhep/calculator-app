# Plan

Calculator take-home: React + TypeScript frontend, Go REST API, one Docker image.
Priorities, in order: clear design, maintainable code, an architecture that is easy to test.

Terms are defined in `GLOSSARY.md`.

## 1. Expected behaviour

These are the acceptance tests. Each one is an e2e case.

| Input | Result | API calls, in order |
|---|---|---|
| `2+3*4` | `14` | multiply, add |
| `0.1+0.2` | `0.3` | add |
| `2^3^2` | `512` | power, power |
| `50+10%` | `55` | percentage, add |
| `200*10%` | `20` | percentage, multiply |
| `10/0` | `DIVISION_BY_ZERO` | none, rejected in the browser |
| `sqrt(-9)` | `NEGATIVE_SQRT` | none, rejected in the browser |
| `2+*3` pasted | `INVALID_EXPRESSION` | none, rejected in the browser |

`2+*3` can only be pasted. It cannot be typed: after `2+`, pressing `*` replaces the `+`, as on iOS, and
the expression becomes `2×`. The README must say so next to this table.

Cases the brief left open:

| Input | Result | Source |
|---|---|---|
| `50+10%*2` | `50.2` | Confirmed. `%` means "of the left side" only when it stands alone after `+` or `-` |
| `-2^2` | `4` | Confirmed. The minus belongs to the number, as in Excel. `-(2^2)` is `-4`, `3-2^2` is `-1` |
| `0^0`, `0^-1` | `UNDEFINED_RESULT` | Confirmed |
| `50+(10%)` | `55` | Confirmed. Parentheses around a percentage do not change its meaning |
| `2^10%` | `10.24` | Confirmed. `%` applies to the whole power: `1024 * 1%` |
| `2(3)`, `(2)3` pasted | `INVALID_EXPRESSION` | Confirmed |
| `2(3)`, `(2)3` typed or tapped | `6` | Confirmed. Input becomes `2×(3)`, `(2)×3`, see section 5.3 |
| `50+10%+10%` | `60.5` | Confirmed. Percentages compound left to right |
| `50+2^3%` | `54` | Confirmed. Follows from `2^10%`: 8% of 50 |
| `2^(10%)` | `2^0.1` | Confirmed. Parentheses still group, so the exponent is `0.1` |
| `10%^2` | `0.01` | Confirmed. The percentage is taken first, then the power |
| `(-8)^0.5` | `UNDEFINED_RESULT` | Confirmed. No complex numbers |
| `0/0` | `DIVISION_BY_ZERO` | Confirmed |
| `10%3`, `10%%` | `INVALID_EXPRESSION` | Confirmed. No modulo, typed or pasted |

## 2. Decisions

### 2.1 Decision records

- [One endpoint per operation](docs/adr/0001-one-endpoint-per-operation.md)
- [Validate edge cases on both sides](docs/adr/0002-validate-on-both-sides.md)
- [One image, with the frontend served by Go](docs/adr/0003-one-image-served-by-go.md)

### 2.2 Expression validation: Peggy

The brief asks for a library that validates expressions. The candidates were run against the
cases in section 1.

| Library | Result | Size (gzip) |
|---|---|---|
| **Peggy 5.1.1** | Every case passes. The grammar is the specification, and errors carry a position | 3 KB, no runtime dependency |
| math.js 15.3.0 | Reads `10%+10` as modulo, so `50+10%+10%` breaks. Gives `-2^2 = -4` and `50+(10%) = 50.1`. Accepts `foo+1`, `a=1`, `5!`, so it needs an allowlist | 40 KB, or 91 KB with exact decimals |
| jsep 1.6.0 | No postfix `%` | 3 KB |
| expr-eval-fork 3.0.3 | No postfix `%` | 8 KB |

Peggy is a build-time tool. The generated parser is committed, and `make check` fails when it
does not match the grammar. Compile with `cache: true`: without it 10 nested parentheses took
0.6 s and the time kept growing exponentially; with it 1000 levels took 2 ms.

### 2.3 Decimal arithmetic: `cockroachdb/apd` v3.2.3

`float64` cannot give `0.1+0.2=0.3`. `apd` provides exact decimals plus `Sqrt` and `Pow`, at a
precision we set. We use 34 significant digits and exponents within ±300. The limit bounds the
cost of inputs such as `9^999999999999` and keeps every result displayable: `Intl.NumberFormat` shows
`∞` above about `1.8e308`, even for strings.

The API returns the exact result and the frontend shows 12 significant digits, so `1/3*3` shows `1`.

Known limit: `1/3*3-1` is not `0`. The API returns it plainly, as section 3 requires:
`-0.0000000000000000000000000000000001`. The screen shows `−1E-34`, by the display rule in section 5.4.
The README documents this.

### 2.4 Where each check runs

| Check | Frontend | Backend |
|---|---|---|
| Expression syntax, length | Yes, `parse()` | Never receives an expression |
| Operand format, length and range, operand count | Yes | Yes |
| `DIVISION_BY_ZERO`, `NEGATIVE_SQRT`, `UNDEFINED_RESULT` | Yes, before each call | Yes |
| Request shape, body size | Not applicable | Yes |
| `RESULT_OUT_OF_RANGE` | Shows the API error | Yes |

The frontend check runs on the operands of each step, so it also catches `10/(5-5)`. A new edge case
starts as a row in `contract/operation-cases.json`: operation, operands, and the expected code or
`null`. The Go service tests and the Vitest tests both run every row.

### 2.5 Tooling

| Need | Choice | Why |
|---|---|---|
| HTTP | Go `net/http` | `ServeMux` handles these routes; a framework adds nothing |
| Go tests | Standard `testing`, `httptest` | Table tests need no assertion library |
| Go lint | golangci-lint 2.16 with `depguard` | Enforces the layers |
| Build | Vite 8.4.6, React 19.3.1 | |
| Unit tests | Vitest 5.1.2, Testing Library, jsdom | Shares the Vite config |
| E2E | Playwright 1.66.1, Chromium only | Desktop and phone-size viewports |
| JS lint and format | oxlint 1.100.0 with `oxlint-tsgolint`, oxfmt 0.85.0 | `typescript-eslint` requires TypeScript below 6.1 |
| Dead code | knip 6.59.0 | Finds unused files, exports and dependencies |
| Styles | CSS Modules | One screen does not justify a CSS framework |

## 3. API contract

`POST /api/v1/operations/{operation}` with `Content-Type: application/json`

| Operation | Operands | Computes |
|---|---|---|
| `add`, `subtract`, `multiply`, `divide` | `[a, b]` | `a + b`, `a - b`, `a * b`, `a / b` |
| `power` | `[base, exponent]` | `base ^ exponent` |
| `sqrt` | `[a]` | `√a` |
| `percentage` | `[base, rate]` | `base * rate / 100` |

`GET /healthz` returns `200`.

```jsonc
// POST /api/v1/operations/add
{ "operands": ["0.1", "0.2"] }
// 200
{ "result": "0.3" }
// 422, from /divide with ["10", "0"]
{ "error": { "code": "DIVISION_BY_ZERO", "message": "Cannot divide by zero" } }
```

An operand is a string of at most 64 characters: optional minus, digits with an optional decimal
point, optional exponent. `NaN`, `Infinity` and JSON numbers are rejected. **Every `result` is a
valid operand**, because results feed the next call.

A result is written plainly (`"-10"`, not `"-1E+1"`) when that takes at most 34 digits, not counting a
lone zero before the point. Otherwise it uses an exponent: `"1E+34"`.

The ±300 limit applies to the exponent in scientific notation, however the number is written: `0.1e301` is
valid, `10e300` is not. Zero follows the same rule, so `0e301` is not valid.

| Code | Status | When |
|---|---|---|
| `INVALID_REQUEST` | 400 | Malformed JSON, unknown field, wrong type, body over 4 KiB |
| `INVALID_OPERAND` | 400 | Operand is not a valid number or its exponent is beyond ±300, or the count is wrong |
| `NOT_FOUND` | 404 | Unknown operation, path or static file |
| `METHOD_NOT_ALLOWED` | 405 | Wrong method for the path, such as `GET` on an operation or `POST` on a page |
| `DIVISION_BY_ZERO` | 422 | `10/0`, `0/0` |
| `NEGATIVE_SQRT` | 422 | `sqrt(-9)` |
| `UNDEFINED_RESULT` | 422 | `0^0`, `0^-1`, `(-8)^0.5` |
| `RESULT_OUT_OF_RANGE` | 422 | Exponent beyond ±300. Too small counts too: `1e-200 * 1e-200` is not `0` |
| `INTERNAL` | 500 | Anything else. Logged, with no detail in the response |

Frontend-only codes: `INVALID_EXPRESSION` (with a position) and `NETWORK_ERROR`. The frontend raises
`INVALID_OPERAND` and the first three 422 codes itself, with the same meaning.

## 4. Backend design

- **domain:** a `Number` type wrapping `apd.Decimal`, one function per operation, typed errors.
  Each operation checks that its result is finite.
- **service:** `Calculate(operation string, operands []string) (string, error)`. Finds the
  operation in one table, checks the operand count, parses operands, runs the domain function.
- **transport:** decodes and limits the request, calls the service through a small interface, maps
  error codes to statuses in one place. It also serves static files, sets server timeouts and
  shuts down gracefully. `STATIC_DIR` names the built frontend; without it only the API is served.

Adding an operation means one domain function, one row in the service table and tests.

## 5. Frontend design

### 5.1 Data flow

`text -> parse() -> Expression -> evaluate(expression, client) -> decimal string -> format`

`evaluate()` calls `validateOperation(operation, operands)` before every API call and stops at the
first error. An expression that is only a number gets the same operand check. A request that takes
longer than 5 seconds becomes `NETWORK_ERROR`. There are no automatic retries: the expression stays,
and `=` tries again.

```ts
type Expression =
  | { kind: "number"; value: string }
  | { kind: "operation"; operation: Operation; operands: Expression[] }
  | { kind: "percentAdjustment"; operation: "add" | "subtract"; base: Expression; rate: Expression };
```

`percentAdjustment` is `base ± rate%`. It is a separate node so that `base` is evaluated once and
used twice.

### 5.2 Grammar

`frontend/src/expression/expression.peggy`:

```peggy
{{
const NAMES = {
  "+": "add", "-": "subtract", "−": "subtract",
  "*": "multiply", "×": "multiply", "/": "divide", "÷": "divide",
};
const number = (value) => ({ kind: "number", value });
const call = (operation, ...operands) => ({ kind: "operation", operation, operands });
const negate = (node) =>
  node.kind !== "number" ? call("subtract", number("0"), node)
  : number(node.value.startsWith("-") ? node.value.slice(1) : "-" + node.value);
const leftToRight = (head, tail) =>
  tail.reduce((left, [symbol, right]) => call(NAMES[symbol], left, right), head);
}}

Start = _ sum:Sum _ { return sum; }

Sum = head:Product tail:(_ @[+\-−] _ @(PercentOfLeft / Product))* {
  return tail.reduce((left, [symbol, right]) =>
    right.kind === "percentOfLeft"
      ? { kind: "percentAdjustment", operation: NAMES[symbol], base: left, rate: right.rate }
      : call(NAMES[symbol], left, right), head);
}

// A percentage alone after + or -, with or without a sign or parentheses.
PercentOfLeft = node:LonePercent !(_ [*×/÷^%]) { return node; }

LonePercent
  = rate:PercentChain _ "%" { return { kind: "percentOfLeft", rate }; }
  / "(" _ node:PercentOfLeft _ ")" { return node; }
  / [-−] _ node:LonePercent { return { kind: "percentOfLeft", rate: negate(node.rate) }; }

Product = head:Factor tail:(_ @[*×/÷] _ @Factor)* { return leftToRight(head, tail); }

Factor
  = rate:PercentChain _ "%" { return call("percentage", number("1"), rate); }
  / PercentChain

// "%" binds looser than "^": 2^10% is (2^10)%, and 10%^2 is (10%)^2.
PercentChain = head:Power tail:(_ "%" _ "^" _ @Power)* {
  return tail.reduce((left, exponent) =>
    call("power", call("percentage", number("1"), left), exponent), head);
}

Power
  = base:Signed _ "^" _ exponent:Power { return call("power", base, exponent); }
  / Signed

Signed = [-−] _ node:Signed { return negate(node); } / Primary

// Peggy reports a failed literal or named rule at its start. An unfinished "sq", "." or "1e" must
// fail at its end, so "sqrt" is matched letter by letter and Number has no display name.
Primary
  = Number
  / ("s" "q" "r" "t" / "√") _ "(" _ sum:Sum _ ")" { return call("sqrt", sum); }
  / "(" _ sum:Sum _ ")" { return sum; }

Number
  = ([0-9]+ ("." [0-9]*)? / "." [0-9]+) ([eE] [+-]? [0-9]+)? { return number(text()); }

_ "whitespace" = [ \t]*
```

### 5.3 Input

State lives in one pure reducer: `editing`, `calculating`, `result` or `error`. There is no caret:
input is added at the right end and `⌫` removes from the right end.

**Typed input** comes from the calculator keys and the `keydown` event:

| Input | Behaviour |
|---|---|
| Operator after an operator | Replaces it |
| `−` at the start or after `(` | A sign, so `-2^2` and `sqrt(-9)` can be typed |
| `(` or `√` after a digit, `.`, `)` or `%` | Adds `×` first |
| Digit or `.` after `)` | Adds `×` first |
| Other operators at the start or after `(` | Ignored |
| `%` or `)` with nothing before it to apply to, `)` with no open parenthesis | Ignored |
| Second `.` in a number | Ignored |
| `,` | Becomes `.` |
| `*`, `/`, `-` | Shown as `×`, `÷`, `−` |
| Letters `s` `q` `r` `t` | Accepted only in the order that spells `sqrt`, which becomes `√`. Other letters are ignored |
| Any key combined with Ctrl, Cmd or Alt | Left to the browser |
| `⌫` | Removes one character. `√(` goes as a unit, and a sign set by `±` goes with the last digit of its number |

**Pasted text** comes from the `paste` event on desktop. Spaces and line breaks at the ends are
trimmed; nothing else changes. It is added at the right end, or replaces a shown result. It is parsed
at once: an error inside the text shows `INVALID_EXPRESSION`, while an unfinished expression waits for
more input. `parse()` tells them apart by position: an error at the very end means unfinished.

**`±`** changes the sign of the last number, group in parentheses or root:

| Before | `±` | `±` again |
|---|---|---|
| `3` | `−3` | `3` |
| `2^1` | `2^−1` | `2^1` |
| `2×(2+3)` | `2×−(2+3)` | `2×(2+3)` |
| `5−3` | `5+3` | `5+(−3)` |
| `50+10%` | `50+(−10%)` | `50+10%` |

- It does nothing when the expression does not end with one of these, as in `2^`.
- The parentheses in `5+(−3)` exist only on screen. The reducer stores `5+−3`, so the next digit
  extends the number: `5+(−34)`. Parentheses typed by the user are stored, and a digit after them
  adds `×`.
- It has no keyboard shortcut. From the keyboard, type `2^(-1)`.

**`=`**

- Adds missing `)` and shows them: `√(9` becomes `√(9)`.
- Does nothing on an empty or unfinished expression, such as `2+` or `2×(3+`.
- Shows `INVALID_EXPRESSION` for a real error, such as `10%3`.
- Holding `=` or Enter counts as one press.

**After `=`**

| State | Next input |
|---|---|
| `result` | A digit, `.`, `(` or `√` starts a new expression. An operator, `%` or `±` continues from the exact result. `⌫` brings the expression back for editing |
| `error` | Any key removes the error and continues the same expression |
| `calculating` | Any key, `=` included, cancels the requests and continues editing |

Continuing keeps the exact result behind the displayed one, so `1/3`, `=`, `×3` gives `1`. Changing a
digit of the displayed result drops the exact value.

Expressions are limited to 100 characters. Further keys are ignored, and a paste that would go over the
limit is refused with `INVALID_EXPRESSION`.

### 5.4 UI, following the iOS calculator

```
              50+10%      expression
                  55      result or error message
  √     ^     (     )
  ⌫     AC    %     ÷
  7     8     9     ×
  4     5     6     −
  1     2     3     +
  ±     0     .     =
```

- Black background, round keys with white symbols, orange operators, grey function keys, large
  right-aligned result that shrinks to fit. System font stack. Styled after iOS, with no Apple assets.
- The expression is plain text, not an `<input>`: it cannot be edited in the middle and never opens
  the on-screen keyboard. A long expression stays scrolled to its right end.
- Enter and `=` calculate, Backspace deletes, Escape clears. Enter calculates even when a key has
  focus; Space presses the focused key.
- The displayed result uses 12 significant digits. From `1e12` up and below `1e-9` it uses an
  exponent, so a rounded number never looks like an exact integer.
- An error shows only a readable text, chosen by code from the table below. The API's `message` is not
  shown. For `INVALID_EXPRESSION` the position is marked in the expression.
- Responsive from 320 px up, with safe-area insets and a two-column layout in short landscape.
  Keys are at least 44 px.
- Keys are `<button>`s with accessible names. Results use `aria-live`, errors use `role="alert"`.
  Reduced motion is respected.

| Code | Text |
|---|---|
| `DIVISION_BY_ZERO` | Cannot divide by zero |
| `NEGATIVE_SQRT` | Cannot take the square root of a negative number |
| `UNDEFINED_RESULT` | Result is undefined |
| `RESULT_OUT_OF_RANGE` | Result is too large or too small |
| `INVALID_EXPRESSION` | Invalid expression |
| `INVALID_OPERAND` | Number is too long or out of range |
| `NETWORK_ERROR` | Cannot reach the server |
| Anything else | Something went wrong |

## 6. Test strategy

| Level | Proves | Does not prove |
|---|---|---|
| Domain, table tests | Arithmetic, edge cases, error codes | HTTP |
| Service, with the contract file | Operand parsing and count, every edge-case code, every result is a valid operand | HTTP |
| Transport, `httptest` | Status codes, JSON shape, malformed input | Arithmetic |
| `parse()` | AST for every case in section 1, error positions | Results |
| `validateOperation()` with the contract file | Frontend and backend reject the same input | Arithmetic |
| `evaluate()` with a stub client | Call order, no call after a failed check or an API error, timeout, cancelling | Arithmetic |
| Reducer, tables of key sequences | Every rule in section 5.3 | The browser's own events |
| Components, stub client | Keys, keyboard, error display | The real API |
| E2E in the browser, real binary | Section 1 end to end at desktop and phone size; pasting on desktop only | The Docker image |
| E2E against the API, real binary | Backend checks still work when the frontend is bypassed | The UI |

## 7. Phases

Test first within every phase. Commit when a phase's done condition holds.

### Phase 0: Skeleton and guardrails
- [x] `git init`, `.gitignore`, `.editorconfig`, `go.mod`, `package.json` with exact versions
- [x] `Makefile` with every command listed in `CLAUDE.md`
- [x] Strict `tsconfig`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
      `verbatimModuleSyntax`
- [x] golangci-lint with `depguard` layer rules, oxlint type-aware rules, knip
- [x] Parser generation with a seed grammar, and a check that the committed parser matches it
- [x] **Done when:** `make check` passes. A planted `domain -> transport` import, a floating
      promise and a hand-edited generated parser each fail with a message naming the fix.

### Phase 1: Domain
- [x] `Number` parsing and formatting, including plain and exponent notation
- [x] Seven operations, with their error cases from section 3
- [x] **Done when:** the domain tests cover every 422 code, including `0^-1`.

### Phase 2: Service and transport
- [x] `contract/operation-cases.json` with valid and invalid rows for every operation
- [x] `Calculate` with the operation table, passing every contract row
- [x] Routes, request limits, error mapping, `/healthz`, graceful shutdown
- [x] Unknown paths and wrong methods return the JSON error shape, not plain text
- [x] **Done when:** every row of the error table has an `httptest` case, except `INTERNAL`, which
      uses a failing stub service.

### Phase 3: Expression
- [x] Full grammar in place of the Phase 0 seed, `returnTypes` in `peggy.config.mjs`, `parse()`
- [x] `validateOperation()`, tested against `contract/operation-cases.json`
- [x] `evaluate()` and the operations client, with the timeout and cancelling
- [x] **Done when:** every input in section 1 has a parse test, every contract row passes, and 200
      nested parentheses parse in under 100 ms.

### Phase 4: UI
- [x] Reducer covering every rule in section 5.3, then the hook, then components
- [x] Layout, responsive styles, accessibility
- [x] **Done when:** component tests pass, and the app has been checked by eye at 320, 390, 768
      and 1440 px and in landscape.

### Phase 5: E2E and Docker
- [x] Playwright in Chromium, desktop and phone size, covering section 1; pasting on desktop only
- [x] API cases that send `10/0`, `sqrt(-9)`, `0^0` and malformed operands straight to the backend
- [x] `9^99999` in the UI, which proves a backend error reaches the user
- [x] Static file serving, then the multi-stage Dockerfile running as non-root
- [x] **Done when:** `make e2e` passes, and `docker run --rm -p 8080:8080 $(docker build -q .)` answers
      `2+3*4` in a browser.

### Phase 6: Documentation
- [x] README: install and run (Docker and local), API usage with `curl`, a summary of the decisions
      with links to `docs/adr/`, assumptions
- [x] README limits: `2+*3` can only be entered by pasting, `INVALID_EXPRESSION` never comes from the
      API, `±` has no keyboard shortcut, `1/3*3-1` is not exactly `0`
- [x] **Done when:** every README command has been run from a fresh clone.

## 8. Out of scope

Pasting on touch devices, history, memory keys, trigonometry, accounts, persistence, rate limiting,
metrics, OpenAPI generation, deployment. CI is not in the brief; `make check test e2e` is ready
to become its only job.
