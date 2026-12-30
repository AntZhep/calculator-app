export default {
  input: "src/expression/expression.peggy",
  output: "src/expression/expression.gen.js",
  format: "es",
  // Without the cache, nested parentheses take exponential time to parse.
  cache: true,
  dts: true,
  returnTypes: { Start: '{ kind: "number"; value: string }' },
};
