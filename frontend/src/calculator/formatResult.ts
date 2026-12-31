const DIGITS = {
  maximumSignificantDigits: 12,
  useGrouping: false,
  signDisplay: "negative",
} as const;
const plain = new Intl.NumberFormat("en-US", DIGITS);
const scientific = new Intl.NumberFormat("en-US", { ...DIGITS, notation: "scientific" });

const isDecimal = (text: string): text is `${number}` => /^-?[\d.]+(?:[eE][+-]?\d+)?$/.test(text);

/** Turns an exact result into the displayed one. The text stays a valid number for the parser. */
export function formatResult(exact: string): string {
  if (!isDecimal(exact)) {
    return exact;
  }
  const withExponent = scientific.format(exact);
  const exponent = Number(withExponent.split("E")[1]);
  const shown = exponent >= 12 || exponent < -9 ? withExponent : plain.format(exact);
  return shown.replace(/^-/, "−");
}
