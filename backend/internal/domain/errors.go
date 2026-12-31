package domain

// Code identifies a kind of failure. Callers match on it, never on the message.
type Code string

// The codes the API reports for expected failures.
const (
	CodeInvalidOperand   Code = "INVALID_OPERAND"
	CodeNotFound         Code = "NOT_FOUND"
	CodeDivisionByZero   Code = "DIVISION_BY_ZERO"
	CodeNegativeSqrt     Code = "NEGATIVE_SQRT"
	CodeUndefinedResult  Code = "UNDEFINED_RESULT"
	CodeResultOutOfRange Code = "RESULT_OUT_OF_RANGE"
)

// Error is an expected failure, such as a division by zero.
type Error struct {
	Code    Code
	Message string
}

func (e *Error) Error() string {
	return e.Message
}
