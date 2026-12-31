import styles from "./Calculator.module.css";
import type { Key } from "./entry";

type Kind = "digit" | "function" | "operator";

/** Four keys to a row. A key without a name is read by its symbol. */
const KEYS: { key: Key; kind: Kind; name?: string }[] = [
  { key: "√", kind: "function", name: "Square root" },
  { key: "^", kind: "function", name: "Power" },
  { key: "(", kind: "function", name: "Open parenthesis" },
  { key: ")", kind: "function", name: "Close parenthesis" },
  { key: "⌫", kind: "function", name: "Delete" },
  { key: "AC", kind: "function", name: "All clear" },
  { key: "%", kind: "function", name: "Percentage" },
  { key: "÷", kind: "operator", name: "Divide" },
  { key: "7", kind: "digit" },
  { key: "8", kind: "digit" },
  { key: "9", kind: "digit" },
  { key: "×", kind: "operator", name: "Multiply" },
  { key: "4", kind: "digit" },
  { key: "5", kind: "digit" },
  { key: "6", kind: "digit" },
  { key: "−", kind: "operator", name: "Subtract" },
  { key: "1", kind: "digit" },
  { key: "2", kind: "digit" },
  { key: "3", kind: "digit" },
  { key: "+", kind: "operator", name: "Add" },
  { key: "±", kind: "digit", name: "Change sign" },
  { key: "0", kind: "digit" },
  { key: ".", kind: "digit", name: "Decimal point" },
  { key: "=", kind: "operator", name: "Equals" },
];

export function Keypad({ onPress }: { onPress: (key: Key) => void }) {
  return (
    <div className={styles.keypad}>
      {KEYS.map(({ key, kind, name }) => (
        <button
          key={key}
          type="button"
          className={styles.key}
          data-kind={kind}
          aria-label={name}
          onClick={() => onPress(key)}
        >
          {key}
        </button>
      ))}
    </div>
  );
}
