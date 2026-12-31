package domain

import (
	"errors"
	"strings"
	"testing"
)

func TestParseNumberFormatsPlainlyUpTo34Digits(t *testing.T) {
	tests := []struct{ input, want string }{
		{"0", "0"},
		{"-0", "0"},
		{"0.00", "0"},
		{"0e5", "0"},
		{"007", "7"},
		{"5.", "5"},
		{".5", "0.5"},
		{"-.5", "-0.5"},
		{"2.50", "2.5"},
		{"-1E+1", "-10"},
		{"1e+5", "100000"},
		{"1.5e-3", "0.0015"},
		{"1e33", "1" + strings.Repeat("0", 33)},
		{"1e34", "1E+34"},
		{"-1.5e300", "-1.5E+300"},
		{"1234567890123456789012345678901234", "1234567890123456789012345678901234"},
		{"123456789012345678.9012345678901234", "123456789012345678.9012345678901234"},
		{"0." + strings.Repeat("3", 34), "0." + strings.Repeat("3", 34)},
		{"1e-34", "0." + strings.Repeat("0", 33) + "1"},
		{"1e-35", "1E-35"},
		{"0.0" + strings.Repeat("3", 34), "3." + strings.Repeat("3", 33) + "E-2"},
		{"1.5e-300", "1.5E-300"},
	}
	for _, tt := range tests {
		t.Run(tt.input, func(t *testing.T) {
			number, err := ParseNumber(tt.input)
			if err != nil {
				t.Fatalf("ParseNumber(%q) error = %v", tt.input, err)
			}
			if got := number.String(); got != tt.want {
				t.Errorf("ParseNumber(%q).String() = %q, want %q", tt.input, got, tt.want)
			}
		})
	}
}

func TestParseNumberAcceptsLimits(t *testing.T) {
	for _, input := range []string{
		"1e300", "-1e300", "9.99e300", "1e-300",
		strings.Repeat("1", 64),
		"0." + strings.Repeat("1", 62),
	} {
		t.Run(input, func(t *testing.T) {
			if _, err := ParseNumber(input); err != nil {
				t.Errorf("ParseNumber(%q) error = %v", input, err)
			}
		})
	}
}

func TestParseNumberRejects(t *testing.T) {
	for _, input := range []string{
		"", " ", " 1", "1 ", "1\n", "1 2", "abc",
		"NaN", "sNaN", "Infinity", "-Infinity", "inf",
		"+1", "--1", "-", ".", "-.", "1.2.3", "1,5", "1_000", "0x10", "١",
		"1e", "1e+", "e5", ".e5", "1e5.5", "1e--5", "10%",
		"1e301", "10e300", "-1e301", "1e-301", "0.1e-300", "0e301",
		"1e999999999999", "1e-999999999999",
		strings.Repeat("1", 65),
	} {
		t.Run(input, func(t *testing.T) {
			_, err := ParseNumber(input)
			assertCode(t, err, CodeInvalidOperand)
		})
	}
}

func assertCode(t *testing.T, err error, want Code) {
	t.Helper()
	var domainErr *Error
	if !errors.As(err, &domainErr) {
		t.Fatalf("error = %v, want *Error with code %s", err, want)
	}
	if domainErr.Code != want {
		t.Errorf("code = %s, want %s", domainErr.Code, want)
	}
}
