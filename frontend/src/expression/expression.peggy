// Seed grammar: only a number. Phase 3 of PLAN.md replaces it with the full one.
Start = Number

Number "number" = [0-9]+ ("." [0-9]*)? { return { kind: "number", value: text() }; }
