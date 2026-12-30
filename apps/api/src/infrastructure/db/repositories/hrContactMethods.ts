import type { PgQueryable } from '../pool.js';

export type HrContactMethodKind = 'email' | 'phone';

export const HR_EMAILS_SUBQUERY_SQL = `
  COALESCE(
    (
      SELECT json_agg(m.value ORDER BY m.is_primary DESC, m.sort_order ASC, m.created_at ASC)
      FROM hr_contact_methods m
      WHERE m.hr_contact_id = h.id AND m.user_id = h.user_id AND m.kind = 'email'
    ),
    '[]'::json
  )
`;

export const HR_PHONES_SUBQUERY_SQL = `
  COALESCE(
    (
      SELECT json_agg(m.value ORDER BY m.is_primary DESC, m.sort_order ASC, m.created_at ASC)
      FROM hr_contact_methods m
      WHERE m.hr_contact_id = h.id AND m.user_id = h.user_id AND m.kind = 'phone'
    ),
    '[]'::json
  )
`;

function deduplicateStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

export function mapHrMethodList(
  rawValues: unknown,
  legacyValue: string | null | undefined
): string[] {
  const list = Array.isArray(rawValues)
    ? deduplicateStrings(rawValues.filter((item): item is string => typeof item === 'string'))
    : [];
  if (list.length > 0) {
    return list;
  }
  const fallback = typeof legacyValue === 'string' ? legacyValue.trim() : '';
  return fallback ? [fallback] : [];
}

export async function replaceHrContactMethods(
  db: PgQueryable,
  userId: string,
  hrId: string,
  kind: HrContactMethodKind,
  values: string[]
): Promise<void> {
  const normalized = deduplicateStrings(values);
  await db.query(
    `DELETE FROM hr_contact_methods
     WHERE hr_contact_id = $1 AND user_id = $2 AND kind = $3`,
    [hrId, userId, kind]
  );
  if (normalized.length === 0) {
    return;
  }
  const primaryFlags = normalized.map((_, idx) => idx === 0);
  const sortOrders = normalized.map((_, idx) => idx);
  await db.query(
    `INSERT INTO hr_contact_methods (user_id, hr_contact_id, kind, value, is_primary, sort_order)
     SELECT $1, $2, $3, entry.value, entry.is_primary, entry.sort_order
     FROM UNNEST($4::text[], $5::boolean[], $6::integer[]) AS entry(value, is_primary, sort_order)`,
    [userId, hrId, kind, normalized, primaryFlags, sortOrders]
  );
}

export async function resolveHrMethodUpdate(
  db: PgQueryable,
  userId: string,
  hrId: string,
  kind: HrContactMethodKind,
  explicitList: string[] | undefined,
  legacySingle: string | null | undefined
): Promise<{ shouldSync: boolean; values: string[] }> {
  if (explicitList !== undefined) {
    return { shouldSync: true, values: deduplicateStrings(explicitList) };
  }
  if (legacySingle === undefined) {
    return { shouldSync: false, values: [] };
  }
  const existingRes = await db.query<{ value: string }>(
    `SELECT value
     FROM hr_contact_methods
     WHERE hr_contact_id = $1 AND user_id = $2 AND kind = $3
     ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,
    [hrId, userId, kind]
  );
  const existing = existingRes.rows.map((row) => row.value);
  if (legacySingle === null) {
    return { shouldSync: true, values: existing.slice(1) };
  }
  return {
    shouldSync: true,
    values: deduplicateStrings([legacySingle, ...existing.slice(1)])
  };
}
