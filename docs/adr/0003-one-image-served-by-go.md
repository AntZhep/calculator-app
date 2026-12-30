# One image, with the frontend served by Go

The project must start with one `docker run`, so a multi-stage Dockerfile builds both parts and the Go
server serves the static files and the API from one process and one origin. Two containers with Docker
Compose would separate the parts more cleanly, but need nginx, CORS or a proxy, and a second command.

## Consequences

- The backend stays usable alone: without `STATIC_DIR` it serves only the API.
- Frontend and backend are released and scaled together.
