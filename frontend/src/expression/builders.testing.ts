import type { Expression, Operation } from "./types";

/** Builds an operation node. A string operand is shorthand for a number node. */
export function call(operation: Operation, ...operands: (Expression | string)[]): Expression {
  return { kind: "operation", operation, operands: operands.map(toExpression) };
}

export function adjust(
  operation: "add" | "subtract",
  base: Expression | string,
  rate: Expression | string,
): Expression {
  return {
    kind: "percentAdjustment",
    operation,
    base: toExpression(base),
    rate: toExpression(rate),
  };
}

export function number(value: string): Expression {
  return { kind: "number", value };
}

function toExpression(value: Expression | string): Expression {
  return typeof value === "string" ? number(value) : value;
}
