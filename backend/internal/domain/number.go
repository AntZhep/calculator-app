package domain

import (
	"regexp"

	"github.com/cockroachdb/apd/v3"
)

const (
	precision        = 34
	maxExponent      = 300
	maxOperandLength = 64
)

// apd also accepts NaN, Infinity and a leading plus, so the format is checked here.
var operandPattern = regexp.MustCompile(`^-?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?$`)

// Number is a finite decimal number.
type Number struct {
	value apd.Decimal
}

// ParseNumber reads an operand. It keeps every digit, even beyond the precision of a result.
func ParseNumber(text string) (Number, error) {
	if len(text) > maxOperandLength || !operandPattern.MatchString(text) {
		return Number{}, invalidOperand()
	}
	value, _, err := apd.NewFromString(text)
	if err != nil {
		return Number{}, invalidOperand()
	}
	// The exponent the number has in scientific notation: 300 for both 1.5e300 and 15e299.
	exponent := int64(value.Exponent) + value.NumDigits() - 1
	if exponent > maxExponent || exponent < -maxExponent {
		return Number{}, invalidOperand()
	}
	return newNumber(value), nil
}

// newNumber drops trailing zeros and the sign of zero.
func newNumber(value *apd.Decimal) Number {
	var number Number
	number.value.Reduce(value)
	return number
}

// String writes the number plainly when that takes at most 34 digits, not counting a lone zero
// before the point, and with an exponent otherwise.
func (n Number) String() string {
	digits, exponent := n.value.NumDigits(), int64(n.value.Exponent)
	if max(digits, digits+exponent, -exponent) <= precision {
		return n.value.Text('f')
	}
	return n.value.Text('E')
}

func invalidOperand() error {
	return &Error{Code: CodeInvalidOperand, Message: "Operand is not a valid number or is out of range"}
}
