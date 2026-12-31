.DEFAULT_GOAL := help
FRONTEND := bun run --silent --cwd frontend
IMAGE := calculator
E2E := bun run --silent --cwd e2e

CHECKS := check-go check-go-mod check-types check-lint check-format check-dead-code check-parser \
	check-e2e-types check-e2e-lint check-e2e-format check-e2e-dead-code

.PHONY: help install dev dev-api dev-web check $(CHECKS) test test-go test-web test-guards e2e build generate docker-build docker

help: ## List the commands
	@grep -hE '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  %-12s %s\n", $$1, $$2}'

install: ## Install frontend and e2e dependencies
	bun install --frozen-lockfile --cwd frontend
	bun install --frozen-lockfile --cwd e2e

dev: ## Run the API on :8080 and Vite on :5173
	@$(MAKE) --no-print-directory --jobs=2 dev-api dev-web

dev-api:
	cd backend && go run ./cmd/server

dev-web:
	$(FRONTEND) dev

check: ## Lint, format, types, dead code and generated parser; reports every failure
	@$(MAKE) --no-print-directory --keep-going --jobs=4 --output-sync=target $(CHECKS)

# go build comes first: it explains an import cycle, golangci-lint does not.
check-go:
	cd backend && go build ./... && golangci-lint run ./...

check-go-mod:
	cd backend && go mod tidy -diff

check-types check-lint check-format check-dead-code:
	$(FRONTEND) $(@:check-%=check:%)

# e2e/ uses the tools and the config of the frontend.
check-e2e-types check-e2e-lint check-e2e-format check-e2e-dead-code:
	$(E2E) $(@:check-e2e-%=check:%)

check-parser:
	scripts/check-parser.sh

test: ## Go tests with the race detector, plus Vitest
	@$(MAKE) --no-print-directory --keep-going --jobs=2 --output-sync=target test-go test-web

# -count=1 skips the cache: Go does not notice changes in contract/, which is outside its module.
test-go:
	cd backend && go test -race -count=1 ./...

test-web:
	$(FRONTEND) test

test-guards: ## Prove that make check rejects planted violations
	scripts/test-guards.sh

e2e: build ## Build the app, then run Playwright against the real server
	$(E2E) playwright install --only-shell chromium
	$(E2E) test

build:
	$(FRONTEND) build
	cd backend && go build -o bin/server ./cmd/server

generate: ## Rebuild the parser from expression.peggy
	$(FRONTEND) generate

docker-build:
	docker build --tag $(IMAGE) .

docker: docker-build ## Build and run the image on :8080
	docker run --rm --publish 8080:8080 $(IMAGE)
