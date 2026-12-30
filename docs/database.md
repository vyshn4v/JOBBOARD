# Database & Migrations Guide

## Connection & Engine

- Engine: Direct local PostgreSQL 19 (`postgresql-x64-19` service) via `DATABASE_URL` in `.env`.
- Driver: `pg` (`Pool` with bounded connections, e.g. `max: 10`, `idleTimeoutMillis: 30000`).
- Migrations: Plain SQL files in `apps/api/src/infrastructure/db/migrations/` executed sequentially by `migrate.ts` and tracked in `schema_migrations`.

## Normalized Tables

Every entity lives in a dedicated table scoped by `user_id` for future multi-user scalability:

1. `users`: `id`, `email` (unique lowercase), `full_name`, `avatar_url`, `drive_folder_id`, `created_at`, `updated_at`.
2. `companies`: `id`, `user_id`, `name` (unique per `user_id` lowercase), `industry`, `location`, `notes`, `created_at`, `updated_at`.
3. `company_websites`: `id`, `user_id`, `company_id`, `url` (unique per `company_id` lowercase), `label`, `is_primary`, `created_at`.
4. `hr_contacts`: `id`, `user_id`, `company_id` (nullable FK), `full_name`, `email` (unique per `user_id` when non-empty), `phone`, `linkedin_url`, `role_title`, `notes`, `created_at`, `updated_at`.
5. `resumes`: `id`, `user_id`, `title`, `file_name`, `mime_type`, `file_size_bytes`, `drive_file_id`, `drive_url`, `created_at`.
6. `job_applications`: `id`, `user_id`, `company_id`, `website_id`, `resume_id`, `job_title`, `job_url`, `status` (CHECK constraint), `applied_at`, `salary_range`, `work_mode`, `location`, `notes`, `cautioned_at`, `caution_reason`, `source` (`'web'` | `'muse'`), `external_ref` (unique per `user_id` lowercase when non-empty), `promoted_at`, `archived_at`, `created_at`, `updated_at` (live applications only).
7. `job_application_hrs`: `job_application_id`, `hr_contact_id`, `is_primary`, `created_at` (many-to-many join supporting multiple HRs per live job application).
8. `job_application_drafts`: `id`, `user_id`, `company_id`, `website_id`, `resume_id`, `job_title`, `job_url`, `status` (CHECK constraint), `applied_at`, `salary_range`, `work_mode`, `location`, `notes`, `source` (`'web'` | `'muse'`), `external_ref` (unique per `user_id` lowercase when non-empty), `archived_at`, `created_at`, `updated_at` (separate staging table for unpromoted drafts).
9. `job_application_draft_hrs`: `draft_id`, `hr_contact_id`, `is_primary`, `created_at` (many-to-many join supporting multiple HRs per draft).
10. `application_status_history`: `id`, `job_application_id`, `from_status`, `to_status`, `changed_at`.
11. `auth_sessions`: `id`, `user_id`, `encrypted_access_token`, `encrypted_refresh_token`, `access_token_expires_at`, `created_at`, `expires_at`.

## Query & Transaction Rules

- Always parameterize SQL values (`$1`, `$2`, ...). Never interpolate user values into SQL strings.
- Always filter queries by `user_id = $1` to preserve tenant isolation.
- Use `BEGIN` / `COMMIT` / `ROLLBACK` transactions when:
  - Creating a job application with inline company, website, HRs, or initial status history.
  - Updating job application status (`job_applications` + `application_status_history`).
  - Auto-rejecting stale live applications (`applied_at < CURRENT_DATE - 60`, `archived_at IS NULL`, `status NOT IN ('REJECTED', 'WITHDRAWN')`) using `FOR UPDATE` locks and the `job_applications_open_applied_idx` partial index.
- Avoid N+1 queries: fetch table lists using single indexed `JOIN` + `COALESCE(json_agg(...), '[]')` aggregations.
