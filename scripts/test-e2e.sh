#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="${ROOT_DIR}/compose.yaml"

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker is not installed or not in PATH." >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "Error: docker compose plugin is not available." >&2
  exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "Error: curl is not installed or not in PATH." >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm is not installed or not in PATH." >&2
  exit 1
fi

PROJECT_NAME="tavern-e2e-$(date +%Y%m%d%H%M%S)-$$"
WEB_PORT="${E2E_WEB_PORT:-18080}"
TAVERN_TEST_URL="http://127.0.0.1:${WEB_PORT}"
READY_TIMEOUT="${E2E_READY_TIMEOUT:-60}"
READY_URL="${TAVERN_TEST_URL}/api/v1/menu"

cleanup() {
  local exit_code=$?
  trap - EXIT INT TERM
  echo "Cleaning up isolated test stack (${PROJECT_NAME})..."
  WEB_PORT="${WEB_PORT}" docker compose -f "${COMPOSE_FILE}" -p "${PROJECT_NAME}" down -v --remove-orphans || true
  exit "${exit_code}"
}

trap cleanup EXIT INT TERM

echo "Starting isolated test stack (${PROJECT_NAME}) on ${TAVERN_TEST_URL}..."
if ! WEB_PORT="${WEB_PORT}" docker compose -f "${COMPOSE_FILE}" -p "${PROJECT_NAME}" up -d --build --wait; then
  echo "Error: failed to start isolated test stack (${PROJECT_NAME})." >&2
  WEB_PORT="${WEB_PORT}" docker compose -f "${COMPOSE_FILE}" -p "${PROJECT_NAME}" logs --tail=100 >&2 || true
  exit 1
fi

echo "Waiting for ${READY_URL} to return HTTP 200 (timeout: ${READY_TIMEOUT}s)..."
deadline=$((SECONDS + READY_TIMEOUT))
ready=0
http_code=""

while (( SECONDS < deadline )); do
  http_code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "${READY_URL}" || true)"
  if [[ "${http_code}" == "200" ]]; then
    ready=1
    break
  fi
  sleep 1
done

if [[ "${ready}" -ne 1 ]]; then
  echo "Error: timed out waiting for ${READY_URL} (last HTTP status: ${http_code:-none})." >&2
  WEB_PORT="${WEB_PORT}" docker compose -f "${COMPOSE_FILE}" -p "${PROJECT_NAME}" logs --tail=100 >&2 || true
  exit 1
fi

echo "Running Playwright E2E tests against ${TAVERN_TEST_URL}..."
(cd "${ROOT_DIR}/frontend" && TAVERN_TEST_URL="${TAVERN_TEST_URL}" npm run test:e2e)
