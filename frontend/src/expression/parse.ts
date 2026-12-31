import { parse as parseGrammar, SyntaxError as GrammarError } from "./expression.gen.js";
import type { Parse } from "./types";

const MAX_LENGTH = 100;

export const parse: Parse = (text) => {
  if (text.length > MAX_LENGTH) {
    return { ok: false, position: MAX_LENGTH };
  }
  try {
    return { ok: true, expression: parseGrammar(text) };
  } catch (error) {
    if (error instanceof GrammarError) {
      return { ok: false, position: error.location.start.offset };
    }
    throw error;
  }
};
