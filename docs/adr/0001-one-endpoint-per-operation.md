# One endpoint per operation

The brief asks for "endpoints for arithmetic operations", so the API exposes one endpoint per
operation, and the frontend parses the expression and calls them in order. The alternative, a single
endpoint that evaluates a whole expression, was simpler to call and easier to test from Go, but reads
the brief more loosely and puts a second parser in the backend.

| Criterion | Endpoint per operation (chosen) | One endpoint for everything |
|---|---|---|
| Simplicity | Small backend; the frontend owns precedence and makes one call per operation | One call; needs a parser in Go |
| Testability | Operations are easy to test alone; whole expressions need e2e | Every example is one Go table test |
| Duplicated logic | Edge-case checks only | Syntax and edge cases |
| Fit to the brief | Literal | Looser |

## Consequences

- `INVALID_EXPRESSION` exists only in the frontend. The API never sees an expression, so it validates
  operations and operands instead.
- An expression costs one round trip per operation.
- Another API client would have to implement precedence and the meaning of `%` again.
