# Validate edge cases on both sides

Division by zero, a negative square root and undefined powers are checked in the frontend and again in
the backend. The duplication is deliberate and required: the frontend answers instantly without a
request, and the backend is the authority and never trusts its caller.

## Consequences

- The two implementations could drift apart, so `contract/operation-cases.json` lists operations,
  operands and expected codes, and both test suites run every row.
- The frontend inspects decimal strings (is it zero, negative, a whole number) and calculates nothing.
- An out-of-range result is found only by the backend, because finding it needs the calculation.
