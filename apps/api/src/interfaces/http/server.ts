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
  AddJobApplicationNoteUseCase,
  AutoRejectStaleApplicationsUseCase,
  CreateJobApplicationUseCase,
  DeleteDraftJobApplicationUseCase,
  FindCautiousMatchesUseCase,
  GetJobApplicationDetailUseCase,
  ListJobApplicationsUseCase,
  PromoteDraftJobApplicationUseCase,
  SetJobArchiveUseCase,
  SetJobCautionUseCase,
  UpdateDraftJobApplicationUseCase,
  UpdateJobApplicationUseCase,
  UpdateJobStatusUseCase
} from '../../application/useCases/jobs/JobApplicationUseCases.js';
import {
  MatchMuseLocationUseCase,
  SearchMuseCitiesUseCase,
  SearchMuseCountriesUseCase,
  SearchMuseStatesUseCase
} from '../../application/useCases/muse/MuseLocationUseCases.js';
import {
  GetMuseDraftDetailUseCase,
  MuseLookupUseCase
} from '../../application/useCases/muse/MuseUseCases.js';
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
  CreateInterviewQuestionUseCase,
  DeleteInterviewQuestionUseCase,
  GenerateInterviewSolutionUseCase,
  GetInterviewAiStatusUseCase,
  GetInterviewQuestionUseCase,
  ListInterviewQuestionsUseCase,
  ListInterviewTagsUseCase,
  UpdateInterviewQuestionUseCase
} from '../../application/useCases/interviewBank/InterviewBankUseCases.js';
import {
  GetHackerNewsEmailPreviewUseCase,
  GetHackerNewsFeedUseCase,
  MarkHackerNewsReadUseCase,
  MarkHackerNewsUnreadUseCase,
  RunScheduledHackerNewsDigestUseCase,
  RunScheduledHackerNewsSyncUseCase,
  SendHackerNewsDigestUseCase,
  SyncHackerNewsUseCase
} from '../../application/useCases/hackerNews/HackerNewsUseCases.js';
import {
  CreateUsefulLinkUseCase,
  DeleteUsefulLinkUseCase,
  ListUsefulLinksUseCase,
  UpdateUsefulLinkUseCase
} from '../../application/useCases/usefulLinks/UsefulLinkUseCases.js';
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
import type { HackerNewsRepository } from '../../domain/repositories/HackerNewsRepository.js';
import type { InterviewQuestionRepository } from '../../domain/repositories/InterviewQuestionRepository.js';
import type { JobApplicationRepository } from '../../domain/repositories/JobApplicationRepository.js';
import type { LeetCodeRepository } from '../../domain/repositories/LeetCodeRepository.js';
import type { MuseLookupRepository } from '../../domain/repositories/MuseLookupRepository.js';
import type { ResumeRepository } from '../../domain/repositories/ResumeRepository.js';
import type { UsefulLinkRepository } from '../../domain/repositories/UsefulLinkRepository.js';
import type { UserRepository } from '../../domain/repositories/UserRepository.js';
import type { WebsiteRepository } from '../../domain/repositories/WebsiteRepository.js';
import type { DatabaseHealthPort } from '../../domain/services/DatabaseHealthPort.js';
import type { CachePort } from '../../domain/services/CachePort.js';
import type { DriveStoragePort } from '../../domain/services/DriveStoragePort.js';
import type { EmailSenderPort } from '../../domain/services/EmailSenderPort.js';
import type { GoogleOAuthPort } from '../../domain/services/GoogleOAuthPort.js';
import type { HackerNewsFeedPort } from '../../domain/services/HackerNewsFeedPort.js';
import type { InterviewAiPort } from '../../domain/services/InterviewAiPort.js';
import type { LeetCodeCatalogPort } from '../../domain/services/LeetCodeCatalogPort.js';
import type { LocationCatalogPort } from '../../domain/services/LocationCatalogPort.js';
import { createCacheClient } from '../../infrastructure/cache/RedisCacheClient.js';
import { loadEnv, type AppEnv } from '../../infrastructure/config/env.js';
import { createPgPool, PgDatabaseHealthAdapter } from '../../infrastructure/db/pool.js';
import { PgAuthSessionRepository } from '../../infrastructure/db/repositories/PgAuthSessionRepository.js';
import { PgCompanyRepository } from '../../infrastructure/db/repositories/PgCompanyRepository.js';
import { PgHackerNewsRepository } from '../../infrastructure/db/repositories/PgHackerNewsRepository.js';
import { PgHrRepository } from '../../infrastructure/db/repositories/PgHrRepository.js';
import { PgInterviewQuestionRepository } from '../../infrastructure/db/repositories/PgInterviewQuestionRepository.js';
import { PgJobApplicationRepository } from '../../infrastructure/db/repositories/PgJobApplicationRepository.js';
import { PgLeetCodeRepository } from '../../infrastructure/db/repositories/PgLeetCodeRepository.js';
import { PgMuseLookupRepository } from '../../infrastructure/db/repositories/PgMuseLookupRepository.js';
import { PgResumeRepository } from '../../infrastructure/db/repositories/PgResumeRepository.js';
import { PgUsefulLinkRepository } from '../../infrastructure/db/repositories/PgUsefulLinkRepository.js';
import { PgUserRepository } from '../../infrastructure/db/repositories/PgUserRepository.js';
import { PgWebsiteRepository } from '../../infrastructure/db/repositories/PgWebsiteRepository.js';
import { GoogleDriveClient } from '../../infrastructure/google/GoogleDriveClient.js';
import { GoogleOAuthClient } from '../../infrastructure/google/GoogleOAuthClient.js';
import { AiSolutionClient } from '../../infrastructure/ai/AiSolutionClient.js';
import { SmtpEmailClient } from '../../infrastructure/email/SmtpEmailClient.js';
import { HackerNewsFirebaseClient } from '../../infrastructure/hackerNews/HackerNewsFirebaseClient.js';
import { HackerNewsScheduler } from '../../infrastructure/hackerNews/HackerNewsScheduler.js';
import { StaleApplicationScheduler } from '../../infrastructure/jobs/StaleApplicationScheduler.js';
import { LeetCodeGraphqlClient } from '../../infrastructure/leetcode/LeetCodeGraphqlClient.js';
import { CountryStateCityClient } from '../../infrastructure/location/CountryStateCityClient.js';
import { AesGcmCipher } from '../../infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../../infrastructure/security/CookieSigner.js';
import { sendJson, type HttpContext } from './context.js';
import { createAuthController } from './controllers/authController.js';
import { createCompanyController } from './controllers/companyController.js';
import { createDriveController } from './controllers/driveController.js';
import { createHackerNewsController } from './controllers/hackerNewsController.js';
import { createHealthController } from './controllers/healthController.js';
import { createHrController } from './controllers/hrController.js';
import { createInterviewBankController } from './controllers/interviewBankController.js';
import { createJobController } from './controllers/jobController.js';
import { createLeetCodeController } from './controllers/leetcodeController.js';
import { createLocationController } from './controllers/locationController.js';
import { createMuseController } from './controllers/museController.js';
import { createResumeController } from './controllers/resumeController.js';
import { createUsefulLinkController } from './controllers/usefulLinkController.js';
import { createWebsiteController } from './controllers/websiteController.js';
import { createRequireAuth } from './middleware/requireAuth.js';
import { createRequireMuseAuth } from './middleware/requireMuseAuth.js';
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
  cache?: CachePort | undefined;
  users?: UserRepository | undefined;
  authSessions?: AuthSessionRepository | undefined;
  companies?: CompanyRepository | undefined;
  websites?: WebsiteRepository | undefined;
  hrs?: HrRepository | undefined;
  resumes?: ResumeRepository | undefined;
  jobs?: JobApplicationRepository | undefined;
  museLookup?: MuseLookupRepository | undefined;
  leetcode?: LeetCodeRepository | undefined;
  interviewQuestions?: InterviewQuestionRepository | undefined;
  hackerNews?: HackerNewsRepository | undefined;
  usefulLinks?: UsefulLinkRepository | undefined;
  googleOAuth?: GoogleOAuthPort | undefined;
  driveStorage?: DriveStoragePort | undefined;
  locationCatalog?: LocationCatalogPort | undefined;
  leetcodeCatalog?: LeetCodeCatalogPort | undefined;
  interviewAi?: InterviewAiPort | undefined;
  hackerNewsFeed?: HackerNewsFeedPort | undefined;
  emailSender?: EmailSenderPort | undefined;
  enableScheduler?: boolean | undefined;
  staticDir?: string | null | undefined;
}

export function createAppServer(overrides: AppServerOverrides = {}) {
  const env = overrides.env ?? loadEnv();
  const ownsPool = overrides.pool === undefined;
  const pool: Pool | null =
    overrides.pool !== undefined ? overrides.pool : env.databaseUrl ? createPgPool(env.databaseUrl) : null;
  const ownsCache = overrides.cache === undefined;
  const cache: CachePort =
    overrides.cache ?? createCacheClient(env.redisUrl, env.redisKeyPrefix ?? 'JOBBOARD');

  const databaseHealth = overrides.databaseHealth ?? new PgDatabaseHealthAdapter(pool);
  const users = overrides.users ?? new PgUserRepository(pool);
  const authSessions = overrides.authSessions ?? new PgAuthSessionRepository(pool);
  const companies = overrides.companies ?? new PgCompanyRepository(pool);
  const websites = overrides.websites ?? new PgWebsiteRepository(pool);
  const hrs = overrides.hrs ?? new PgHrRepository(pool);
  const resumes = overrides.resumes ?? new PgResumeRepository(pool);
  const jobs = overrides.jobs ?? new PgJobApplicationRepository(pool);
  const museLookupRepo = overrides.museLookup ?? new PgMuseLookupRepository(pool);
  const leetcodeRepo = overrides.leetcode ?? new PgLeetCodeRepository(pool);
  const interviewQuestionsRepo =
    overrides.interviewQuestions ?? new PgInterviewQuestionRepository(pool);
  const hackerNewsRepo = overrides.hackerNews ?? new PgHackerNewsRepository(pool);
  const usefulLinksRepo = overrides.usefulLinks ?? new PgUsefulLinkRepository(pool);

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
  const interviewAi =
    overrides.interviewAi ??
    new AiSolutionClient({
      appOrigin: env.appOrigin,
      openrouterApiKey: env.openrouterApiKey,
      openrouterBaseUrl: env.openrouterBaseUrl,
      openrouterModel: env.openrouterModel,
      openrouterModels: env.openrouterModels
    });
  const hackerNewsFeed = overrides.hackerNewsFeed ?? new HackerNewsFirebaseClient();
  const emailSender =
    overrides.emailSender ??
    new SmtpEmailClient({
      host: env.smtpHost ?? '',
      port: env.smtpPort ?? 465,
      secure: env.smtpSecure ?? (env.smtpPort ?? 465) === 465,
      user: env.smtpUser ?? '',
      pass: env.smtpPass ?? '',
      from: env.smtpFrom ?? env.smtpUser ?? ''
    });
  const scheduleTimeZone = env.hnDigestTimezone ?? 'Asia/Kolkata';
  const hnScheduleConfig = {
    digestEnabled: env.hnDigestEnabled ?? true,
    recipientEmail: env.hnDigestToEmail ?? env.allowedGoogleEmail,
    hour: env.hnDigestHour ?? 7,
    minute: env.hnDigestMinute ?? 0,
    timeZone: scheduleTimeZone,
    syncIntervalMinutes: env.hnSyncIntervalMinutes ?? 30,
    maxSyncPages: env.hnSyncMaxPages ?? 3,
    emailLimit: env.hnDigestEmailLimit ?? 30,
    portalUrl: `${env.appOrigin.replace(/\/+$/, '')}/hacker-news`
  };

  const tokenCipher = new AesGcmCipher(env.sessionSecret);
  const cookieSigner = new CookieSigner(env.sessionSecret);

  const healthUseCase = new GetHealthStatusUseCase(databaseHealth, readProcessMetrics, cache);
  const validateSession = new ValidateSessionUseCase(
    authSessions,
    users,
    env.allowedGoogleEmail,
    cache
  );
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
  const logout = new LogoutUseCase(authSessions, cache);

  const ensureDriveFolder = new EnsureDriveFolderUseCase(
    users,
    driveStorage,
    resolveAccessToken,
    env.googleDriveFolderId,
    'JOBBOARD Resumes',
    cache
  );
  const createUploadSession = new CreateResumeUploadSessionUseCase(
    ensureDriveFolder,
    resolveAccessToken,
    driveStorage,
    resumes
  );
  const createResume = new CreateResumeUseCase(resumes, driveStorage, resolveAccessToken, cache);
  const listResumes = new ListResumesUseCase(resumes, cache);
  const setResumeArchive = new SetResumeArchiveUseCase(resumes, cache);

  const companyController = createCompanyController({
    listCompanies: new ListCompaniesUseCase(companies, cache),
    getCompany: new GetCompanyUseCase(companies, cache),
    createCompany: new CreateCompanyUseCase(companies, cache),
    updateCompany: new UpdateCompanyUseCase(companies, cache),
    setCompanyArchive: new SetCompanyArchiveUseCase(companies, cache)
  });

  const websiteController = createWebsiteController({
    listWebsites: new ListWebsitesUseCase(websites),
    createWebsite: new CreateWebsiteUseCase(websites, cache),
    deleteWebsite: new DeleteWebsiteUseCase(websites, cache)
  });

  const hrController = createHrController({
    listHrs: new ListHrContactsUseCase(hrs, cache),
    getHr: new GetHrContactUseCase(hrs, cache),
    createHr: new CreateHrContactUseCase(hrs, cache),
    updateHr: new UpdateHrContactUseCase(hrs, cache),
    setHrArchive: new SetHrArchiveUseCase(hrs, cache)
  });

  const autoRejectStaleUseCase = new AutoRejectStaleApplicationsUseCase(jobs, cache);
  const listJobsUseCase = new ListJobApplicationsUseCase(jobs, cache);
  const createJobUseCase = new CreateJobApplicationUseCase(jobs, createResume, cache);
  const updateDraftUseCase = new UpdateDraftJobApplicationUseCase(jobs, createResume, cache);

  const jobController = createJobController({
    listJobs: listJobsUseCase,
    getJobDetail: new GetJobApplicationDetailUseCase(jobs, cache),
    findCautiousMatches: new FindCautiousMatchesUseCase(jobs, cache),
    createJob: createJobUseCase,
    updateJob: new UpdateJobApplicationUseCase(jobs, cache),
    updateDraft: updateDraftUseCase,
    promoteDraft: new PromoteDraftJobApplicationUseCase(jobs, cache),
    updateJobStatus: new UpdateJobStatusUseCase(jobs, cache),
    addJobNote: new AddJobApplicationNoteUseCase(jobs, cache),
    setJobCaution: new SetJobCautionUseCase(jobs, cache),
    setJobArchive: new SetJobArchiveUseCase(jobs, cache),
    deleteDraft: new DeleteDraftJobApplicationUseCase(jobs, cache)
  });

  const listCountriesUseCase = new ListCountriesUseCase(locationCatalog, cache);
  const listStatesUseCase = new ListStatesUseCase(locationCatalog, cache);
  const listCitiesUseCase = new ListCitiesUseCase(locationCatalog, cache);

  const museController = createMuseController({
    lookup: new MuseLookupUseCase(museLookupRepo),
    listJobs: listJobsUseCase,
    getDraftDetail: new GetMuseDraftDetailUseCase(jobs),
    createJob: createJobUseCase,
    updateDraft: updateDraftUseCase,
    matchLocation: new MatchMuseLocationUseCase(
      listCountriesUseCase,
      listStatesUseCase,
      listCitiesUseCase
    ),
    searchCountries: new SearchMuseCountriesUseCase(listCountriesUseCase),
    searchStates: new SearchMuseStatesUseCase(listStatesUseCase),
    searchCities: new SearchMuseCitiesUseCase(listCitiesUseCase)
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
    listCountries: listCountriesUseCase,
    listStates: listStatesUseCase,
    listCities: listCitiesUseCase
  });

  const leetcodeController = createLeetCodeController({
    getDashboard: new GetLeetCodeDashboardUseCase(leetcodeRepo, undefined, cache),
    listTags: new ListLeetCodeTagsUseCase(leetcodeRepo, cache),
    searchCatalog: new SearchLeetCodeCatalogUseCase(leetcodeRepo),
    syncCatalog: new SyncLeetCodeCatalogUseCase(
      leetcodeRepo,
      leetcodeCatalog,
      undefined,
      undefined,
      cache
    ),
    listBoard: new ListLeetCodeBoardUseCase(leetcodeRepo),
    saveQuestion: new SaveLeetCodeQuestionUseCase(leetcodeRepo, cache),
    updateQuestion: new UpdateLeetCodeQuestionUseCase(leetcodeRepo, cache),
    deleteQuestion: new DeleteLeetCodeQuestionUseCase(leetcodeRepo, cache),
    importSolved: new ImportSolvedLeetCodeQuestionsUseCase(leetcodeRepo, cache)
  });

  const interviewBankController = createInterviewBankController({
    listQuestions: new ListInterviewQuestionsUseCase(interviewQuestionsRepo, cache),
    listTags: new ListInterviewTagsUseCase(interviewQuestionsRepo, cache),
    getQuestion: new GetInterviewQuestionUseCase(interviewQuestionsRepo),
    createQuestion: new CreateInterviewQuestionUseCase(interviewQuestionsRepo, cache),
    updateQuestion: new UpdateInterviewQuestionUseCase(interviewQuestionsRepo, cache),
    deleteQuestion: new DeleteInterviewQuestionUseCase(interviewQuestionsRepo, cache),
    getAiStatus: new GetInterviewAiStatusUseCase(interviewAi),
    generateSolution: new GenerateInterviewSolutionUseCase(
      interviewQuestionsRepo,
      interviewAi,
      cache
    )
  });

  const syncHackerNews = new SyncHackerNewsUseCase(
    hackerNewsRepo,
    hackerNewsFeed,
    emailSender,
    hnScheduleConfig
  );
  const runScheduledHackerNewsSync = new RunScheduledHackerNewsSyncUseCase(
    hackerNewsRepo,
    syncHackerNews,
    hnScheduleConfig
  );
  const sendHackerNewsDigest = new SendHackerNewsDigestUseCase(
    hackerNewsRepo,
    syncHackerNews,
    emailSender,
    hnScheduleConfig
  );
  const runScheduledHackerNewsDigest = new RunScheduledHackerNewsDigestUseCase(
    hackerNewsRepo,
    sendHackerNewsDigest,
    hnScheduleConfig
  );
  const hackerNewsController = createHackerNewsController({
    getFeed: new GetHackerNewsFeedUseCase(hackerNewsRepo, emailSender, hnScheduleConfig),
    syncFeed: syncHackerNews,
    previewEmail: new GetHackerNewsEmailPreviewUseCase(hackerNewsRepo, hnScheduleConfig),
    sendDigest: sendHackerNewsDigest,
    markRead: new MarkHackerNewsReadUseCase(hackerNewsRepo, emailSender, hnScheduleConfig),
    markUnread: new MarkHackerNewsUnreadUseCase(hackerNewsRepo, emailSender, hnScheduleConfig)
  });

  const usefulLinkController = createUsefulLinkController({
    listLinks: new ListUsefulLinksUseCase(usefulLinksRepo),
    createLink: new CreateUsefulLinkUseCase(usefulLinksRepo),
    updateLink: new UpdateUsefulLinkUseCase(usefulLinksRepo),
    deleteLink: new DeleteUsefulLinkUseCase(usefulLinksRepo)
  });

  const requireAuth = createRequireAuth(validateSession, cookieSigner);
  const requireMuseAuth = createRequireMuseAuth(
    validateSession,
    cookieSigner,
    users,
    env.allowedGoogleEmail,
    env.museApiKey ?? ''
  );
  const router = new HttpRouter();

  router.register('GET', '/api/health', createHealthController(healthUseCase));
  router.register('GET', '/api/auth/google', authController.startGoogleLogin);
  router.register('GET', '/api/auth/google/callback', authController.handleGoogleCallback);
  router.register('POST', '/api/auth/mobile/exchange', authController.exchangeMobileCode);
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
  router.register('GET', '/api/jobs/cautions', requireAuth(jobController.getCautions));
  router.register('GET', '/api/jobs/:id', requireAuth(jobController.getById));
  router.register('POST', '/api/jobs', requireAuth(jobController.create));
  router.register('PATCH', '/api/jobs/:id', requireAuth(jobController.update));
  router.register('PATCH', '/api/jobs/:id/draft', requireAuth(jobController.updateDraft));
  router.register('POST', '/api/jobs/:id/promote', requireAuth(jobController.promoteDraft));
  router.register('PATCH', '/api/jobs/:id/status', requireAuth(jobController.updateStatus));
  router.register('POST', '/api/jobs/:id/notes', requireAuth(jobController.addNote));
  router.register('PATCH', '/api/jobs/:id/caution', requireAuth(jobController.setCaution));
  router.register('PATCH', '/api/jobs/:id/archive', requireAuth(jobController.setArchived));
  router.register('DELETE', '/api/jobs/:id/draft', requireAuth(jobController.removeDraft));

  router.register('GET', '/api/muse/lookup', requireMuseAuth(museController.lookup));
  router.register('GET', '/api/muse/drafts', requireMuseAuth(museController.listDrafts));
  router.register('GET', '/api/muse/drafts/:id', requireMuseAuth(museController.getDraft));
  router.register('POST', '/api/muse/drafts', requireMuseAuth(museController.createDraft));
  router.register('PATCH', '/api/muse/drafts/:id', requireMuseAuth(museController.updateDraft));
  router.register(
    'GET',
    '/api/muse/locations/match',
    requireMuseAuth(museController.matchLocation)
  );
  router.register(
    'GET',
    '/api/muse/locations/countries',
    requireMuseAuth(museController.listCountries)
  );
  router.register(
    'GET',
    '/api/muse/locations/countries/:countryIso2/states',
    requireMuseAuth(museController.listStates)
  );
  router.register(
    'GET',
    '/api/muse/locations/countries/:countryIso2/states/:stateIso2/cities',
    requireMuseAuth(museController.listCities)
  );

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

  router.register('GET', '/api/interview-questions', requireAuth(interviewBankController.list));
  router.register(
    'GET',
    '/api/interview-questions/tags',
    requireAuth(interviewBankController.listTags)
  );
  router.register(
    'GET',
    '/api/interview-questions/ai-status',
    requireAuth(interviewBankController.aiStatus)
  );
  router.register(
    'GET',
    '/api/interview-questions/:id',
    requireAuth(interviewBankController.getById)
  );
  router.register('POST', '/api/interview-questions', requireAuth(interviewBankController.create));
  router.register(
    'PATCH',
    '/api/interview-questions/:id',
    requireAuth(interviewBankController.update)
  );
  router.register(
    'DELETE',
    '/api/interview-questions/:id',
    requireAuth(interviewBankController.remove)
  );
  router.register(
    'POST',
    '/api/interview-questions/:id/solution',
    requireAuth(interviewBankController.generateSolution)
  );

  router.register('GET', '/api/hacker-news', requireAuth(hackerNewsController.getFeed));
  router.register('POST', '/api/hacker-news/sync', requireAuth(hackerNewsController.sync));
  router.register(
    'GET',
    '/api/hacker-news/email-preview',
    requireAuth(hackerNewsController.emailPreview)
  );
  router.register(
    'POST',
    '/api/hacker-news/send-digest',
    requireAuth(hackerNewsController.sendDigest)
  );
  router.register('POST', '/api/hacker-news/read', requireAuth(hackerNewsController.markRead));
  router.register(
    'POST',
    '/api/hacker-news/:hnId/unread',
    requireAuth(hackerNewsController.markUnread)
  );

  router.register('GET', '/api/useful-links', requireAuth(usefulLinkController.list));
  router.register('POST', '/api/useful-links', requireAuth(usefulLinkController.create));
  router.register('PATCH', '/api/useful-links/:id', requireAuth(usefulLinkController.update));
  router.register('DELETE', '/api/useful-links/:id', requireAuth(usefulLinkController.remove));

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

  const scheduler =
    overrides.enableScheduler && pool !== null
      ? new HackerNewsScheduler(runScheduledHackerNewsDigest, runScheduledHackerNewsSync)
      : null;
  const staleApplicationScheduler =
    overrides.enableScheduler && pool !== null
      ? new StaleApplicationScheduler(autoRejectStaleUseCase, { timeZone: scheduleTimeZone })
      : null;
  scheduler?.start();
  staleApplicationScheduler?.start();

  server.on('close', () => {
    scheduler?.stop();
    staleApplicationScheduler?.stop();
    if (ownsCache) {
      void cache.close();
    }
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
  const server = createAppServer({ env, enableScheduler: true });
  server.listen(env.port, () => {
    process.stdout.write(`JOBBOARD API listening on port ${env.port}\n`);
  });
}
