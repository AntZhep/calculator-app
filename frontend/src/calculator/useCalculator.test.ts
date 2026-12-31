import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { Evaluate, EvaluationResult, OperationsClient, Parse } from "../expression/types";
import { useCalculator } from "./useCalculator";

afterEach(cleanup);

const parse: Parse = (text) => ({ ok: true, expression: { kind: "number", value: text } });
const client: OperationsClient = () => Promise.reject(new Error("The stub evaluate calls nothing"));

/** An `evaluate` whose calls the test settles by hand. */
function setUp() {
  const settlers: PromiseWithResolvers<EvaluationResult>[] = [];
  const evaluate = vi.fn<Evaluate>(() => {
    const settler = Promise.withResolvers<EvaluationResult>();
    settlers.push(settler);
    return settler.promise;
  });
  const hook = renderHook(() => useCalculator({ parse, evaluate, client }));
  const signal = (call: number) => evaluate.mock.calls[call]?.[2];
  const settle = (call: number, result: EvaluationResult) =>
    act(async () => settlers[call]?.resolve(result));
  const fail = (call: number) => act(async () => settlers[call]?.reject(new Error("Unexpected")));
  return { ...hook, evaluate, signal, settle, fail };
}

const text = (hook: { result: { current: ReturnType<typeof useCalculator> } }) =>
  hook.result.current.state.entry.text;

const type = (...names: string[]) => {
  for (const name of names) {
    fireEvent.keyDown(document.body, { key: name });
  }
};

describe("the keyboard", () => {
  test("repeats a held key other than =", () => {
    const hook = setUp();

    type("1", "2", "3");
    fireEvent.keyDown(document.body, { key: "Backspace" });
    fireEvent.keyDown(document.body, { key: "Backspace", repeat: true });

    expect(text(hook)).toBe("1");
  });

  test.each([
    [["1", ".", "5", "+", "2"], "1.5+2"],
    [["1", ",", "5"], "1.5"],
    [["2", "*", "3", "/", "4", "-", "5", "^", "6"], "2×3÷4−5^6"],
    [["(", "2", ")", "%"], "(2)%"],
    [["s", "q", "r", "t", "(", "-", "9"], "√(−9"],
    [["1", "2", "Backspace"], "1"],
    [["1", "2", "Escape"], ""],
    [["a", "e", "F1", "Tab", "Shift", " ", "1"], "1"],
  ])("types %j as %s", (names, expected) => {
    const hook = setUp();

    type(...names);

    expect(text(hook)).toBe(expected);
  });

  test.each(["Enter", "="])("%s calculates", (name) => {
    const { evaluate } = setUp();

    type("2", name);

    expect(evaluate).toHaveBeenCalledWith(
      { kind: "number", value: "2" },
      client,
      expect.any(AbortSignal),
    );
  });

  test.each(["ctrlKey", "metaKey", "altKey"])("leaves keys with %s to the browser", (modifier) => {
    const hook = setUp();

    const handledByBrowser = fireEvent.keyDown(document.body, { key: "1", [modifier]: true });

    expect(handledByBrowser).toBe(true);
    expect(text(hook)).toBe("");
  });

  test("keeps the browser from also acting on a key it handles", () => {
    setUp();

    expect(fireEvent.keyDown(document.body, { key: "/" })).toBe(false);
    expect(fireEvent.keyDown(document.body, { key: "Tab" })).toBe(true);
  });

  test("stops listening when unmounted", () => {
    const { unmount } = setUp();

    unmount();

    expect(fireEvent.keyDown(document.body, { key: "1" })).toBe(true);
  });
});

test("pasted text is added to the expression", () => {
  const hook = setUp();

  type("1", "+");
  fireEvent.paste(document.body, { clipboardData: { getData: () => " 2*3\n" } });

  expect(text(hook)).toBe("1+2*3");
});

describe("calculating", () => {
  test("ends in the exact result", async () => {
    const hook = setUp();

    type("2", "Enter");
    await hook.settle(0, { ok: true, value: "2" });

    expect(hook.result.current.state).toMatchObject({ status: "result", exact: "2" });
  });

  test("ends in an error code", async () => {
    const hook = setUp();

    type("2", "Enter");
    await hook.settle(0, { ok: false, code: "NETWORK_ERROR" });

    expect(hook.result.current.state).toMatchObject({ status: "error", code: "NETWORK_ERROR" });
  });

  test("ends in an error when evaluate fails unexpectedly", async () => {
    const hook = setUp();

    type("2", "Enter");
    await hook.fail(0);

    expect(hook.result.current.state).toMatchObject({ status: "error", code: "INTERNAL" });
  });

  test("is cancelled by any key", async () => {
    const hook = setUp();

    type("2", "Enter");
    expect(hook.signal(0)?.aborted).toBe(false);
    type("3");
    await hook.fail(0);

    expect(hook.signal(0)?.aborted).toBe(true);
    expect(hook.result.current.state.status).toBe("editing");
    expect(text(hook)).toBe("23");
  });

  test.each(["Enter", "="])("holding %s calculates once", (name) => {
    const hook = setUp();

    type("2", name);
    const handledByBrowser = fireEvent.keyDown(document.body, { key: name, repeat: true });

    expect(handledByBrowser).toBe(false);
    expect(hook.evaluate).toHaveBeenCalledTimes(1);
    expect(hook.signal(0)?.aborted).toBe(false);
    expect(hook.result.current.state.status).toBe("calculating");
  });

  test("ignores a cancelled calculation that settles during the next one", async () => {
    const hook = setUp();

    type("2", "Enter", "3", "Enter");
    await hook.settle(0, { ok: true, value: "2" });
    expect(hook.result.current.state.status).toBe("calculating");
    await hook.settle(1, { ok: true, value: "23" });

    expect(hook.result.current.state).toMatchObject({ status: "result", exact: "23" });
  });

  test("is cancelled when unmounted", () => {
    const { signal, unmount } = setUp();

    type("2", "Enter");
    unmount();

    expect(signal(0)?.aborted).toBe(true);
  });
});
