import styles from "./Calculator.module.css";
import { Display } from "./Display";
import { Keypad } from "./Keypad";
import { type Dependencies, useCalculator } from "./useCalculator";

export function Calculator(dependencies: Dependencies) {
  const { state, press } = useCalculator(dependencies);
  return (
    <main className={styles.calculator}>
      <h1 className={styles.heading}>Calculator</h1>
      <Display state={state} />
      <Keypad onPress={press} />
    </main>
  );
}
