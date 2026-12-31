package transport

import (
	"context"
	"io"
	"net"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestServerHasTimeouts(t *testing.T) {
	server := newServer(http.NotFoundHandler())
	timeouts := map[string]time.Duration{
		"ReadHeaderTimeout": server.ReadHeaderTimeout,
		"ReadTimeout":       server.ReadTimeout,
		"WriteTimeout":      server.WriteTimeout,
		"IdleTimeout":       server.IdleTimeout,
	}
	for name, timeout := range timeouts {
		if timeout <= 0 {
			t.Errorf("%s is not set", name)
		}
	}
}

func TestCancellingFinishesRunningRequests(t *testing.T) {
	started, release := make(chan struct{}), make(chan struct{})
	calculator := calculatorFunc(func(string, []string) (string, error) {
		close(started)
		<-release
		return "3", nil
	})
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	stopped := make(chan error, 1)
	go func() { stopped <- serve(ctx, listener, newServer(newHandler(calculator, nil))) }()

	type reply struct {
		body string
		err  error
	}
	replies := make(chan reply, 1)
	go func() {
		url := "http://" + listener.Addr().String() + "/api/v1/operations/add"
		response, err := http.Post(url, "application/json", strings.NewReader(`{"operands":["1","2"]}`))
		if err != nil {
			replies <- reply{err: err}
			return
		}
		defer func() { _ = response.Body.Close() }()
		body, err := io.ReadAll(response.Body)
		replies <- reply{string(body), err}
	}()

	<-started
	cancel()
	waitUntilRefused(t, listener.Addr().String())
	select {
	case err := <-stopped:
		t.Fatalf("server stopped during a request: %v", err)
	default:
	}
	close(release)

	if got := <-replies; got.err != nil || got.body != `{"result":"3"}` {
		t.Errorf("running request got %q, error %v", got.body, got.err)
	}
	if err := <-stopped; err != nil {
		t.Errorf("serve returned %v, want nil", err)
	}
}

func waitUntilRefused(t *testing.T, address string) {
	t.Helper()
	for deadline := time.Now().Add(5 * time.Second); time.Now().Before(deadline); time.Sleep(5 * time.Millisecond) {
		connection, err := net.Dial("tcp", address)
		if err != nil {
			return
		}
		_ = connection.Close()
	}
	t.Fatal("server still accepts connections after the context was cancelled")
}

func TestRunReportsAnAddressInUse(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = listener.Close() }()

	if err := Run(t.Context(), listener.Addr().String(), returning("3", nil), ""); err == nil {
		t.Error("Run returned nil, want an error")
	}
}
