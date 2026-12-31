package transport

import (
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"strings"
	"time"

	"calculator/internal/domain"
)

const indexPage = "index.html"

// openStatic opens the built frontend. Links that lead out of dir are not followed.
func openStatic(dir string) (fs.FS, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, fmt.Errorf("open static files: %w", err)
	}
	if _, err := root.Stat(indexPage); err != nil {
		return nil, errors.Join(fmt.Errorf("open static files in %s: %w", dir, err), root.Close())
	}
	return root.FS(), nil
}

func serveStatic(static fs.FS) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// The pattern "GET /" would conflict with "/api/", so the method is checked here.
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			methodNotAllowed("GET, HEAD")(w, r)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/")
		if name == "" {
			name = indexPage
		}
		if info, err := fs.Stat(static, name); err != nil || info.IsDir() {
			pathNotFound(w, r)
			return
		}
		// Vite puts a hash of the content into every name under assets/.
		if strings.HasPrefix(name, "assets/") {
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		} else {
			w.Header().Set("Cache-Control", "no-cache")
			// A rollback makes the page older than the cached copy, and a comparison by date would keep
			// that copy. Without the header the page, which is small, is always sent again.
			r.Header.Del("If-Modified-Since")
		}
		// A script takes longer than an API reply on a slow connection. Only a test's writer has no deadline.
		_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(staticWriteTimeout))
		http.ServeFileFS(w, r, static, name)
	}
}

func pathNotFound(w http.ResponseWriter, _ *http.Request) {
	writeError(w, &domain.Error{Code: domain.CodeNotFound, Message: "Path not found"})
}
