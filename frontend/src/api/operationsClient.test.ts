import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { operationsClient } from "./operationsClient";

const fetchStub = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchStub);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  fetchStub.mockReset();
});

const { signal } = new AbortController();
const networkError = { ok: false, code: "NETWORK_ERROR" };

/** Never settles by itself, and rejects when its signal is aborted. */
function pendingUntilAborted(requestSignal: AbortSignal | null | undefined): Promise<never> {
  return new Promise((_resolve, reject) => {
    requestSignal?.addEventListener("abort", () => {
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

test("posts the operands to the operation's endpoint and returns the result", async () => {
  fetchStub.mockResolvedValue(Response.json({ result: "0.3" }));

  await expect(operationsClient("add", ["0.1", "0.2"], signal)).resolves.toEqual({
    ok: true,
    value: "0.3",
  });

  const [url, init] = fetchStub.mock.calls[0] ?? [];
  expect(url).toBe("/api/v1/operations/add");
  expect(init?.method).toBe("POST");
  expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
  expect(init?.body).toBe('{"operands":["0.1","0.2"]}');
});

test("returns the API's error code", async () => {
  fetchStub.mockResolvedValue(
    Response.json(
      { error: { code: "RESULT_OUT_OF_RANGE", message: "Too large" } },
      { status: 422 },
    ),
  );

  await expect(operationsClient("power", ["9", "99999"], signal)).resolves.toEqual({
    ok: false,
    code: "RESULT_OUT_OF_RANGE",
  });
});

test("reports a failed request as NETWORK_ERROR", async () => {
  fetchStub.mockRejectedValue(new TypeError("Failed to fetch"));

  await expect(operationsClient("add", ["1", "2"], signal)).resolves.toEqual(networkError);
});

test.each([
  ["an empty proxy error", () => new Response("", { status: 502 })],
  ["an HTML page", () => new Response("<html></html>")],
  ["null", () => Response.json(null)],
  ["a numeric result", () => Response.json({ result: 3 })],
  ["an error without a code", () => Response.json({ error: {} }, { status: 500 })],
])("reports a response that is not from the API as NETWORK_ERROR: %s", async (_name, respond) => {
  fetchStub.mockResolvedValue(respond());

  await expect(operationsClient("add", ["1", "2"], signal)).resolves.toEqual(networkError);
});

test("gives up after 5 seconds with NETWORK_ERROR", async () => {
  vi.useFakeTimers();
  fetchStub.mockImplementation((_url, init) => pendingUntilAborted(init?.signal));
  const settled = vi.fn<(result: unknown) => void>();
  void operationsClient("add", ["1", "2"], signal).then(settled);

  await vi.advanceTimersByTimeAsync(4999);
  expect(settled).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(1);
  expect(settled).toHaveBeenCalledWith(networkError);
});

test("the timeout also covers a response body that never ends", async () => {
  vi.useFakeTimers();
  fetchStub.mockImplementation(async (_url, init) => {
    const response = new Response();
    vi.spyOn(response, "json").mockImplementation(() => pendingUntilAborted(init?.signal));
    return response;
  });
  const result = operationsClient("add", ["1", "2"], signal);

  await vi.advanceTimersByTimeAsync(5000);

  await expect(result).resolves.toEqual(networkError);
});

test("rejects with the signal's reason when cancelled", async () => {
  fetchStub.mockImplementation((_url, init) => pendingUntilAborted(init?.signal));
  const controller = new AbortController();
  const reason = new Error("cancelled");
  const result = operationsClient("add", ["1", "2"], controller.signal);

  controller.abort(reason);

  await expect(result).rejects.toBe(reason);
});

test("sends nothing when already cancelled", async () => {
  fetchStub.mockResolvedValue(Response.json({ result: "3" }));
  const reason = new Error("cancelled");

  await expect(operationsClient("add", ["1", "2"], AbortSignal.abort(reason))).rejects.toBe(reason);

  expect(fetchStub).not.toHaveBeenCalled();
});

// Safari before 17.4 has no AbortSignal.any, and Vite does not polyfill it.
test("works in a browser without AbortSignal.any", async () => {
  vi.spyOn(AbortSignal, "any").mockImplementation(() => {
    throw new TypeError("AbortSignal.any is not a function");
  });
  fetchStub.mockResolvedValue(Response.json({ result: "3" }));

  await expect(operationsClient("add", ["1", "2"], signal)).resolves.toEqual({
    ok: true,
    value: "3",
  });
});
