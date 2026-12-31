FROM oven/bun:1.5.0-alpine AS frontend
WORKDIR /src
COPY frontend/package.json frontend/bun.lock frontend/bunfig.toml ./
RUN bun install --frozen-lockfile
COPY frontend/ ./
RUN bun run build

FROM golang:1.27.5-alpine AS backend
WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /server ./cmd/server

# static-debian13:nonroot. Distroless has no version tags, so the digest pins it.
FROM gcr.io/distroless/static-debian13@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=backend /server /server
COPY --from=frontend /src/dist /static
ENV STATIC_DIR=/static
USER nonroot
EXPOSE 8080
ENTRYPOINT ["/server"]
