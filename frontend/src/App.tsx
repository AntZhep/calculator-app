import { operationsClient } from "./api/operationsClient";
import { Calculator } from "./calculator/Calculator";
import { evaluate } from "./expression/evaluate";
import { parse } from "./expression/parse";

export function App() {
  return <Calculator parse={parse} evaluate={evaluate} client={operationsClient} />;
}
