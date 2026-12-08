import fs from 'node:fs';
import path from 'node:path';

export interface AppEnv {
  port: number;
  nodeEnv: string;
  appOrigin: string;
  databaseUrl: string;
  allowedGoogleEmail: string;
  googleClientId: string;
  googleClientSecret: string;
  googleRedirectUri: string;
  googleDriveFolderId: string;
  countryStateCityApiKey?: string | undefined;
  sessionSecret: string;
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

  return {
    port: Number.isNaN(port) ? 4000 : port,
    nodeEnv: process.env.NODE_ENV?.trim() || 'development',
    appOrigin,
    databaseUrl: process.env.DATABASE_URL?.trim() || '',
    allowedGoogleEmail: process.env.ALLOWED_GOOGLE_EMAIL?.trim().toLowerCase() || 'vyshnavpcnaravoor@gmail.com',
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || '',
    googleRedirectUri: process.env.GOOGLE_REDIRECT_URI?.trim() || `${appOrigin}/api/auth/google/callback`,
    googleDriveFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() || '',
    countryStateCityApiKey: process.env.COUNTRY_STATE_CITY_API_KEY?.trim() || '',
    sessionSecret: process.env.SESSION_SECRET?.trim() || ''
  };
}
