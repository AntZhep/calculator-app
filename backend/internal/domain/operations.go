package domain

import (
	"fmt"

	"github.com/cockroachdb/apd/v3"
)

var (
	// resultContext rounds a result and reports an exponent beyond the limits.
	resultContext = apd.Context{
		Precision:   precision,
		MaxExponent: maxExponent,
		MinExponent: -maxExponent,
		Traps:       apd.DefaultTraps,
	}

	// powerContext has spare digits for intermediate steps. A base with 64 digits just above 1 can
	// take an exponent near 1e65 and stay in range, and its rounding error grows by that factor.
	powerContext = apd.BaseContext.WithPrecision(128)
)

const outOfRange = apd.SystemOverflow | apd.SystemUnderflow | apd.Overflow | apd.Underflow | apd.Subnormal

// Add returns a + b.
func Add(a, b Number) (Number, error) {
	var sum apd.Decimal
	condition, err := resultContext.Add(&sum, &a.value, &b.value)
	return checkResult(&sum, condition, err)
}

// Subtract returns a - b.
func Subtract(a, b Number) (Number, error) {
	var difference apd.Decimal
	condition, err := resultContext.Sub(&difference, &a.value, &b.value)
	return checkResult(&difference, condition, err)
}

// Multiply returns a * b.
func Multiply(a, b Number) (Number, error) {
	var product apd.Decimal
	condition, err := resultContext.Mul(&product, &a.value, &b.value)
	return checkResult(&product, condition, err)
}

// Divide returns a / b.
func Divide(a, b Number) (Number, error) {
	if b.value.IsZero() {
		return Number{}, &Error{Code: CodeDivisionByZero, Message: "Cannot divide by zero"}
	}
	var quotient apd.Decimal
	condition, err := resultContext.Quo(&quotient, &a.value, &b.value)
	return checkResult(&quotient, condition, err)
}

// Power returns base ^ exponent.
func Power(base, exponent Number) (Number, error) {
	// apd returns Infinity for 0^-1 without an error.
	if base.value.IsZero() && exponent.value.Sign() <= 0 {
		return Number{}, undefinedResult()
	}
	var power apd.Decimal
	condition, err := powerContext.Pow(&power, &base.value, &exponent.value)
	if condition.InvalidOperation() {
		return Number{}, undefinedResult()
	}
	if err == nil {
		condition, err = resultContext.Round(&power, &power)
	}
	return checkResult(&power, condition, err)
}

// Sqrt returns the square root of a.
func Sqrt(a Number) (Number, error) {
	if a.value.Sign() < 0 {
		return Number{}, &Error{Code: CodeNegativeSqrt, Message: "Cannot take the square root of a negative number"}
	}
	var root apd.Decimal
	condition, err := resultContext.Sqrt(&root, &a.value)
	return checkResult(&root, condition, err)
}

// Percentage returns base * rate / 100.
func Percentage(base, rate Number) (Number, error) {
	// The product is exact and its range is checked only after the division by 100.
	var share apd.Decimal
	condition, err := apd.BaseContext.Mul(&share, &base.value, &rate.value)
	if err == nil {
		share.Exponent -= 2
		condition, err = resultContext.Round(&share, &share)
	}
	return checkResult(&share, condition, err)
}

// checkResult turns the outcome of an apd call into a Number or an error.
func checkResult(value *apd.Decimal, condition apd.Condition, err error) (Number, error) {
	if condition&outOfRange != 0 {
		return Number{}, &Error{Code: CodeResultOutOfRange, Message: "Result is too large or too small"}
	}
	if err != nil {
		return Number{}, fmt.Errorf("decimal arithmetic: %w", err)
	}
	if value.Form != apd.Finite {
		return Number{}, undefinedResult()
	}
	return newNumber(value), nil
}

func undefinedResult() error {
	return &Error{Code: CodeUndefinedResult, Message: "Result is undefined"}
}
