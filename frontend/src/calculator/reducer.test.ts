import { describe, expect, test } from "vitest";
import type { Expression, Operation, Parse } from "../expression/types";
import { type Key, shownExpression } from "./entry";
import { type Action, createReducer, INITIAL_STATE, type State } from "./reducer";

/** Accepts every text except the listed ones, which fail at the given position. */
const stubParse =
  (failures: Record<string, number> = {}): Parse =>
  (text) => {
    const position = failures[text];
    return position === undefined
      ? { ok: true, expression: { kind: "number", value: text } }
      : { ok: false, position };
  };

const number = (value: string): Expression => ({ kind: "number", value });
const call = (operation: Operation, ...operands: (Expression | string)[]): Expression => ({
  kind: "operation",
  operation,
  operands: operands.map((operand) => (typeof operand === "string" ? number(operand) : operand)),
});

/** Accepts one text and parses it as the given expression. */
const parseAs =
  (accepted: string, expression: Expression): Parse =>
  (text) =>
    text === accepted ? { ok: true, expression } : { ok: false, position: 0 };

const key = (name: Key): Action => ({ type: "key", key: name });
const paste = (text: string): Action => ({ type: "paste", text });
const result = (value: string): Action => ({ type: "settled", result: { ok: true, value } });
const failure = (code: string): Action => ({ type: "settled", result: { ok: false, code } });

/** Turns "1 2 + AC" into key actions. */
const keys = (sequence: string): Action[] =>
  sequence
    .split(" ")
    .filter(Boolean)
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- test tables hold key names
    .map((name) => key(name as Key));

const run = (actions: Action[], parse = stubParse(), from: State = INITIAL_STATE) =>
  actions.reduce(createReducer(parse), from);

const shown = (state: State) => {
  const { before, marked, after } = shownExpression(
    state.entry,
    state.status === "error" ? state.position : null,
  );
  return before + marked + after;
};

/** The text sent to the parser, which the stub puts into the expression. */
const parsed = (state: State) =>
  state.status === "calculating" && state.expression.kind === "number"
    ? state.expression.value
    : null;

describe("typed input", () => {
  test.each([
    ["digits and operators are added at the right end", "1 2 + 3 × 4 ÷ 5 − 6 ^ 7", "12+3×4÷5−6^7"],
    ["an operator replaces an operator", "2 + ×", "2×"],
    ["a minus replaces an operator", "2 ^ −", "2−"],
    ["a minus at the start is a sign", "− 2 ^ 2", "−2^2"],
    ["a minus after ( is a sign", "√ − 9 )", "√(−9)"],
    ["a sign is not doubled", "− −", "−"],
    ["a sign is not replaced by another operator at the start", "− +", "−"],
    ["a sign is not replaced by another operator after (", "2 × ( − ×", "2×(−"],
    ["( after a digit adds ×", "2 ( 3 )", "2×(3)"],
    ["( after . adds ×", "2 . (", "2.×("],
    ["( after ) adds ×", "( 2 ) (", "(2)×("],
    ["( after % adds ×", "2 % (", "2%×("],
    ["( after an operator adds nothing", "2 + (", "2+("],
    ["√ after a digit adds ×", "2 √", "2×√("],
    ["√ after . adds ×", "2 . √", "2.×√("],
    ["√ after ) adds ×", "( 2 ) √", "(2)×√("],
    ["√ after % adds ×", "2 % √", "2%×√("],
    ["a digit after ) adds ×", "( 2 ) 3", "(2)×3"],
    [". after ) adds ×", "( 2 ) . 5", "(2)×.5"],
    ["a digit after % adds nothing", "1 0 % 3", "10%3"],
    ["other operators at the start are ignored", "+ × ÷ ^ 2", "2"],
    ["other operators after ( are ignored", "( + × ÷ ^ 2", "(2"],
    ["% at the start is ignored", "%", ""],
    ["% after an operator is ignored", "2 + %", "2+"],
    ["% after ( is ignored", "( %", "("],
    ["% after % is kept, and is an error on =", "1 0 % %", "10%%"],
    [") without an open parenthesis is ignored", "2 )", "2"],
    [") after ( is ignored", "( )", "("],
    [") after an operator is ignored", "( 2 + )", "(2+"],
    [") beyond the open parentheses is ignored", "( 2 ) )", "(2)"],
    ["a second . in a number is ignored", "1 . 2 . 3", "1.23"],
    ["a . in the next number is kept", "1 . 2 + . 3", "1.2+.3"],
    ["sqrt becomes √", "s q r t ( 9", "√(9"],
    ["sqrt after a digit adds ×", "2 s q r t (", "2×√("],
    ["letters are shown while sqrt is typed", "2 + s q", "2+sq"],
    ["letters out of order are ignored", "q r t s r q", "sq"],
    ["another key drops unfinished letters", "2 + s q 3", "2+3"],
    ["√ accepts only (", "s q r t 9 + √ . % ) (", "√("],
    ["AC clears", "2 + 3 AC", ""],
  ])("%s", (_rule, sequence, expected) => {
    expect(shown(run(keys(sequence)))).toBe(expected);
  });
});

describe("⌫", () => {
  test.each([
    ["does nothing when empty", "⌫", ""],
    ["removes one character", "1 2 + ⌫ ⌫", "1"],
    ["removes √( as a unit", "2 + √ ⌫", "2+"],
    ["removes √ before its parenthesis is typed", "2 + s q r t ⌫", "2+"],
    ["removes one typed letter", "s q ⌫", "s"],
    ["keeps a typed sign", "− 3 ⌫", "−"],
    ["removes a sign set by ± with the last digit", "2 ^ 1 ± ⌫", "2^"],
    ["keeps a sign set by ± while digits remain", "2 ^ 1 2 ± ⌫", "2^−1"],
    ["removes a sign set by ± with its group", "2 × ( 3 ) ± ⌫ ⌫ ⌫", "2×"],
    ["follows a sign set by ± when another one is added before it", "2 × ( 3 ± ) ± ⌫ ⌫", "2×−("],
    ["follows a sign set by ± when the one before it is removed", "2 × ( 3 ± ) ± ± ⌫ ⌫", "2×("],
  ])("%s", (_rule, sequence, expected) => {
    expect(shown(run(keys(sequence)))).toBe(expected);
  });

  test("removes a pasted sqrt( as a unit", () => {
    expect(shown(run([paste("2+sqrt("), key("⌫")]))).toBe("2+");
  });

  test("also removes the spaces it uncovers in pasted text", () => {
    expect(shown(run([paste("2 + 3"), ...keys("⌫ ⌫ ×")]))).toBe("2×");
  });
});

describe("±", () => {
  test.each([
    ["3", "−3", "3"],
    ["− 3", "3", "−3"],
    ["2 ^ 1", "2^−1", "2^1"],
    ["2 × ( 2 + 3 )", "2×−(2+3)", "2×(2+3)"],
    ["2 × √ 9 )", "2×−√(9)", "2×√(9)"],
    ["5 − 3", "5+3", "5+(−3)"],
    ["5 + 3", "5+(−3)", "5+3"],
    ["5 0 + 1 0 %", "50+(−10%)", "50+10%"],
    ["5 + ( 2 + 3 )", "5+(−(2+3))", "5+(2+3)"],
    ["5 + √ 9 )", "5+(−√(9))", "5+√(9)"],
    ["2 × ( 3", "2×(−3", "2×(3"],
    ["1 . 5", "−1.5", "1.5"],
  ])("changes the sign in %s", (sequence, once, twice) => {
    expect(shown(run(keys(`${sequence} ±`)))).toBe(once);
    expect(shown(run(keys(`${sequence} ± ±`)))).toBe(twice);
  });

  test.each([
    ["", ""],
    ["2 ^", "2^"],
    ["2 × (", "2×("],
    ["1 0 % 3", "10%3"],
  ])("does nothing after '%s'", (sequence, expected) => {
    expect(shown(run(keys(`${sequence} ±`)))).toBe(expected);
  });

  test("shows parentheses that are not stored, so the next digit extends the number", () => {
    const state = run(keys("5 + 3 ± 4"));

    expect(state.entry.text).toBe("5+−34");
    expect(shown(state)).toBe("5+(−34)");
  });

  test("stores parentheses typed by the user, so a digit after them adds ×", () => {
    expect(run(keys("5 + ( − 3 ) 4")).entry.text).toBe("5+(−3)×4");
  });

  test("closes the shown parentheses before the next operator", () => {
    expect(shown(run(keys("5 + 3 ± × 2")))).toBe("5+(−3)×2");
  });

  test("changes the sign in pasted text with spaces", () => {
    expect(shown(run([paste("5 - 3"), key("±")]))).toBe("5 + 3");
    expect(shown(run([paste("5 - 3e-2"), key("±")]))).toBe("5 + 3e-2");
  });
});

describe("pasted text", () => {
  test("is trimmed and added at the right end", () => {
    const state = run([...keys("1 +"), paste(" \n2*3\r\n")]);

    expect(state.status).toBe("editing");
    expect(shown(state)).toBe("1+2*3");
  });

  test("is not corrected", () => {
    expect(shown(run([...keys("( 2 )"), paste("3")], stubParse({ "(2)3": 3 })))).toBe("(2)3");
    expect(shown(run([paste("5+-3")]))).toBe("5+-3");
  });

  test("shows an error inside the text at once", () => {
    expect(run([paste("2+*3")], stubParse({ "2+*3": 2 }))).toMatchObject({
      status: "error",
      code: "INVALID_EXPRESSION",
      position: 2,
    });
  });

  test("waits for more input when unfinished", () => {
    const state = run([paste("2+")], stubParse({ "2+": 2 }));

    expect(state.status).toBe("editing");
    expect(shown(state)).toBe("2+");
  });

  test("replaces a shown result", () => {
    expect(shown(run([...keys("2 ="), result("2"), paste("7+1")]))).toBe("7+1");
  });

  test("is ignored when it is only spaces", () => {
    const before = run([...keys("2 ="), result("2")]);

    expect(run([paste(" \n")], stubParse(), before)).toBe(before);
  });
});

describe("=", () => {
  test("parses the expression and starts calculating", () => {
    expect(parsed(run(keys("2 + 3 =")))).toBe("2+3");
  });

  test("adds missing parentheses and shows them", () => {
    const state = run(keys("( √ 9 ="));

    expect(parsed(state)).toBe("(√(9))");
    expect(shown(state)).toBe("(√(9))");
  });

  test.each([
    ["", {}],
    ["2 +", { "2+": 2 }],
    ["2 × ( 3 +", { "2×(3+)": 5 }],
    ["(", { "()": 1 }],
    ["2 + s q", {}],
  ])("does nothing on the unfinished expression '%s'", (sequence, failures) => {
    const before = run(keys(sequence));

    expect(run([key("=")], stubParse(failures), before)).toBe(before);
  });

  test("shows a real error with its position", () => {
    expect(run(keys("1 0 % 3 ="), stubParse({ "10%3": 3 }))).toMatchObject({
      status: "error",
      code: "INVALID_EXPRESSION",
      position: 3,
    });
  });
});

const third = "0.3333333333333333333333333333333333";
/** The state after a calculation gave `value` and the keys that follow it. */
const after = (value: string, sequence: string) =>
  run(keys(sequence), stubParse(), run([...keys("1 ÷ 3 ="), result(value)]));

describe("in the result state", () => {
  test("keeps the exact result", () => {
    expect(after(third, "")).toMatchObject({ status: "result", exact: third });
  });

  test.each([
    ["7", "7"],
    [".", "."],
    ["(", "("],
    ["√", "√("],
    ["s q r t", "√"],
  ])("%s starts a new expression", (sequence, expected) => {
    const state = after("4", sequence);

    expect(state.status).toBe("editing");
    expect(shown(state)).toBe(expected);
  });

  test.each<[string, string, string, string, (first: Expression) => Expression]>([
    ["× 3", "0.333333333333×3", "0.333333333333", third, (first) => call("multiply", first, "3")],
    ["%", "0.333333333333%", "0.333333333333", third, (first) => call("percentage", "1", first)],
    ["±", "−0.333333333333", "-0.333333333333", `-${third}`, (first) => first],
    ["± ±", "0.333333333333", "0.333333333333", third, (first) => first],
    [
      "+ 1 0 %",
      "0.333333333333+10%",
      "0.333333333333",
      third,
      (base) => ({ kind: "percentAdjustment", operation: "add", base, rate: number("10") }),
    ],
    ["× ⌫", "0.333333333333", "0.333333333333", third, (first) => first],
  ])("%s continues from the exact result", (sequence, text, displayed, exact, tree) => {
    const state = run(
      keys(`${sequence} =`),
      parseAs(text, tree(number(displayed))),
      after(third, ""),
    );

    expect(shown(state)).toBe(text);
    expect(state).toMatchObject({ status: "calculating", expression: tree(number(exact)) });
  });

  test("continues from a negative result", () => {
    const parse = parseAs("−0.333333333333^2", call("power", number("-0.333333333333"), "2"));

    expect(run(keys("^ 2 ="), parse, after(`-${third}`, ""))).toMatchObject({
      expression: call("power", number(`-${third}`), "2"),
    });
  });

  test("changes the sign of a negative exact result", () => {
    const parse = parseAs("0.333333333333", number("0.333333333333"));

    expect(run(keys("± ="), parse, after(`-${third}`, ""))).toMatchObject({
      expression: number(third),
    });
  });

  test.each([
    ["removing a digit", "× ⌫ ⌫", "0.33333333333"],
    ["adding a digit", "× ⌫ 4", "0.3333333333334"],
    ["adding a removed digit back", "× ⌫ ⌫ 3", "0.333333333333"],
  ])("%s drops the exact value", (_change, sequence, expected) => {
    expect(parsed(after(third, `${sequence} =`))).toBe(expected);
  });

  test("⌫ brings the expression back", () => {
    const state = after(third, "⌫");

    expect(state.status).toBe("editing");
    expect(shown(state)).toBe("1÷3");
  });

  test.each(["=", ")", "q"])("%s changes nothing", (sequence) => {
    expect(after("4", sequence)).toMatchObject({ status: "result", exact: "4" });
  });

  test("AC clears", () => {
    expect(after("4", "AC")).toEqual(INITIAL_STATE);
  });
});

describe("an incomplete exponent left by ⌫", () => {
  test("accepts only digits", () => {
    const state = run(keys("× ⌫ ⌫ ⌫ + ( . % √ 5"), stubParse(), {
      status: "result",
      entry: INITIAL_STATE.entry,
      exact: "1E-20",
    });

    expect(shown(state)).toBe("1E-5");
  });
});

describe("in the error state", () => {
  const failed = run([...keys("1 0 ÷ 0 ="), failure("DIVISION_BY_ZERO")]);

  test("holds the code and the expression", () => {
    expect(failed).toMatchObject({ status: "error", code: "DIVISION_BY_ZERO", position: null });
    expect(shown(failed)).toBe("10÷0");
  });

  test.each([
    ["5", "10÷05"],
    ["⌫", "10÷"],
    ["+", "10÷0+"],
    [")", "10÷0"],
  ])("%s removes the error and continues the expression", (sequence, expected) => {
    const state = run(keys(sequence), stubParse(), failed);

    expect(state.status).toBe("editing");
    expect(shown(state)).toBe(expected);
  });

  test("= tries again", () => {
    expect(parsed(run(keys("="), stubParse(), failed))).toBe("10÷0");
  });
});

describe("in the calculating state", () => {
  test.each([
    ["4", "2+34"],
    [")", "2+3"],
    ["⌫", "2+"],
    ["=", "2+3"],
  ])("%s goes back to editing", (sequence, expected) => {
    const state = run(keys(`2 + 3 = ${sequence}`));

    expect(state.status).toBe("editing");
    expect(shown(state)).toBe(expected);
  });

  test("a result that arrives after cancelling is ignored", () => {
    expect(run([...keys("2 + 3 = 4"), result("5")]).status).toBe("editing");
  });
});

const full = (length: number) => run([paste("1".repeat(length))]);

describe("the limit of 100 characters", () => {
  test("ignores further keys", () => {
    expect(shown(run(keys("1"), stubParse(), full(99)))).toHaveLength(100);
    expect(shown(run(keys("1"), stubParse(), full(100)))).toHaveLength(100);
    expect(shown(run(keys("("), stubParse(), full(99)))).toHaveLength(99);
    expect(shown(run(keys("±"), stubParse(), full(100)))).toHaveLength(100);
  });

  test("= shows an error when the missing parentheses do not fit", () => {
    const from = run([key("("), paste("1".repeat(99))]);

    expect(run([key("=")], stubParse(), from)).toMatchObject({
      status: "error",
      code: "INVALID_EXPRESSION",
    });
  });

  test("refuses a longer paste", () => {
    const state = run([paste("11")], stubParse(), full(99));

    expect(state).toMatchObject({ status: "error", code: "INVALID_EXPRESSION" });
    expect(shown(state)).toHaveLength(99);
  });
});

describe("the marked error position", () => {
  test("splits the shown expression", () => {
    const { entry } = run([paste("2+*3")]);

    expect(shownExpression(entry, 2)).toEqual({ before: "2+", marked: "*", after: "3" });
  });

  test("skips parentheses that exist only on screen", () => {
    const { entry } = run([...keys("5 + 3 ±"), paste("%3")]);

    expect(shownExpression(entry, 5)).toEqual({ before: "5+(−3%)", marked: "3", after: "" });
  });
});
