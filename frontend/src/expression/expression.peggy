{{
const NAMES = {
  "+": "add", "-": "subtract", "−": "subtract",
  "*": "multiply", "×": "multiply", "/": "divide", "÷": "divide",
};
const number = (value) => ({ kind: "number", value });
const call = (operation, ...operands) => ({ kind: "operation", operation, operands });
const negate = (node) =>
  node.kind !== "number" ? call("subtract", number("0"), node)
  : number(node.value.startsWith("-") ? node.value.slice(1) : "-" + node.value);
const leftToRight = (head, tail) =>
  tail.reduce((left, [symbol, right]) => call(NAMES[symbol], left, right), head);
}}

Start = _ sum:Sum _ { return sum; }

Sum = head:Product tail:(_ @[+\-−] _ @(PercentOfLeft / Product))* {
  return tail.reduce((left, [symbol, right]) =>
    right.kind === "percentOfLeft"
      ? { kind: "percentAdjustment", operation: NAMES[symbol], base: left, rate: right.rate }
      : call(NAMES[symbol], left, right), head);
}

// A percentage alone after + or -, with or without a sign or parentheses.
PercentOfLeft = node:LonePercent !(_ [*×/÷^%]) { return node; }

LonePercent
  = rate:PercentChain _ "%" { return { kind: "percentOfLeft", rate }; }
  / "(" _ node:PercentOfLeft _ ")" { return node; }
  / [-−] _ node:LonePercent { return { kind: "percentOfLeft", rate: negate(node.rate) }; }

Product = head:Factor tail:(_ @[*×/÷] _ @Factor)* { return leftToRight(head, tail); }

Factor
  = rate:PercentChain _ "%" { return call("percentage", number("1"), rate); }
  / PercentChain

// "%" binds looser than "^": 2^10% is (2^10)%, and 10%^2 is (10%)^2.
PercentChain = head:Power tail:(_ "%" _ "^" _ @Power)* {
  return tail.reduce((left, exponent) =>
    call("power", call("percentage", number("1"), left), exponent), head);
}

Power
  = base:Signed _ "^" _ exponent:Power { return call("power", base, exponent); }
  / Signed

Signed = [-−] _ node:Signed { return negate(node); } / Primary

// Peggy reports a failed literal or named rule at its start. An unfinished "sq", "." or "1e" must
// fail at its end, so "sqrt" is matched letter by letter and Number has no display name.
Primary
  = Number
  / ("s" "q" "r" "t" / "√") _ "(" _ sum:Sum _ ")" { return call("sqrt", sum); }
  / "(" _ sum:Sum _ ")" { return sum; }

Number
  = ([0-9]+ ("." [0-9]*)? / "." [0-9]+) ([eE] [+-]? [0-9]+)? { return number(text()); }

_ "whitespace" = [ \t]*
