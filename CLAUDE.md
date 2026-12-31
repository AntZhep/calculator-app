# Calculator

iOS-style calculator: React + TypeScript frontend, Go REST API. The frontend parses an
expression and calls one backend endpoint per arithmetic operation.

`PLAN.md` holds the API contract, the grammar, the decisions with their reasons, and the
phase checklist. Read the section you are working on, and tick its boxes as you finish.
`GLOSSARY.md` defines the terms to use in names. `docs/adr/` explains the decisions that look odd.

## Commands

Run from the repo root. `make e2e` and `make docker` fail with a notice until Phase 5 of `PLAN.md`.

| Command | What it does |
|---|---|
| `make install` | Installs frontend dependencies from the lockfile |
| `make dev` | API on :8080, Vite on :5173 with `/api` proxied to it |
| `make check` | Format, lint, types, dead code, generated parser, both stacks. Reports every failure in one run |
| `make test` | Go tests with `-race`, plus Vitest |
| `make test-guards` | Plants violations in a copy and proves `make check` rejects each. Run it after changing a lint, type or check config |
| `make e2e` | Builds the app, then runs Playwright against the real Go binary |
| `make generate` | Rebuilds the parser from `expression.peggy` |
| `make docker` | Builds and runs the single image on :8080 |

A change is done when `make check`, `make test` and `make e2e` all pass. `make test` alone
does not prove an expression evaluates correctly: only `make e2e` runs parser and API together.

## Workflow: TDD

1. Write one failing test and run it. Confirm it fails for the reason you expect.
2. Write the least code that passes.
3. Refactor with tests green.

Fix a bug by first reproducing it in a test. Use table-driven tests in Go. Assert on results
and error codes, not on message wording or mock internals.

## Workflow: review after each feature

Once a feature is done (see Commands), start a subagent to review it. This is a standing request
to use the Agent tool; do not ask first. Tell the subagent which changes belong to the feature
and that this is review 1 of 2. The subagent:

1. Runs the `/code-review` skill on the feature's changes.
2. Rates each finding Low, Medium, High or Critical. Medium means wrong behavior in a realistic
   case, or a broken rule from this file; style and naming nits are Low.
3. If nothing is Medium or higher, stops and reports.
4. Otherwise fixes every finding rated Medium or higher, following the TDD workflow, and gets the
   checks passing again.
5. After review 1, starts a new subagent that repeats these steps as review 2 of 2. If it cannot
   start one, it reports back and the main agent starts review 2.

**At most 2 reviews per feature.** Review 2 still fixes what it finds, but never starts a third.
Fixes made during review are not a new feature and do not restart the count. The final report to
the user lists what was fixed and every finding left open, Low ones included.

## Architecture

```
backend/
  cmd/server/          wiring only
  internal/domain/     Number, operations, domain errors. No I/O
  internal/service/    operation lookup, operand parsing, operand count
  internal/transport/  HTTP routes, JSON, error code -> status, static files
contract/              operation-cases.json, run by both Go and Vitest tests
frontend/src/
  expression/          grammar, AST, parse(), validateOperation(), evaluate()
  api/                 operations client (the only code that calls fetch)
  calculator/          state reducer, hook, components, CSS Modules
e2e/                   Playwright
```

- Dependencies point inward: transport -> service -> domain. Enforced by `depguard`.
- Only `domain` imports `apd`; only `transport` imports `net/http`. Enforced by `depguard`.
- `evaluate()` receives the operations client as an argument, so it is tested without a network.

## Rules

- **The frontend does no arithmetic.** It decides which operations run and in what order; every
  computed value comes from the API. Folding a minus sign into a literal (`-` `2` -> `"-2"`) is
  allowed.
- **Validate on both sides.** Operands and edge cases (`10/0`, `sqrt(-9)`, `0^0`) are checked in
  `validateOperation()` and again in the Go service and domain layers. Add the case to
  `contract/operation-cases.json` first; both test suites run it.
- **Input follows iOS.** No caret and no `<input>`: text changes only at the right end, and a typed
  operator replaces the previous one. Section 5.3 of `PLAN.md` lists every rule; each needs a test.
- **Pasted text is only trimmed, never corrected.** Typing `2(3)` gives `2×(3)`, but a pasted `2(3)`
  or `2+*3` is `INVALID_EXPRESSION`.
- **Continue from the exact result**, not the displayed one, or `1/3 = ×3` gives `0.999999999999`.
- **Numbers are decimal strings** in JSON and in the AST. Converting to `number` or `float64`
  brings back `0.1 + 0.2 = 0.30000000000000004`. Formatting for display goes through
  `Intl.NumberFormat`, which accepts strings.
- **Every operation result must be finite.** `apd` returns `Infinity` for `0^-1` with no error,
  so checking `err` is not enough. Here `0^-1` is `UNDEFINED_RESULT`.
- **Edit `expression.peggy`, never `expression.gen.*`**, then run `make generate`.
- **Keep `cache: true` in the Peggy config.** Without it, nested parentheses take exponential
  time and freeze the tab.
- Match on error `code`, never on `message`. A new code goes into both tables in `PLAN.md`: the API
  codes and the texts shown to the user.
- All code, comments, docs and commit messages are in English.

## Stack constraints

- Go 1.27.5, TypeScript 7.1.2, Bun 1.5.0. Bun is the only JS package manager.
- Lint with `oxlint`, not ESLint: `typescript-eslint` does not support TypeScript 7.
- Pin exact versions. A new dependency needs a one-line reason in `PLAN.md`.
