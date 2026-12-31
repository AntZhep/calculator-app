import { expect, test } from "vitest";
import { parse } from "./expression.gen.js";

test("the generated parser keeps a number as a decimal string", () => {
  expect(parse("0.1")).toEqual({ kind: "number", value: "0.1" });
});

// Runs on the generated parser because parse() stops at 100 characters.
test("200 nested parentheses parse in under 100 ms", () => {
  const start = performance.now();
  const expression = parse(`${"(".repeat(200)}1${")".repeat(200)}`);

  expect(performance.now() - start).toBeLessThan(100);
  expect(expression).toEqual({ kind: "number", value: "1" });
});
