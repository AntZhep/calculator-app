package domain

import (
	"strings"
	"testing"
)

type binaryOperation func(a, b Number) (Number, error)

func sqrtOfFirst(a, _ Number) (Number, error) { return Sqrt(a) }

func TestOperationResults(t *testing.T) {
	tests := []struct {
		name      string
		operation binaryOperation
		a, b      string
		want      string
	}{
		{"add decimals", Add, "0.1", "0.2", "0.3"},
		{"add negatives", Add, "-2", "-3", "-5"},
		{"add numbers far apart", Add, "1e300", "1e-300", "1E+300"},
		{"subtract", Subtract, "3", "5", "-2"},
		{"subtract uses every operand digit", Subtract, strings.Repeat("9", 64), strings.Repeat("9", 63) + "8", "1"},
		{"subtract to zero", Subtract, "0.30", "0.3", "0"},
		{"multiply", Multiply, "1.5", "-2", "-3"},
		{"multiply by zero has no sign", Multiply, "-5", "0", "0"},
		{"multiply opposite exponents", Multiply, "1e200", "1e-200", "1"},
		{"multiply to the largest exponent", Multiply, "1e150", "1e150", "1E+300"},
		{"divide", Divide, "10", "4", "2.5"},
		{"divide rounds to 34 digits", Divide, "2", "3", "0." + strings.Repeat("6", 33) + "7"},
		{"divide zero", Divide, "0", "-5", "0"},
		{"divide to the largest exponent", Divide, "1", "1e-300", "1E+300"},
		{"power", Power, "2", "9", "512"},
		{"power of a negative base, even", Power, "-2", "2", "4"},
		{"power of a negative base, odd", Power, "-8", "3", "-512"},
		{"power with a negative exponent", Power, "2", "-1", "0.5"},
		{"power with a zero exponent", Power, "-8", "0", "1"},
		{"power with a fractional exponent", Power, "4", "0.5", "2"},
		{"power with an integer written as a fraction", Power, "-8", "20e-1", "64"},
		{"power of zero", Power, "0", "0.5", "0"},
		{"power is exact at 34 digits", Power, "3", "70", "2503155504993241601315571986085849"},
		{"power of one with a huge exponent", Power, "-1", "1e300", "1"},
		{"power of a base close to one", Power, "1." + strings.Repeat("0", 39) + "1", "1e40", "2.718281828459045235360287471352662"},
		{"sqrt", sqrtOfFirst, "9", "0", "3"},
		{"sqrt rounds to 34 digits", sqrtOfFirst, "2", "0", "1.414213562373095048801688724209698"},
		{"sqrt of negative zero", sqrtOfFirst, "-0", "0", "0"},
		{"sqrt of the smallest exponent", sqrtOfFirst, "1e-300", "0", "1E-150"},
		{"percentage", Percentage, "50", "10", "5"},
		{"percentage of a negative base", Percentage, "-50", "10", "-5"},
		{"percentage does not overflow before dividing", Percentage, "1e300", "100", "1E+300"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := tt.operation(mustParse(t, tt.a), mustParse(t, tt.b))
			if err != nil {
				t.Fatalf("error = %v", err)
			}
			if got.String() != tt.want {
				t.Errorf("got %s, want %s", got, tt.want)
			}
			if _, err := ParseNumber(got.String()); err != nil {
				t.Errorf("result %s is not a valid operand", got)
			}
		})
	}
}

func TestOperationErrors(t *testing.T) {
	tests := []struct {
		name      string
		operation binaryOperation
		a, b      string
		want      Code
	}{
		{"10/0", Divide, "10", "0", CodeDivisionByZero},
		{"0/0", Divide, "0", "-0.0", CodeDivisionByZero},
		{"sqrt(-9)", sqrtOfFirst, "-9", "0", CodeNegativeSqrt},
		{"0^0", Power, "0", "0", CodeUndefinedResult},
		{"0^-1", Power, "0", "-1", CodeUndefinedResult},
		{"0^-0.5", Power, "0", "-0.5", CodeUndefinedResult},
		{"(-8)^0.5", Power, "-8", "0.5", CodeUndefinedResult},
		{"add too large", Add, "9e300", "9e300", CodeResultOutOfRange},
		{"subtract too small", Subtract, "1.1e-300", "1e-300", CodeResultOutOfRange},
		{"multiply too large", Multiply, "1e200", "1e200", CodeResultOutOfRange},
		{"multiply too small", Multiply, "1e-200", "1e-200", CodeResultOutOfRange},
		{"divide too large", Divide, "1e200", "1e-200", CodeResultOutOfRange},
		{"divide too small", Divide, "1e-200", "1e200", CodeResultOutOfRange},
		{"power too large", Power, "9", "99999", CodeResultOutOfRange},
		{"power far too large", Power, "9", "999999999999", CodeResultOutOfRange},
		{"power too large with a fraction", Power, "9", "999999999999.5", CodeResultOutOfRange},
		{"power too small", Power, "9", "-99999", CodeResultOutOfRange},
		{"power far too small", Power, "0.5", "1e300", CodeResultOutOfRange},
		{"power far too small with a negative exponent", Power, "9", "-1e300", CodeResultOutOfRange},
		{"percentage too large", Percentage, "1e300", "1000", CodeResultOutOfRange},
		{"percentage too small", Percentage, "1e-300", "1", CodeResultOutOfRange},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := tt.operation(mustParse(t, tt.a), mustParse(t, tt.b))
			assertCode(t, err, tt.want)
		})
	}
}

func mustParse(t *testing.T, text string) Number {
	t.Helper()
	number, err := ParseNumber(text)
	if err != nil {
		t.Fatalf("ParseNumber(%q) error = %v", text, err)
	}
	return number
}
