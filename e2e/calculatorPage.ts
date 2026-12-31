import { expect, type Page } from "@playwright/test";

const KEY_NAMES = new Map([
  ["√", "Square root"],
  ["^", "Power"],
  ["(", "Open parenthesis"],
  [")", "Close parenthesis"],
  ["%", "Percentage"],
  ["/", "Divide"],
  ["*", "Multiply"],
  ["-", "Subtract"],
  ["+", "Add"],
  ["±", "Change sign"],
  [".", "Decimal point"],
  ["=", "Equals"],
]);

export type Outcome = { result: string } | { error: string };

export class CalculatorPage {
  /** The operations sent to the API, in order. */
  readonly calls: string[] = [];

  constructor(private readonly page: Page) {
    page.on("request", (request) => {
      const operation = /\/api\/v1\/operations\/(.+)$/.exec(request.url())?.[1];
      if (operation) {
        this.calls.push(operation);
      }
    });
  }

  async open() {
    await this.page.goto("/");
    await expect(this.page.getByRole("heading", { name: "Calculator" })).toBeAttached();
  }

  /** Types on the keyboard. `±` has no shortcut, so it is clicked. */
  async type(keys: string) {
    for (const part of keys.split(/(±)/)) {
      if (part === "±") {
        await this.key(part).click();
      } else {
        await this.page.keyboard.type(part);
      }
    }
  }

  /** Taps the calculator keys. The root key opens its own parenthesis. */
  async tap(keys: string) {
    for (const symbol of keys.replaceAll("sqrt(", "√")) {
      await this.key(symbol).tap();
    }
  }

  /** Puts the text on the clipboard and pastes it with the keyboard shortcut. */
  async paste(text: string) {
    await this.page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await this.page.evaluate((copied) => navigator.clipboard.writeText(copied), text);
    await this.page.keyboard.press("ControlOrMeta+V");
  }

  async expectExpression(text: string) {
    await expect(this.page.getByRole("region", { name: "Expression" })).toHaveText(text);
  }

  async expectOutcome(outcome: Outcome) {
    if ("result" in outcome) {
      await expect(this.page.getByRole("status")).toHaveText(outcome.result);
    } else {
      await expect(this.page.getByRole("alert")).toHaveText(outcome.error);
    }
  }

  private key(symbol: string) {
    return this.page.getByRole("button", { name: KEY_NAMES.get(symbol) ?? symbol, exact: true });
  }
}
