import type { CompanyWebsiteDto, CreateWebsiteInput } from '@jobboard/shared';
import type { Pool } from 'pg';
import { DomainError } from '../../../domain/errors/DomainError.js';
import type { WebsiteRepository } from '../../../domain/repositories/WebsiteRepository.js';
import { isUuid, requirePool, throwMappedPgError, withTransaction } from '../pool.js';
import { mapWebsiteRow, type WebsiteRowLike } from './pgRowMappers.js';

export class PgWebsiteRepository implements WebsiteRepository {
  constructor(private readonly pool: Pool | null) {}

  async listByUser(userId: string, companyId?: string): Promise<CompanyWebsiteDto[]> {
    if (!isUuid(userId)) {
      return [];
    }
    if (companyId !== undefined && !isUuid(companyId)) {
      return [];
    }
    const db = requirePool(this.pool);
    const params: unknown[] = [userId];
    let sql = `
      SELECT id, company_id, url, label, is_primary, created_at
      FROM company_websites
      WHERE user_id = $1
    `;
    if (companyId !== undefined) {
      params.push(companyId);
      sql += ` AND company_id = $2`;
    }
    sql += ` ORDER BY is_primary DESC, created_at ASC`;

    const result = await db.query<WebsiteRowLike>(sql, params);
    return result.rows.map(mapWebsiteRow);
  }

  async createForCompany(
    userId: string,
    companyId: string,
    input: CreateWebsiteInput
  ): Promise<CompanyWebsiteDto> {
    if (!isUuid(companyId)) {
      throw new DomainError('NOT_FOUND', 'Company not found.');
    }
    const db = requirePool(this.pool);
    try {
      return await withTransaction(db, async (client) => {
        const companyCheck = await client.query<{ id: string }>(
          `SELECT id FROM companies WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [companyId, userId]
        );
        if (companyCheck.rows.length === 0) {
          throw new DomainError('NOT_FOUND', 'Company not found.');
        }

        let isPrimary = input.isPrimary;
        if (isPrimary === undefined) {
          const existingPrimary = await client.query<{ id: string }>(
            `SELECT id FROM company_websites WHERE company_id = $1 AND user_id = $2 LIMIT 1`,
            [companyId, userId]
          );
          isPrimary = existingPrimary.rows.length === 0;
        } else if (isPrimary) {
          await client.query(
            `UPDATE company_websites SET is_primary = FALSE WHERE company_id = $1 AND user_id = $2`,
            [companyId, userId]
          );
        }

        const inserted = await client.query<WebsiteRowLike>(
          `INSERT INTO company_websites (user_id, company_id, url, label, is_primary)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, company_id, url, label, is_primary, created_at`,
          [userId, companyId, input.url, input.label ?? 'main', isPrimary]
        );
        const row = inserted.rows[0];
        if (!row) {
          throw new Error('Failed to create company website.');
        }
        return mapWebsiteRow(row);
      });
    } catch (error) {
      throwMappedPgError(error, 'This website URL is already added for the company.');
    }
  }

  async delete(userId: string, websiteId: string): Promise<boolean> {
    if (!isUuid(userId) || !isUuid(websiteId)) {
      return false;
    }
    const db = requirePool(this.pool);
    const result = await db.query(
      `DELETE FROM company_websites WHERE id = $1 AND user_id = $2`,
      [websiteId, userId]
    );
    return (result.rowCount ?? 0) > 0;
  }
}
