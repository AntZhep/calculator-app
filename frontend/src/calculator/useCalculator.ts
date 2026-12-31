import { useCallback, useEffect, useMemo, useReducer } from "react";
import type { Evaluate, OperationsClient, Parse } from "../expression/types";
import type { Key } from "./entry";
import { createReducer, INITIAL_STATE } from "./reducer";

export interface Dependencies {
  parse: Parse;
  evaluate: Evaluate;
  client: OperationsClient;
}

const KEYBOARD = new Map<string, Key>([
  ["0", "0"],
  ["1", "1"],
  ["2", "2"],
  ["3", "3"],
  ["4", "4"],
  ["5", "5"],
  ["6", "6"],
  ["7", "7"],
  ["8", "8"],
  ["9", "9"],
  [".", "."],
  [",", "."],
  ["+", "+"],
  ["-", "−"],
  ["*", "×"],
  ["/", "÷"],
  ["^", "^"],
  ["%", "%"],
  ["(", "("],
  [")", ")"],
  ["s", "s"],
  ["q", "q"],
  ["r", "r"],
  ["t", "t"],
  ["=", "="],
  ["Enter", "="],
  ["Backspace", "⌫"],
  ["Escape", "AC"],
]);

export function useCalculator({ parse, evaluate, client }: Dependencies) {
  const reducer = useMemo(() => createReducer(parse), [parse]);
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const press = useCallback((key: Key) => dispatch({ type: "key", key }), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = KEYBOARD.get(event.key);
      if (key === undefined || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      // Otherwise Enter would also press the focused key.
      event.preventDefault();
      // Holding = would otherwise keep cancelling and restarting the calculation.
      if (key !== "=" || !event.repeat) {
        press(key);
      }
    };
    const onPaste = (event: ClipboardEvent) => {
      event.preventDefault();
      dispatch({ type: "paste", text: event.clipboardData?.getData("text") ?? "" });
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("paste", onPaste);
    };
  }, [press]);

  const expression = state.status === "calculating" ? state.expression : null;
  useEffect(() => {
    if (!expression) {
      return undefined;
    }
    const controller = new AbortController();
    const calculate = async () => {
      const result = await evaluate(expression, client, controller.signal).catch(() => ({
        ok: false as const,
        code: "INTERNAL",
      }));
      if (!controller.signal.aborted) {
        dispatch({ type: "settled", result });
      }
    };
    void calculate();
    return () => controller.abort();
  }, [expression, evaluate, client]);

  return { state, press };
}
