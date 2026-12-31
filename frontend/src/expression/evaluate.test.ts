import { expect, test } from "vitest";
import { adjust, call, number } from "./builders.testing";
import { evaluate } from "./evaluate";
import { parse } from "./parse";
import type { EvaluationResult, Expression, OperationsClient } from "./types";

/** Answers each call with the next result and records what was sent. */
function stubClient(...results: (string | EvaluationResult)[]) {
  const calls: string[] = [];
  const client: OperationsClient = async (operation, operands) => {
    calls.push(`${operation} ${operands.join(" ")}`);
    const result = results.shift();
    if (result === undefined) {
      throw new Error(`Unexpected call: ${operation}`);
    }
    return typeof result === "string" ? { ok: true, value: result } : result;
  };
  return { calls, client };
}

const { signal } = new AbortController();

function parsed(text: string): Expression {
  const result = parse(text);
  if (!result.ok) {
    throw new Error(`${text} does not parse`);
  }
  return result.expression;
}

test.each([
  { text: "2+3*4", calls: ["multiply 3 4", "add 2 12"], results: ["12", "14"] },
  { text: "0.1+0.2", calls: ["add 0.1 0.2"], results: ["0.3"] },
  { text: "2^3^2", calls: ["power 3 2", "power 2 9"], results: ["9", "512"] },
  { text: "50+10%", calls: ["percentage 50 10", "add 50 5"], results: ["5", "55"] },
  { text: "50-10%", calls: ["percentage 50 10", "subtract 50 5"], results: ["5", "45"] },
  { text: "200*10%", calls: ["percentage 1 10", "multiply 200 0.1"], results: ["0.1", "20"] },
  { text: "(1+2)*(3+4)", calls: ["add 1 2", "add 3 4", "multiply 3 7"], results: ["3", "7", "21"] },
])("evaluates $text in order", async ({ text, calls, results }) => {
  const stub = stubClient(...results);

  await expect(evaluate(parsed(text), stub.client, signal)).resolves.toEqual({
    ok: true,
    value: results.at(-1),
  });
  expect(stub.calls).toEqual(calls);
});

test("evaluates the base of a percentage once, before the rate", async () => {
  const stub = stubClient("50", "10", "5", "55");
  const expression = adjust("add", call("add", "20", "30"), call("add", "4", "6"));

  await evaluate(expression, stub.client, signal);

  expect(stub.calls).toEqual(["add 20 30", "add 4 6", "percentage 50 10", "add 50 5"]);
});

test("returns a lone number without a call", async () => {
  const stub = stubClient();

  await expect(evaluate(number("1.50"), stub.client, signal)).resolves.toEqual({
    ok: true,
    value: "1.50",
  });
  expect(stub.calls).toEqual([]);
});

test.each([
  ["10/0", "DIVISION_BY_ZERO"],
  ["sqrt(-9)", "NEGATIVE_SQRT"],
  ["0^0", "UNDEFINED_RESULT"],
  ["1e301", "INVALID_OPERAND"],
  ["1".repeat(65), "INVALID_OPERAND"],
])("rejects %s as %s without a call", async (text, code) => {
  const stub = stubClient();

  await expect(evaluate(parsed(text), stub.client, signal)).resolves.toEqual({ ok: false, code });
  expect(stub.calls).toEqual([]);
});

test("checks computed operands: 10/(5-5) stops before the division", async () => {
  const stub = stubClient("0");

  await expect(evaluate(parsed("10/(5-5)"), stub.client, signal)).resolves.toEqual({
    ok: false,
    code: "DIVISION_BY_ZERO",
  });
  expect(stub.calls).toEqual(["subtract 5 5"]);
});

test.each([
  { text: "9^99999+(1+1)", firstCall: "power 9 99999" },
  { text: "9^99999+(1+1)%", firstCall: "power 9 99999" },
  { text: "50+(9^99999)%", firstCall: "power 9 99999" },
  { text: "50+10%", firstCall: "percentage 50 10" },
])("stops $text at the first API error", async ({ text, firstCall }) => {
  const error = { ok: false as const, code: "RESULT_OUT_OF_RANGE" };
  const stub = stubClient(error);

  await expect(evaluate(parsed(text), stub.client, signal)).resolves.toEqual(error);
  expect(stub.calls).toEqual([firstCall]);
});

test("makes no call and rejects with the reason when already aborted", async () => {
  const stub = stubClient();
  const reason = new Error("cancelled");

  await expect(evaluate(parsed("1+2"), stub.client, AbortSignal.abort(reason))).rejects.toBe(
    reason,
  );
  expect(stub.calls).toEqual([]);
});

test.each(["1+2", "1+2+3", "50+10%"])(
  "makes no further call and rejects with the reason when aborted during %s",
  async (text) => {
    const controller = new AbortController();
    const reason = new Error("cancelled");
    let calls = 0;
    const client: OperationsClient = async () => {
      calls += 1;
      controller.abort(reason);
      return { ok: true, value: "3" };
    };

    await expect(evaluate(parsed(text), client, controller.signal)).rejects.toBe(reason);
    expect(calls).toBe(1);
  },
);

test("passes the signal to the client", async () => {
  const controller = new AbortController();
  let received: AbortSignal | undefined;
  const client: OperationsClient = async (_operation, _operands, clientSignal) => {
    received = clientSignal;
    return { ok: true, value: "3" };
  };

  await evaluate(parsed("1+2"), client, controller.signal);

  expect(received).toBe(controller.signal);
});
