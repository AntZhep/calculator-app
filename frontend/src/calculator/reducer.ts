import type { EvaluationResult, Expression, Parse } from "../expression/types";
import {
  append,
  closeParentheses,
  continueFrom,
  EMPTY_ENTRY,
  type Entry,
  type Key,
  MAX_LENGTH,
  press,
  withExactResult,
} from "./entry";

export type State =
  | { status: "editing"; entry: Entry }
  | { status: "calculating"; entry: Entry; expression: Expression }
  | { status: "result"; entry: Entry; exact: string }
  | { status: "error"; entry: Entry; code: string; position: number | null };

export type Action =
  | { type: "key"; key: Key }
  | { type: "paste"; text: string }
  | { type: "settled"; result: EvaluationResult };

export const INITIAL_STATE: State = { status: "editing", entry: EMPTY_ENTRY };

export function createReducer(parse: Parse) {
  return (state: State, action: Action): State => {
    switch (action.type) {
      case "key":
        return pressKey(state, action.key, parse);
      case "paste":
        return paste(state, action.text.trim(), parse);
      default:
        return settle(state, action.result);
    }
  };
}

function pressKey(state: State, key: Key, parse: Parse): State {
  if (state.status === "result") {
    return pressAfterResult(state, key);
  }
  if (key === "=") {
    return state.status === "calculating" ? editing(state.entry) : calculate(state, parse);
  }
  const entry = press(state.entry, key);
  return state.status === "editing" && entry === state.entry ? state : editing(entry);
}

function pressAfterResult(state: State & { status: "result" }, key: Key): State {
  switch (key) {
    case "=":
    case ")":
    case "q":
    case "r":
    case "t":
      return state;
    case "⌫":
      return editing(state.entry);
    case "+":
    case "−":
    case "×":
    case "÷":
    case "^":
    case "%":
    case "±":
      return editing(press(continueFrom(state.exact), key));
    default:
      return editing(press(EMPTY_ENTRY, key));
  }
}

function calculate(state: State, parse: Parse): State {
  const { entry } = state;
  const unfinished = state.status === "editing" ? state : editing(entry);
  if (entry.text === "" || entry.letters !== "") {
    return unfinished;
  }
  const closed = closeParentheses(entry);
  if (closed.text.length > MAX_LENGTH) {
    return invalid(entry, null);
  }
  const parsed = parse(closed.text);
  if (parsed.ok) {
    const expression = withExactResult(parsed.expression, closed);
    return { status: "calculating", entry: closed, expression };
  }
  return parsed.position >= entry.text.length ? unfinished : invalid(entry, parsed.position);
}

function paste(state: State, pasted: string, parse: Parse): State {
  if (pasted === "") {
    return state;
  }
  const entry = append(state.status === "result" ? EMPTY_ENTRY : state.entry, pasted);
  if (entry.text.length > MAX_LENGTH) {
    return invalid(state.entry, null);
  }
  const parsed = parse(entry.text);
  return parsed.ok || parsed.position >= entry.text.length
    ? editing(entry)
    : invalid(entry, parsed.position);
}

function settle(state: State, result: EvaluationResult): State {
  if (state.status !== "calculating") {
    return state;
  }
  const { entry } = state;
  return result.ok
    ? { status: "result", entry, exact: result.value }
    : { status: "error", entry, code: result.code, position: null };
}

const editing = (entry: Entry): State => ({ status: "editing", entry });

const invalid = (entry: Entry, position: number | null): State => ({
  status: "error",
  entry,
  code: "INVALID_EXPRESSION",
  position,
});
