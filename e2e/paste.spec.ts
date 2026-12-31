import { expect, test } from "@playwright/test";
import { CalculatorPage } from "./calculatorPage";
import { INVALID_EXPRESSION, UNDEFINED_RESULT } from "./errorTexts";

for (const text of ["2+*3", "2(3)", "(2)3", "10%3", "10%%"]) {
  test(`${text} is rejected at once and left as pasted`, async ({ page }) => {
    const calculator = new CalculatorPage(page);
    await calculator.open();

    await calculator.paste(text);

    await calculator.expectOutcome({ error: INVALID_EXPRESSION });
    await calculator.expectExpression(text);
    expect(calculator.calls).toEqual([]);
  });
}

test("a valid expression is trimmed and calculated", async ({ page }) => {
  const calculator = new CalculatorPage(page);
  await calculator.open();

  await calculator.paste("  2+3*4\n");
  await calculator.expectExpression("2+3*4");
  await calculator.type("=");

  await calculator.expectOutcome({ result: "14" });
  expect(calculator.calls).toEqual(["multiply", "add"]);
});

test("0^-1 can be pasted as written", async ({ page }) => {
  const calculator = new CalculatorPage(page);
  await calculator.open();

  await calculator.paste("0^-1");
  await calculator.type("=");

  await calculator.expectOutcome({ error: UNDEFINED_RESULT });
  expect(calculator.calls).toEqual([]);
});
