package transport

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

var site = fstest.MapFS{
	"index.html":           {Data: []byte("<title>Calculator</title>")},
	"assets/index-1a2b.js": {Data: []byte("start()")},
}

func sendToSite(method, path string) *httptest.ResponseRecorder {
	response := httptest.NewRecorder()
	newHandler(returning("3", nil), site).ServeHTTP(response, httptest.NewRequest(method, path, nil))
	return response
}

func TestStaticFiles(t *testing.T) {
	tests := []struct {
		path, body, contentType, cacheControl string
	}{
		// The page names the hashed files, so it must be checked again on every visit.
		{"/", "<title>Calculator</title>", "text/html", "no-cache"},
		{"/assets/index-1a2b.js", "start()", "text/javascript", "public, max-age=31536000, immutable"},
	}
	for _, tt := range tests {
		t.Run(tt.path, func(t *testing.T) {
			response := sendToSite(http.MethodGet, tt.path)
			if response.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200", response.Code)
			}
			if got := response.Body.String(); got != tt.body {
				t.Errorf("body = %q, want %q", got, tt.body)
			}
			if got := response.Header().Get("Content-Type"); !strings.HasPrefix(got, tt.contentType) {
				t.Errorf("Content-Type = %q, want %s", got, tt.contentType)
			}
			if got := response.Header().Get("Cache-Control"); got != tt.cacheControl {
				t.Errorf("Cache-Control = %q, want %q", got, tt.cacheControl)
			}
		})
	}
}

func TestStaticFilesDoNotHideTheAPI(t *testing.T) {
	response := httptest.NewRecorder()
	request := httptest.NewRequest(http.MethodPost, "/api/v1/operations/add", strings.NewReader(`{"operands":["1","2"]}`))
	newHandler(returning("3", nil), site).ServeHTTP(response, request)
	if got := response.Body.String(); got != `{"result":"3"}` {
		t.Errorf("body = %s", got)
	}
	if got := sendToSite(http.MethodGet, "/healthz").Code; got != http.StatusOK {
		t.Errorf("/healthz status = %d, want 200", got)
	}
}

func TestMissingStaticFile(t *testing.T) {
	// A directory is not listed.
	for _, path := range []string{"/missing.js", "/assets", "/assets/", "/api/", "/api/v1/unknown"} {
		t.Run(path, func(t *testing.T) {
			response := sendToSite(http.MethodGet, path)
			checkError(t, response, http.StatusNotFound, "NOT_FOUND")
			if got := response.Header().Get("Cache-Control"); got != "" {
				t.Errorf("Cache-Control = %q, want none", got)
			}
		})
	}
}

func TestStaticFilesAreReadOnly(t *testing.T) {
	response := sendToSite(http.MethodPost, "/")
	checkError(t, response, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED")
	if got := response.Header().Get("Allow"); got != "GET, HEAD" {
		t.Errorf("Allow = %q, want \"GET, HEAD\"", got)
	}
}

func TestRunRejectsAStaticDirWithoutAPage(t *testing.T) {
	empty := t.TempDir()
	for name, dir := range map[string]string{
		"missing directory": filepath.Join(empty, "missing"),
		"no index.html":     empty,
	} {
		t.Run(name, func(t *testing.T) {
			// Run returns nil at the deadline when it accepts the directory.
			ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
			defer cancel()
			if err := Run(ctx, "127.0.0.1:0", returning("3", nil), dir); err == nil {
				t.Error("Run returned nil, want an error")
			}
		})
	}
}

func TestOpenStaticDirDoesNotFollowLinksOut(t *testing.T) {
	outside := filepath.Join(t.TempDir(), "secret")
	dir := t.TempDir()
	if err := os.WriteFile(outside, []byte("secret"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "index.html"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(dir, "link")); err != nil {
		t.Fatal(err)
	}
	static, err := openStatic(dir)
	if err != nil {
		t.Fatal(err)
	}

	response := httptest.NewRecorder()
	newHandler(returning("3", nil), static).ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/link", nil))

	checkError(t, response, http.StatusNotFound, "NOT_FOUND")
}

// After a rollback the page is older than the copy in the browser, which names scripts that are gone.
func TestAnOlderPageReplacesANewerCachedOne(t *testing.T) {
	built := time.Date(2026, 1, 1, 10, 0, 0, 0, time.UTC)
	rolledBack := fstest.MapFS{"index.html": {Data: []byte("older"), ModTime: built}}
	request := httptest.NewRequest(http.MethodGet, "/", nil)
	request.Header.Set("If-Modified-Since", built.Add(2*time.Hour).Format(http.TimeFormat))
	response := httptest.NewRecorder()

	newHandler(returning("3", nil), rolledBack).ServeHTTP(response, request)

	if response.Code != http.StatusOK || response.Body.String() != "older" {
		t.Errorf("got %d %q, want 200 \"older\"", response.Code, response.Body.String())
	}
}

func TestASlowDownloadOutlivesTheAPIWriteTimeout(t *testing.T) {
	// Larger than the socket buffers, so the server is still writing when the timeout passes.
	script := make([]byte, 32<<20)
	server := httptest.NewUnstartedServer(nil)
	server.Config = newServer(newHandler(returning("3", nil), fstest.MapFS{"assets/index-1a2b.js": {Data: script}}))
	server.Config.WriteTimeout = 50 * time.Millisecond
	server.Start()
	defer server.Close()

	response, err := server.Client().Get(server.URL + "/assets/index-1a2b.js")
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = response.Body.Close() }()
	time.Sleep(200 * time.Millisecond)

	if got, err := io.Copy(io.Discard, response.Body); err != nil || got != int64(len(script)) {
		t.Errorf("read %d bytes and error %v, want %d bytes", got, err, len(script))
	}
}
