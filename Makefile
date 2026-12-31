.DEFAULT_GOAL := help
FRONTEND := bun run --silent --cwd frontend

CHECKS := check-go check-go-mod check-types check-lint check-format check-dead-code check-parser

.PHONY: help install dev dev-api dev-web check $(CHECKS) test test-go test-web test-guards e2e generate docker

help: ## List the commands
	@grep -hE '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  %-12s %s\n", $$1, $$2}'

install: ## Install frontend dependencies
	bun install --frozen-lockfile --cwd frontend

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

e2e: ## Run Playwright against the real server
	@echo "make e2e arrives in Phase 5 of PLAN.md" >&2; exit 1

generate: ## Rebuild the parser from expression.peggy
	$(FRONTEND) generate

docker: ## Build and run the image on :8080
	@echo "make docker arrives in Phase 5 of PLAN.md" >&2; exit 1
