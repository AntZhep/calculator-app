import { type CSSProperties, useLayoutEffect, useRef } from "react";
import styles from "./Calculator.module.css";
import { shownExpression } from "./entry";
import { errorText } from "./errorText";
import { formatResult } from "./formatResult";
import type { State } from "./reducer";

export function Display({ state }: { state: State }) {
  const { before, marked, after } = shownExpression(
    state.entry,
    state.status === "error" ? state.position : null,
  );
  const expression = useRef<HTMLElement>(null);
  // Runs on every render: each one follows a change of the state.
  useLayoutEffect(() => {
    if (expression.current) {
      expression.current.scrollLeft = expression.current.scrollWidth;
    }
  });

  const result = state.status === "result" ? formatResult(state.exact) : "";
  const resultStyle: CSSProperties & { "--characters": number } = { "--characters": result.length };

  return (
    <div className={styles.display}>
      <section ref={expression} className={styles.expression} aria-label="Expression">
        {before}
        {marked && <mark className={styles.marked}>{marked}</mark>}
        {after}
      </section>
      <output className={styles.result} style={resultStyle} aria-live="polite">
        {result}
      </output>
      {state.status === "error" && (
        <p className={styles.error} role="alert">
          {errorText(state.code)}
        </p>
      )}
    </div>
  );
}
