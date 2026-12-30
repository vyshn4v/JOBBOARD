import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { PoolClient } from 'pg';
import { runMigrations, type MigrationPool } from '../src/infrastructure/db/migrate.js';
import { PgDatabaseHealthAdapter, withTransaction } from '../src/infrastructure/db/pool.js';

function createFakeMigrationPool(appliedNames: string[], failOnSqlMatch?: string) {
  const executed: string[] = [];
  let released = false;

  const client = {
    async query(sql: string, params?: unknown[]) {
      executed.push(sql.trim());
      if (failOnSqlMatch && sql.includes(failOnSqlMatch)) {
        throw new Error('Synthetic SQL error');
      }
      if (sql.includes('INSERT INTO schema_migrations') && Array.isArray(params) && typeof params[0] === 'string') {
        appliedNames.push(params[0]);
      }
      return { rows: [] };
    },
    release() {
      released = true;
    }
  } as unknown as PoolClient;

  const pool: MigrationPool = {
    async query(sql: string) {
      executed.push(sql.trim());
      if (sql.includes('SELECT name FROM schema_migrations')) {
        return { rows: appliedNames.map((name) => ({ name })) };
      }
      return { rows: [] };
    },
    async connect() {
      return client;
    }
  };

  return { pool, executed, isReleased: () => released };
}

test('runMigrations applies pending SQL files in sorted order and skips applied ones', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobboard-mig-'));
  try {
    fs.writeFileSync(path.join(tempDir, '002_second.sql'), 'CREATE TABLE two (id INT);');
    fs.writeFileSync(path.join(tempDir, '001_first.sql'), 'CREATE TABLE one (id INT);');
    fs.writeFileSync(path.join(tempDir, 'ignore.txt'), 'not sql');

    const appliedNames = ['001_first.sql'];
    const fake = createFakeMigrationPool(appliedNames);

    const newlyApplied = await runMigrations(fake.pool, tempDir);
    assert.deepEqual(newlyApplied, ['002_second.sql']);
    assert.deepEqual(appliedNames, ['001_first.sql', '002_second.sql']);
    assert.equal(fake.executed.includes('BEGIN'), true);
    assert.equal(fake.executed.includes('COMMIT'), true);
    assert.equal(fake.isReleased(), true);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('withTransaction rolls back and releases client on failure', async () => {
  const fake = createFakeMigrationPool([], 'FAIL_SQL');

  await assert.rejects(async () => {
    await withTransaction(fake.pool, async (client) => {
      await client.query('FAIL_SQL');
    });
  }, /Synthetic SQL error/);

  assert.equal(fake.executed.includes('BEGIN'), true);
  assert.equal(fake.executed.includes('ROLLBACK'), true);
  assert.equal(fake.executed.includes('COMMIT'), false);
  assert.equal(fake.isReleased(), true);
});

test('PgDatabaseHealthAdapter returns not_configured when pool is null', async () => {
  const adapter = new PgDatabaseHealthAdapter(null);
  assert.equal(await adapter.checkConnectivity(), 'not_configured');
});

test('001_initial_schema.sql defines all 9 normalized tables without SQL comments', () => {
  const schemaPath = path.resolve(process.cwd(), 'src/infrastructure/db/migrations/001_initial_schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const expectedTables = [
    'users',
    'companies',
    'company_websites',
    'hr_contacts',
    'resumes',
    'job_applications',
    'job_application_hrs',
    'application_status_history',
    'auth_sessions'
  ];

  for (const table of expectedTables) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`));
  }

  const forbiddenCommentPattern = new RegExp(`-${'-'}|/${'\\*'}`);
  assert.equal(forbiddenCommentPattern.test(sql), false);

  const archiveMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/002_archive_job_applications.sql'
  );
  const archiveSql = fs.readFileSync(archiveMigrationPath, 'utf8');
  assert.match(archiveSql, /ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ/);
  assert.equal(forbiddenCommentPattern.test(archiveSql), false);

  const hrArchiveMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/003_archive_hr_contacts.sql'
  );
  const hrArchiveSql = fs.readFileSync(hrArchiveMigrationPath, 'utf8');
  assert.match(hrArchiveSql, /ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ/);
  assert.equal(forbiddenCommentPattern.test(hrArchiveSql), false);

  const companyArchiveMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/004_archive_companies.sql'
  );
  const companyArchiveSql = fs.readFileSync(companyArchiveMigrationPath, 'utf8');
  assert.match(companyArchiveSql, /ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ/);
  assert.equal(forbiddenCommentPattern.test(companyArchiveSql), false);

  const resumeVersionsMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/005_resume_versions_and_archive.sql'
  );
  const resumeVersionsSql = fs.readFileSync(resumeVersionsMigrationPath, 'utf8');
  assert.match(resumeVersionsSql, /ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1/);
  assert.match(resumeVersionsSql, /ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ/);
  assert.equal(forbiddenCommentPattern.test(resumeVersionsSql), false);

  const leetcodeMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/006_leetcode_tracking.sql'
  );
  const leetcodeSql = fs.readFileSync(leetcodeMigrationPath, 'utf8');
  assert.match(leetcodeSql, /CREATE TABLE IF NOT EXISTS leetcode_catalog_meta/);
  assert.match(leetcodeSql, /CREATE TABLE IF NOT EXISTS leetcode_catalog_questions/);
  assert.match(leetcodeSql, /CREATE TABLE IF NOT EXISTS leetcode_questions/);
  assert.equal(forbiddenCommentPattern.test(leetcodeSql), false);

  const interviewMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/007_interview_bank.sql'
  );
  const interviewSql = fs.readFileSync(interviewMigrationPath, 'utf8');
  assert.match(interviewSql, /CREATE TABLE IF NOT EXISTS interview_questions/);
  assert.match(interviewSql, /CREATE TABLE IF NOT EXISTS interview_tags/);
  assert.match(interviewSql, /CREATE TABLE IF NOT EXISTS interview_question_tags/);
  assert.equal(forbiddenCommentPattern.test(interviewSql), false);

  const hackerNewsMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/008_hacker_news.sql'
  );
  const hackerNewsSql = fs.readFileSync(hackerNewsMigrationPath, 'utf8');
  assert.match(hackerNewsSql, /CREATE TABLE IF NOT EXISTS hacker_news_stories/);
  assert.match(hackerNewsSql, /CREATE TABLE IF NOT EXISTS hacker_news_digest_state/);
  assert.equal(forbiddenCommentPattern.test(hackerNewsSql), false);

  const usefulLinksMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/009_useful_links.sql'
  );
  const usefulLinksSql = fs.readFileSync(usefulLinksMigrationPath, 'utf8');
  assert.match(usefulLinksSql, /CREATE TABLE IF NOT EXISTS useful_links/);
  assert.equal(forbiddenCommentPattern.test(usefulLinksSql), false);

  const usefulLinkSublinksMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/010_useful_link_sublinks.sql'
  );
  const usefulLinkSublinksSql = fs.readFileSync(usefulLinkSublinksMigrationPath, 'utf8');
  assert.match(usefulLinkSublinksSql, /ADD COLUMN IF NOT EXISTS parent_id UUID/);
  assert.match(usefulLinkSublinksSql, /useful_links_no_self_parent/);
  assert.equal(forbiddenCommentPattern.test(usefulLinkSublinksSql), false);

  const takeHomeMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/011_take_home_assignment_status.sql'
  );
  const takeHomeSql = fs.readFileSync(takeHomeMigrationPath, 'utf8');
  assert.match(takeHomeSql, /TAKE_HOME_ASSIGNMENT/);
  assert.match(takeHomeSql, /job_applications_status_chk/);
  assert.equal(forbiddenCommentPattern.test(takeHomeSql), false);

  const hnUnreadMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/012_hacker_news_unread_tracking.sql'
  );
  const hnUnreadSql = fs.readFileSync(hnUnreadMigrationPath, 'utf8');
  assert.match(hnUnreadSql, /ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ/);
  assert.match(hnUnreadSql, /ADD COLUMN IF NOT EXISTS last_sync_error TEXT/);
  assert.equal(forbiddenCommentPattern.test(hnUnreadSql), false);

  const queryPerfMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/013_query_performance_indexes.sql'
  );
  const queryPerfSql = fs.readFileSync(queryPerfMigrationPath, 'utf8');
  assert.match(queryPerfSql, /CREATE EXTENSION IF NOT EXISTS pg_trgm/);
  assert.match(queryPerfSql, /gin_trgm_ops/);
  assert.match(queryPerfSql, /jsonb_path_ops/);
  assert.match(queryPerfSql, /frontend_question_num/);
  assert.match(queryPerfSql, /leetcode_catalog_frontend_num_idx/);
  assert.equal(forbiddenCommentPattern.test(queryPerfSql), false);

  const usefulLinksReadMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/014_useful_links_read_tracking.sql'
  );
  const usefulLinksReadSql = fs.readFileSync(usefulLinksReadMigrationPath, 'utf8');
  assert.match(usefulLinksReadSql, /ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ/);
  assert.match(usefulLinksReadSql, /useful_links_user_parent_read_idx/);
  assert.equal(forbiddenCommentPattern.test(usefulLinksReadSql), false);

  const holdStatusMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/015_hold_application_status.sql'
  );
  const holdStatusSql = fs.readFileSync(holdStatusMigrationPath, 'utf8');
  assert.match(holdStatusSql, /'HOLD'/);
  assert.match(holdStatusSql, /job_applications_status_chk/);
  assert.equal(forbiddenCommentPattern.test(holdStatusSql), false);

  const jobNotesMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/016_job_application_notes.sql'
  );
  const jobNotesSql = fs.readFileSync(jobNotesMigrationPath, 'utf8');
  assert.match(jobNotesSql, /CREATE TABLE IF NOT EXISTS job_application_notes/);
  assert.match(jobNotesSql, /job_application_notes_job_created_idx/);
  assert.match(jobNotesSql, /INSERT INTO job_application_notes/);
  assert.equal(forbiddenCommentPattern.test(jobNotesSql), false);

  const jobCautionMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/017_job_application_caution.sql'
  );
  const jobCautionSql = fs.readFileSync(jobCautionMigrationPath, 'utf8');
  assert.match(jobCautionSql, /ADD COLUMN IF NOT EXISTS cautioned_at TIMESTAMPTZ/);
  assert.match(jobCautionSql, /ADD COLUMN IF NOT EXISTS caution_reason TEXT/);
  assert.match(jobCautionSql, /job_applications_caution_consistency_chk/);
  assert.match(jobCautionSql, /job_applications_user_company_cautioned_idx/);
  assert.equal(forbiddenCommentPattern.test(jobCautionSql), false);

  const hrMethodsMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/018_hr_contact_methods.sql'
  );
  const hrMethodsSql = fs.readFileSync(hrMethodsMigrationPath, 'utf8');
  assert.match(hrMethodsSql, /CREATE TABLE IF NOT EXISTS hr_contact_methods/);
  assert.match(hrMethodsSql, /hr_contact_methods_user_email_lower_uidx/);
  assert.match(hrMethodsSql, /hr_contact_methods_hr_phone_lower_uidx/);
  assert.match(hrMethodsSql, /hr_contact_methods_value_trgm_idx/);
  assert.match(hrMethodsSql, /INSERT INTO hr_contact_methods/);
  assert.equal(forbiddenCommentPattern.test(hrMethodsSql), false);

  const draftsMigrationPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/019_job_application_drafts.sql'
  );
  const draftsSql = fs.readFileSync(draftsMigrationPath, 'utf8');
  assert.match(draftsSql, /ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT FALSE/);
  assert.match(draftsSql, /ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'web'/);
  assert.match(draftsSql, /ADD COLUMN IF NOT EXISTS external_ref TEXT/);
  assert.match(draftsSql, /ADD COLUMN IF NOT EXISTS promoted_at TIMESTAMPTZ/);
  assert.match(draftsSql, /job_applications_source_chk/);
  assert.match(draftsSql, /job_applications_user_external_ref_uidx/);
  assert.match(draftsSql, /job_applications_user_draft_active_idx/);
  assert.match(draftsSql, /job_applications_user_live_active_idx/);
  assert.match(draftsSql, /job_applications_user_job_url_lower_idx/);
  assert.equal(forbiddenCommentPattern.test(draftsSql), false);

  const dropRedundantIdxPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/020_drop_redundant_job_index.sql'
  );
  const dropRedundantIdxSql = fs.readFileSync(dropRedundantIdxPath, 'utf8');
  assert.match(dropRedundantIdxSql, /DROP INDEX IF EXISTS job_applications_user_active_applied_idx/);
  assert.equal(forbiddenCommentPattern.test(dropRedundantIdxSql), false);

  const separateDraftsPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/021_separate_drafts_table.sql'
  );
  const separateDraftsSql = fs.readFileSync(separateDraftsPath, 'utf8');
  assert.match(separateDraftsSql, /CREATE TABLE IF NOT EXISTS job_application_drafts/);
  assert.match(separateDraftsSql, /CREATE TABLE IF NOT EXISTS job_application_draft_hrs/);
  assert.match(separateDraftsSql, /job_application_drafts_user_external_ref_uidx/);
  assert.match(separateDraftsSql, /INSERT INTO job_application_drafts/);
  assert.match(separateDraftsSql, /INSERT INTO job_application_draft_hrs/);
  assert.match(separateDraftsSql, /DELETE FROM job_applications WHERE is_draft = TRUE/);
  assert.match(separateDraftsSql, /DROP COLUMN IF EXISTS is_draft/);
  assert.match(separateDraftsSql, /job_applications_user_active_applied_idx/);
  assert.equal(forbiddenCommentPattern.test(separateDraftsSql), false);

  const autoRejectIdxPath = path.resolve(
    process.cwd(),
    'src/infrastructure/db/migrations/022_auto_reject_stale_applications_index.sql'
  );
  const autoRejectIdxSql = fs.readFileSync(autoRejectIdxPath, 'utf8');
  assert.match(autoRejectIdxSql, /job_applications_open_applied_idx/);
  assert.match(autoRejectIdxSql, /ON job_applications \(applied_at\)/);
  assert.match(autoRejectIdxSql, /archived_at IS NULL AND status NOT IN \('REJECTED', 'WITHDRAWN'\)/);
  assert.equal(forbiddenCommentPattern.test(autoRejectIdxSql), false);
});
