import { expect, test } from "vitest";
import { adjust, call, number } from "./builders.testing";
import { parse } from "./parse";
import type { Expression, ParseResult } from "./types";

const percent = (rate: Expression | string) => call("percentage", "1", rate);

test.each<[string, Expression]>([
  // Every valid input in section 1 of PLAN.md.
  ["2+3*4", call("add", "2", call("multiply", "3", "4"))],
  ["0.1+0.2", call("add", "0.1", "0.2")],
  ["2^3^2", call("power", "2", call("power", "3", "2"))],
  ["50+10%", adjust("add", "50", "10")],
  ["200*10%", call("multiply", "200", percent("10"))],
  ["10/0", call("divide", "10", "0")],
  ["sqrt(-9)", call("sqrt", "-9")],
  ["50+10%*2", call("add", "50", call("multiply", percent("10"), "2"))],
  ["-2^2", call("power", "-2", "2")],
  ["-(2^2)", call("subtract", "0", call("power", "2", "2"))],
  ["3-2^2", call("subtract", "3", call("power", "2", "2"))],
  ["0^0", call("power", "0", "0")],
  ["0^-1", call("power", "0", "-1")],
  ["50+(10%)", adjust("add", "50", "10")],
  ["2^10%", percent(call("power", "2", "10"))],
  ["2×(3)", call("multiply", "2", "3")],
  ["(2)×3", call("multiply", "2", "3")],
  ["50+10%+10%", adjust("add", adjust("add", "50", "10"), "10")],
  ["50+2^3%", adjust("add", "50", call("power", "2", "3"))],
  ["2^(10%)", call("power", "2", percent("10"))],
  ["10%^2", call("power", percent("10"), "2")],
  ["(-8)^0.5", call("power", "-8", "0.5")],
  ["0/0", call("divide", "0", "0")],

  // Operators group left to right, except the power.
  ["1-2-3", call("subtract", call("subtract", "1", "2"), "3")],
  ["8/4/2", call("divide", call("divide", "8", "4"), "2")],
  ["(1+2)*3", call("multiply", call("add", "1", "2"), "3")],

  // Symbols shown on screen.
  ["6÷2×3−1", call("subtract", call("multiply", call("divide", "6", "2"), "3"), "1")],
  ["√(9)", call("sqrt", "9")],

  // Signs.
  ["5+−3", call("add", "5", "-3")],
  ["--3", number("3")],
  ["-√(9)", call("subtract", "0", call("sqrt", "9"))],
  ["50-10%", adjust("subtract", "50", "10")],
  ["50+-10%", adjust("add", "50", "-10")],
  ["50+-(10%)", adjust("add", "50", "-10")],
  ["10%", percent("10")],

  // Numbers stay as they were written.
  ["5.", number("5.")],
  [".5", number(".5")],
  ["1.50", number("1.50")],
  ["1E+34", number("1E+34")],
  ["123456789012345678901234567890.1", number("123456789012345678901234567890.1")],

  [" 1 +\t2 ", call("add", "1", "2")],
])("parses %s", (text, expression) => {
  expect(parse(text)).toEqual<ParseResult>({ ok: true, expression });
});

test.each([
  ["2+*3", 2],
  ["2(3)", 1],
  ["(2)3", 3],
  ["10%3", 3],
  ["10%%", 3],
  ["1.2.3", 3],
  ["1 2", 2],
  ["()", 1],
  ["1)", 1],
  ["foo+1", 0],
  ["2\n+3", 1],
])("rejects %j at position %i", (text, position) => {
  expect(parse(text)).toEqual<ParseResult>({ ok: false, position });
});

test.each([
  "",
  " ",
  "2+",
  "2+ ",
  "2^",
  "2×(3+",
  "(1+2",
  "√(9",
  "√",
  "-",
  ".",
  "2+.",
  "1e",
  "1e-",
  "sq",
])("reports %j as unfinished, with the position at its end", (text) => {
  expect(parse(text)).toEqual<ParseResult>({ ok: false, position: text.length });
});

test("accepts 100 characters and rejects the 101st", () => {
  const longest = "1".repeat(100);

  expect(parse(longest)).toEqual<ParseResult>({ ok: true, expression: number(longest) });
  expect(parse(`${longest}1`)).toEqual<ParseResult>({ ok: false, position: 100 });
});
