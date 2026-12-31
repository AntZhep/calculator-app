import { expect, test } from "@playwright/test";

/** The frontend would reject all of these itself, so they are sent straight to the backend. */
const REJECTED: { operation: string; operands: unknown[]; status: number; code: string }[] = [
  { operation: "divide", operands: ["10", "0"], status: 422, code: "DIVISION_BY_ZERO" },
  { operation: "sqrt", operands: ["-9"], status: 422, code: "NEGATIVE_SQRT" },
  { operation: "power", operands: ["0", "0"], status: 422, code: "UNDEFINED_RESULT" },
  { operation: "add", operands: ["abc", "1"], status: 400, code: "INVALID_OPERAND" },
  { operation: "add", operands: ["", "1"], status: 400, code: "INVALID_OPERAND" },
  { operation: "add", operands: ["NaN", "1"], status: 400, code: "INVALID_OPERAND" },
  { operation: "add", operands: ["Infinity", "1"], status: 400, code: "INVALID_OPERAND" },
  { operation: "add", operands: ["1e301", "1"], status: 400, code: "INVALID_OPERAND" },
  { operation: "add", operands: ["1".repeat(65), "1"], status: 400, code: "INVALID_OPERAND" },
  { operation: "add", operands: ["1"], status: 400, code: "INVALID_OPERAND" },
  { operation: "add", operands: [1, 2], status: 400, code: "INVALID_REQUEST" },
];

for (const { operation, operands, status, code } of REJECTED) {
  test(`${operation} ${JSON.stringify(operands)} is ${code}`, async ({ request }) => {
    const response = await request.post(`/api/v1/operations/${operation}`, { data: { operands } });

    expect(response.status()).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
  });
}
