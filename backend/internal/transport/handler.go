package transport

import (
	"encoding/json/v2"
	"errors"
	"io/fs"
	"net/http"

	"calculator/internal/domain"
)

const maxBodyBytes = 4 << 10

// Calculator runs one operation on decimal strings.
type Calculator interface {
	Calculate(operation string, operands []string) (string, error)
}

type calculateResponse struct {
	Result string `json:"result"`
}

// newHandler serves only the API when static is nil.
func newHandler(calculator Calculator, static fs.FS) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/v1/operations/{operation}", calculate(calculator))
	mux.HandleFunc("/api/v1/operations/{operation}", methodNotAllowed("POST"))
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
	mux.HandleFunc("/healthz", methodNotAllowed("GET, HEAD"))
	if static == nil {
		mux.HandleFunc("/", pathNotFound)
		return mux
	}
	mux.HandleFunc("/api/", pathNotFound)
	mux.HandleFunc("/", serveStatic(static))
	return mux
}

func calculate(calculator Calculator) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		operands, err := decodeOperands(w, r)
		if err != nil {
			writeError(w, err)
			return
		}
		result, err := calculator.Calculate(r.PathValue("operation"), operands)
		if err != nil {
			writeError(w, err)
			return
		}
		writeJSON(w, http.StatusOK, calculateResponse{Result: result})
	}
}

func decodeOperands(w http.ResponseWriter, r *http.Request) ([]string, error) {
	// Pointers tell a null operand from an empty string.
	var request struct {
		Operands []*string `json:"operands"`
	}
	body := http.MaxBytesReader(w, r.Body, maxBodyBytes)
	if err := json.UnmarshalRead(body, &request, json.RejectUnknownMembers(true)); err != nil {
		if _, tooLarge := errors.AsType[*http.MaxBytesError](err); tooLarge {
			return nil, invalidRequest("Request body is larger than 4 KiB")
		}
		return nil, invalidRequest("Request body must be a JSON object with an array of strings in \"operands\"")
	}
	if request.Operands == nil {
		return nil, invalidRequest("\"operands\" is required")
	}
	operands := make([]string, len(request.Operands))
	for i, operand := range request.Operands {
		if operand == nil {
			return nil, invalidRequest("Every operand must be a string")
		}
		operands[i] = *operand
	}
	return operands, nil
}

func methodNotAllowed(allow string) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Allow", allow)
		writeError(w, &domain.Error{Code: codeMethodNotAllowed, Message: "Method not allowed"})
	}
}
