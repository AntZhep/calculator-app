package transport

import (
	"encoding/json/v2"
	"errors"
	"log/slog"
	"net/http"

	"calculator/internal/domain"
)

// Codes for failures that only exist over HTTP.
const (
	codeInvalidRequest   domain.Code = "INVALID_REQUEST"
	codeMethodNotAllowed domain.Code = "METHOD_NOT_ALLOWED"
	codeInternal         domain.Code = "INTERNAL"
)

// statuses is the only place that maps an error code to a status. Any other error is INTERNAL.
var statuses = map[domain.Code]int{
	codeInvalidRequest:          http.StatusBadRequest,
	domain.CodeInvalidOperand:   http.StatusBadRequest,
	domain.CodeNotFound:         http.StatusNotFound,
	codeMethodNotAllowed:        http.StatusMethodNotAllowed,
	domain.CodeDivisionByZero:   http.StatusUnprocessableEntity,
	domain.CodeNegativeSqrt:     http.StatusUnprocessableEntity,
	domain.CodeUndefinedResult:  http.StatusUnprocessableEntity,
	domain.CodeResultOutOfRange: http.StatusUnprocessableEntity,
}

type errorResponse struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code    domain.Code `json:"code"`
	Message string      `json:"message"`
}

func invalidRequest(message string) error {
	return &domain.Error{Code: codeInvalidRequest, Message: message}
}

func writeError(w http.ResponseWriter, err error) {
	if expected, ok := errors.AsType[*domain.Error](err); ok {
		if status, known := statuses[expected.Code]; known {
			writeJSON(w, status, errorResponse{errorDetail{Code: expected.Code, Message: expected.Message}})
			return
		}
	}
	slog.Error("unexpected error", "error", err)
	writeJSON(w, http.StatusInternalServerError,
		errorResponse{errorDetail{Code: codeInternal, Message: "Something went wrong"}})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	// The status is already sent, so a failure can only be logged.
	if err := json.MarshalWrite(w, body); err != nil {
		slog.Warn("write response", "error", err)
	}
}
