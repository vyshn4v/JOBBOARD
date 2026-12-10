import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { AuthenticateWithGoogleUseCase } from '../../application/useCases/auth/AuthenticateWithGoogleUseCase.js';
import { GetCurrentUserUseCase } from '../../application/useCases/auth/GetCurrentUserUseCase.js';
import { LogoutUseCase } from '../../application/useCases/auth/LogoutUseCase.js';
import { ResolveGoogleAccessTokenUseCase } from '../../application/useCases/auth/ResolveGoogleAccessTokenUseCase.js';
import { ValidateSessionUseCase } from '../../application/useCases/auth/ValidateSessionUseCase.js';
import {
  CreateCompanyUseCase,
  GetCompanyUseCase,
  ListCompaniesUseCase,
  SetCompanyArchiveUseCase,
  UpdateCompanyUseCase
} from '../../application/useCases/companies/CompanyUseCases.js';
import { GetHealthStatusUseCase } from '../../application/useCases/health/GetHealthStatusUseCase.js';
import {
  CreateHrContactUseCase,
  GetHrContactUseCase,
  ListHrContactsUseCase,
  SetHrArchiveUseCase,
  UpdateHrContactUseCase
} from '../../application/useCases/hrs/HrUseCases.js';
import {
  CreateJobApplicationUseCase,
  GetJobApplicationDetailUseCase,
  ListJobApplicationsUseCase,
  SetJobArchiveUseCase,
  UpdateJobApplicationUseCase,
  UpdateJobStatusUseCase
} from '../../application/useCases/jobs/JobApplicationUseCases.js';
import {
  DeleteLeetCodeQuestionUseCase,
  GetLeetCodeDashboardUseCase,
  ImportSolvedLeetCodeQuestionsUseCase,
  ListLeetCodeBoardUseCase,
  ListLeetCodeTagsUseCase,
  SaveLeetCodeQuestionUseCase,
  SearchLeetCodeCatalogUseCase,
  SyncLeetCodeCatalogUseCase,
  UpdateLeetCodeQuestionUseCase
} from '../../application/useCases/leetcode/LeetCodeUseCases.js';
import {
  ListCitiesUseCase,
  ListCountriesUseCase,
  ListStatesUseCase
} from '../../application/useCases/locations/LocationUseCases.js';
import { CreateResumeUploadSessionUseCase } from '../../application/useCases/resumes/CreateResumeUploadSessionUseCase.js';
import { EnsureDriveFolderUseCase } from '../../application/useCases/resumes/EnsureDriveFolderUseCase.js';
import {
  CreateResumeUseCase,
  ListResumesUseCase,
  SetResumeArchiveUseCase
} from '../../application/useCases/resumes/ResumeUseCases.js';
import {
  CreateWebsiteUseCase,
  DeleteWebsiteUseCase,
  ListWebsitesUseCase
} from '../../application/useCases/websites/WebsiteUseCases.js';
import type { AuthSessionRepository } from '../../domain/repositories/AuthSessionRepository.js';
import type { CompanyRepository } from '../../domain/repositories/CompanyRepository.js';
import type { HrRepository } from '../../domain/repositories/HrRepository.js';
import type { JobApplicationRepository } from '../../domain/repositories/JobApplicationRepository.js';
import type { LeetCodeRepository } from '../../domain/repositories/LeetCodeRepository.js';
import type { ResumeRepository } from '../../domain/repositories/ResumeRepository.js';
import type { UserRepository } from '../../domain/repositories/UserRepository.js';
import type { WebsiteRepository } from '../../domain/repositories/WebsiteRepository.js';
import type { DatabaseHealthPort } from '../../domain/services/DatabaseHealthPort.js';
import type { DriveStoragePort } from '../../domain/services/DriveStoragePort.js';
import type { GoogleOAuthPort } from '../../domain/services/GoogleOAuthPort.js';
import type { LeetCodeCatalogPort } from '../../domain/services/LeetCodeCatalogPort.js';
import type { LocationCatalogPort } from '../../domain/services/LocationCatalogPort.js';
import { loadEnv, type AppEnv } from '../../infrastructure/config/env.js';
import { createPgPool, PgDatabaseHealthAdapter } from '../../infrastructure/db/pool.js';
import { PgAuthSessionRepository } from '../../infrastructure/db/repositories/PgAuthSessionRepository.js';
import { PgCompanyRepository } from '../../infrastructure/db/repositories/PgCompanyRepository.js';
import { PgHrRepository } from '../../infrastructure/db/repositories/PgHrRepository.js';
import { PgJobApplicationRepository } from '../../infrastructure/db/repositories/PgJobApplicationRepository.js';
import { PgLeetCodeRepository } from '../../infrastructure/db/repositories/PgLeetCodeRepository.js';
import { PgResumeRepository } from '../../infrastructure/db/repositories/PgResumeRepository.js';
import { PgUserRepository } from '../../infrastructure/db/repositories/PgUserRepository.js';
import { PgWebsiteRepository } from '../../infrastructure/db/repositories/PgWebsiteRepository.js';
import { GoogleDriveClient } from '../../infrastructure/google/GoogleDriveClient.js';
import { GoogleOAuthClient } from '../../infrastructure/google/GoogleOAuthClient.js';
import { LeetCodeGraphqlClient } from '../../infrastructure/leetcode/LeetCodeGraphqlClient.js';
import { CountryStateCityClient } from '../../infrastructure/location/CountryStateCityClient.js';
import { AesGcmCipher } from '../../infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../../infrastructure/security/CookieSigner.js';
import { sendJson, type HttpContext } from './context.js';
import { createAuthController } from './controllers/authController.js';
import { createCompanyController } from './controllers/companyController.js';
import { createDriveController } from './controllers/driveController.js';
import { createHealthController } from './controllers/healthController.js';
import { createHrController } from './controllers/hrController.js';
import { createJobController } from './controllers/jobController.js';
import { createLeetCodeController } from './controllers/leetcodeController.js';
import { createLocationController } from './controllers/locationController.js';
import { createResumeController } from './controllers/resumeController.js';
import { createWebsiteController } from './controllers/websiteController.js';
import { createRequireAuth } from './middleware/requireAuth.js';
import { HttpRouter } from './router.js';
import { createStaticFileHandler, resolveWebDistDirectory } from './staticFiles.js';

function readProcessMetrics() {
  const usage = process.memoryUsage();
  const toMb = (bytes: number) => Math.round((bytes / (1024 * 1024)) * 100) / 100;
  return {
    rssMb: toMb(usage.rss),
    heapUsedMb: toMb(usage.heapUsed),
    uptimeSeconds: Math.round(process.uptime())
  };
}

export interface AppServerOverrides {
  env?: AppEnv | undefined;
  pool?: Pool | null | undefined;
  databaseHealth?: DatabaseHealthPort | undefined;
  users?: UserRepository | undefined;
  authSessions?: AuthSessionRepository | undefined;
  companies?: CompanyRepository | undefined;
  websites?: WebsiteRepository | undefined;
  hrs?: HrRepository | undefined;
  resumes?: ResumeRepository | undefined;
  jobs?: JobApplicationRepository | undefined;
  leetcode?: LeetCodeRepository | undefined;
  googleOAuth?: GoogleOAuthPort | undefined;
  driveStorage?: DriveStoragePort | undefined;
  locationCatalog?: LocationCatalogPort | undefined;
  leetcodeCatalog?: LeetCodeCatalogPort | undefined;
  staticDir?: string | null | undefined;
}

export function createAppServer(overrides: AppServerOverrides = {}) {
  const env = overrides.env ?? loadEnv();
  const ownsPool = overrides.pool === undefined;
  const pool: Pool | null =
    overrides.pool !== undefined ? overrides.pool : env.databaseUrl ? createPgPool(env.databaseUrl) : null;

  const databaseHealth = overrides.databaseHealth ?? new PgDatabaseHealthAdapter(pool);
  const users = overrides.users ?? new PgUserRepository(pool);
  const authSessions = overrides.authSessions ?? new PgAuthSessionRepository(pool);
  const companies = overrides.companies ?? new PgCompanyRepository(pool);
  const websites = overrides.websites ?? new PgWebsiteRepository(pool);
  const hrs = overrides.hrs ?? new PgHrRepository(pool);
  const resumes = overrides.resumes ?? new PgResumeRepository(pool);
  const jobs = overrides.jobs ?? new PgJobApplicationRepository(pool);
  const leetcodeRepo = overrides.leetcode ?? new PgLeetCodeRepository(pool);

  const googleOAuth =
    overrides.googleOAuth ??
    new GoogleOAuthClient({
      clientId: env.googleClientId,
      clientSecret: env.googleClientSecret,
      redirectUri: env.googleRedirectUri,
      driveScope: env.googleDriveFolderId.trim().length > 0
        ? 'https://www.googleapis.com/auth/drive'
        : 'https://www.googleapis.com/auth/drive.file'
    });
  const driveStorage = overrides.driveStorage ?? new GoogleDriveClient();
  const locationCatalog =
    overrides.locationCatalog ?? new CountryStateCityClient(env.countryStateCityApiKey ?? '');
  const leetcodeCatalog = overrides.leetcodeCatalog ?? new LeetCodeGraphqlClient();

  const tokenCipher = new AesGcmCipher(env.sessionSecret);
  const cookieSigner = new CookieSigner(env.sessionSecret);

  const healthUseCase = new GetHealthStatusUseCase(databaseHealth, readProcessMetrics);
  const validateSession = new ValidateSessionUseCase(authSessions, users, env.allowedGoogleEmail);
  const resolveAccessToken = new ResolveGoogleAccessTokenUseCase(
    authSessions,
    googleOAuth,
    tokenCipher
  );
  const authenticateWithGoogle = new AuthenticateWithGoogleUseCase(
    googleOAuth,
    users,
    authSessions,
    tokenCipher,
    env.allowedGoogleEmail
  );
  const getCurrentUser = new GetCurrentUserUseCase(validateSession);
  const logout = new LogoutUseCase(authSessions);

  const ensureDriveFolder = new EnsureDriveFolderUseCase(
    users,
    driveStorage,
    resolveAccessToken,
    env.googleDriveFolderId
  );
  const createUploadSession = new CreateResumeUploadSessionUseCase(
    ensureDriveFolder,
    resolveAccessToken,
    driveStorage,
    resumes
  );
  const createResume = new CreateResumeUseCase(resumes, driveStorage, resolveAccessToken);
  const listResumes = new ListResumesUseCase(resumes);
  const setResumeArchive = new SetResumeArchiveUseCase(resumes);

  const companyController = createCompanyController({
    listCompanies: new ListCompaniesUseCase(companies),
    getCompany: new GetCompanyUseCase(companies),
    createCompany: new CreateCompanyUseCase(companies),
    updateCompany: new UpdateCompanyUseCase(companies),
    setCompanyArchive: new SetCompanyArchiveUseCase(companies)
  });

  const websiteController = createWebsiteController({
    listWebsites: new ListWebsitesUseCase(websites),
    createWebsite: new CreateWebsiteUseCase(websites),
    deleteWebsite: new DeleteWebsiteUseCase(websites)
  });

  const hrController = createHrController({
    listHrs: new ListHrContactsUseCase(hrs),
    getHr: new GetHrContactUseCase(hrs),
    createHr: new CreateHrContactUseCase(hrs),
    updateHr: new UpdateHrContactUseCase(hrs),
    setHrArchive: new SetHrArchiveUseCase(hrs)
  });

  const jobController = createJobController({
    listJobs: new ListJobApplicationsUseCase(jobs),
    getJobDetail: new GetJobApplicationDetailUseCase(jobs),
    createJob: new CreateJobApplicationUseCase(jobs, createResume),
    updateJob: new UpdateJobApplicationUseCase(jobs),
    updateJobStatus: new UpdateJobStatusUseCase(jobs),
    setJobArchive: new SetJobArchiveUseCase(jobs)
  });

  const driveController = createDriveController(ensureDriveFolder);
  const resumeController = createResumeController({
    listResumes,
    createUploadSession,
    createResume,
    setResumeArchive,
    appOrigin: env.appOrigin,
    nodeEnv: env.nodeEnv
  });

  const authController = createAuthController({
    googleOAuth,
    authenticateWithGoogle,
    getCurrentUser,
    logout,
    tokenCipher,
    cookieSigner,
    appOrigin: env.appOrigin,
    googleRedirectUri: env.googleRedirectUri
  });

  const locationController = createLocationController({
    listCountries: new ListCountriesUseCase(locationCatalog),
    listStates: new ListStatesUseCase(locationCatalog),
    listCities: new ListCitiesUseCase(locationCatalog)
  });

  const leetcodeController = createLeetCodeController({
    getDashboard: new GetLeetCodeDashboardUseCase(leetcodeRepo),
    listTags: new ListLeetCodeTagsUseCase(leetcodeRepo),
    searchCatalog: new SearchLeetCodeCatalogUseCase(leetcodeRepo),
    syncCatalog: new SyncLeetCodeCatalogUseCase(leetcodeRepo, leetcodeCatalog),
    listBoard: new ListLeetCodeBoardUseCase(leetcodeRepo),
    saveQuestion: new SaveLeetCodeQuestionUseCase(leetcodeRepo),
    updateQuestion: new UpdateLeetCodeQuestionUseCase(leetcodeRepo),
    deleteQuestion: new DeleteLeetCodeQuestionUseCase(leetcodeRepo),
    importSolved: new ImportSolvedLeetCodeQuestionsUseCase(leetcodeRepo)
  });

  const requireAuth = createRequireAuth(validateSession, cookieSigner);
  const router = new HttpRouter();

  router.register('GET', '/api/health', createHealthController(healthUseCase));
  router.register('GET', '/api/auth/google', authController.startGoogleLogin);
  router.register('GET', '/api/auth/google/callback', authController.handleGoogleCallback);
  router.register('GET', '/api/auth/me', authController.getCurrentUser);
  router.register('POST', '/api/auth/logout', authController.logout);

  router.register('GET', '/api/drive/folder', requireAuth(driveController.getFolder));
  router.register('POST', '/api/drive/folder', requireAuth(driveController.ensureFolder));

  router.register('GET', '/api/resumes', requireAuth(resumeController.list));
  router.register(
    'POST',
    '/api/resumes/upload-session',
    requireAuth(resumeController.createUploadSession)
  );
  router.register('POST', '/api/resumes', requireAuth(resumeController.create));
  router.register('PATCH', '/api/resumes/:id/archive', requireAuth(resumeController.setArchived));

  router.register('GET', '/api/companies', requireAuth(companyController.list));
  router.register('GET', '/api/companies/:id', requireAuth(companyController.getById));
  router.register('POST', '/api/companies', requireAuth(companyController.create));
  router.register('PATCH', '/api/companies/:id', requireAuth(companyController.update));
  router.register('PATCH', '/api/companies/:id/archive', requireAuth(companyController.setArchived));

  router.register('GET', '/api/websites', requireAuth(websiteController.list));
  router.register(
    'POST',
    '/api/companies/:id/websites',
    requireAuth(websiteController.createForCompany)
  );
  router.register('DELETE', '/api/websites/:id', requireAuth(websiteController.remove));

  router.register('GET', '/api/hrs', requireAuth(hrController.list));
  router.register('GET', '/api/hrs/:id', requireAuth(hrController.getById));
  router.register('POST', '/api/hrs', requireAuth(hrController.create));
  router.register('PATCH', '/api/hrs/:id', requireAuth(hrController.update));
  router.register('PATCH', '/api/hrs/:id/archive', requireAuth(hrController.setArchived));

  router.register('GET', '/api/jobs', requireAuth(jobController.list));
  router.register('GET', '/api/jobs/:id', requireAuth(jobController.getById));
  router.register('POST', '/api/jobs', requireAuth(jobController.create));
  router.register('PATCH', '/api/jobs/:id', requireAuth(jobController.update));
  router.register('PATCH', '/api/jobs/:id/status', requireAuth(jobController.updateStatus));
  router.register('PATCH', '/api/jobs/:id/archive', requireAuth(jobController.setArchived));

  router.register('GET', '/api/locations/countries', requireAuth(locationController.listCountries));
  router.register(
    'GET',
    '/api/locations/countries/:countryIso2/states',
    requireAuth(locationController.listStates)
  );
  router.register(
    'GET',
    '/api/locations/countries/:countryIso2/states/:stateIso2/cities',
    requireAuth(locationController.listCities)
  );

  router.register('GET', '/api/leetcode/dashboard', requireAuth(leetcodeController.getDashboard));
  router.register('GET', '/api/leetcode/tags', requireAuth(leetcodeController.listTags));
  router.register('GET', '/api/leetcode/search', requireAuth(leetcodeController.searchCatalog));
  router.register('POST', '/api/leetcode/sync', requireAuth(leetcodeController.syncCatalog));
  router.register('GET', '/api/leetcode/questions', requireAuth(leetcodeController.listBoard));
  router.register(
    'POST',
    '/api/leetcode/questions/import',
    requireAuth(leetcodeController.importSolved)
  );
  router.register('POST', '/api/leetcode/questions', requireAuth(leetcodeController.saveQuestion));
  router.register(
    'PATCH',
    '/api/leetcode/questions/:id',
    requireAuth(leetcodeController.updateQuestion)
  );
  router.register(
    'DELETE',
    '/api/leetcode/questions/:id',
    requireAuth(leetcodeController.deleteQuestion)
  );

  const serveStatic = createStaticFileHandler(resolveWebDistDirectory(overrides.staticDir));

  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host ?? 'localhost';
      const url = new URL(req.url ?? '/', `http://${host}`);
      const ctx: HttpContext = {
        req,
        res,
        url,
        params: {},
        auth: null
      };

      const handled = await router.dispatch(ctx);
      if (handled) {
        return;
      }

      const servedStatic = await serveStatic(req, res, url);
      if (servedStatic) {
        return;
      }

      sendJson(res, 404, { error: 'Not found', code: 'NOT_FOUND' });
    } catch {
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'Internal server error', code: 'INTERNAL_ERROR' });
      } else {
        res.end();
      }
    }
  });

  server.on('close', () => {
    if (ownsPool && pool) {
      void pool.end();
    }
  });

  return server;
}

function resolveComparablePath(targetPath: string): string {
  const absolutePath = path.resolve(targetPath);
  try {
    return fs.realpathSync(absolutePath);
  } catch {
    return absolutePath;
  }
}

export function isServerEntrypoint(
  moduleUrl: string,
  argv1: string | undefined = process.argv[1],
  pmExecPath: string | undefined = process.env.pm_exec_path
): boolean {
  const currentFile = resolveComparablePath(fileURLToPath(moduleUrl));
  return [argv1, pmExecPath].some((candidate) => {
    if (!candidate || candidate.trim().length === 0) {
      return false;
    }
    return resolveComparablePath(candidate) === currentFile;
  });
}

if (isServerEntrypoint(import.meta.url)) {
  const env = loadEnv();
  const server = createAppServer();
  server.listen(env.port, () => {
    process.stdout.write(`JOBBOARD API listening on port ${env.port}\n`);
  });
}
