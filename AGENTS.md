# JOBBOARD Agent Harness

This file defines mandatory operating rules for every coding agent working in this repository. Follow these rules and the linked topic guides in `docs/` consistently on every task.

## Project Summary

- **Name**: JOBBOARD
- **Stack**: TypeScript npm-workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), Node.js Clean Architecture backend, React + Vite frontend, PostgreSQL 19 (direct connection), Google OAuth 2.0 + Google Drive API.
- **Core Purpose**: Log job applications with normalized tables for users, companies, company websites, HR contacts (multiple per company and per job), resume references (stored in Google Drive), and status history.
- **Access Gate**: Restricted via `ALLOWED_GOOGLE_EMAIL` env (`vyshnavpcnaravoor@gmail.com`) while backed by a scalable `users` table.

## Non-Negotiable Rules

1. **Phase-Gated Execution**: Build strictly one phase at a time. Run automated tests and checks for that phase, report verification results, and wait for explicit user approval before starting the next phase.
2. **Zero Code Comments**: Do NOT write comments (`//`, `/* */`, `<!-- -->`, `--`) in any source, SQL, CSS, HTML, or test file under `apps/`, `packages/`, or `prototype/`. Write self-documenting names, small single-purpose functions, and explicit types instead.
3. **RAM Under 100 MB**: Production runtime (`node --max-old-space-size=64`) MUST stay under **100 MB RSS**. Never add `googleapis`, Prisma, TypeORM, Express, `busboy`, `multer`, or runtime TS loaders (`tsx`). Stream or offload file bytes directly from browser to Google Drive.
4. **Latency Under 500 ms**: Database-backed API routes MUST respond well under **500 ms** using single indexed SQL `JOIN` queries and a persistent `pg` pool.
5. **Clean Architecture Boundaries**: Dependencies flow strictly inward (`interfaces` / `infrastructure` -> `application` -> `domain`). Domain and Application layers never import `pg`, `node:http`, or `process.env`.
6. **UI Prototype Parity**: Match the approved visual layout, flows, and accessibility rules demonstrated in `prototype/` and `docs/ui-guidelines.md`.
7. **Mobile UI Parity & APK Attachment**: Every web UI change MUST also be implemented in the Android mobile app (`android/`). After mobile UI changes, rebuild the Android APK (`android\gradlew.bat assembleDebug`), copy `android/app/build/outputs/apk/debug/app-debug.apk` to `apps/web/public/downloads/jobboard.apk`, and rebuild `apps/web` so the latest APK is attached and downloadable from `/downloads/jobboard.apk` in the web UI.

## Harness Documentation Index

Read the relevant guide(s) in `docs/` before writing or modifying code:

- [Architecture & Monorepo](docs/architecture.md)
- [Coding Standards](docs/coding-standards.md)
- [Database & Migrations](docs/database.md)
- [API, Auth & Google Drive](docs/api-and-security.md)
- [UI & Accessibility Guidelines](docs/ui-guidelines.md)
- [Testing & Verification](docs/testing-and-verification.md)
- [Phase Workflow](docs/workflow.md)
