import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { EvaluationResult, OperationsClient, Parse } from "../expression/types";
import { Calculator } from "./Calculator";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const client: OperationsClient = () => Promise.reject(new Error("The stub evaluate calls nothing"));
const acceptAll: Parse = (text) => ({ ok: true, expression: { kind: "number", value: text } });

function setUp(result: EvaluationResult = { ok: true, value: "0" }, parse = acceptAll) {
  render(<Calculator parse={parse} evaluate={() => Promise.resolve(result)} client={client} />);
}

const expression = () => screen.getByRole("region", { name: "Expression" });
const displayedResult = () => screen.getByRole("status");
const click = (...names: string[]) =>
  act(async () => {
    for (const name of names) {
      fireEvent.click(screen.getByRole("button", { name }));
    }
  });

test("has a heading", () => {
  setUp();

  expect(screen.getByRole("heading", { name: "Calculator" })).toBeDefined();
});

describe("keys", () => {
  test("follow the layout, with a name each", () => {
    setUp();

    const buttons = screen.getAllByRole("button");

    expect(buttons.map((button) => button.textContent).join(" ")).toBe(
      "√ ^ ( ) ⌫ AC % ÷ 7 8 9 × 4 5 6 − 1 2 3 + ± 0 . =",
    );
    expect(buttons.map((button) => button.getAttribute("aria-label")).filter(Boolean)).toEqual([
      "Square root",
      "Power",
      "Open parenthesis",
      "Close parenthesis",
      "Delete",
      "All clear",
      "Percentage",
      "Divide",
      "Multiply",
      "Subtract",
      "Add",
      "Change sign",
      "Decimal point",
      "Equals",
    ]);
  });

  test("build the expression", async () => {
    setUp();

    await click("5", "Add", "3", "Change sign");

    expect(expression().textContent).toBe("5+(−3)");
  });
});

test("the expression is plain text, not an input", () => {
  setUp();

  expect(screen.queryByRole("textbox")).toBeNull();
});

test("shows the displayed result, not the exact one", async () => {
  setUp({ ok: true, value: "0.3333333333333333333333333333333333" });

  await click("1", "Divide", "3", "Equals");

  expect(expression().textContent).toBe("1÷3");
  expect(displayedResult().textContent).toBe("0.333333333333");
});

test("shows a readable error, which the next key removes", async () => {
  setUp({ ok: false, code: "DIVISION_BY_ZERO" });

  await click("1", "Divide", "0", "Equals");
  expect(screen.getByRole("alert").textContent).toBe("Cannot divide by zero");
  expect(displayedResult().textContent).toBe("");

  await click("5");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("marks the position of an error in the expression", () => {
  setUp(undefined, () => ({ ok: false, position: 2 }));

  fireEvent.paste(document.body, { clipboardData: { getData: () => "2+*3" } });

  expect(screen.getByRole("alert").textContent).toBe("Invalid expression");
  expect(screen.getByRole("mark").textContent).toBe("*");
  expect(expression().textContent).toBe("2+*3");
});

test("Enter calculates instead of pressing the focused key", async () => {
  setUp({ ok: true, value: "2" });
  await click("2");
  const seven = screen.getByRole("button", { name: "7" });
  seven.focus();

  // The browser presses a focused button on Enter unless the event is cancelled.
  let pressesButton = true;
  await act(async () => {
    pressesButton = fireEvent.keyDown(seven, { key: "Enter" });
  });

  expect(pressesButton).toBe(false);
  expect(displayedResult().textContent).toBe("2");
});

test("leaves Space to the focused key", () => {
  setUp();

  expect(fireEvent.keyDown(screen.getByRole("button", { name: "7" }), { key: " " })).toBe(true);
});

test("keeps a long expression scrolled to its right end", async () => {
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(500);
  setUp();

  await click("7");

  expect(expression().scrollLeft).toBe(500);
});
