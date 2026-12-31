import type { Evaluate, EvaluationResult, Expression, Operation, OperationsClient } from "./types";
import { isOperand, validateOperation } from "./validateOperation";

export const evaluate: Evaluate = async (expression, client, signal) => {
  const result = await evaluateNode(expression, client, signal);
  signal.throwIfAborted();
  return result;
};

async function evaluateNode(
  expression: Expression,
  client: OperationsClient,
  signal: AbortSignal,
): Promise<EvaluationResult> {
  if (expression.kind === "number") {
    return isOperand(expression.value)
      ? { ok: true, value: expression.value }
      : { ok: false, code: "INVALID_OPERAND" };
  }
  if (expression.kind === "percentAdjustment") {
    return evaluatePercentAdjustment(expression, client, signal);
  }
  const operands: string[] = [];
  for (const operand of expression.operands) {
    // One at a time: the calls have a fixed order, and the first error stops the rest.
    const result = await evaluateNode(operand, client, signal);
    if (!result.ok) {
      return result;
    }
    operands.push(result.value);
  }
  return calculate(expression.operation, operands, client, signal);
}

async function evaluatePercentAdjustment(
  { operation, base, rate }: Extract<Expression, { kind: "percentAdjustment" }>,
  client: OperationsClient,
  signal: AbortSignal,
): Promise<EvaluationResult> {
  const baseResult = await evaluateNode(base, client, signal);
  if (!baseResult.ok) {
    return baseResult;
  }
  const rateResult = await evaluateNode(rate, client, signal);
  if (!rateResult.ok) {
    return rateResult;
  }
  const operands = [baseResult.value, rateResult.value];
  const amount = await calculate("percentage", operands, client, signal);
  return amount.ok
    ? calculate(operation, [baseResult.value, amount.value], client, signal)
    : amount;
}

async function calculate(
  operation: Operation,
  operands: string[],
  client: OperationsClient,
  signal: AbortSignal,
): Promise<EvaluationResult> {
  signal.throwIfAborted();
  const code = validateOperation(operation, operands);
  return code === null ? client(operation, operands, signal) : { ok: false, code };
}
