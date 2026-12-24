import type { Pool } from 'pg';
import type {
  HackerNewsDigestState,
  HackerNewsStory,
  ParsedHackerNewsStory
} from '../../../domain/entities/HackerNews.js';
import type {
  HackerNewsRepository,
  UpdateHackerNewsDigestStateParams
} from '../../../domain/repositories/HackerNewsRepository.js';
import { requirePool, withTransaction } from '../pool.js';

interface HackerNewsStoryRow {
  hn_id: string;
  rank: number;
  title: string;
  url: string;
  domain: string | null;
  points: number | null;
  author: string | null;
  posted_at: Date | string | null;
  age_text: string | null;
  comments_count: number | null;
  on_front_page: boolean;
  first_seen_at: Date | string;
  last_seen_at: Date | string;
  emailed_at: Date | string | null;
}

interface HackerNewsStateRow {
  last_synced_at: Date | string | null;
  last_emailed_at: Date | string | null;
  last_digest_date: string | null;
  last_run_error: string | null;
  new_count: number;
  total_tracked: number;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function mapStoryRow(row: HackerNewsStoryRow): HackerNewsStory {
  return {
    hnId: row.hn_id,
    rank: Number(row.rank),
    title: row.title,
    url: row.url,
    domain: row.domain,
    points: row.points === null ? null : Number(row.points),
    author: row.author,
    postedAt: row.posted_at ? toDate(row.posted_at) : null,
    ageText: row.age_text,
    commentsCount: row.comments_count === null ? null : Number(row.comments_count),
    onFrontPage: row.on_front_page,
    firstSeenAt: toDate(row.first_seen_at),
    lastSeenAt: toDate(row.last_seen_at),
    emailedAt: row.emailed_at ? toDate(row.emailed_at) : null
  };
}

export class PgHackerNewsRepository implements HackerNewsRepository {
  constructor(private readonly pool: Pool | null) {}

  async getFrontPage(): Promise<HackerNewsStory[]> {
    const db = requirePool(this.pool);
    const result = await db.query<HackerNewsStoryRow>(
      `SELECT
         hn_id,
         rank,
         title,
         url,
         domain,
         points,
         author,
         posted_at,
         age_text,
         comments_count,
         on_front_page,
         first_seen_at,
         last_seen_at,
         emailed_at
       FROM hacker_news_stories
       WHERE on_front_page = TRUE
       ORDER BY rank ASC`
    );
    return result.rows.map(mapStoryRow);
  }

  async getPendingDigestStories(): Promise<HackerNewsStory[]> {
    const db = requirePool(this.pool);
    const result = await db.query<HackerNewsStoryRow>(
      `SELECT
         hn_id,
         rank,
         title,
         url,
         domain,
         points,
         author,
         posted_at,
         age_text,
         comments_count,
         on_front_page,
         first_seen_at,
         last_seen_at,
         emailed_at
       FROM hacker_news_stories
       WHERE on_front_page = TRUE AND emailed_at IS NULL
       ORDER BY rank ASC`
    );
    return result.rows.map(mapStoryRow);
  }

  async replaceFrontPage(stories: ParsedHackerNewsStory[], syncedAt: Date): Promise<void> {
    const db = requirePool(this.pool);
    await withTransaction(db, async (client) => {
      await client.query(`UPDATE hacker_news_stories SET on_front_page = FALSE WHERE on_front_page = TRUE`);

      if (stories.length > 0) {
        const hnIds = stories.map((story) => story.hnId);
        const ranks = stories.map((story) => story.rank);
        const titles = stories.map((story) => story.title);
        const urls = stories.map((story) => story.url);
        const domains = stories.map((story) => story.domain);
        const points = stories.map((story) => story.points);
        const authors = stories.map((story) => story.author);
        const postedAts = stories.map((story) => (story.postedAt ? story.postedAt.toISOString() : null));
        const ageTexts = stories.map((story) => story.ageText);
        const commentsCounts = stories.map((story) => story.commentsCount);

        await client.query(
          `INSERT INTO hacker_news_stories (
             hn_id,
             rank,
             title,
             url,
             domain,
             points,
             author,
             posted_at,
             age_text,
             comments_count,
             on_front_page,
             first_seen_at,
             last_seen_at
           )
           SELECT
             u.hn_id,
             u.rank,
             u.title,
             u.url,
             u.domain,
             u.points,
             u.author,
             u.posted_at,
             u.age_text,
             u.comments_count,
             TRUE,
             $11,
             $11
           FROM UNNEST(
             $1::text[],
             $2::int[],
             $3::text[],
             $4::text[],
             $5::text[],
             $6::int[],
             $7::text[],
             $8::timestamptz[],
             $9::text[],
             $10::int[]
           ) AS u(
             hn_id,
             rank,
             title,
             url,
             domain,
             points,
             author,
             posted_at,
             age_text,
             comments_count
           )
           ON CONFLICT (hn_id) DO UPDATE SET
             rank = EXCLUDED.rank,
             title = EXCLUDED.title,
             url = EXCLUDED.url,
             domain = EXCLUDED.domain,
             points = EXCLUDED.points,
             author = EXCLUDED.author,
             posted_at = COALESCE(EXCLUDED.posted_at, hacker_news_stories.posted_at),
             age_text = EXCLUDED.age_text,
             comments_count = EXCLUDED.comments_count,
             on_front_page = TRUE,
             last_seen_at = EXCLUDED.last_seen_at`,
          [
            hnIds,
            ranks,
            titles,
            urls,
            domains,
            points,
            authors,
            postedAts,
            ageTexts,
            commentsCounts,
            syncedAt
          ]
        );
      }

      await client.query(
        `INSERT INTO hacker_news_digest_state (id, last_synced_at)
         VALUES (1, $1)
         ON CONFLICT (id) DO UPDATE SET last_synced_at = EXCLUDED.last_synced_at`,
        [syncedAt]
      );
    });
  }

  async markStoriesEmailed(hnIds: string[], emailedAt: Date): Promise<void> {
    if (hnIds.length === 0) {
      return;
    }
    const db = requirePool(this.pool);
    await db.query(
      `UPDATE hacker_news_stories
       SET emailed_at = $2
       WHERE hn_id = ANY($1::text[]) AND emailed_at IS NULL`,
      [hnIds, emailedAt]
    );
  }

  async getDigestState(): Promise<HackerNewsDigestState> {
    const db = requirePool(this.pool);
    const result = await db.query<HackerNewsStateRow>(
      `SELECT
         s.last_synced_at,
         s.last_emailed_at,
         s.last_digest_date,
         s.last_run_error,
         (
           SELECT COUNT(*)::int
           FROM hacker_news_stories
           WHERE on_front_page = TRUE AND emailed_at IS NULL
         ) AS new_count,
         (
           SELECT COUNT(*)::int
           FROM hacker_news_stories
         ) AS total_tracked
       FROM hacker_news_digest_state s
       WHERE s.id = 1
       LIMIT 1`
    );
    const row = result.rows[0];
    return {
      lastSyncedAt: row?.last_synced_at ? toDate(row.last_synced_at) : null,
      lastEmailedAt: row?.last_emailed_at ? toDate(row.last_emailed_at) : null,
      lastDigestDate: row?.last_digest_date ?? null,
      lastRunError: row?.last_run_error ?? null,
      newCount: Number(row?.new_count ?? 0),
      totalTracked: Number(row?.total_tracked ?? 0)
    };
  }

  async updateDigestState(patch: UpdateHackerNewsDigestStateParams): Promise<void> {
    const setParts: string[] = [];
    const values: unknown[] = [];

    if (patch.lastSyncedAt !== undefined) {
      values.push(patch.lastSyncedAt);
      setParts.push(`last_synced_at = $${values.length}`);
    }
    if (patch.lastEmailedAt !== undefined) {
      values.push(patch.lastEmailedAt);
      setParts.push(`last_emailed_at = $${values.length}`);
    }
    if (patch.lastDigestDate !== undefined) {
      values.push(patch.lastDigestDate);
      setParts.push(`last_digest_date = $${values.length}`);
    }
    if (patch.lastRunError !== undefined) {
      values.push(patch.lastRunError);
      setParts.push(`last_run_error = $${values.length}`);
    }

    if (setParts.length === 0) {
      return;
    }

    const db = requirePool(this.pool);
    await db.query(
      `INSERT INTO hacker_news_digest_state (id)
       VALUES (1)
       ON CONFLICT (id) DO NOTHING`
    );
    await db.query(
      `UPDATE hacker_news_digest_state
       SET ${setParts.join(', ')}
       WHERE id = 1`,
      values
    );
  }
}
