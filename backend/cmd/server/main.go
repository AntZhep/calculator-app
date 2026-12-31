// Command server runs the calculator API.
package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"calculator/internal/service"
	"calculator/internal/transport"
)

const address = ":8080"

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	slog.Info("starting server", "address", address)
	if err := transport.Run(ctx, address, service.Calculator{}, os.Getenv("STATIC_DIR")); err != nil {
		slog.Error("server stopped", "error", err)
		os.Exit(1)
	}
}
