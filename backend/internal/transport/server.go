package transport

import (
	"context"
	"errors"
	"io/fs"
	"net"
	"net/http"
	"time"
)

const (
	readTimeout        = 5 * time.Second
	writeTimeout       = 10 * time.Second
	staticWriteTimeout = 2 * time.Minute
	idleTimeout        = 60 * time.Second
	shutdownTimeout    = 10 * time.Second
)

// Run serves the API on address until ctx is cancelled, then lets running requests finish.
// It also serves the built frontend from staticDir, unless that is empty.
func Run(ctx context.Context, address string, calculator Calculator, staticDir string) error {
	var static fs.FS
	if staticDir != "" {
		var err error
		if static, err = openStatic(staticDir); err != nil {
			return err
		}
	}
	listener, err := net.Listen("tcp", address)
	if err != nil {
		return err
	}
	return serve(ctx, listener, newServer(newHandler(calculator, static)))
}

func newServer(handler http.Handler) *http.Server {
	return &http.Server{
		Handler:           handler,
		ReadHeaderTimeout: readTimeout,
		ReadTimeout:       readTimeout,
		WriteTimeout:      writeTimeout,
		IdleTimeout:       idleTimeout,
	}
}

func serve(ctx context.Context, listener net.Listener, server *http.Server) error {
	failed := make(chan error, 1)
	go func() { failed <- server.Serve(listener) }()

	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
	}

	// ctx is already cancelled, so the shutdown needs its own deadline.
	shutdownCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), shutdownTimeout)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		return errors.Join(err, server.Close())
	}
	return nil
}
