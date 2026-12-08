# Coding Standards

## Zero Comments Rule

- Do NOT place comments (`//`, `/* ... */`, `<!-- ... -->`, `-- ...`) in any `.ts`, `.tsx`, `.js`, `.css`, `.html`, or `.sql` file.
- Express intent through clear file names, descriptive function/variable names, explicit types, and short focused functions.

## TypeScript & Module Discipline

- Enable `strict: true`, `noUncheckedIndexedAccess: true`, and `exactOptionalPropertyTypes: true` where practical.
- Use ESM (`"type": "module"`, `.js` extensions on relative TypeScript imports in `packages/shared` and `apps/api`).
- Never use `any`; define explicit interfaces or narrow `unknown` with type guards.
- Avoid duplicating validation or mapping logic; extract shared helpers in the appropriate layer or in `packages/shared`.

## Function & Error Style

- Keep functions small and single-purpose with shallow nesting and early returns.
- Throw `DomainError` from `domain/` and `application/` layers; map `DomainError.code` centrally in the HTTP error handler (`VALIDATION` -> 400, `UNAUTHORIZED` -> 401, `FORBIDDEN` -> 403, `NOT_FOUND` -> 404, `CONFLICT` -> 409, `EXTERNAL_SERVICE` -> 502).
- Validate external inputs (request bodies, query params, Drive responses, OAuth profiles) at the boundary before passing into use cases.

## Dependency & Memory Discipline

- Prefer Node.js built-ins (`node:http`, `node:crypto`, `node:fs`, `node:path`, `node:test`, `fetch`, `process.loadEnvFile`) over npm packages.
- Never install `googleapis`, ORMs (`prisma`, `typeorm`, `sequelize`), `express`, `dotenv`, `axios`, `lodash`, or runtime TypeScript runners for production.
- Never load uploaded resume file buffers into Node.js memory; use pre-authorized resumable upload URLs so the browser uploads directly to Google Drive.
