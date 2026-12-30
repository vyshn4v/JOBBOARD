import fs from 'node:fs';
import path from 'node:path';

export interface AppEnv {
  port: number;
  nodeEnv: string;
  appOrigin: string;
  databaseUrl: string;
  redisUrl?: string | undefined;
  redisKeyPrefix?: string | undefined;
  allowedGoogleEmail: string;
  googleClientId: string;
  googleClientSecret: string;
  googleRedirectUri: string;
  googleDriveFolderId: string;
  countryStateCityApiKey?: string | undefined;
  sessionSecret: string;
  museApiKey?: string | undefined;
  openrouterApiKey?: string | undefined;
  openrouterBaseUrl?: string | undefined;
  openrouterModel?: string | undefined;
  openrouterModels?: string | undefined;
  smtpHost?: string | undefined;
  smtpPort?: number | undefined;
  smtpSecure?: boolean | undefined;
  smtpUser?: string | undefined;
  smtpPass?: string | undefined;
  smtpFrom?: string | undefined;
  hnDigestEnabled?: boolean | undefined;
  hnDigestToEmail?: string | undefined;
  hnDigestHour?: number | undefined;
  hnDigestMinute?: number | undefined;
  hnDigestTimezone?: string | undefined;
  hnSyncIntervalMinutes?: number | undefined;
  hnSyncMaxPages?: number | undefined;
  hnDigestEmailLimit?: number | undefined;
}

function parseBoundedInt(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (Number.isNaN(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function resolveTimezone(raw: string | undefined, fallback: string): string {
  const candidate = raw?.trim();
  if (!candidate) {
    return fallback;
  }
  try {
    Intl.DateTimeFormat('en-CA', { timeZone: candidate });
    return candidate;
  } catch {
    return fallback;
  }
}

function loadNearestEnvFile(): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(import.meta.dirname, '../../../../../.env')
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      process.loadEnvFile(filePath);
      return;
    }
  }
}

export function loadEnv(): AppEnv {
  loadNearestEnvFile();

  const port = Number.parseInt(process.env.PORT ?? '4000', 10);
  const appOrigin = process.env.APP_ORIGIN?.trim() || `http://localhost:${Number.isNaN(port) ? 4000 : port}`;
  const allowedGoogleEmail =
    process.env.ALLOWED_GOOGLE_EMAIL?.trim().toLowerCase() || 'vyshnavpcnaravoor@gmail.com';
  const smtpPort = parseBoundedInt(process.env.SMTP_PORT, 465, 1, 65535);
  const rawSmtpSecure = process.env.SMTP_SECURE?.trim().toLowerCase();
  const smtpSecure =
    rawSmtpSecure === 'true' ? true : rawSmtpSecure === 'false' ? false : smtpPort === 465;

  return {
    port: Number.isNaN(port) ? 4000 : port,
    nodeEnv: process.env.NODE_ENV?.trim() || 'development',
    appOrigin,
    databaseUrl: process.env.DATABASE_URL?.trim() || '',
    redisUrl: process.env.REDIS_URL?.trim() || '',
    redisKeyPrefix: process.env.REDIS_KEY_PREFIX?.trim() || 'JOBBOARD',
    allowedGoogleEmail,
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
    googleRedirectUri: process.env.GOOGLE_REDIRECT_URI?.trim() || `${appOrigin}/api/auth/google/callback`,
    googleDriveFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() || '',
    countryStateCityApiKey: process.env.COUNTRY_STATE_CITY_API_KEY?.trim() || '',
    sessionSecret: process.env.SESSION_SECRET?.trim() || '',
    museApiKey: process.env.MUSE_API_KEY?.trim() || '',
    openrouterApiKey: process.env.OPENROUTER_API_KEY?.trim() || '',
    openrouterBaseUrl:
      process.env.OPENROUTER_BASE_URL?.trim() || 'https://openrouter.ai/api/v1',
    openrouterModel: process.env.OPENROUTER_MODEL?.trim() || 'z-ai/glm-5.3:free',
    openrouterModels: process.env.OPENROUTER_MODELS?.trim() || '',
    smtpHost: process.env.SMTP_HOST?.trim() || '',
    smtpPort,
    smtpSecure,
    smtpUser: process.env.SMTP_USER?.trim() || '',
    smtpPass: process.env.SMTP_PASS ?? '',
    smtpFrom: process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || '',
    hnDigestEnabled: process.env.HN_DIGEST_ENABLED?.trim().toLowerCase() !== 'false',
    hnDigestToEmail: process.env.HN_DIGEST_TO_EMAIL?.trim().toLowerCase() || allowedGoogleEmail,
    hnDigestHour: parseBoundedInt(process.env.HN_DIGEST_HOUR, 7, 0, 23),
    hnDigestMinute: parseBoundedInt(process.env.HN_DIGEST_MINUTE, 0, 0, 59),
    hnDigestTimezone: resolveTimezone(process.env.HN_DIGEST_TIMEZONE, 'Asia/Kolkata'),
    hnSyncIntervalMinutes: parseBoundedInt(process.env.HN_SYNC_INTERVAL_MINUTES, 30, 5, 1440),
    hnSyncMaxPages: parseBoundedInt(process.env.HN_SYNC_MAX_PAGES, 3, 1, 10),
    hnDigestEmailLimit: parseBoundedInt(process.env.HN_DIGEST_EMAIL_LIMIT, 30, 1, 100)
  };
}
