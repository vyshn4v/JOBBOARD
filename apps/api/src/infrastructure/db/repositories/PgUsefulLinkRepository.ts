import type { UsefulLinkDto, UsefulLinkSort } from '@jobboard/shared';
import type { Pool } from 'pg';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type {
  CreateUsefulLinkParams,
  UpdateUsefulLinkParams,
  UsefulLinkListData,
  UsefulLinkListFilters,
  UsefulLinkRepository
} from '../../../domain/repositories/UsefulLinkRepository.js';
import { isUuid, requirePool, throwMappedPgError, withTransaction } from '../pool.js';
import { toIsoString } from './pgRowMappers.js';

interface UsefulLinkSubRow {
  id: string;
  parent_id: string | null;
  title: string;
  url: string;
  read_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface UsefulLinkRow extends UsefulLinkSubRow {
  sub_links?: UsefulLinkSubRow[] | null | undefined;
}

interface CountRow {
  total_count: number;
}

interface ParentCheckRow {
  id: string;
  parent_id: string | null;
}

function mapSubLink(row: UsefulLinkSubRow): UsefulLinkDto {
  const readAt = row.read_at ? toIsoString(row.read_at) : null;
  return {
    id: row.id,
    parentId: row.parent_id,
    title: row.title,
    url: row.url,
    readAt,
    isRead: readAt !== null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    subLinks: []
  };
}

function mapRow(row: UsefulLinkRow): UsefulLinkDto {
  const readAt = row.read_at ? toIsoString(row.read_at) : null;
  return {
    id: row.id,
    parentId: row.parent_id,
    title: row.title,
    url: row.url,
    readAt,
    isRead: readAt !== null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    subLinks: Array.isArray(row.sub_links) ? row.sub_links.map(mapSubLink) : []
  };
}

function resolveOrderBy(sort: UsefulLinkSort | undefined): string {
  switch (sort) {
    case 'oldest':
      return 'ORDER BY l.created_at ASC, l.id ASC';
    case 'title':
      return 'ORDER BY LOWER(l.title) ASC, l.created_at DESC';
    case 'recent':
    default:
      return 'ORDER BY l.created_at DESC, l.id DESC';
  }
}

const SUB_LINKS_AGG_SQL = `
  COALESCE(
    (
      SELECT json_agg(
        json_build_object(
          'id', c.id,
          'parent_id', c.parent_id,
          'title', c.title,
          'url', c.url,
          'read_at', c.read_at,
          'created_at', c.created_at,
          'updated_at', c.updated_at
        )
        ORDER BY c.created_at ASC, c.id ASC
      )
      FROM useful_links c
      WHERE c.user_id = l.user_id AND c.parent_id = l.id
    ),
    '[]'::json
  ) AS sub_links
`;

export class PgUsefulLinkRepository implements UsefulLinkRepository {
  constructor(private readonly pool: Pool | null) {}

  async listByUser(
    userId: string,
    filters: UsefulLinkListFilters
  ): Promise<UsefulLinkListData> {
    if (!isUuid(userId)) {
      return {
        items: [],
        total: 0,
        page: 1,
        limit: filters.limit,
        totalPages: 1
      };
    }

    const db = requirePool(this.pool);
    const params: unknown[] = [userId];
    const whereParts: string[] = ['l.user_id = $1', 'l.parent_id IS NULL'];

    if (filters.readStatus === 'UNREAD') {
      whereParts.push('l.read_at IS NULL');
    } else if (filters.readStatus === 'READ') {
      whereParts.push('l.read_at IS NOT NULL');
    }

    if (filters.query && filters.query.length > 0) {
      params.push(`%${filters.query}%`);
      const idx = params.length;
      whereParts.push(
        `(l.title ILIKE $${idx}
          OR l.url ILIKE $${idx}
          OR EXISTS (
            SELECT 1
            FROM useful_links ch
            WHERE ch.user_id = l.user_id
              AND ch.parent_id = l.id
              AND (ch.title ILIKE $${idx} OR ch.url ILIKE $${idx})
          ))`
      );
    }

    const whereClause = whereParts.join(' AND ');
    const countRes = await db.query<CountRow>(
      `SELECT COUNT(*)::int AS total_count
       FROM useful_links l
       WHERE ${whereClause}`,
      params
    );
    const total = Number(countRes.rows[0]?.total_count ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / filters.limit));
    const page = Math.min(Math.max(1, filters.page), totalPages);
    const offset = (page - 1) * filters.limit;

    const itemParams = [...params, filters.limit, offset];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const itemsRes = await db.query<UsefulLinkRow>(
      `SELECT
         l.id,
         l.parent_id,
         l.title,
         l.url,
         l.read_at,
         l.created_at,
         l.updated_at,
         ${SUB_LINKS_AGG_SQL}
       FROM useful_links l
       WHERE ${whereClause}
       ${resolveOrderBy(filters.sort)}
       LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
      itemParams
    );

    return {
      items: itemsRes.rows.map(mapRow),
      total,
      page,
      limit: filters.limit,
      totalPages
    };
  }

  async create(userId: string, params: CreateUsefulLinkParams): Promise<UsefulLinkDto> {
    if (!isUuid(userId)) {
      throw new Error('Invalid user ID.');
    }
    const db = requirePool(this.pool);
    try {
      return await withTransaction(db, async (client) => {
        if (params.parentId !== null) {
          if (!isUuid(params.parentId)) {
            throw new DomainError('NOT_FOUND', 'Parent useful link not found.');
          }
          const parentRes = await client.query<ParentCheckRow>(
            `SELECT id, parent_id
             FROM useful_links
             WHERE user_id = $1 AND id = $2
             FOR UPDATE`,
            [userId, params.parentId]
          );
          const parent = parentRes.rows[0];
          if (!parent) {
            throw new DomainError('NOT_FOUND', 'Parent useful link not found.');
          }
          if (parent.parent_id !== null) {
            throw new DomainError('VALIDATION', 'Sub-links cannot have their own sub-links.');
          }
        }

        const result = await client.query<UsefulLinkSubRow>(
          `INSERT INTO useful_links (user_id, parent_id, title, url)
           VALUES ($1, $2, $3, $4)
           RETURNING id, parent_id, title, url, read_at, created_at, updated_at`,
          [userId, params.parentId, params.title, params.url]
        );
        const row = result.rows[0];
        if (!row) {
          throw new Error('Failed to create useful link.');
        }
        return mapRow({ ...row, sub_links: [] });
      });
    } catch (error) {
      throwMappedPgError(error, 'Failed to save useful link.');
    }
  }

  async update(
    userId: string,
    linkId: string,
    params: UpdateUsefulLinkParams
  ): Promise<UsefulLinkDto | null> {
    if (!isUuid(userId) || !isUuid(linkId)) {
      return null;
    }
    const setParts: string[] = [];
    const values: unknown[] = [userId, linkId];

    if (params.title !== undefined) {
      values.push(params.title);
      setParts.push(`title = $${values.length}`);
    }
    if (params.url !== undefined) {
      values.push(params.url);
      setParts.push(`url = $${values.length}`);
    }
    if (params.isRead !== undefined) {
      setParts.push(params.isRead ? 'read_at = COALESCE(read_at, NOW())' : 'read_at = NULL');
    }
    if (setParts.length === 0) {
      return null;
    }

    setParts.push('updated_at = NOW()');
    const db = requirePool(this.pool);
    try {
      const result = await db.query<UsefulLinkRow>(
        `UPDATE useful_links l
         SET ${setParts.join(', ')}
         WHERE l.user_id = $1 AND l.id = $2
         RETURNING
           l.id,
           l.parent_id,
           l.title,
           l.url,
           l.read_at,
           l.created_at,
           l.updated_at,
           ${SUB_LINKS_AGG_SQL}`,
        values
      );
      const row = result.rows[0];
      return row ? mapRow(row) : null;
    } catch (error) {
      throwMappedPgError(error, 'Failed to update useful link.');
    }
  }

  async delete(userId: string, linkId: string): Promise<boolean> {
    if (!isUuid(userId) || !isUuid(linkId)) {
      return false;
    }
    const db = requirePool(this.pool);
    const result = await db.query<{ id: string }>(
      `DELETE FROM useful_links
       WHERE user_id = $1 AND id = $2
       RETURNING id`,
      [userId, linkId]
    );
    return result.rows.length > 0;
  }
}
