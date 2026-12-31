import type { EvaluationResult, OperationsClient } from "../expression/types";

const TIMEOUT_MS = 5000;
const NETWORK_ERROR: EvaluationResult = { ok: false, code: "NETWORK_ERROR" };

export const operationsClient: OperationsClient = async (operation, operands, signal) => {
  signal.throwIfAborted();
  // One controller serves both the timeout and the caller: AbortSignal.any needs Safari 17.4.
  const request = new AbortController();
  const abort = () => {
    request.abort();
  };
  const timer = setTimeout(abort, TIMEOUT_MS);
  signal.addEventListener("abort", abort);
  try {
    const response = await fetch(`/api/v1/operations/${operation}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operands }),
      signal: request.signal,
    });
    return readResult(await response.json());
  } catch {
    // The caller's own cancellation is not a network failure.
    signal.throwIfAborted();
    return NETWORK_ERROR;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
};

/** A body in neither API shape comes from something in between, such as a proxy. */
function readResult(body: unknown): EvaluationResult {
  const result = property(body, "result");
  if (typeof result === "string") {
    return { ok: true, value: result };
  }
  const code = property(property(body, "error"), "code");
  return typeof code === "string" ? { ok: false, code } : NETWORK_ERROR;
}

function property(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null
    ? Object.getOwnPropertyDescriptor(value, name)?.value
    : undefined;
}
