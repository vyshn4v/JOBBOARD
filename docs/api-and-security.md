# API, Auth & Google Drive Security Guide

## Authentication & Single-Email Gate

- Flow: Google OAuth 2.0 Authorization Code + PKCE (`S256`) + `state` CSRF cookie.
- Scopes: `openid email profile https://www.googleapis.com/auth/drive` when `GOOGLE_DRIVE_FOLDER_ID` targets a pre-existing Drive folder in `.env` (or `https://www.googleapis.com/auth/drive.file` when creating/managing `JOBBOARD Resumes`), with `access_type=offline` (consent is prompted once on initial scope grant and skipped on repeat logins unless `?consent=1` is passed).
- Gate check: Verify `email_verified === true` and, when `ALLOWED_GOOGLE_EMAIL` is set, enforce `email.trim().toLowerCase() === ALLOWED_GOOGLE_EMAIL.trim().toLowerCase()` (`vyshnavpcnaravoor@gmail.com`). Reject mismatches with HTTP `403`.
- Token storage: Encrypt OAuth access and refresh tokens using AES-256-GCM (`SESSION_SECRET`) before writing to `auth_sessions`.
- Browser cookie: Issue only an HMAC-SHA256 signed session ID (`jobboard_sid`) with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in production HTTPS.

## Direct Browser-to-Drive Resume Upload Flow

1. Client posts `{ fileName, mimeType, fileSizeBytes }` to `POST /api/resumes/upload-session`.
2. Backend validates MIME allowlist (`application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`) and size limit (`<= 10 MB`).
3. Backend ensures Drive folder ID (checking `GOOGLE_DRIVE_FOLDER_ID` env, then `users.drive_folder_id`, or creating `JOBBOARD Resumes` via Drive v3 and persisting its ID on `users`).
4. Backend refreshes OAuth access token if expired, calls `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,webViewLink,mimeType,size` with `Origin` matching the validated origin, and returns `{ uploadUrl, folderId }` (`Location` header) to the browser.
5. Browser executes `PUT <uploadUrl>` directly to Google Drive without receiving any Bearer token.
6. Browser sends `POST /api/resumes` with `{ title, driveFileId, fileName, mimeType, fileSizeBytes }` (or `{ title, driveUrl }` for manual Drive link), and backend verifies/retrieves `webViewLink` from Drive v3 before saving in `resumes`.

## API Endpoint Conventions

- `GET /api/health`: DB ping and `process.memoryUsage().rss` telemetry.
- `GET /api/auth/google`, `GET /api/auth/google/callback`, `GET /api/auth/me`, `POST /api/auth/logout`.
- `GET /api/drive/folder`, `POST /api/drive/folder`.
- `GET /api/jobs`, `GET /api/jobs/:id`, `POST /api/jobs`, `PATCH /api/jobs/:id`, `PATCH /api/jobs/:id/draft`, `POST /api/jobs/:id/promote`, `PATCH /api/jobs/:id/status`, `DELETE /api/jobs/:id/draft`.
- `GET /api/muse/lookup`, `GET /api/muse/drafts`, `GET /api/muse/drafts/:id`, `POST /api/muse/drafts`, `PATCH /api/muse/drafts/:id`, `GET /api/muse/locations/match`, `GET /api/muse/locations/countries`, `GET /api/muse/locations/countries/:countryIso2/states`, `GET /api/muse/locations/countries/:countryIso2/states/:stateIso2/cities` (accepts scoped `MUSE_API_KEY` via `X-API-Key` or `Authorization: Bearer`, timing-safe SHA-256 verification, strictly sandboxed to `/api/muse/*`; browser session cookies also work on `/api/muse/*`, while `MUSE_API_KEY` is rejected everywhere else). See [Muse API Integration Guide](muse-api.md) for the complete field-by-field contract and location matching workflow.
- `GET /api/companies`, `GET /api/companies/:id`, `POST /api/companies`, `PATCH /api/companies/:id`.
- `GET /api/websites`, `POST /api/companies/:id/websites`, `DELETE /api/websites/:id`.
- `GET /api/hrs`, `POST /api/hrs`, `PATCH /api/hrs/:id`, `DELETE /api/hrs/:id`.
- `GET /api/resumes`, `POST /api/resumes/upload-session`, `POST /api/resumes`.

## Draft Applications & Promotion Rules

- Drafts live in dedicated tables (`job_application_drafts` and `job_application_draft_hrs`) with `source` (`'web'` | `'muse'`) and optional unique `external_ref` checked across both drafts and live applications.
- Default `GET /api/jobs` reads `job_applications`; pass `?draft=true` to list `job_application_drafts`.
- `POST /api/muse/drafts` forces `source = 'muse'`, inserts into `job_application_drafts`, defaults `status` to `'SAVED'`, skips `application_status_history`, and rejects raw `newResume.driveFileId` without `driveUrl` for API-key callers.
- `POST /api/jobs/:id/promote` requires a valid owned `resume_id` (returning `400 VALIDATION` if missing), atomically moves the row from `job_application_drafts` (preserving its `id`) into `job_applications` with `promoted_at = NOW()`, copies HR links to `job_application_hrs`, writes the initial `application_status_history` entry, backfills `job_application_notes` when `notes` is non-empty, and deletes the draft row.
- `DELETE /api/jobs/:id/draft` (session auth only) permanently deletes a draft from `job_application_drafts` while preserving companies, HR contacts, and Drive resumes. Live applications in `job_applications` cannot be deleted (archive them instead).

## Automatic Stale Application Rejection

- Live, non-archived applications in `job_applications` whose `applied_at` is strictly more than 60 days old (`applied_at < CURRENT_DATE - 60`) and whose status is neither `REJECTED` nor `WITHDRAWN` automatically transition to `REJECTED` with a matching `application_status_history` row (`from_status` -> `'REJECTED'`).
- `WITHDRAWN` and `REJECTED` applications remain unchanged; day 60 stays open and day 61 auto-rejects; drafts in `job_application_drafts` and archived applications are excluded.
- Sweeps run atomically once per day between `02:00` and `04:00` local time (`HN_DIGEST_TIMEZONE`, default `Asia/Kolkata`) via `StaleApplicationScheduler`, invalidating affected users' cached workspace scopes (`jobs`, `companies`, `hrs`, `resumes`). API reads on `GET /api/jobs` do not trigger the sweep.
