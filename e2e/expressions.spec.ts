import { expect, test } from "@playwright/test";
import { CalculatorPage, type Outcome } from "./calculatorPage";
import {
  DIVISION_BY_ZERO,
  INVALID_EXPRESSION,
  NEGATIVE_SQRT,
  RESULT_OUT_OF_RANGE,
  UNDEFINED_RESULT,
} from "./errorTexts";

type Case = {
  input: string;
  /** The keys to press, when the input cannot be typed as written. */
  keys?: string;
  /** The expression on screen, when typing changes more than the operator symbols. */
  shown?: string;
  calls: string[];
} & Outcome;

/** Section 1 of PLAN.md, except the inputs that can only be pasted. */
const CASES: Case[] = [
  { input: "2+3*4", result: "14", calls: ["multiply", "add"] },
  { input: "0.1+0.2", result: "0.3", calls: ["add"] },
  { input: "2^3^2", result: "512", calls: ["power", "power"] },
  { input: "50+10%", result: "55", calls: ["percentage", "add"] },
  { input: "200*10%", result: "20", calls: ["percentage", "multiply"] },
  { input: "10/0", error: DIVISION_BY_ZERO, calls: [] },
  { input: "sqrt(-9)", error: NEGATIVE_SQRT, calls: [] },
  { input: "50+10%*2", result: "50.2", calls: ["percentage", "multiply", "add"] },
  { input: "-2^2", result: "4", calls: ["power"] },
  { input: "-(2^2)", result: "−4", calls: ["power", "subtract"] },
  { input: "3-2^2", result: "−1", calls: ["power", "subtract"] },
  { input: "0^0", error: UNDEFINED_RESULT, calls: [] },
  { input: "0^-1", keys: "0^1±", error: UNDEFINED_RESULT, calls: [] },
  { input: "50+(10%)", result: "55", calls: ["percentage", "add"] },
  { input: "2^10%", result: "10.24", calls: ["power", "percentage"] },
  { input: "2(3)", shown: "2×(3)", result: "6", calls: ["multiply"] },
  { input: "(2)3", shown: "(2)×3", result: "6", calls: ["multiply"] },
  {
    input: "50+10%+10%",
    result: "60.5",
    calls: ["percentage", "add", "percentage", "add"],
  },
  { input: "50+2^3%", result: "54", calls: ["power", "percentage", "add"] },
  { input: "2^(10%)", result: "1.07177346254", calls: ["percentage", "power"] },
  { input: "10%^2", result: "0.01", calls: ["percentage", "power"] },
  { input: "(-8)^0.5", error: UNDEFINED_RESULT, calls: [] },
  { input: "0/0", error: DIVISION_BY_ZERO, calls: [] },
  { input: "10%3", error: INVALID_EXPRESSION, calls: [] },
  { input: "10%%", error: INVALID_EXPRESSION, calls: [] },
  // Only the backend finds this one, so it proves that an API error reaches the user.
  { input: "9^99999", error: RESULT_OUT_OF_RANGE, calls: ["power"] },
  // A typed operator replaces the previous one, so 2+*3 itself can only be pasted.
  { input: "2+*3", shown: "2×3", result: "6", calls: ["multiply"] },
];

for (const { input, keys = input, shown, calls, ...outcome } of CASES) {
  test(input, async ({ page, hasTouch }) => {
    const calculator = new CalculatorPage(page);
    await calculator.open();

    await (hasTouch ? calculator.tap(`${keys}=`) : calculator.type(`${keys}=`));

    await calculator.expectOutcome(outcome);
    if (shown !== undefined) {
      await calculator.expectExpression(shown);
    }
    expect(calculator.calls).toEqual(calls);
  });
}
