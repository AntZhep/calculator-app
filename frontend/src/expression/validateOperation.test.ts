import { expect, test } from "vitest";
import cases from "../../../contract/operation-cases.json";
import type { Operation } from "./types";
import { isOperand, validateOperation } from "./validateOperation";

test.each(cases)("$operation $operands -> $code", ({ operation, operands, code }) => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- JSON has no literal types
  expect(validateOperation(operation as Operation, operands)).toBe(code);
});

// The limit applies to the exponent in scientific notation, wherever the point was written.
test.each([
  ["15e299", true],
  ["0.1e301", true],
  ["0.01e302", true],
  ["10e-301", true],
  ["10e300", false],
  ["100e299", false],
  ["0.1e-300", false],
  ["0e300", true],
  ["0e301", false],
])("%s is in range: %s", (text, inRange) => {
  expect(isOperand(text)).toBe(inRange);
});
