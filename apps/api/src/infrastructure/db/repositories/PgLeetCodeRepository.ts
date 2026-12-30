import type {
  ImportSolvedLeetCodeQuestionsResultDto,
  LeetCodeActiveQuestionSummaryDto,
  LeetCodeCatalogQuestionDto,
  LeetCodeCatalogSyncStatusDto,
  LeetCodeDashboardDto,
  LeetCodeDifficulty,
  LeetCodeQuestionDto,
  LeetCodeSearchResponseDto,
  LeetCodeStatus,
  LeetCodeTagDto,
  LeetCodeTagOptionDto,
  LeetCodeTrack,
  LeetCodeUrgency,
  PaginatedResponseDto,
  PaginationParams,
  UpdateLeetCodeQuestionInput
} from '@jobboard/shared';
import type { Pool } from 'pg';
import type { LeetCodeCatalogEntry } from '../../../domain/entities/LeetCodeQuestion.js';
import type {
  ImportSolvedBatchItem,
  LeetCodeBoardFilters,
  LeetCodeCatalogSearchFilters,
  LeetCodeRepository,
  UpsertBoardQuestionParams
} from '../../../domain/repositories/LeetCodeRepository.js';
import { isUuid, requirePool } from '../pool.js';
import { computePagination, toIsoString } from './pgRowMappers.js';

interface SyncMetaRow {
  catalog_count: number;
  remote_total: number;
  latest_frontend_id: string | null;
  last_checked_at: Date | null;
  last_synced_at: Date | null;
}

interface CatalogTagRow {
  name: string;
  slug: string;
  question_count: number;
}

interface CatalogSearchRow {
  frontend_question_id: string;
  title: string;
  title_slug: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  topic_tags: LeetCodeTagDto[];
  ac_rate: string | number | null;
  is_paid_only: boolean;
  board_question_id: string | null;
  board_status: LeetCodeStatus | null;
  is_daily_task: boolean;
  total_matches: number;
}

interface CatalogLookupRow {
  frontend_question_id: string;
  title: string;
  title_slug: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  topic_tags: LeetCodeTagDto[];
  ac_rate: string | number | null;
  is_paid_only: boolean;
}

interface BoardRow {
  id: string;
  frontend_question_id: string | null;
  title: string;
  title_slug: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  topic_tags: LeetCodeTagDto[];
  ac_rate: string | number | null;
  is_paid_only: boolean;
  status: LeetCodeStatus;
  daily_task_date: string | null;
  is_daily_task_today: boolean;
  assigned_date: string;
  delay_days: number;
  solved_at: Date | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

interface ActiveQuestionRow {
  id: string;
  frontend_question_id: string | null;
  title: string;
  title_slug: string;
  status: LeetCodeStatus;
  assigned_date: string;
  delay_days: number;
}

interface DashboardStatsRow {
  js_low: number;
  js_medium: number;
  js_high: number;
  sql_low: number;
  sql_medium: number;
  sql_high: number;
  total_in_board: number;
}

const BOARD_SELECT_COLUMNS = `
  id,
  frontend_question_id,
  title,
  title_slug,
  difficulty,
  track,
  topic_tags,
  ac_rate,
  is_paid_only,
  status,
  TO_CHAR(daily_task_date, 'YYYY-MM-DD') AS daily_task_date,
  (daily_task_date = CURRENT_DATE) AS is_daily_task_today,
  TO_CHAR(COALESCE(daily_task_date, created_at::date), 'YYYY-MM-DD') AS assigned_date,
  CASE
    WHEN status = 'SOLVED' THEN 0
    ELSE GREATEST(0, (CURRENT_DATE - COALESCE(daily_task_date, created_at::date))::int)
  END AS delay_days,
  solved_at,
  notes,
  created_at,
  updated_at
`;

function resolveUrgency(status: LeetCodeStatus, delayDays: number): LeetCodeUrgency {
  if (status === 'SOLVED') {
    return 'SOLVED';
  }
  if (delayDays <= 0) {
    return 'TODAY';
  }
  if (delayDays <= 2) {
    return 'DELAYED';
  }
  return 'TOO_DELAYED';
}

function mapBoardRow(row: BoardRow): LeetCodeQuestionDto {
  const delayDays = row.status === 'SOLVED' ? 0 : Math.max(0, Number(row.delay_days ?? 0));
  return {
    id: row.id,
    frontendQuestionId: row.frontend_question_id,
    title: row.title,
    titleSlug: row.title_slug,
    difficulty: row.difficulty,
    track: row.track,
    topicTags: Array.isArray(row.topic_tags) ? row.topic_tags : [],
    acRate: row.ac_rate !== null && row.ac_rate !== undefined ? Number(row.ac_rate) : null,
    isPaidOnly: Boolean(row.is_paid_only),
    status: row.status,
    dailyTaskDate: row.daily_task_date,
    isDailyTaskToday: Boolean(row.is_daily_task_today),
    assignedDate: row.assigned_date,
    delayDays,
    urgency: resolveUrgency(row.status, delayDays),
    solvedAt: row.solved_at ? toIsoString(row.solved_at) : null,
    notes: row.notes,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

function mapSyncMetaRow(
  row: SyncMetaRow | undefined,
  staleThresholdMs: number
): LeetCodeCatalogSyncStatusDto {
  const catalogCount = Number(row?.catalog_count ?? 0);
  const remoteTotal = Number(row?.remote_total ?? 0);
  const lastCheckedAt = row?.last_checked_at ?? null;
  const lastSyncedAt = row?.last_synced_at ?? null;
  const isIncomplete = remoteTotal > 0 && catalogCount < Math.floor(remoteTotal * 0.98);
  const isStale =
    catalogCount === 0 ||
    isIncomplete ||
    lastCheckedAt === null ||
    Date.now() - lastCheckedAt.getTime() >= staleThresholdMs;

  return {
    catalogCount,
    remoteTotal,
    latestFrontendId: row?.latest_frontend_id ?? null,
    lastCheckedAt: lastCheckedAt ? toIsoString(lastCheckedAt) : null,
    lastSyncedAt: lastSyncedAt ? toIsoString(lastSyncedAt) : null,
    isStale
  };
}

function getBoardOrderBy(sort: LeetCodeBoardFilters['sort']): string {
  switch (sort) {
    case 'solved':
      return 'ORDER BY solved_at DESC NULLS LAST, updated_at DESC, id DESC';
    case 'difficulty':
      return `ORDER BY CASE difficulty WHEN 'EASY' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END ASC, title ASC, id DESC`;
    case 'title':
      return 'ORDER BY LOWER(title) ASC, id DESC';
    case 'recent':
    default:
      return `ORDER BY (status = 'SOLVED') ASC,
        CASE
          WHEN status = 'SOLVED' THEN COALESCE(solved_at::date, daily_task_date, created_at::date)
          ELSE COALESCE(daily_task_date, created_at::date)
        END DESC,
        solved_at DESC NULLS LAST,
        updated_at DESC,
        created_at DESC,
        id DESC`;
  }
}

function buildBoardWhere(
  userId: string,
  filters: LeetCodeBoardFilters
): { whereClause: string; params: unknown[] } {
  const params: unknown[] = [userId];
  const whereParts = ['user_id = $1'];

  if (filters.query && filters.query.trim().length > 0) {
    params.push(`%${filters.query.trim()}%`);
    const idx = params.length;
    whereParts.push(
      `(title ILIKE $${idx} OR title_slug ILIKE $${idx} OR COALESCE(frontend_question_id, '') ILIKE $${idx} OR COALESCE(notes, '') ILIKE $${idx})`
    );
  }

  if (filters.difficulty) {
    params.push(filters.difficulty);
    whereParts.push(`difficulty = $${params.length}`);
  }

  if (filters.track) {
    params.push(filters.track);
    whereParts.push(`track = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    whereParts.push(`status = $${params.length}`);
  }

  return { whereClause: whereParts.join(' AND '), params };
}

export class PgLeetCodeRepository implements LeetCodeRepository {
  private catalogTagsCache: LeetCodeTagOptionDto[] | null = null;

  constructor(private readonly pool: Pool | null) {}

  async getCatalogSyncStatus(staleThresholdMs: number): Promise<LeetCodeCatalogSyncStatusDto> {
    const db = requirePool(this.pool);
    const result = await db.query<SyncMetaRow>(
      `SELECT
         (SELECT COUNT(*)::int FROM leetcode_catalog_questions) AS catalog_count,
         m.remote_total,
         m.latest_frontend_id,
         m.last_checked_at,
         m.last_synced_at
       FROM leetcode_catalog_meta m
       WHERE m.id = 1`
    );
    return mapSyncMetaRow(result.rows[0], staleThresholdMs);
  }

  async touchCatalogChecked(
    remoteTotal: number,
    latestFrontendId: string | null
  ): Promise<void> {
    const db = requirePool(this.pool);
    await db.query(
      `INSERT INTO leetcode_catalog_meta (id, remote_total, latest_frontend_id, last_checked_at)
       VALUES (1, $1, $2, NOW())
       ON CONFLICT (id) DO UPDATE SET
         remote_total = EXCLUDED.remote_total,
         latest_frontend_id = COALESCE(EXCLUDED.latest_frontend_id, leetcode_catalog_meta.latest_frontend_id),
         last_checked_at = NOW()`,
      [remoteTotal, latestFrontendId]
    );
  }

  async upsertCatalogBatch(items: LeetCodeCatalogEntry[]): Promise<number> {
    if (items.length === 0) {
      return 0;
    }
    const db = requirePool(this.pool);
    const slugs: string[] = [];
    const frontendIds: string[] = [];
    const titles: string[] = [];
    const difficulties: string[] = [];
    const tracks: string[] = [];
    const topicTagsList: string[] = [];
    const acRates: Array<number | null> = [];
    const paidFlags: boolean[] = [];

    for (const item of items) {
      slugs.push(item.titleSlug);
      frontendIds.push(item.frontendQuestionId);
      titles.push(item.title);
      difficulties.push(item.difficulty);
      tracks.push(item.track);
      topicTagsList.push(JSON.stringify(item.topicTags));
      acRates.push(item.acRate);
      paidFlags.push(item.isPaidOnly);
    }

    await db.query(
      `INSERT INTO leetcode_catalog_questions (
         title_slug,
         frontend_question_id,
         title,
         difficulty,
         track,
         topic_tags,
         ac_rate,
         is_paid_only,
         updated_at
       )
       SELECT
         u.title_slug,
         u.frontend_question_id,
         u.title,
         u.difficulty,
         u.track,
         u.topic_tags,
         u.ac_rate,
         u.is_paid_only,
         NOW()
       FROM UNNEST(
         $1::text[],
         $2::text[],
         $3::text[],
         $4::text[],
         $5::text[],
         $6::jsonb[],
         $7::numeric[],
         $8::boolean[]
       ) AS u(
         title_slug,
         frontend_question_id,
         title,
         difficulty,
         track,
         topic_tags,
         ac_rate,
         is_paid_only
       )
       ON CONFLICT (title_slug) DO UPDATE SET
         frontend_question_id = EXCLUDED.frontend_question_id,
         title = EXCLUDED.title,
         difficulty = EXCLUDED.difficulty,
         track = EXCLUDED.track,
         topic_tags = EXCLUDED.topic_tags,
         ac_rate = EXCLUDED.ac_rate,
         is_paid_only = EXCLUDED.is_paid_only,
         updated_at = NOW()`,
      [
        slugs,
        frontendIds,
        titles,
        difficulties,
        tracks,
        topicTagsList,
        acRates,
        paidFlags
      ]
    );

    this.catalogTagsCache = null;
    return items.length;
  }

  async finalizeCatalogSync(
    remoteTotal: number,
    latestFrontendId: string | null
  ): Promise<void> {
    const db = requirePool(this.pool);
    await db.query(
      `INSERT INTO leetcode_catalog_meta (
         id,
         remote_total,
         latest_frontend_id,
         last_checked_at,
         last_synced_at
       )
       VALUES (1, $1, $2, NOW(), NOW())
       ON CONFLICT (id) DO UPDATE SET
         remote_total = EXCLUDED.remote_total,
         latest_frontend_id = COALESCE(EXCLUDED.latest_frontend_id, leetcode_catalog_meta.latest_frontend_id),
         last_checked_at = NOW(),
         last_synced_at = NOW()`,
      [remoteTotal, latestFrontendId]
    );
    this.catalogTagsCache = null;
  }

  async listCatalogTags(): Promise<LeetCodeTagOptionDto[]> {
    if (this.catalogTagsCache !== null) {
      return this.catalogTagsCache.map((tag) => ({ ...tag }));
    }
    const db = requirePool(this.pool);
    const result = await db.query<CatalogTagRow>(
      `SELECT
         MIN(t->>'name') AS name,
         t->>'slug' AS slug,
         COUNT(*)::int AS question_count
       FROM leetcode_catalog_questions c,
            jsonb_array_elements(c.topic_tags) AS t
       WHERE COALESCE(t->>'slug', '') <> ''
       GROUP BY t->>'slug'
       ORDER BY question_count DESC, name ASC`
    );
    const tags = result.rows.map((row) => ({
      name: row.name,
      slug: row.slug,
      questionCount: Number(row.question_count)
    }));
    this.catalogTagsCache = tags;
    return tags.map((tag) => ({ ...tag }));
  }

  private async buildCatalogFilterWhere(
    filters: LeetCodeCatalogSearchFilters
  ): Promise<{ whereClause: string; params: unknown[] }> {
    const params: unknown[] = [];
    const whereParts: string[] = [];

    if (filters.query && filters.query.trim().length > 0) {
      const trimmed = filters.query.trim();
      params.push(`%${trimmed}%`);
      const likeIdx = params.length;
      params.push(trimmed);
      const exactIdx = params.length;
      whereParts.push(
        `(c.title ILIKE $${likeIdx} OR c.title_slug ILIKE $${likeIdx} OR c.frontend_question_id = $${exactIdx})`
      );
    }

    if (filters.difficulty) {
      params.push(filters.difficulty);
      whereParts.push(`c.difficulty = $${params.length}`);
    }

    if (filters.track) {
      params.push(filters.track);
      whereParts.push(`c.track = $${params.length}`);
    }

    if (filters.tag && filters.tag.trim().length > 0) {
      const trimmedTag = filters.tag.trim().toLowerCase();
      const normalizedSlug = trimmedTag.replace(/\s+/g, '-');
      const catalogTags = await this.listCatalogTags();
      const exactSlugs = catalogTags
        .filter(
          (tag) =>
            tag.slug.toLowerCase() === normalizedSlug ||
            tag.name.toLowerCase() === trimmedTag
        )
        .map((tag) => tag.slug);

      if (exactSlugs.length > 0) {
        const matchClauses = exactSlugs.map((slug) => {
          params.push(JSON.stringify([{ slug }]));
          return `c.topic_tags @> $${params.length}::jsonb`;
        });
        whereParts.push(
          matchClauses.length === 1 ? matchClauses[0]! : `(${matchClauses.join(' OR ')})`
        );
      } else {
        params.push(`%${trimmedTag}%`);
        const likeTagIdx = params.length;
        whereParts.push(
          `EXISTS (
             SELECT 1
             FROM jsonb_array_elements(c.topic_tags) AS t
             WHERE t->>'slug' ILIKE $${likeTagIdx}
               OR t->>'name' ILIKE $${likeTagIdx}
               OR REPLACE(t->>'slug', '-', ' ') ILIKE $${likeTagIdx}
           )`
        );
      }
    }

    return {
      whereClause: whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '',
      params
    };
  }

  async searchCatalog(
    userId: string,
    filters: LeetCodeCatalogSearchFilters
  ): Promise<LeetCodeSearchResponseDto> {
    const db = requirePool(this.pool);
    if (!isUuid(userId)) {
      const syncStatus = await this.getCatalogSyncStatus(filters.staleThresholdMs);
      return {
        items: [],
        total: 0,
        page: filters.page,
        limit: filters.limit,
        syncStatus,
        activeUnsolvedQuestion: null
      };
    }

    const { whereClause, params: filterParams } = await this.buildCatalogFilterWhere(filters);
    const offset = (filters.page - 1) * filters.limit;
    const userParamIdx = filterParams.length + 1;
    const limitIdx = filterParams.length + 2;
    const offsetIdx = filterParams.length + 3;
    const pageParams = [...filterParams, userId, filters.limit, offset];

    const [syncStatus, pageResult, countResult, activeUnsolvedQuestion] = await Promise.all([
      this.getCatalogSyncStatus(filters.staleThresholdMs),
      db.query<Omit<CatalogSearchRow, 'total_matches'>>(
        `SELECT
           page.frontend_question_id,
           page.title,
           page.title_slug,
           page.difficulty,
           page.track,
           page.topic_tags,
           page.ac_rate,
           page.is_paid_only,
           q.id AS board_question_id,
           q.status AS board_status,
           (q.daily_task_date = CURRENT_DATE) AS is_daily_task
         FROM (
           SELECT
             c.frontend_question_id,
             c.title,
             c.title_slug,
             c.difficulty,
             c.track,
             c.topic_tags,
             c.ac_rate,
             c.is_paid_only,
             c.frontend_question_num
           FROM leetcode_catalog_questions c
           ${whereClause}
           ORDER BY c.frontend_question_num ASC NULLS LAST,
                    c.title ASC
           LIMIT $${limitIdx} OFFSET $${offsetIdx}
         ) page
         LEFT JOIN leetcode_questions q
           ON q.user_id = $${userParamIdx} AND LOWER(q.title_slug) = LOWER(page.title_slug)
         ORDER BY page.frontend_question_num ASC NULLS LAST,
                  page.title ASC`,
        pageParams
      ),
      db.query<{ total_matches: number }>(
        `SELECT COUNT(*)::int AS total_matches
         FROM leetcode_catalog_questions c
         ${whereClause}`,
        filterParams
      ),
      this.findActiveUnsolvedQuestion(userId)
    ]);

    const total = Number(countResult.rows[0]?.total_matches ?? 0);
    const items: LeetCodeCatalogQuestionDto[] = pageResult.rows.map((row) => ({
      frontendQuestionId: row.frontend_question_id,
      title: row.title,
      titleSlug: row.title_slug,
      difficulty: row.difficulty,
      track: row.track,
      topicTags: Array.isArray(row.topic_tags) ? row.topic_tags : [],
      acRate: row.ac_rate !== null && row.ac_rate !== undefined ? Number(row.ac_rate) : null,
      isPaidOnly: Boolean(row.is_paid_only),
      inLeetBoard: row.board_question_id !== null,
      boardQuestionId: row.board_question_id,
      boardStatus: row.board_status,
      isDailyTask: Boolean(row.is_daily_task)
    }));

    return {
      items,
      total,
      page: filters.page,
      limit: filters.limit,
      syncStatus,
      activeUnsolvedQuestion
    };
  }

  async findActiveUnsolvedQuestion(
    userId: string
  ): Promise<LeetCodeActiveQuestionSummaryDto | null> {
    if (!isUuid(userId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const result = await db.query<ActiveQuestionRow>(
      `SELECT
         id,
         frontend_question_id,
         title,
         title_slug,
         status,
         TO_CHAR(COALESCE(daily_task_date, created_at::date), 'YYYY-MM-DD') AS assigned_date,
         GREATEST(0, (CURRENT_DATE - COALESCE(daily_task_date, created_at::date))::int) AS delay_days
       FROM leetcode_questions
       WHERE user_id = $1 AND status <> 'SOLVED'
       ORDER BY COALESCE(daily_task_date, created_at::date) ASC, created_at ASC
       LIMIT 1`,
      [userId]
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    const delayDays = Math.max(0, Number(row.delay_days ?? 0));
    return {
      id: row.id,
      frontendQuestionId: row.frontend_question_id,
      title: row.title,
      titleSlug: row.title_slug,
      status: row.status,
      assignedDate: row.assigned_date,
      delayDays,
      urgency: resolveUrgency(row.status, delayDays)
    };
  }

  async findCatalogBySlug(titleSlug: string): Promise<LeetCodeCatalogEntry | null> {
    const db = requirePool(this.pool);
    const result = await db.query<CatalogLookupRow>(
      `SELECT
         frontend_question_id,
         title,
         title_slug,
         difficulty,
         track,
         topic_tags,
         ac_rate,
         is_paid_only
       FROM leetcode_catalog_questions
       WHERE LOWER(title_slug) = LOWER($1)
       LIMIT 1`,
      [titleSlug]
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }
    return {
      frontendQuestionId: row.frontend_question_id,
      title: row.title,
      titleSlug: row.title_slug,
      difficulty: row.difficulty,
      track: row.track,
      topicTags: Array.isArray(row.topic_tags) ? row.topic_tags : [],
      acRate: row.ac_rate !== null && row.ac_rate !== undefined ? Number(row.ac_rate) : null,
      isPaidOnly: Boolean(row.is_paid_only)
    };
  }

  async getDashboard(userId: string, staleThresholdMs: number): Promise<LeetCodeDashboardDto> {
    if (!isUuid(userId)) {
      const syncStatus = await this.getCatalogSyncStatus(staleThresholdMs);
      return {
        jsSolved: { low: 0, medium: 0, high: 0, total: 0 },
        sqlSolved: { low: 0, medium: 0, high: 0, total: 0 },
        totalInBoard: 0,
        dailyTasks: [],
        syncStatus
      };
    }

    const db = requirePool(this.pool);
    const [syncStatus, statsRes, dailyRes] = await Promise.all([
      this.getCatalogSyncStatus(staleThresholdMs),
      db.query<DashboardStatsRow>(
        `SELECT
           COUNT(*) FILTER (WHERE track = 'JS' AND status = 'SOLVED' AND difficulty = 'EASY')::int AS js_low,
           COUNT(*) FILTER (WHERE track = 'JS' AND status = 'SOLVED' AND difficulty = 'MEDIUM')::int AS js_medium,
           COUNT(*) FILTER (WHERE track = 'JS' AND status = 'SOLVED' AND difficulty = 'HARD')::int AS js_high,
           COUNT(*) FILTER (WHERE track = 'SQL' AND status = 'SOLVED' AND difficulty = 'EASY')::int AS sql_low,
           COUNT(*) FILTER (WHERE track = 'SQL' AND status = 'SOLVED' AND difficulty = 'MEDIUM')::int AS sql_medium,
           COUNT(*) FILTER (WHERE track = 'SQL' AND status = 'SOLVED' AND difficulty = 'HARD')::int AS sql_high,
           COUNT(*)::int AS total_in_board
         FROM leetcode_questions
         WHERE user_id = $1`,
        [userId]
      ),
      db.query<BoardRow>(
        `SELECT ${BOARD_SELECT_COLUMNS}
         FROM leetcode_questions
         WHERE user_id = $1 AND (status <> 'SOLVED' OR daily_task_date = CURRENT_DATE)
         ORDER BY (status = 'SOLVED') ASC, COALESCE(daily_task_date, created_at::date) ASC, created_at DESC`,
        [userId]
      )
    ]);

    const stats = statsRes.rows[0];
    const jsLow = Number(stats?.js_low ?? 0);
    const jsMedium = Number(stats?.js_medium ?? 0);
    const jsHigh = Number(stats?.js_high ?? 0);
    const sqlLow = Number(stats?.sql_low ?? 0);
    const sqlMedium = Number(stats?.sql_medium ?? 0);
    const sqlHigh = Number(stats?.sql_high ?? 0);

    return {
      jsSolved: {
        low: jsLow,
        medium: jsMedium,
        high: jsHigh,
        total: jsLow + jsMedium + jsHigh
      },
      sqlSolved: {
        low: sqlLow,
        medium: sqlMedium,
        high: sqlHigh,
        total: sqlLow + sqlMedium + sqlHigh
      },
      totalInBoard: Number(stats?.total_in_board ?? 0),
      dailyTasks: dailyRes.rows.map(mapBoardRow),
      syncStatus
    };
  }

  async listBoard(userId: string, filters: LeetCodeBoardFilters): Promise<LeetCodeQuestionDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    const db = requirePool(this.pool);
    const { whereClause, params } = buildBoardWhere(userId, filters);

    const result = await db.query<BoardRow>(
      `SELECT ${BOARD_SELECT_COLUMNS}
       FROM leetcode_questions
       WHERE ${whereClause}
       ${getBoardOrderBy(filters.sort)}`,
      params
    );
    return result.rows.map(mapBoardRow);
  }

  async listBoardPage(
    userId: string,
    filters: LeetCodeBoardFilters,
    pagination: PaginationParams
  ): Promise<PaginatedResponseDto<LeetCodeQuestionDto>> {
    if (!isUuid(userId)) {
      return {
        items: [],
        total: 0,
        page: 1,
        limit: pagination.limit,
        totalPages: 1
      };
    }

    const db = requirePool(this.pool);
    const { whereClause, params } = buildBoardWhere(userId, filters);
    const countResult = await db.query<{ total_count: number }>(
      `SELECT COUNT(*)::int AS total_count
       FROM leetcode_questions
       WHERE ${whereClause}`,
      params
    );
    const meta = computePagination(
      Number(countResult.rows[0]?.total_count ?? 0),
      pagination.page,
      pagination.limit
    );
    const pageParams = [...params, meta.limit, meta.offset];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const result = await db.query<BoardRow>(
      `SELECT ${BOARD_SELECT_COLUMNS}
       FROM leetcode_questions
       WHERE ${whereClause}
       ${getBoardOrderBy(filters.sort)}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      pageParams
    );

    return {
      items: result.rows.map(mapBoardRow),
      total: meta.total,
      page: meta.page,
      limit: meta.limit,
      totalPages: meta.totalPages
    };
  }

  async upsertBoardQuestion(
    userId: string,
    params: UpsertBoardQuestionParams
  ): Promise<LeetCodeQuestionDto> {
    const db = requirePool(this.pool);
    const initialStatus = params.status ?? 'TODO';
    const hasExplicitStatus = params.status !== undefined;
    const hasExplicitToday = params.setForToday !== undefined;
    const setForToday = params.setForToday === true;
    const hasExplicitNotes = params.notes !== undefined;

    const result = await db.query<BoardRow>(
      `INSERT INTO leetcode_questions (
         user_id,
         frontend_question_id,
         title,
         title_slug,
         difficulty,
         track,
         topic_tags,
         ac_rate,
         is_paid_only,
         status,
         daily_task_date,
         solved_at,
         notes
       )
       VALUES (
         $1,
         $2,
         $3,
         $4,
         $5,
         $6,
         $7::jsonb,
         $8,
         $9,
         $10,
         CASE WHEN $11::boolean THEN CURRENT_DATE ELSE NULL END,
         CASE WHEN $10 = 'SOLVED' THEN NOW() ELSE NULL END,
         $12
       )
       ON CONFLICT (user_id, LOWER(title_slug)) DO UPDATE SET
         frontend_question_id = COALESCE(EXCLUDED.frontend_question_id, leetcode_questions.frontend_question_id),
         title = EXCLUDED.title,
         difficulty = EXCLUDED.difficulty,
         track = EXCLUDED.track,
         topic_tags = CASE
           WHEN jsonb_array_length(EXCLUDED.topic_tags) > 0 THEN EXCLUDED.topic_tags
           ELSE leetcode_questions.topic_tags
         END,
         ac_rate = COALESCE(EXCLUDED.ac_rate, leetcode_questions.ac_rate),
         is_paid_only = EXCLUDED.is_paid_only,
         status = CASE
           WHEN $13::boolean THEN EXCLUDED.status
           ELSE leetcode_questions.status
         END,
         solved_at = CASE
           WHEN $13::boolean THEN
             CASE
               WHEN EXCLUDED.status = 'SOLVED' THEN COALESCE(leetcode_questions.solved_at, NOW())
               ELSE NULL
             END
           ELSE leetcode_questions.solved_at
         END,
         daily_task_date = CASE
           WHEN $14::boolean THEN CASE WHEN $11::boolean THEN CURRENT_DATE ELSE NULL END
           ELSE leetcode_questions.daily_task_date
         END,
         notes = CASE
           WHEN $15::boolean THEN EXCLUDED.notes
           ELSE leetcode_questions.notes
         END,
         updated_at = NOW()
       RETURNING ${BOARD_SELECT_COLUMNS}`,
      [
        userId,
        params.frontendQuestionId,
        params.title,
        params.titleSlug,
        params.difficulty,
        params.track,
        JSON.stringify(params.topicTags),
        params.acRate,
        params.isPaidOnly,
        initialStatus,
        setForToday,
        params.notes ?? null,
        hasExplicitStatus,
        hasExplicitToday,
        hasExplicitNotes
      ]
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to save LeetCode question.');
    }
    return mapBoardRow(row);
  }

  async updateBoardQuestion(
    userId: string,
    questionId: string,
    input: UpdateLeetCodeQuestionInput
  ): Promise<LeetCodeQuestionDto | null> {
    if (!isUuid(userId) || !isUuid(questionId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const sets: string[] = [];
    const params: unknown[] = [questionId, userId];

    if (input.status !== undefined) {
      params.push(input.status);
      const statusIdx = params.length;
      sets.push(`status = $${statusIdx}`);
      sets.push(
        `solved_at = CASE WHEN $${statusIdx} = 'SOLVED' THEN COALESCE(solved_at, NOW()) ELSE NULL END`
      );
    }

    if (input.track !== undefined) {
      params.push(input.track);
      sets.push(`track = $${params.length}`);
    }

    if (input.setForToday !== undefined) {
      sets.push(input.setForToday ? 'daily_task_date = CURRENT_DATE' : 'daily_task_date = NULL');
    }

    if (input.notes !== undefined) {
      params.push(input.notes);
      sets.push(`notes = $${params.length}`);
    }

    if (sets.length === 0) {
      const existing = await db.query<BoardRow>(
        `SELECT ${BOARD_SELECT_COLUMNS}
         FROM leetcode_questions
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [questionId, userId]
      );
      const row = existing.rows[0];
      return row ? mapBoardRow(row) : null;
    }

    sets.push('updated_at = NOW()');
    const result = await db.query<BoardRow>(
      `UPDATE leetcode_questions
       SET ${sets.join(', ')}
       WHERE id = $1 AND user_id = $2
       RETURNING ${BOARD_SELECT_COLUMNS}`,
      params
    );
    const row = result.rows[0];
    return row ? mapBoardRow(row) : null;
  }

  async deleteBoardQuestion(userId: string, questionId: string): Promise<boolean> {
    if (!isUuid(userId) || !isUuid(questionId)) {
      return false;
    }
    const db = requirePool(this.pool);
    const result = await db.query(
      `DELETE FROM leetcode_questions WHERE id = $1 AND user_id = $2`,
      [questionId, userId]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async importSolvedQuestions(
    userId: string,
    items: ImportSolvedBatchItem[]
  ): Promise<ImportSolvedLeetCodeQuestionsResultDto> {
    if (!isUuid(userId) || items.length === 0) {
      return {
        importedCount: 0,
        unmatchedItems: []
      };
    }
    const db = requirePool(this.pool);

    const slugs: string[] = [];
    const frontendIds: string[] = [];
    const titles: string[] = [];
    const difficulties: string[] = [];
    const tracks: string[] = [];
    const solvedAts: string[] = [];

    for (const item of items) {
      slugs.push(item.titleSlug);
      frontendIds.push(item.frontendQuestionId);
      titles.push(item.title);
      difficulties.push(item.difficulty);
      tracks.push(item.track);
      solvedAts.push(item.solvedAt);
    }

    const result = await db.query<{
      imported_count: number;
      unmatched_items: string[];
    }>(
      `WITH input_rows AS (
         SELECT
           u.ord,
           u.title_slug,
           u.frontend_question_id,
           u.title,
           u.difficulty,
           u.track,
           u.solved_at
         FROM UNNEST(
           $2::text[],
           $3::text[],
           $4::text[],
           $5::text[],
           $6::text[],
           $7::timestamptz[]
         ) WITH ORDINALITY AS u(
           title_slug,
           frontend_question_id,
           title,
           difficulty,
           track,
           solved_at,
           ord
         )
       ),
       matched AS (
         SELECT
           i.ord,
           i.title_slug AS req_slug,
           i.frontend_question_id AS req_frontend_id,
           COALESCE(cs.title_slug, ci.title_slug, i.title_slug) AS resolved_slug,
           COALESCE(cs.frontend_question_id, ci.frontend_question_id, i.frontend_question_id) AS resolved_frontend_id,
           COALESCE(cs.title, ci.title, i.title) AS resolved_title,
           COALESCE(cs.difficulty, ci.difficulty, i.difficulty) AS resolved_difficulty,
           COALESCE(i.track, cs.track, ci.track) AS resolved_track,
           COALESCE(cs.topic_tags, ci.topic_tags, '[]'::jsonb) AS resolved_tags,
           COALESCE(cs.ac_rate, ci.ac_rate) AS resolved_ac_rate,
           COALESCE(cs.is_paid_only, ci.is_paid_only, FALSE) AS resolved_paid,
           i.solved_at AS resolved_solved_at
         FROM input_rows i
         LEFT JOIN leetcode_catalog_questions cs
           ON LOWER(cs.title_slug) = LOWER(i.title_slug)
         LEFT JOIN LATERAL (
           SELECT c.*
           FROM leetcode_catalog_questions c
           WHERE cs.title_slug IS NULL
             AND c.frontend_question_id = i.frontend_question_id
           ORDER BY c.title_slug ASC
           LIMIT 1
         ) ci ON TRUE
       ),
       unmatched AS (
         SELECT ARRAY_AGG(COALESCE(req_slug, req_frontend_id)) AS items
         FROM matched
         WHERE resolved_slug IS NULL OR resolved_title IS NULL
       ),
       deduped AS (
         SELECT DISTINCT ON (LOWER(resolved_slug))
           resolved_slug,
           resolved_frontend_id,
           resolved_title,
           resolved_difficulty,
           resolved_track,
           resolved_tags,
           resolved_ac_rate,
           resolved_paid,
           resolved_solved_at
         FROM matched
         WHERE resolved_slug IS NOT NULL AND resolved_title IS NOT NULL
         ORDER BY LOWER(resolved_slug), resolved_solved_at DESC, ord ASC
       ),
       upserted AS (
         INSERT INTO leetcode_questions (
           user_id,
           frontend_question_id,
           title,
           title_slug,
           difficulty,
           track,
           topic_tags,
           ac_rate,
           is_paid_only,
           status,
           solved_at
         )
         SELECT
           $1,
           d.resolved_frontend_id,
           d.resolved_title,
           d.resolved_slug,
           d.resolved_difficulty,
           d.resolved_track,
           d.resolved_tags,
           d.resolved_ac_rate,
           d.resolved_paid,
           'SOLVED',
           d.resolved_solved_at
         FROM deduped d
         ON CONFLICT (user_id, LOWER(title_slug)) DO UPDATE SET
           frontend_question_id = COALESCE(EXCLUDED.frontend_question_id, leetcode_questions.frontend_question_id),
           title = EXCLUDED.title,
           difficulty = EXCLUDED.difficulty,
           track = EXCLUDED.track,
           topic_tags = CASE
             WHEN jsonb_array_length(EXCLUDED.topic_tags) > 0 THEN EXCLUDED.topic_tags
             ELSE leetcode_questions.topic_tags
           END,
           ac_rate = COALESCE(EXCLUDED.ac_rate, leetcode_questions.ac_rate),
           is_paid_only = EXCLUDED.is_paid_only,
           status = 'SOLVED',
           solved_at = EXCLUDED.solved_at,
           updated_at = NOW()
         RETURNING id
       )
       SELECT
         (SELECT COUNT(*)::int FROM upserted) AS imported_count,
         COALESCE((SELECT items FROM unmatched), ARRAY[]::text[]) AS unmatched_items`,
      [userId, slugs, frontendIds, titles, difficulties, tracks, solvedAts]
    );

    const row = result.rows[0];
    return {
      importedCount: Number(row?.imported_count ?? 0),
      unmatchedItems: Array.isArray(row?.unmatched_items) ? row.unmatched_items : []
    };
  }
}
