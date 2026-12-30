import { expect, test } from "vitest";
import { parse } from "./expression.gen.js";

test("the generated parser keeps a number as a decimal string", () => {
  expect(parse("0.1")).toEqual({ kind: "number", value: "0.1" });
});
