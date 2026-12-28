import type { CachePort, CacheSetOptions } from '../../domain/services/CachePort.js';

export const DEFAULT_REDIS_KEY_PREFIX = 'JOBBOARD';

export const CACHE_TTLS = {
  session: 300,
  workspace: 300,
  leetcodeTags: 21_600,
  locations: 86_400
} as const;

export const cacheScopes = {
  authUser: (userId: string) => `u:${userId}:auth`,
  jobs: (userId: string) => `u:${userId}:jobs`,
  companies: (userId: string) => `u:${userId}:companies`,
  hrs: (userId: string) => `u:${userId}:hrs`,
  resumes: (userId: string) => `u:${userId}:resumes`,
  leetcode: (userId: string) => `u:${userId}:leetcode`,
  interview: (userId: string) => `u:${userId}:interview`,
  leetcodeTags: 'leetcode:tags',
  leetcodeDashboards: 'leetcode:dashboards',
  locations: 'locations'
} as const;

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function serializeFilterKey(filters: Record<string, unknown> | undefined): string {
  if (!filters) {
    return 'default';
  }
  const entries = Object.entries(filters)
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim().length > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value] as const);

  if (entries.length === 0) {
    return 'default';
  }

  const serialized = JSON.stringify(entries);
  if (serialized.length <= 96 && !serialized.includes('\n') && !serialized.includes('\r')) {
    return `q_${fnv1aHex(serialized)}_${serialized.length}`;
  }
  return `h_${fnv1aHex(serialized)}_${serialized.length}`;
}

export const cacheKeys = {
  authSession: (sessionId: string) => `auth:session:${sessionId}`,
  jobsList: (userId: string, filters?: Record<string, unknown>) =>
    `u:${userId}:jobs:list:${serializeFilterKey(filters)}`,
  jobDetail: (userId: string, jobId: string) => `u:${userId}:jobs:detail:${jobId}`,
  jobCautions: (userId: string, params?: Record<string, unknown>) =>
    `u:${userId}:jobs:cautions:${serializeFilterKey(params)}`,
  companiesList: (userId: string, filters?: Record<string, unknown>) =>
    `u:${userId}:companies:list:${serializeFilterKey(filters)}`,
  companyDetail: (userId: string, companyId: string) =>
    `u:${userId}:companies:detail:${companyId}`,
  hrsList: (userId: string, filters?: Record<string, unknown>) =>
    `u:${userId}:hrs:list:${serializeFilterKey(filters)}`,
  hrDetail: (userId: string, hrId: string) => `u:${userId}:hrs:detail:${hrId}`,
  resumesList: (userId: string, filters?: Record<string, unknown>) =>
    `u:${userId}:resumes:list:${serializeFilterKey(filters)}`,
  leetcodeTags: () => 'leetcode:tags',
  leetcodeDashboard: (userId: string, dateKey: string) =>
    `u:${userId}:leetcode:dashboard:${dateKey}`,
  interviewList: (userId: string, filters?: Record<string, unknown>) =>
    `u:${userId}:interview:list:${serializeFilterKey(filters)}`,
  interviewTags: (userId: string) => `u:${userId}:interview:tags`,
  locationsCountries: () => 'locations:countries',
  locationsStates: (countryIso2: string) => `locations:states:${countryIso2}`,
  locationsCities: (countryIso2: string, stateIso2: string) =>
    `locations:cities:${countryIso2}:${stateIso2}`
} as const;

export function getLocalIsoDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getOrSetCache<T>(
  cache: CachePort | undefined,
  key: string,
  options: CacheSetOptions,
  loader: () => Promise<T>
): Promise<T> {
  if (!cache) {
    return loader();
  }
  const cached = await cache.get<T>(key);
  if (cached !== null) {
    return cached;
  }
  const loaded = await loader();
  await cache.set(key, loaded, options);
  return loaded;
}

export async function invalidateCacheScopes(
  cache: CachePort | undefined,
  scopes: readonly string[]
): Promise<void> {
  if (!cache || scopes.length === 0) {
    return;
  }
  await cache.invalidateScopes(scopes);
}
