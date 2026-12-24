import type {
  InterviewBankSort,
  InterviewDifficulty,
  InterviewQuestionDto,
  InterviewTagDto,
  InterviewTagOptionDto
} from '@jobboard/shared';
import type { Pool, PoolClient } from 'pg';
import type {
  CreateInterviewQuestionParams,
  InterviewQuestionListData,
  InterviewQuestionListFilters,
  InterviewQuestionRepository,
  SaveInterviewSolutionParams,
  UpdateInterviewQuestionParams
} from '../../../domain/repositories/InterviewQuestionRepository.js';
import {
  isUuid,
  requirePool,
  throwMappedPgError,
  withTransaction,
  type PgQueryable
} from '../pool.js';
import { toIsoString } from './pgRowMappers.js';

interface InterviewQuestionRow {
  id: string;
  title: string;
  prompt_details: string | null;
  difficulty: InterviewDifficulty | null;
  solution_markdown: string | null;
  solution_provider: string | null;
  solution_model: string | null;
  solution_generated_at: Date | null;
  created_at: Date;
  updated_at: Date;
  tags: InterviewTagDto[];
}

interface InterviewTagCountRow {
  slug: string;
  label: string;
  question_count: number;
}

interface InterviewSummaryRow {
  total_count: number;
  solved_count: number;
}

const QUESTION_SELECT_SQL = `
  SELECT
    q.id,
    q.title,
    q.prompt_details,
    q.difficulty,
    q.solution_markdown,
    q.solution_provider,
    q.solution_model,
    q.solution_generated_at,
    q.created_at,
    q.updated_at,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object('slug', t.slug, 'label', t.label)
          ORDER BY LOWER(t.slug) ASC
        )
        FROM interview_question_tags qt
        JOIN interview_tags t ON t.id = qt.tag_id
        WHERE qt.question_id = q.id AND t.user_id = q.user_id
      ),
      '[]'::json
    ) AS tags
  FROM interview_questions q
`;

function mapQuestionRow(row: InterviewQuestionRow): InterviewQuestionDto {
  return {
    id: row.id,
    title: row.title,
    promptDetails: row.prompt_details,
    difficulty: row.difficulty,
    tags: Array.isArray(row.tags) ? row.tags : [],
    solutionMarkdown: row.solution_markdown,
    solutionProvider: row.solution_provider,
    solutionModel: row.solution_model,
    solutionGeneratedAt: row.solution_generated_at
      ? toIsoString(row.solution_generated_at)
      : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at)
  };
}

function resolveOrderBy(sort: InterviewBankSort | undefined): string {
  switch (sort) {
    case 'oldest':
      return 'ORDER BY q.created_at ASC';
    case 'title':
      return 'ORDER BY LOWER(q.title) ASC, q.created_at DESC';
    case 'solved':
      return 'ORDER BY (q.solution_generated_at IS NOT NULL) DESC, q.solution_generated_at DESC NULLS LAST, q.updated_at DESC';
    case 'recent':
    default:
      return 'ORDER BY q.updated_at DESC, q.created_at DESC';
  }
}

async function queryQuestionById(
  db: PgQueryable,
  userId: string,
  questionId: string
): Promise<InterviewQuestionDto | null> {
  if (!isUuid(userId) || !isUuid(questionId)) {
    return null;
  }
  const result = await db.query<InterviewQuestionRow>(
    `${QUESTION_SELECT_SQL}
     WHERE q.user_id = $1 AND q.id = $2
     LIMIT 1`,
    [userId, questionId]
  );
  const row = result.rows[0];
  return row ? mapQuestionRow(row) : null;
}

async function pruneOrphanTags(client: PoolClient, userId: string): Promise<void> {
  await client.query(
    `DELETE FROM interview_tags t
     WHERE t.user_id = $1
       AND NOT EXISTS (
         SELECT 1 FROM interview_question_tags qt WHERE qt.tag_id = t.id
       )`,
    [userId]
  );
}

async function syncQuestionTags(
  client: PoolClient,
  userId: string,
  questionId: string,
  tags: InterviewTagDto[]
): Promise<void> {
  await client.query('DELETE FROM interview_question_tags WHERE question_id = $1', [questionId]);

  if (tags.length > 0) {
    const slugs = tags.map((tag) => tag.slug);
    const labels = tags.map((tag) => tag.label);

    await client.query(
      `INSERT INTO interview_tags (user_id, slug, label)
       SELECT $1, u.slug, u.label
       FROM UNNEST($2::text[], $3::text[]) AS u(slug, label)
       ON CONFLICT (user_id, LOWER(slug)) DO UPDATE SET
         label = EXCLUDED.label`,
      [userId, slugs, labels]
    );

    await client.query(
      `INSERT INTO interview_question_tags (question_id, tag_id)
       SELECT $1, t.id
       FROM interview_tags t
       WHERE t.user_id = $2 AND LOWER(t.slug) = ANY($3::text[])
       ON CONFLICT (question_id, tag_id) DO NOTHING`,
      [questionId, userId, slugs.map((slug) => slug.toLowerCase())]
    );
  }

  await pruneOrphanTags(client, userId);
}

export class PgInterviewQuestionRepository implements InterviewQuestionRepository {
  constructor(private readonly pool: Pool | null) {}

  async listTagsByUser(userId: string): Promise<InterviewTagOptionDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    const db = requirePool(this.pool);
    const result = await db.query<InterviewTagCountRow>(
      `SELECT
         t.slug,
         t.label,
         COUNT(qt.question_id)::int AS question_count
       FROM interview_tags t
       JOIN interview_question_tags qt ON qt.tag_id = t.id
       WHERE t.user_id = $1
       GROUP BY t.id, t.slug, t.label
       ORDER BY question_count DESC, LOWER(t.slug) ASC`,
      [userId]
    );
    return result.rows.map((row) => ({
      slug: row.slug,
      label: row.label,
      questionCount: Number(row.question_count ?? 0)
    }));
  }

  async listByUser(
    userId: string,
    filters: InterviewQuestionListFilters
  ): Promise<InterviewQuestionListData> {
    if (!isUuid(userId)) {
      return {
        items: [],
        totalCount: 0,
        solvedCount: 0,
        tags: []
      };
    }

    const db = requirePool(this.pool);
    const params: unknown[] = [userId];
    const whereParts: string[] = ['q.user_id = $1'];

    if (filters.query && filters.query.trim().length > 0) {
      params.push(`%${filters.query.trim()}%`);
      const idx = params.length;
      whereParts.push(
        `(q.title ILIKE $${idx}
          OR COALESCE(q.prompt_details, '') ILIKE $${idx}
          OR COALESCE(q.solution_markdown, '') ILIKE $${idx}
          OR EXISTS (
            SELECT 1
            FROM interview_question_tags qt_q
            JOIN interview_tags t_q ON t_q.id = qt_q.tag_id
            WHERE qt_q.question_id = q.id
              AND t_q.user_id = q.user_id
              AND (t_q.slug ILIKE $${idx} OR t_q.label ILIKE $${idx})
          ))`
      );
    }

    if (filters.tags && filters.tags.length > 0) {
      const normalizedSlugs = filters.tags.map((tag) => tag.toLowerCase());
      params.push(normalizedSlugs);
      const tagsIdx = params.length;

      if (filters.tagMode === 'all') {
        params.push(normalizedSlugs.length);
        const countIdx = params.length;
        whereParts.push(
          `(
            SELECT COUNT(DISTINCT LOWER(t_f.slug))::int
            FROM interview_question_tags qt_f
            JOIN interview_tags t_f ON t_f.id = qt_f.tag_id
            WHERE qt_f.question_id = q.id
              AND t_f.user_id = q.user_id
              AND LOWER(t_f.slug) = ANY($${tagsIdx}::text[])
          ) = $${countIdx}`
        );
      } else {
        whereParts.push(
          `EXISTS (
            SELECT 1
            FROM interview_question_tags qt_f
            JOIN interview_tags t_f ON t_f.id = qt_f.tag_id
            WHERE qt_f.question_id = q.id
              AND t_f.user_id = q.user_id
              AND LOWER(t_f.slug) = ANY($${tagsIdx}::text[])
          )`
        );
      }
    }

    if (filters.solution === 'HAS_SOLUTION') {
      whereParts.push(`(q.solution_markdown IS NOT NULL AND q.solution_markdown <> '')`);
    } else if (filters.solution === 'NEEDS_SOLUTION') {
      whereParts.push(`(q.solution_markdown IS NULL OR q.solution_markdown = '')`);
    }

    if (filters.difficulty) {
      params.push(filters.difficulty);
      whereParts.push(`q.difficulty = $${params.length}`);
    }

    const [itemsRes, summaryRes, tags] = await Promise.all([
      db.query<InterviewQuestionRow>(
        `${QUESTION_SELECT_SQL}
         WHERE ${whereParts.join(' AND ')}
         ${resolveOrderBy(filters.sort)}`,
        params
      ),
      db.query<InterviewSummaryRow>(
        `SELECT
           COUNT(*)::int AS total_count,
           COUNT(*) FILTER (
             WHERE solution_markdown IS NOT NULL AND solution_markdown <> ''
           )::int AS solved_count
         FROM interview_questions
         WHERE user_id = $1`,
        [userId]
      ),
      this.listTagsByUser(userId)
    ]);

    const summary = summaryRes.rows[0];
    return {
      items: itemsRes.rows.map(mapQuestionRow),
      totalCount: Number(summary?.total_count ?? 0),
      solvedCount: Number(summary?.solved_count ?? 0),
      tags
    };
  }

  async findById(userId: string, questionId: string): Promise<InterviewQuestionDto | null> {
    const db = requirePool(this.pool);
    return queryQuestionById(db, userId, questionId);
  }

  async create(
    userId: string,
    params: CreateInterviewQuestionParams
  ): Promise<InterviewQuestionDto> {
    if (!isUuid(userId)) {
      throw new Error('Invalid user ID.');
    }
    const db = requirePool(this.pool);
    try {
      return await withTransaction(db, async (client) => {
        const insertRes = await client.query<{ id: string }>(
          `INSERT INTO interview_questions (user_id, title, prompt_details, difficulty)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [userId, params.title, params.promptDetails, params.difficulty]
        );
        const insertedId = insertRes.rows[0]?.id;
        if (!insertedId) {
          throw new Error('Failed to create interview question.');
        }

        await syncQuestionTags(client, userId, insertedId, params.tags);

        const created = await queryQuestionById(client, userId, insertedId);
        if (!created) {
          throw new Error('Created interview question could not be loaded.');
        }
        return created;
      });
    } catch (error) {
      throwMappedPgError(error, 'Failed to save interview question.');
    }
  }

  async update(
    userId: string,
    questionId: string,
    params: UpdateInterviewQuestionParams
  ): Promise<InterviewQuestionDto | null> {
    if (!isUuid(userId) || !isUuid(questionId)) {
      return null;
    }
    const db = requirePool(this.pool);

    try {
      return await withTransaction(db, async (client) => {
        const setParts: string[] = [];
        const values: unknown[] = [userId, questionId];

        if (params.title !== undefined) {
          values.push(params.title);
          setParts.push(`title = $${values.length}`);
        }
        if (params.promptDetails !== undefined) {
          values.push(params.promptDetails);
          setParts.push(`prompt_details = $${values.length}`);
        }
        if (params.difficulty !== undefined) {
          values.push(params.difficulty);
          setParts.push(`difficulty = $${values.length}`);
        }
        if (params.solutionMarkdown !== undefined) {
          if (params.solutionMarkdown === null) {
            setParts.push('solution_markdown = NULL');
            setParts.push('solution_provider = NULL');
            setParts.push('solution_model = NULL');
            setParts.push('solution_generated_at = NULL');
          } else {
            values.push(params.solutionMarkdown);
            setParts.push(`solution_markdown = $${values.length}`);
            setParts.push(`solution_provider = 'manual'`);
            setParts.push(`solution_model = 'manual'`);
            setParts.push('solution_generated_at = NOW()');
          }
        }

        if (setParts.length > 0) {
          setParts.push('updated_at = NOW()');
          const updateRes = await client.query<{ id: string }>(
            `UPDATE interview_questions
             SET ${setParts.join(', ')}
             WHERE user_id = $1 AND id = $2
             RETURNING id`,
            values
          );
          if (updateRes.rows.length === 0) {
            return null;
          }
        } else {
          const existsRes = await client.query<{ id: string }>(
            `SELECT id FROM interview_questions WHERE user_id = $1 AND id = $2 LIMIT 1`,
            [userId, questionId]
          );
          if (existsRes.rows.length === 0) {
            return null;
          }
          if (params.tags !== undefined) {
            await client.query(
              `UPDATE interview_questions SET updated_at = NOW() WHERE user_id = $1 AND id = $2`,
              [userId, questionId]
            );
          }
        }

        if (params.tags !== undefined) {
          await syncQuestionTags(client, userId, questionId, params.tags);
        }

        return queryQuestionById(client, userId, questionId);
      });
    } catch (error) {
      throwMappedPgError(error, 'Failed to update interview question.');
    }
  }

  async saveSolution(
    userId: string,
    questionId: string,
    params: SaveInterviewSolutionParams
  ): Promise<InterviewQuestionDto | null> {
    if (!isUuid(userId) || !isUuid(questionId)) {
      return null;
    }
    const db = requirePool(this.pool);
    const updateRes = await db.query<{ id: string }>(
      `UPDATE interview_questions
       SET
         solution_markdown = $3,
         solution_provider = $4,
         solution_model = $5,
         solution_generated_at = NOW(),
         updated_at = NOW()
       WHERE user_id = $1 AND id = $2
       RETURNING id`,
      [userId, questionId, params.solutionMarkdown, params.provider, params.model]
    );
    if (updateRes.rows.length === 0) {
      return null;
    }
    return queryQuestionById(db, userId, questionId);
  }

  async delete(userId: string, questionId: string): Promise<boolean> {
    if (!isUuid(userId) || !isUuid(questionId)) {
      return false;
    }
    const db = requirePool(this.pool);
    return withTransaction(db, async (client) => {
      const deleted = await client.query<{ id: string }>(
        `DELETE FROM interview_questions
         WHERE user_id = $1 AND id = $2
         RETURNING id`,
        [userId, questionId]
      );
      if (deleted.rows.length === 0) {
        return false;
      }
      await pruneOrphanTags(client, userId);
      return true;
    });
  }
}
