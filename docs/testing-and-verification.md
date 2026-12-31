# Testing & Verification Guide

## Automated Test Runner

- Use Node.js built-in `node:test` and `node:assert/strict` (zero extra test framework RAM or install overhead).
- Store backend unit and integration tests under `apps/api/tests/`.

## Mandatory Per-Phase Checks

1. `npm run typecheck` across all workspaces.
2. `npm run build` for `packages/shared`, `apps/api`, and `apps/web` (once created).
3. `npm test` for unit and integration tests.
4. Zero-comment verification scan across `apps/`, `packages/`, and `prototype/`.
5. For any UI change: verify matching changes in `android/`, run `android\gradlew.bat testDebugUnitTest assembleDebug`, copy `android/app/build/outputs/apk/debug/app-debug.apk` to `apps/web/public/downloads/jobboard.apk`, run `npm run build`, and confirm `apps/web/dist/downloads/jobboard.apk` matches the built APK.

## Non-Functional Benchmarks (Phase 4 & Phase 6)

- **Latency**: Measure seeded `GET /api/jobs`, `GET /api/jobs/:id`, `PATCH /api/jobs/:id/status`, `GET /api/companies`, and `GET /api/hrs` endpoints and verify p95 latency is strictly **< 500 ms**.
- **Memory**: Start production server with `node --max-old-space-size=64 apps/api/dist/interfaces/http/server.js`, inspect `GET /api/health` (`rssMb`), and verify runtime RSS remains strictly **< 100 MB**.
