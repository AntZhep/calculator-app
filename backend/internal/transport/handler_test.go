package transport

import (
	"bytes"
	"encoding/json/v2"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"calculator/internal/domain"
)

type calculatorFunc func(operation string, operands []string) (string, error)

func (f calculatorFunc) Calculate(operation string, operands []string) (string, error) {
	return f(operation, operands)
}

func returning(result string, err error) Calculator {
	return calculatorFunc(func(string, []string) (string, error) { return result, err })
}

func send(calculator Calculator, method, path, body string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	newHandler(calculator, nil).ServeHTTP(response, request)
	return response
}

// checkError fails the test unless the response has the JSON error shape and nothing else.
func checkError(t *testing.T, response *httptest.ResponseRecorder, status int, code string) {
	t.Helper()
	if response.Code != status {
		t.Errorf("status = %d, want %d", response.Code, status)
	}
	if got := response.Header().Get("Content-Type"); got != "application/json" {
		t.Errorf("Content-Type = %q, want application/json", got)
	}
	var body struct {
		Error struct {
			Code    string `json:"code"`
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &body, json.RejectUnknownMembers(true)); err != nil {
		t.Fatalf("body %q: %v", response.Body, err)
	}
	if body.Error.Code != code {
		t.Errorf("code = %q, want %q", body.Error.Code, code)
	}
	if body.Error.Message == "" {
		t.Error("message is empty")
	}
}

func TestCalculateReturnsResult(t *testing.T) {
	var gotOperation string
	var gotOperands []string
	calculator := calculatorFunc(func(operation string, operands []string) (string, error) {
		gotOperation, gotOperands = operation, operands
		return "0.3", nil
	})

	response := send(calculator, http.MethodPost, "/api/v1/operations/add", `{"operands":["0.1","0.2"]}`)

	if response.Code != http.StatusOK {
		t.Errorf("status = %d, want 200", response.Code)
	}
	if got := response.Header().Get("Content-Type"); got != "application/json" {
		t.Errorf("Content-Type = %q, want application/json", got)
	}
	if got := response.Body.String(); got != `{"result":"0.3"}` {
		t.Errorf("body = %s", got)
	}
	if gotOperation != "add" || !slices.Equal(gotOperands, []string{"0.1", "0.2"}) {
		t.Errorf("calculated %q %q", gotOperation, gotOperands)
	}
}

func TestInvalidRequest(t *testing.T) {
	tests := []struct {
		name string
		body string
	}{
		{"empty body", ``},
		{"malformed JSON", `{"operands":["1","2"]`},
		{"text after the object", `{"operands":["1","2"]} x`},
		{"unknown field", `{"operands":["1","2"],"precision":3}`},
		{"field in the wrong case", `{"Operands":["1","2"]}`},
		{"not an object", `["1","2"]`},
		{"null body", `null`},
		{"missing operands", `{}`},
		{"null operands", `{"operands":null}`},
		{"operands not an array", `{"operands":"1"}`},
		{"number operand", `{"operands":[1,2]}`},
		{"null operand", `{"operands":["1",null]}`},
		{"body over 4 KiB", paddedBody(4097)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			response := send(returning("3", nil), http.MethodPost, "/api/v1/operations/add", tt.body)
			checkError(t, response, http.StatusBadRequest, "INVALID_REQUEST")
		})
	}
}

func TestBodyOfExactly4KiBIsAccepted(t *testing.T) {
	response := send(returning("3", nil), http.MethodPost, "/api/v1/operations/add", paddedBody(4096))
	if response.Code != http.StatusOK {
		t.Errorf("status = %d, want 200", response.Code)
	}
}

func paddedBody(size int) string {
	const body = `{"operands":["1","2"]}`
	return body + strings.Repeat(" ", size-len(body))
}

func TestCalculatorErrors(t *testing.T) {
	tests := []struct {
		code   domain.Code
		status int
	}{
		{domain.CodeInvalidOperand, http.StatusBadRequest},
		{domain.CodeNotFound, http.StatusNotFound},
		{domain.CodeDivisionByZero, http.StatusUnprocessableEntity},
		{domain.CodeNegativeSqrt, http.StatusUnprocessableEntity},
		{domain.CodeUndefinedResult, http.StatusUnprocessableEntity},
		{domain.CodeResultOutOfRange, http.StatusUnprocessableEntity},
	}
	for _, tt := range tests {
		t.Run(string(tt.code), func(t *testing.T) {
			err := fmt.Errorf("wrapped: %w", &domain.Error{Code: tt.code, Message: "Readable text"})
			response := send(returning("", err), http.MethodPost, "/api/v1/operations/divide", `{"operands":["1","2"]}`)
			checkError(t, response, tt.status, string(tt.code))
			if strings.Contains(response.Body.String(), "wrapped") {
				t.Errorf("body %s contains the wrapping text", response.Body)
			}
		})
	}
}

func TestInternalErrorIsLoggedAndNotExposed(t *testing.T) {
	tests := []struct {
		name string
		err  error
	}{
		{"not a domain error", errors.New("secret detail")},
		{"domain error with an unknown code", &domain.Error{Code: "NEW_CODE", Message: "secret detail"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var log bytes.Buffer
			previous := slog.Default()
			slog.SetDefault(slog.New(slog.NewTextHandler(&log, nil)))
			t.Cleanup(func() { slog.SetDefault(previous) })

			response := send(returning("", tt.err), http.MethodPost, "/api/v1/operations/add", `{"operands":["1","2"]}`)

			checkError(t, response, http.StatusInternalServerError, "INTERNAL")
			if strings.Contains(response.Body.String(), "secret detail") {
				t.Errorf("body %s exposes the error", response.Body)
			}
			if !strings.Contains(log.String(), "secret detail") {
				t.Errorf("log %q does not have the error", log.String())
			}
		})
	}
}

func TestUnknownPath(t *testing.T) {
	for _, path := range []string{"/", "/api/", "/api/v1/unknown", "/api/v1/operations/", "/api/v1/operations/add/extra"} {
		for _, method := range []string{http.MethodGet, http.MethodPost} {
			t.Run(method+" "+path, func(t *testing.T) {
				response := send(returning("3", nil), method, path, `{"operands":["1","2"]}`)
				checkError(t, response, http.StatusNotFound, "NOT_FOUND")
			})
		}
	}
}

func TestMethodNotAllowed(t *testing.T) {
	tests := []struct {
		method, path, allow string
	}{
		{http.MethodGet, "/api/v1/operations/add", "POST"},
		{http.MethodPut, "/api/v1/operations/add", "POST"},
		{http.MethodDelete, "/api/v1/operations/add", "POST"},
		{http.MethodPost, "/healthz", "GET, HEAD"},
	}
	for _, tt := range tests {
		t.Run(tt.method+" "+tt.path, func(t *testing.T) {
			response := send(returning("3", nil), tt.method, tt.path, "")
			checkError(t, response, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED")
			if got := response.Header().Get("Allow"); got != tt.allow {
				t.Errorf("Allow = %q, want %q", got, tt.allow)
			}
		})
	}
}

func TestHealthz(t *testing.T) {
	response := send(returning("", nil), http.MethodGet, "/healthz", "")
	if response.Code != http.StatusOK {
		t.Errorf("status = %d, want 200", response.Code)
	}
}
