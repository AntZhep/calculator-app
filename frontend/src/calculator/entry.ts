import type { Expression } from "../expression/types";
import { formatResult } from "./formatResult";

type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
type Operator = "+" | "−" | "×" | "÷" | "^";
type Letter = "s" | "q" | "r" | "t";
export type Key = Digit | Operator | Letter | "." | "%" | "(" | ")" | "√" | "±" | "⌫" | "AC" | "=";

/** What the user has entered. It only ever changes at the right end, except for signs set by `±`. */
export interface Entry {
  /** The stored expression. Never ends with a space. */
  readonly text: string;
  /** The start of a typed `sqrt`, shown after the text until it becomes `√`. */
  readonly letters: string;
  /** Indexes in `text` of the signs set by `±`, as opposed to typed or pasted ones. */
  readonly signs: readonly number[];
  /** The result this entry continues from. It is the first number in `text`. Both are unsigned. */
  readonly carried: { readonly shown: string; readonly exact: string } | null;
}

export const EMPTY_ENTRY: Entry = { text: "", letters: "", signs: [], carried: null };

export const MAX_LENGTH = 100;

const TRAILING_OPERATORS = /[+\-−*×/÷^\s]+$/;
const TRAILING_ROOT = /(?:√|sqrt)$/;
const TRAILING_EXPONENT = /[\d.][eE][+-]?$/;
const TRAILING_NUMBER = /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const OPERAND_END = /[\d.)%]$/;

/** The entry that continues from an exact result. */
export function continueFrom(exact: string): Entry {
  const text = formatResult(exact);
  return {
    ...EMPTY_ENTRY,
    text,
    carried: { shown: text.replace(/^−/, ""), exact: exact.replace(/^-/, "") },
  };
}

/** Applies a typed or tapped key. A key that does not fit at the right end changes nothing. */
export function press(entry: Entry, key: Exclude<Key, "=">): Entry {
  switch (key) {
    case "AC":
      return EMPTY_ENTRY;
    case "⌫":
      return removeLast(entry);
    case "±":
      return withinLimit(entry, toggleSign(entry));
    case "s":
    case "q":
    case "r":
    case "t":
      return withinLimit(entry, typeLetter(entry, key));
    default:
      return withinLimit(entry, withText(entry, textAfter(entry.text, key)));
  }
}

export const append = (entry: Entry, pasted: string): Entry => withText(entry, entry.text + pasted);

/** The entry with every open parenthesis closed. */
export const closeParentheses = (entry: Entry): Entry =>
  withText(entry, entry.text + ")".repeat(Math.max(0, openParentheses(entry.text))));

/** Puts the exact result back in place of the displayed one, which the text was parsed with. */
export function withExactResult(expression: Expression, { carried }: Entry): Expression {
  return carried ? replaceFirstNumber(expression, carried.exact) : expression;
}

function replaceFirstNumber(node: Expression, exact: string): Expression {
  if (node.kind === "number") {
    return { kind: "number", value: node.value.startsWith("-") ? `-${exact}` : exact };
  }
  if (node.kind === "percentAdjustment") {
    return { ...node, base: replaceFirstNumber(node.base, exact) };
  }
  // The base of a percentage is not in the text: the parser adds it.
  const first = node.operation === "percentage" ? 1 : 0;
  return {
    ...node,
    operands: node.operands.map((operand, index) =>
      index === first ? replaceFirstNumber(operand, exact) : operand,
    ),
  };
}

/**
 * The expression as shown, split around the character at `position`. A sign set by `±` after `+`
 * or `−` is shown in parentheses that are not stored.
 */
export function shownExpression({ text, letters, signs }: Entry, position: number | null) {
  const pieces = Array.from({ length: text.length }, (_, index) => text.charAt(index));
  for (const sign of signs) {
    const end = /[+\-−]\s*$/.test(text.slice(0, sign)) ? operandEnd(text, sign + 1) : null;
    if (end !== null) {
      pieces[sign] = `(${pieces[sign]}`;
      pieces[end - 1] += ")";
    }
  }
  const at = position ?? pieces.length;
  return {
    before: pieces.slice(0, at).join(""),
    marked: pieces.slice(at, at + 1).join(""),
    after: pieces.slice(at + 1).join("") + letters,
  };
}

function withinLimit(before: Entry, after: Entry): Entry {
  return after.text.length + after.letters.length > MAX_LENGTH ? before : after;
}

/** Changes the right end of the text, and drops what no longer belongs to it. */
function withText(entry: Entry, text: string): Entry {
  return {
    text,
    letters: "",
    signs: entry.signs.filter((index) => index < text.length),
    carried: entry.carried && startsWithNumber(text, entry.carried.shown) ? entry.carried : null,
  };
}

function startsWithNumber(text: string, number: string): boolean {
  const unsigned = text.replace(/^−/, "");
  return unsigned.startsWith(number) && !/^[\d.eE]/.test(unsigned.slice(number.length));
}

function textAfter(text: string, key: Exclude<Key, "=" | "AC" | "⌫" | "±" | Letter>): string {
  if (TRAILING_ROOT.test(text)) {
    return key === "(" ? `${text}(` : text;
  }
  if (TRAILING_EXPONENT.test(text)) {
    return /\d/.test(key) ? text + key : text;
  }
  switch (key) {
    case "+":
    case "−":
    case "×":
    case "÷":
    case "^": {
      const operand = text.replace(TRAILING_OPERATORS, "");
      const signOnly = operand === "" || operand.endsWith("(");
      return signOnly && key !== "−" ? text : operand + key;
    }
    case "(":
      return `${beforeGroup(text)}(`;
    case "√":
      return `${beforeGroup(text)}√(`;
    case ")":
      return OPERAND_END.test(text) && openParentheses(text) > 0 ? `${text})` : text;
    case "%":
      return OPERAND_END.test(text) ? `${text}%` : text;
    case ".":
      return /(?:\.\d*|[eE][+-]?\d+)$/.test(text) ? text : `${beforeNumber(text)}.`;
    default:
      return beforeNumber(text) + key;
  }
}

const beforeGroup = (text: string) => (OPERAND_END.test(text) ? `${text}×` : text);
const beforeNumber = (text: string) => (text.endsWith(")") ? `${text}×` : text);

const openParentheses = (text: string) => text.split("(").length - text.split(")").length;

function typeLetter(entry: Entry, letter: Letter): Entry {
  const letters = entry.letters + letter;
  if (!"sqrt".startsWith(letters) || TRAILING_ROOT.test(entry.text)) {
    return entry;
  }
  return letters === "sqrt"
    ? withText(entry, `${beforeGroup(entry.text)}√`)
    : { ...entry, letters };
}

function removeLast(entry: Entry): Entry {
  if (entry.letters !== "") {
    return { ...entry, letters: entry.letters.slice(0, -1) };
  }
  const root = /(?:√|sqrt)\s*\(?$/.exec(entry.text);
  const text = entry.text.slice(0, root ? root.index : -1).trimEnd();
  const last = text.length - 1;
  return withText(entry, entry.signs.includes(last) ? text.slice(0, last).trimEnd() : text);
}

function toggleSign(entry: Entry): Entry {
  const { text, signs } = entry;
  const start = lastOperandStart(text);
  if (start === null) {
    return entry;
  }
  const before = text.slice(0, start).trimEnd();
  const last = before.length - 1;
  if (/[-−]$/.test(before)) {
    const isSign = /(?:^|[(+\-−*×/÷^])\s*$/.test(before.slice(0, last));
    return isSign
      ? {
          ...entry,
          letters: "",
          text: text.slice(0, last) + text.slice(last + 1),
          signs: signs
            .filter((sign) => sign !== last)
            .map((sign) => (sign > last ? sign - 1 : sign)),
        }
      : { ...entry, letters: "", text: `${text.slice(0, last)}+${text.slice(last + 1)}` };
  }
  // Anywhere else a minus would subtract instead of changing the sign.
  if (!/(?:^|[(+*×/÷^])$/.test(before)) {
    return entry;
  }
  return {
    ...entry,
    letters: "",
    text: `${text.slice(0, start)}−${text.slice(start)}`,
    signs: [...signs.map((sign) => (sign >= start ? sign + 1 : sign)), start],
  };
}

/** Where the last number, group or root starts. A percentage after it belongs to it. */
function lastOperandStart(text: string): number | null {
  const operand = text.replace(/[\s%]+$/, "");
  if (!operand.endsWith(")")) {
    return TRAILING_NUMBER.exec(operand)?.index ?? null;
  }
  let depth = 0;
  for (let index = operand.length - 1; index >= 0; index -= 1) {
    depth += parenthesisDepth(operand.charAt(index));
    if (depth === 0) {
      return /(?:√|sqrt)\s*$/.exec(operand.slice(0, index))?.index ?? index;
    }
  }
  return null;
}

/** Where the operand at `start` ends, with its percentage, or null while its group is open. */
function operandEnd(text: string, start: number): number | null {
  const withPercentage = (end: number) => end + (/^\s*%/.exec(text.slice(end))?.[0].length ?? 0);
  const number = /^\s*(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(text.slice(start));
  if (number) {
    return withPercentage(start + number[0].length);
  }
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    depth += parenthesisDepth(text.charAt(index));
    if (depth === 0 && text.charAt(index) === ")") {
      return withPercentage(index + 1);
    }
  }
  return null;
}

const parenthesisDepth = (character: string) =>
  character === ")" ? 1 : character === "(" ? -1 : 0;
