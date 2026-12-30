# Calculator

The language of a calculator that evaluates a typed expression one operation at a time.

## Language

**Expression**:
The whole text the user has entered, such as `50+10%`.
_Avoid_: Formula, equation, input

**Operation**:
One calculation on one or two operands, such as a single addition.
_Avoid_: Function, command

**Operand**:
A number an operation works on.
_Avoid_: Argument, parameter

**Percentage**:
The operation that takes a rate of a base: 10% of 50 is 5.
_Avoid_: Modulo, remainder

**Rate**:
The number written before `%`.
_Avoid_: Percent, percent value

**Base**:
The number a rate is taken of. It is the value to the left when the percentage stands alone after
`+` or `-`, and `1` everywhere else.

**Exact result**:
The value of an expression at full precision. Further calculation continues from it.
_Avoid_: Result (when the displayed result could be meant), raw result

**Displayed result**:
The exact result rounded for the screen.
_Avoid_: Output, answer

**Unfinished expression**:
An expression that is not wrong but needs more input, such as `2+`.
_Avoid_: Invalid expression
