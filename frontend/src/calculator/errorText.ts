const TEXTS = new Map([
  ["DIVISION_BY_ZERO", "Cannot divide by zero"],
  ["NEGATIVE_SQRT", "Cannot take the square root of a negative number"],
  ["UNDEFINED_RESULT", "Result is undefined"],
  ["RESULT_OUT_OF_RANGE", "Result is too large or too small"],
  ["INVALID_EXPRESSION", "Invalid expression"],
  ["INVALID_OPERAND", "Number is too long or out of range"],
  ["NETWORK_ERROR", "Cannot reach the server"],
]);

export function errorText(code: string): string {
  return TEXTS.get(code) ?? "Something went wrong";
}
