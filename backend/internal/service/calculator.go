package service

import (
	"fmt"

	"calculator/internal/domain"
)

type operation struct {
	operandCount int
	run          func(operands []domain.Number) (domain.Number, error)
}

var operations = map[string]operation{
	"add":        binary(domain.Add),
	"subtract":   binary(domain.Subtract),
	"multiply":   binary(domain.Multiply),
	"divide":     binary(domain.Divide),
	"power":      binary(domain.Power),
	"sqrt":       unary(domain.Sqrt),
	"percentage": binary(domain.Percentage),
}

func unary(run func(a domain.Number) (domain.Number, error)) operation {
	return operation{1, func(operands []domain.Number) (domain.Number, error) {
		return run(operands[0])
	}}
}

func binary(run func(a, b domain.Number) (domain.Number, error)) operation {
	return operation{2, func(operands []domain.Number) (domain.Number, error) {
		return run(operands[0], operands[1])
	}}
}

// Calculator runs one operation at a time.
type Calculator struct{}

// Calculate runs the named operation and returns its exact result, which is itself a valid operand.
// Every expected failure is a *domain.Error.
func (Calculator) Calculate(operation string, operands []string) (string, error) {
	selected, found := operations[operation]
	if !found {
		return "", &domain.Error{Code: domain.CodeNotFound, Message: "Unknown operation"}
	}
	if len(operands) != selected.operandCount {
		return "", &domain.Error{
			Code:    domain.CodeInvalidOperand,
			Message: fmt.Sprintf("Expected %d operand(s), got %d", selected.operandCount, len(operands)),
		}
	}
	numbers := make([]domain.Number, len(operands))
	for i, text := range operands {
		number, err := domain.ParseNumber(text)
		if err != nil {
			return "", err
		}
		numbers[i] = number
	}
	result, err := selected.run(numbers)
	if err != nil {
		return "", err
	}
	return result.String(), nil
}
