export type Operation =
  | "add"
  | "subtract"
  | "multiply"
  | "divide"
  | "power"
  | "sqrt"
  | "percentage";

export type Expression =
  | { kind: "number"; value: string }
  | { kind: "operation"; operation: Operation; operands: Expression[] }
  | {
      kind: "percentAdjustment";
      operation: "add" | "subtract";
      base: Expression;
      rate: Expression;
    };

/**
 * `position` is a zero-based offset into the text. When it equals the text length, the expression
 * is unfinished rather than wrong.
 */
export type ParseResult = { ok: true; expression: Expression } | { ok: false; position: number };

export type EvaluationResult = { ok: true; value: string } | { ok: false; code: string };

export type OperationsClient = (
  operation: Operation,
  operands: string[],
  signal: AbortSignal,
) => Promise<EvaluationResult>;

export type Parse = (text: string) => ParseResult;

/** Rejects with the signal's reason when the signal is aborted. */
export type Evaluate = (
  expression: Expression,
  client: OperationsClient,
  signal: AbortSignal,
) => Promise<EvaluationResult>;
