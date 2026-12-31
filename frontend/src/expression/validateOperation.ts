import type { Operation } from "./types";

const MAX_LENGTH = 64;
const MAX_EXPONENT = 300;
const OPERAND = /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

const OPERAND_COUNT: Record<Operation, number> = {
  add: 2,
  subtract: 2,
  multiply: 2,
  divide: 2,
  power: 2,
  sqrt: 1,
  percentage: 2,
};

/** Returns the error code the API would answer with, or null when the operation can be sent. */
export function validateOperation(operation: Operation, operands: string[]): string | null {
  if (operands.length !== OPERAND_COUNT[operation] || !operands.every(isOperand)) {
    return "INVALID_OPERAND";
  }
  const [first = "", second = ""] = operands;
  if (operation === "divide" && isZero(second)) {
    return "DIVISION_BY_ZERO";
  }
  if (operation === "sqrt" && isNegative(first)) {
    return "NEGATIVE_SQRT";
  }
  if (operation === "power" && isUndefinedPower(first, second)) {
    return "UNDEFINED_RESULT";
  }
  return null;
}

export function isOperand(text: string): boolean {
  return (
    text.length <= MAX_LENGTH &&
    OPERAND.test(text) &&
    Math.abs(scientificExponent(text)) <= MAX_EXPONENT
  );
}

/** The exponent with one digit before the point: 300 for both 1.5e300 and 15e299. */
function scientificExponent(operand: string): number {
  const { mantissa, exponent } = split(operand);
  const [, fraction = ""] = mantissa.split(".");
  const digits = mantissa.replace(".", "").replace(/^0+(?=\d)/, "");
  return exponent - fraction.length + digits.length - 1;
}

function isUndefinedPower(base: string, exponent: string): boolean {
  if (isZero(base)) {
    return isZero(exponent) || isNegative(exponent);
  }
  return isNegative(base) && !isWhole(exponent);
}

function isZero(operand: string): boolean {
  return !/[1-9]/.test(split(operand).mantissa);
}

function isNegative(operand: string): boolean {
  return operand.startsWith("-") && !isZero(operand);
}

/** Whether every digit after the decimal point is zero once the exponent has moved the point. */
function isWhole(operand: string): boolean {
  const { mantissa, exponent } = split(operand);
  const [whole = "", fraction = ""] = mantissa.split(".");
  const digits = whole + fraction;
  const pointPosition = Math.max(0, whole.length + exponent);
  return !/[1-9]/.test(digits.slice(pointPosition));
}

/** Only the exponent becomes a `number`: it places the point and never enters a computed value. */
function split(operand: string): { mantissa: string; exponent: number } {
  const [mantissa = "", exponent = "0"] = operand.replace(/^-/, "").toLowerCase().split("e");
  return { mantissa, exponent: Number(exponent) };
}
