# Architecture & Monorepo Guide

## Monorepo Workspaces

- `packages/shared`: Shared TypeScript constants (`ApplicationStatus`) and request/response DTO contracts. Zero runtime dependencies.
- `apps/api`: Node.js backend compiled via `tsc` to `dist/`. Serves both `/api/*` endpoints and static `apps/web/dist` assets in production.
- `apps/web`: React + Vite SPA compiled to `apps/web/dist`.
- `prototype/`: Standalone static interactive UI prototype used as the visual and UX specification.

## Backend Clean Architecture (`apps/api/src/`)

Keep strict layer separation:

1. `domain/`
   - `entities/`: Pure TypeScript domain models (`User`, `Company`, `CompanyWebsite`, `HrContact`, `Resume`, `JobApplication`, `AuthSession`).
   - `errors/`: `DomainError` typed error codes (`VALIDATION`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `EXTERNAL_SERVICE`).
   - `repositories/`: Port interfaces defining data persistence contracts.
   - `services/`: Port interfaces for Google OAuth, Google Drive, and encryption (`GoogleOAuthPort`, `DriveStoragePort`, `TokenCipherPort`).
2. `application/`
   - `useCases/<feature>/`: Single-purpose use case classes orchestrating domain entities and ports (`Execute` pattern). No SQL, HTTP, or `fetch` logic here.
3. `infrastructure/`
   - `config/`: Typed environment validation (`env.ts`) using Node's native `process.loadEnvFile`.
   - `db/`: `pg` connection pool, migration runner (`migrate.ts`), SQL migrations (`migrations/*.sql`), and concrete SQL repository implementations.
   - `google/`: Minimal native `fetch` clients for Google OAuth 2.0 and Google Drive v3.
   - `security/`: `AesGcmCipher` and `CookieSigner` using `node:crypto`.
4. `interfaces/http/`
   - `router.ts`, `context.ts`, `server.ts`, `staticFiles.ts`, `middleware/`, `controllers/`.
   - Controllers validate transport input, invoke one use case, and map domain entities/errors to HTTP responses.

## Frontend Architecture (`apps/web/src/`)

- `api/`: Typed `fetch` wrappers (`credentials: 'include'`), grouped by resource (`authApi`, `jobsApi`, `companiesApi`, `hrsApi`, `resumesApi`).
- `types/`: Re-exported `@jobboard/shared` contracts and UI-specific view state types.
- `hooks/`: Reusable data and auth hooks.
- `components/`: Pure presentational and composite components grouped by `layout/`, `common/`, `jobs/`, `companies/`, `hrs/`.
- `pages/`: Route-level views (`LoginPage`, `ApplicationsPage`, `LogApplicationPage`, `ApplicationDetailsPage`, `CompaniesPage`, `HrContactsPage`).
- `styles/`: Modular plain CSS files (`tokens.css`, `global.css`, `table.css`, `forms.css`).
