package service

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"testing"

	"calculator/internal/domain"
)

func TestCalculateResults(t *testing.T) {
	tests := []struct {
		operation string
		operands  []string
		want      string
	}{
		{"add", []string{"0.1", "0.2"}, "0.3"},
		{"subtract", []string{"3", "5"}, "-2"},
		{"multiply", []string{"3", "4"}, "12"},
		{"divide", []string{"10", "4"}, "2.5"},
		{"power", []string{"2", "9"}, "512"},
		{"sqrt", []string{"9"}, "3"},
		{"percentage", []string{"50", "10"}, "5"},
	}
	for _, tt := range tests {
		t.Run(tt.operation, func(t *testing.T) {
			got, err := Calculator{}.Calculate(tt.operation, tt.operands)
			if err != nil {
				t.Fatalf("error = %v", err)
			}
			if got != tt.want {
				t.Errorf("got %s, want %s", got, tt.want)
			}
		})
	}
}

// These failures are not in the contract file, because the browser cannot detect them.
func TestCalculateErrors(t *testing.T) {
	tests := []struct {
		name      string
		operation string
		operands  []string
		want      domain.Code
	}{
		{"unknown operation", "modulo", []string{"1", "2"}, domain.CodeNotFound},
		{"unknown operation with a bad operand", "modulo", []string{"abc"}, domain.CodeNotFound},
		{"operation name in another case", "Add", []string{"1", "2"}, domain.CodeNotFound},
		{"result out of range", "multiply", []string{"1e200", "1e200"}, domain.CodeResultOutOfRange},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := Calculator{}.Calculate(tt.operation, tt.operands)
			assertCode(t, err, tt.want)
		})
	}
}

func TestCalculateContract(t *testing.T) {
	data, err := os.ReadFile("../../../contract/operation-cases.json")
	if err != nil {
		t.Fatal(err)
	}
	var rows []struct {
		Operation string
		Operands  []string
		Code      *domain.Code
	}
	if err := json.Unmarshal(data, &rows); err != nil {
		t.Fatal(err)
	}
	if len(rows) == 0 {
		t.Fatal("the contract has no rows")
	}
	for _, row := range rows {
		t.Run(fmt.Sprintf("%s %q", row.Operation, row.Operands), func(t *testing.T) {
			result, err := Calculator{}.Calculate(row.Operation, row.Operands)
			if row.Code != nil {
				assertCode(t, err, *row.Code)
				return
			}
			if err != nil {
				t.Fatalf("error = %v", err)
			}
			if _, err := domain.ParseNumber(result); err != nil {
				t.Errorf("result %q is not a valid operand", result)
			}
		})
	}
}

func assertCode(t *testing.T, err error, want domain.Code) {
	t.Helper()
	var domainError *domain.Error
	if !errors.As(err, &domainError) {
		t.Fatalf("error = %v, want code %s", err, want)
	}
	if domainError.Code != want {
		t.Errorf("code = %s, want %s", domainError.Code, want)
	}
}
