import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type ApplicationStatus,
  type CompanyDto,
  type CreateJobApplicationInput,
  type HrContactDto,
  type JobApplicationDetailDto,
  type JobApplicationListItemDto,
  type LocationCityDto,
  type LocationCountryDto,
  type LocationStateDto,
  type MuseLocationMatchResultDto,
  type MuseLookupResultDto,
  type PaginatedResponseDto,
  type PaginationParams,
  type PromoteDraftJobApplicationInput,
  type ResumeDto,
  type UpdateDraftJobApplicationInput
} from '@jobboard/shared';
import type { Pool, PoolClient } from 'pg';
import {
  CreateJobApplicationUseCase,
  ListJobApplicationsUseCase,
  PromoteDraftJobApplicationUseCase,
  UpdateDraftJobApplicationUseCase
} from '../src/application/useCases/jobs/JobApplicationUseCases.js';
import { MUSE_SCHEMA_HINTS } from '../src/application/useCases/muse/MuseUseCases.js';
import { CreateResumeUseCase } from '../src/application/useCases/resumes/ResumeUseCases.js';
import { ResolveGoogleAccessTokenUseCase } from '../src/application/useCases/auth/ResolveGoogleAccessTokenUseCase.js';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { User } from '../src/domain/entities/User.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type { CompanyRepository } from '../src/domain/repositories/CompanyRepository.js';
import type { HrRepository } from '../src/domain/repositories/HrRepository.js';
import type {
  CreateJobApplicationOptions,
  JobApplicationRepository
} from '../src/domain/repositories/JobApplicationRepository.js';
import type {
  MuseLookupFilters,
  MuseLookupRepository
} from '../src/domain/repositories/MuseLookupRepository.js';
import type { ResumeRepository } from '../src/domain/repositories/ResumeRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { WebsiteRepository } from '../src/domain/repositories/WebsiteRepository.js';
import type { CachePort } from '../src/domain/services/CachePort.js';
import type { DriveStoragePort } from '../src/domain/services/DriveStoragePort.js';
import type { GoogleOAuthPort } from '../src/domain/services/GoogleOAuthPort.js';
import type { LocationCatalogPort } from '../src/domain/services/LocationCatalogPort.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
import { PgCompanyRepository } from '../src/infrastructure/db/repositories/PgCompanyRepository.js';
import { PgHrRepository } from '../src/infrastructure/db/repositories/PgHrRepository.js';
import { PgJobApplicationRepository } from '../src/infrastructure/db/repositories/PgJobApplicationRepository.js';
import { PgMuseLookupRepository } from '../src/infrastructure/db/repositories/PgMuseLookupRepository.js';
import { PgResumeRepository } from '../src/infrastructure/db/repositories/PgResumeRepository.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';
import { CookieSigner } from '../src/infrastructure/security/CookieSigner.js';
import { createAppServer } from '../src/interfaces/http/server.js';

function paginateArray<T>(items: T[], pagination: PaginationParams): PaginatedResponseDto<T> {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pagination.limit));
  const page = Math.min(Math.max(1, pagination.page), totalPages);
  const start = (page - 1) * pagination.limit;
  return {
    items: items.slice(start, start + pagination.limit),
    total,
    page,
    limit: pagination.limit,
    totalPages
  };
}

function createFakeCache(): CachePort & { invalidated: string[][] } {
  const store = new Map<string, unknown>();
  const invalidated: string[][] = [];
  return {
    invalidated,
    async get<T>(key: string) {
      return (store.get(key) as T | undefined) ?? null;
    },
    async set(key: string, value: unknown) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async invalidateScopes(scopes: readonly string[]) {
      invalidated.push([...scopes]);
      store.clear();
    },
    async checkConnectivity() {
      return 'connected';
    },
    async close() {}
  };
}

function createMuseTestHarness(museApiKey = 'muse-secret-test-key-64-bytes-long-value') {
  const env: AppEnv = {
    port: 0,
    nodeEnv: 'development',
    appOrigin: 'http://localhost:4000',
    databaseUrl: '',
    allowedGoogleEmail: 'vyshnavpcnaravoor@gmail.com',
    googleClientId: 'mock-client',
    googleClientSecret: 'mock-secret',
    googleRedirectUri: 'http://localhost:4000/api/auth/google/callback',
    googleDriveFolderId: '',
    sessionSecret: 'muse-http-test-session-secret-key',
    museApiKey
  };

  const cipher = new AesGcmCipher(env.sessionSecret);
  const signer = new CookieSigner(env.sessionSecret);

  const user: User = {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'vyshnavpcnaravoor@gmail.com',
    fullName: 'Vyshnav P C',
    avatarUrl: null,
    driveFolderId: null,
    createdAt: new Date(),
    updatedAt: new Date()
  };

  const session: AuthSession = {
    id: '22222222-2222-4222-8222-222222222222',
    userId: user.id,
    encryptedAccessToken: cipher.encrypt('oauth-access-token'),
    encryptedRefreshToken: cipher.encrypt('oauth-refresh-token'),
    accessTokenExpiresAt: new Date(Date.now() + 3600_000),
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000)
  };

  const companiesList: CompanyDto[] = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'Stripe',
      industry: 'Fintech',
      location: 'Bengaluru, India',
      notes: null,
      websites: [
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          companyId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          url: 'https://stripe.com',
          label: 'main',
          isPrimary: true,
          createdAt: new Date().toISOString()
        }
      ],
      hrCount: 1,
      applicationCount: 0,
      cautiousApplicationCount: 0,
      archivedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  const hrsList: HrContactDto[] = [
    {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      companyId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      companyName: 'Stripe',
      fullName: 'Ananya Nair',
      email: 'ananya@stripe.com',
      emails: ['ananya@stripe.com'],
      phone: null,
      phones: [],
      linkedinUrl: null,
      roleTitle: 'Technical Recruiter',
      notes: null,
      applicationCount: 0,
      cautiousApplicationCount: 0,
      archivedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  const resumesList: ResumeDto[] = [
    {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      title: 'Backend Resume',
      version: 2,
      fileName: 'vyshnav_v2.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 10000,
      driveFileId: 'drive-file-2',
      driveUrl: 'https://drive.google.com/file/d/drive-file-2/view',
      applicationCount: 0,
      archivedAt: null,
      createdAt: new Date().toISOString()
    }
  ];

  const jobsMap = new Map<string, JobApplicationDetailDto>();
  const externalRefs = new Set<string>();
  const cache = createFakeCache();
  let lastLookupFilters: MuseLookupFilters | null = null;
  let lastCreateOptions: CreateJobApplicationOptions | undefined;
  let seq = 0;

  const toListItem = (j: JobApplicationDetailDto): JobApplicationListItemDto => ({
    id: j.id,
    jobTitle: j.jobTitle,
    jobUrl: j.jobUrl,
    status: j.status,
    appliedAt: j.appliedAt,
    workMode: j.workMode,
    salaryRange: j.salaryRange,
    location: j.location,
    notes: j.notes,
    companyId: j.company.id,
    companyName: j.company.name,
    websiteId: j.selectedWebsite?.id ?? null,
    websiteUrl: j.selectedWebsite?.url ?? null,
    hrContacts: j.hrContacts.map((h) => ({
      id: h.id,
      fullName: h.fullName,
      roleTitle: h.roleTitle,
      email: h.email
    })),
    resumeId: j.resume?.id ?? null,
    resumeTitle: j.resume?.title ?? null,
    resumeVersion: j.resume?.version ?? null,
    resumeDriveUrl: j.resume?.driveUrl ?? null,
    cautionedAt: j.cautionedAt,
    cautionReason: j.cautionReason,
    isDraft: j.isDraft ?? false,
    source: j.source ?? 'web',
    externalRef: j.externalRef ?? null,
    promotedAt: j.promotedAt ?? null,
    archivedAt: j.archivedAt,
    createdAt: j.createdAt,
    updatedAt: j.updatedAt
  });

  const users: UserRepository = {
    findById: async (id) => (id === user.id ? user : null),
    findByEmail: async (email) => (email.toLowerCase() === user.email.toLowerCase() ? user : null),
    upsertByEmail: async () => user,
    updateDriveFolderId: async () => {}
  };

  const authSessions: AuthSessionRepository = {
    create: async () => session,
    findActiveById: async (id) => (id === session.id ? session : null),
    updateAccessToken: async () => {},
    deleteById: async () => {}
  };

  const companies: CompanyRepository = {
    listByUser: async () => companiesList,
    listPageByUser: async (_uid, _filters, pagination) => paginateArray(companiesList, pagination),
    findById: async (_uid, id) => companiesList.find((c) => c.id === id) ?? null,
    create: async () => companiesList[0]!,
    update: async () => null,
    setArchived: async () => null
  };

  const websites: WebsiteRepository = {
    listByUser: async () => [],
    createForCompany: async () => {
      throw new Error('unused');
    },
    delete: async () => false
  };

  const hrs: HrRepository = {
    listByUser: async () => hrsList,
    listPageByUser: async (_uid, _filters, pagination) => paginateArray(hrsList, pagination),
    findById: async (_uid, id) => hrsList.find((h) => h.id === id) ?? null,
    create: async () => hrsList[0]!,
    update: async () => null,
    setArchived: async () => null
  };

  const resumes: ResumeRepository = {
    listByUser: async () => resumesList,
    listPageByUser: async (_uid, _filters, pagination) => paginateArray(resumesList, pagination),
    findById: async (_uid, id) => resumesList.find((r) => r.id === id) ?? null,
    getMaxVersionByBaseFileName: async () => 2,
    create: async () => resumesList[0]!,
    setArchived: async () => null
  };

  const jobs: JobApplicationRepository = {
    listByUser: async (_uid, filters) => {
      const wantDraft = filters?.draft === true;
      const wantArchived = filters?.archived === true;
      return Array.from(jobsMap.values())
        .filter((j) => Boolean(j.isDraft) === wantDraft)
        .filter((j) => (j.archivedAt !== null) === wantArchived)
        .map(toListItem);
    },
    listPageByUser: async (_uid, filters, pagination) => {
      const wantDraft = filters.draft === true;
      const wantArchived = filters.archived === true;
      const items = Array.from(jobsMap.values())
        .filter((j) => Boolean(j.isDraft) === wantDraft)
        .filter((j) => (j.archivedAt !== null) === wantArchived)
        .map(toListItem);
      return paginateArray(items, pagination);
    },
    findDetailById: async (_uid, id) => jobsMap.get(id) ?? null,
    findCautiousMatches: async () => [],
    createAtomic: async (_uid, input: CreateJobApplicationInput, options) => {
      lastCreateOptions = options;
      const extRef = options?.externalRef ?? input.externalRef ?? null;
      if (extRef && externalRefs.has(extRef.toLowerCase())) {
        throw new DomainError(
          'CONFLICT',
          'A draft or application with this externalRef already exists.'
        );
      }
      seq += 1;
      const id = `eeeeeeee-eeee-4eee-8eee-eeeeeeeeee0${seq}`;
      const comp = input.companyId
        ? companiesList.find((c) => c.id === input.companyId)
        : {
            ...companiesList[0]!,
            id: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa0${seq}`,
            name: input.newCompany?.name ?? 'New Co',
            websites: []
          };
      if (!comp) {
        throw new DomainError('NOT_FOUND', 'Selected company not found.');
      }
      const isDraft = options?.isDraft ?? input.isDraft ?? false;
      const resume = input.resumeId
        ? (resumesList.find((r) => r.id === input.resumeId) ?? null)
        : null;
      const detail: JobApplicationDetailDto = {
        id,
        jobTitle: input.jobTitle,
        jobUrl: input.jobUrl ?? null,
        status: input.status ?? (isDraft ? 'SAVED' : 'APPLIED'),
        appliedAt: input.appliedAt ?? '2026-12-30',
        workMode: input.workMode ?? null,
        salaryRange: input.salaryRange ?? null,
        location: input.location ?? null,
        notes: input.notes ?? null,
        company: {
          id: comp.id,
          name: comp.name,
          industry: comp.industry,
          location: comp.location,
          notes: comp.notes,
          websites: comp.websites,
          cautiousApplicationCount: 0
        },
        selectedWebsite: comp.websites[0] ?? null,
        hrContacts: (input.hrContactIds ?? [])
          .map((hrId) => hrsList.find((h) => h.id === hrId))
          .filter((h): h is HrContactDto => h !== undefined),
        resume,
        statusHistory: isDraft
          ? []
          : [
              {
                id: 'sh-1',
                fromStatus: null,
                toStatus: input.status ?? 'APPLIED',
                changedAt: new Date().toISOString()
              }
            ],
        noteEntries: [],
        cautionedAt: null,
        cautionReason: null,
        isDraft,
        source: options?.source ?? 'web',
        externalRef: extRef,
        promotedAt: null,
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      jobsMap.set(id, detail);
      if (extRef) {
        externalRefs.add(extRef.toLowerCase());
      }
      return detail;
    },
    updateStatus: async (_uid, id, nextStatus: ApplicationStatus) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      if (job.isDraft) {
        throw new DomainError(
          'CONFLICT',
          'Move this draft to applications before updating its status.'
        );
      }
      job.status = nextStatus;
      return job;
    },
    addNote: async () => null,
    update: async () => null,
    updateDraft: async (_uid, id, input: UpdateDraftJobApplicationInput) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      if (!job.isDraft) {
        throw new DomainError('CONFLICT', 'Application has already been moved out of drafts.');
      }
      if (job.archivedAt !== null) {
        throw new DomainError('CONFLICT', 'Restore this archived draft before updating it.');
      }
      if (input.jobTitle !== undefined) job.jobTitle = input.jobTitle;
      if (input.notes !== undefined) job.notes = input.notes;
      if (input.status !== undefined) job.status = input.status;
      if (input.resumeId !== undefined) {
        job.resume = input.resumeId
          ? (resumesList.find((r) => r.id === input.resumeId) ?? null)
          : null;
      }
      if (input.companyId !== undefined) {
        const comp = companiesList.find((c) => c.id === input.companyId);
        if (comp) {
          job.company = {
            id: comp.id,
            name: comp.name,
            industry: comp.industry,
            location: comp.location,
            notes: comp.notes,
            websites: comp.websites,
            cautiousApplicationCount: 0
          };
          job.selectedWebsite = null;
        }
      }
      job.updatedAt = new Date().toISOString();
      return job;
    },
    promoteDraft: async (_uid, id, input: PromoteDraftJobApplicationInput) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      if (!job.isDraft) {
        throw new DomainError('CONFLICT', 'Application is already published.');
      }
      const effectiveResume = input.resumeId
        ? (resumesList.find((r) => r.id === input.resumeId) ?? null)
        : job.resume;
      if (!effectiveResume) {
        throw new DomainError(
          'VALIDATION',
          'Attach a resume before moving this draft to applications.'
        );
      }
      job.resume = effectiveResume;
      job.isDraft = false;
      job.promotedAt = new Date().toISOString();
      if (input.status) job.status = input.status;
      if (input.appliedAt) job.appliedAt = input.appliedAt;
      job.statusHistory = [
        {
          id: 'sh-promoted',
          fromStatus: null,
          toStatus: job.status,
          changedAt: job.promotedAt
        }
      ];
      return job;
    },
    setCaution: async (_uid, id) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      if (job.isDraft) {
        throw new DomainError(
          'CONFLICT',
          'Move this draft to applications before setting a caution flag.'
        );
      }
      return job;
    },
    setArchived: async (_uid, id, archived) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      job.archivedAt = archived ? new Date().toISOString() : null;
      return job;
    },
    deleteDraftById: async (_uid, id) => {
      const existing = jobsMap.get(id);
      if (!existing?.isDraft) return false;
      jobsMap.delete(id);
      if (existing.externalRef) {
        externalRefs.delete(existing.externalRef.toLowerCase());
      }
      return true;
    },
    autoRejectStale: async () => ({ updatedCount: 0, affectedUserIds: [] })
  };

  const museLookup: MuseLookupRepository = {
    lookup: async (_uid, filters): Promise<MuseLookupResultDto> => {
      lastLookupFilters = filters;
      return {
        companies: companiesList.map((c) => ({
          id: c.id,
          name: c.name,
          industry: c.industry,
          location: c.location,
          notes: c.notes,
          websites: c.websites,
          hrCount: c.hrCount,
          applicationCount: c.applicationCount,
          cautiousApplicationCount: c.cautiousApplicationCount,
          exactMatch: true
        })),
        hrContacts: hrsList.map((h) => ({
          id: h.id,
          companyId: h.companyId,
          companyName: h.companyName,
          fullName: h.fullName,
          email: h.email,
          emails: h.emails ?? [],
          phone: h.phone,
          phones: h.phones ?? [],
          linkedinUrl: h.linkedinUrl,
          roleTitle: h.roleTitle,
          applicationCount: h.applicationCount,
          cautiousApplicationCount: h.cautiousApplicationCount,
          linkedCompanies: [],
          exactMatch: false
        })),
        resumes: resumesList.map((r) => ({
          id: r.id,
          title: r.title,
          version: r.version,
          fileName: r.fileName,
          driveUrl: r.driveUrl,
          createdAt: r.createdAt
        })),
        existingJobs: [],
        existingDrafts: Array.from(jobsMap.values())
          .filter((j) => j.isDraft)
          .map((j) => ({
            id: j.id,
            jobTitle: j.jobTitle,
            jobUrl: j.jobUrl,
            externalRef: j.externalRef ?? null,
            companyId: j.company.id,
            companyName: j.company.name,
            status: j.status,
            hasResume: j.resume !== null,
            source: j.source ?? 'muse',
            updatedAt: j.updatedAt,
            matchedBy: ['externalRef']
          })),
        cautiousMatches: [],
        schemaHints: MUSE_SCHEMA_HINTS
      };
    }
  };

  const countriesData: LocationCountryDto[] = [
    { name: 'India', iso2: 'IN' },
    { name: 'United States', iso2: 'US' },
    { name: 'United Kingdom', iso2: 'GB' }
  ];
  const statesByCountry: Record<string, LocationStateDto[]> = {
    IN: [
      { name: 'Maharashtra', iso2: 'MH' },
      { name: 'Karnataka', iso2: 'KA' },
      { name: 'Delhi', iso2: 'DL' }
    ],
    US: [
      { name: 'California', iso2: 'CA' },
      { name: 'Texas', iso2: 'TX' },
      { name: 'New York', iso2: 'NY' }
    ],
    GB: [{ name: 'England', iso2: 'ENG' }]
  };
  const citiesByState: Record<string, LocationCityDto[]> = {
    'IN:MH': [{ name: 'Mumbai' }, { name: 'Navi Mumbai' }, { name: 'Pune' }],
    'IN:KA': [{ name: 'Bengaluru' }, { name: 'Mysuru' }],
    'IN:DL': [{ name: 'New Delhi' }],
    'US:CA': [{ name: 'San Francisco' }, { name: 'Los Angeles' }],
    'US:TX': [{ name: 'Austin' }],
    'US:NY': [{ name: 'New York' }],
    'GB:ENG': [{ name: 'London' }]
  };
  const locationCatalog: LocationCatalogPort = {
    listCountries: async () => countriesData,
    listStates: async (countryIso2) => statesByCountry[countryIso2.toUpperCase()] ?? [],
    listCities: async (countryIso2, stateIso2) =>
      citiesByState[`${countryIso2.toUpperCase()}:${stateIso2.toUpperCase()}`] ?? []
  };

  const googleOAuth: GoogleOAuthPort = {
    buildAuthorizationUrl: () => '',
    exchangeCode: async () => ({
      accessToken: 'token',
      refreshToken: null,
      expiresInSeconds: 3600
    }),
    refreshAccessToken: async () => ({ accessToken: 'token', expiresInSeconds: 3600 }),
    fetchUserProfile: async () => ({
      email: user.email,
      emailVerified: true,
      name: user.fullName,
      picture: null
    })
  };

  const driveStorage: DriveStoragePort = {
    ensureResumesFolder: async () => 'folder-1',
    createResumableUploadUrl: async () => 'https://upload.example',
    getFileMetadata: async (_t, id) => ({
      id,
      name: 'cv.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 123,
      webViewLink: `https://drive.google.com/file/d/${id}/view`
    })
  };

  const server = createAppServer({
    env,
    pool: null,
    databaseHealth: { checkConnectivity: async () => 'connected' },
    cache,
    users,
    authSessions,
    companies,
    websites,
    hrs,
    resumes,
    jobs,
    museLookup,
    googleOAuth,
    driveStorage,
    locationCatalog
  });

  const sessionCookie = `jobboard_sid=${encodeURIComponent(signer.sign(session.id))}`;
  return {
    server,
    cache,
    sessionCookie,
    museApiKey,
    companiesList,
    hrsList,
    resumesList,
    jobsMap,
    getLastLookupFilters: () => lastLookupFilters,
    getLastCreateOptions: () => lastCreateOptions
  };
}

test('Muse API auth is strictly scoped to /api/muse/* and supports X-API-Key and Bearer', async () => {
  const harness = createMuseTestHarness();
  await new Promise<void>((resolve) => harness.server.listen(0, resolve));
  const address = harness.server.address();
  const baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;

  try {
    const blockedJobs = await fetch(`${baseUrl}/api/jobs`, {
      headers: { 'X-API-Key': harness.museApiKey }
    });
    assert.equal(blockedJobs.status, 401);

    const blockedBearerJobs = await fetch(`${baseUrl}/api/jobs`, {
      headers: { Authorization: `Bearer ${harness.museApiKey}` }
    });
    assert.equal(blockedBearerJobs.status, 401);

    const blockedPromote = await fetch(
      `${baseUrl}/api/jobs/eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01/promote`,
      {
        method: 'POST',
        headers: { 'X-API-Key': harness.museApiKey }
      }
    );
    assert.equal(blockedPromote.status, 401);

    const badKeyNoFallback = await fetch(`${baseUrl}/api/muse/lookup`, {
      headers: {
        'X-API-Key': 'wrong-key',
        Cookie: harness.sessionCookie
      }
    });
    assert.equal(badKeyNoFallback.status, 401);

    const xApiKeyLookup = await fetch(
      `${baseUrl}/api/muse/lookup?companyName=Stripe&websiteUrl=https://www.careers.stripe.com/jobs/1&limit=10`,
      { headers: { 'X-API-Key': harness.museApiKey } }
    );
    assert.equal(xApiKeyLookup.status, 200);
    const lookupBody = (await xApiKeyLookup.json()) as MuseLookupResultDto;
    assert.equal(lookupBody.companies[0]?.name, 'Stripe');
    assert.equal(lookupBody.schemaHints.defaultDraftStatus, 'SAVED');
    assert.equal(lookupBody.schemaHints.locationFormat, 'City, State, Country (or Remote)');
    assert.equal(
      lookupBody.schemaHints.companyLocationMeaning,
      'Company headquarters (HQ) location, not the job posting location.'
    );
    assert.equal(
      lookupBody.schemaHints.jobLocationMeaning,
      'Location listed in the job posting (or Remote).'
    );
    assert.equal(lookupBody.schemaHints.locationEndpoints.match, '/api/muse/locations/match');
    assert.equal(harness.getLastLookupFilters()?.websiteHost, 'careers.stripe.com');
    assert.equal(harness.getLastLookupFilters()?.limit, 10);

    const bearerLookup = await fetch(`${baseUrl}/api/muse/lookup`, {
      headers: { Authorization: `Bearer ${harness.museApiKey}` }
    });
    assert.equal(bearerLookup.status, 200);

    const invalidLimit = await fetch(`${baseUrl}/api/muse/lookup?limit=999`, {
      headers: { 'X-API-Key': harness.museApiKey }
    });
    assert.equal(invalidLimit.status, 400);
  } finally {
    harness.server.close();
  }
});

test('Unconfigured MUSE_API_KEY fails closed with 401 on API-key requests', async () => {
  const harness = createMuseTestHarness('');
  await new Promise<void>((resolve) => harness.server.listen(0, resolve));
  const address = harness.server.address();
  const baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;

  try {
    const res = await fetch(`${baseUrl}/api/muse/lookup`, {
      headers: { 'X-API-Key': 'anything' }
    });
    assert.equal(res.status, 401);

    const unauth = await fetch(`${baseUrl}/api/muse/lookup`);
    assert.equal(unauth.status, 401);
  } finally {
    harness.server.close();
  }
});

test('Muse draft lifecycle enforces isolation, update rules, and resume-gated promotion', async () => {
  const harness = createMuseTestHarness();
  await new Promise<void>((resolve) => harness.server.listen(0, resolve));
  const address = harness.server.address();
  const baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;

  try {
    const driveIdOnlyRes = await fetch(`${baseUrl}/api/muse/drafts`, {
      method: 'POST',
      headers: {
        'X-API-Key': harness.museApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        jobTitle: 'Backend Engineer',
        companyId: harness.companiesList[0]!.id,
        newResume: { title: 'CV', driveFileId: 'drive-123' }
      })
    });
    assert.equal(driveIdOnlyRes.status, 400);

    const createRes = await fetch(`${baseUrl}/api/muse/drafts`, {
      method: 'POST',
      headers: {
        'X-API-Key': harness.museApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        externalRef: 'muse:stripe:101',
        jobTitle: 'Staff Backend Engineer',
        jobUrl: 'https://stripe.com/jobs/101',
        companyId: harness.companiesList[0]!.id,
        hrContactIds: [harness.hrsList[0]!.id],
        isDraft: false,
        notes: 'Initial Muse draft'
      })
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as JobApplicationDetailDto;
    assert.equal(created.isDraft, true);
    assert.equal(created.source, 'muse');
    assert.equal(created.status, 'SAVED');
    assert.equal(created.statusHistory.length, 0);
    assert.equal(harness.getLastCreateOptions()?.isDraft, true);
    assert.equal(harness.getLastCreateOptions()?.source, 'muse');

    const dupRefRes = await fetch(`${baseUrl}/api/muse/drafts`, {
      method: 'POST',
      headers: {
        'X-API-Key': harness.museApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        externalRef: 'muse:stripe:101',
        jobTitle: 'Duplicate',
        companyId: harness.companiesList[0]!.id
      })
    });
    assert.equal(dupRefRes.status, 409);

    const liveJobsBefore = (await (
      await fetch(`${baseUrl}/api/jobs`, { headers: { Cookie: harness.sessionCookie } })
    ).json()) as JobApplicationListItemDto[];
    assert.equal(liveJobsBefore.length, 0);

    const draftJobs = (await (
      await fetch(`${baseUrl}/api/jobs?draft=true`, { headers: { Cookie: harness.sessionCookie } })
    ).json()) as JobApplicationListItemDto[];
    assert.equal(draftJobs.length, 1);
    assert.equal(draftJobs[0]?.id, created.id);

    const statusBlocked = await fetch(`${baseUrl}/api/jobs/${created.id}/status`, {
      method: 'PATCH',
      headers: {
        Cookie: harness.sessionCookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: 'APPLIED' })
    });
    assert.equal(statusBlocked.status, 409);

    const cautionBlocked = await fetch(`${baseUrl}/api/jobs/${created.id}/caution`, {
      method: 'PATCH',
      headers: {
        Cookie: harness.sessionCookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ cautious: true, reason: 'test' })
    });
    assert.equal(cautionBlocked.status, 409);

    const patchDraftRes = await fetch(`${baseUrl}/api/muse/drafts/${created.id}`, {
      method: 'PATCH',
      headers: {
        'X-API-Key': harness.museApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        jobTitle: 'Senior Backend Engineer',
        notes: 'Updated details by Muse'
      })
    });
    assert.equal(patchDraftRes.status, 200);
    const patchedDraft = (await patchDraftRes.json()) as JobApplicationDetailDto;
    assert.equal(patchedDraft.jobTitle, 'Senior Backend Engineer');
    assert.equal(patchedDraft.notes, 'Updated details by Muse');

    const promoteNoResume = await fetch(`${baseUrl}/api/jobs/${created.id}/promote`, {
      method: 'POST',
      headers: { Cookie: harness.sessionCookie }
    });
    assert.equal(promoteNoResume.status, 400);

    const attachResumeRes = await fetch(`${baseUrl}/api/jobs/${created.id}/draft`, {
      method: 'PATCH',
      headers: {
        Cookie: harness.sessionCookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ resumeId: harness.resumesList[0]!.id })
    });
    assert.equal(attachResumeRes.status, 200);

    const promoteRes = await fetch(`${baseUrl}/api/jobs/${created.id}/promote`, {
      method: 'POST',
      headers: {
        Cookie: harness.sessionCookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: 'APPLIED', appliedAt: '2026-12-30' })
    });
    assert.equal(promoteRes.status, 200);
    const promoted = (await promoteRes.json()) as JobApplicationDetailDto;
    assert.equal(promoted.isDraft, false);
    assert.equal(promoted.status, 'APPLIED');
    assert.equal(promoted.statusHistory.length, 1);
    assert.ok(promoted.promotedAt);

    const musePatchAfterPromote = await fetch(`${baseUrl}/api/muse/drafts/${created.id}`, {
      method: 'PATCH',
      headers: {
        'X-API-Key': harness.museApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ jobTitle: 'Should Fail' })
    });
    assert.equal(musePatchAfterPromote.status, 409);

    const museGetAfterPromote = await fetch(`${baseUrl}/api/muse/drafts/${created.id}`, {
      headers: { 'X-API-Key': harness.museApiKey }
    });
    assert.equal(museGetAfterPromote.status, 404);

    const liveJobsAfter = (await (
      await fetch(`${baseUrl}/api/jobs`, { headers: { Cookie: harness.sessionCookie } })
    ).json()) as JobApplicationListItemDto[];
    assert.equal(liveJobsAfter.length, 1);
    assert.equal(liveJobsAfter[0]?.id, created.id);
  } finally {
    harness.server.close();
  }
});

test('Repositories separate drafts into job_application_drafts and omit is_draft filters', async () => {
  const capturedSql: string[] = [];
  const fakeClient = {
    query: async (sql: string) => {
      capturedSql.push(sql);
      return { rows: [], rowCount: 0 };
    },
    release() {}
  } as unknown as PoolClient;
  const fakePool = {
    query: async (sql: string) => {
      capturedSql.push(sql);
      return { rows: [], rowCount: 0 };
    },
    connect: async () => fakeClient
  } as unknown as Pool;
  const userId = '11111111-1111-4111-8111-111111111111';
  const companyId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  await new PgJobApplicationRepository(fakePool).listByUser(userId);
  assert.match(capturedSql[0] ?? '', /FROM job_applications j/);
  assert.doesNotMatch(capturedSql[0] ?? '', /j\.is_draft|is_draft\s*=/);

  capturedSql.length = 0;
  await new PgJobApplicationRepository(fakePool).listByUser(userId, { draft: true });
  assert.match(capturedSql[0] ?? '', /FROM job_application_drafts j/);
  assert.match(capturedSql[0] ?? '', /job_application_draft_hrs/);
  assert.match(capturedSql[0] ?? '', /ORDER BY j\.updated_at DESC/);

  capturedSql.length = 0;
  await new PgJobApplicationRepository(fakePool).findCautiousMatches(userId, { companyId });
  assert.match(capturedSql[0] ?? '', /FROM job_applications j/);
  assert.doesNotMatch(capturedSql[0] ?? '', /j\.is_draft|is_draft\s*=/);

  capturedSql.length = 0;
  await new PgCompanyRepository(fakePool).listByUser(userId);
  assert.doesNotMatch(capturedSql[0] ?? '', /j\.is_draft|is_draft\s*=/);

  capturedSql.length = 0;
  await new PgHrRepository(fakePool).listByUser(userId, { companyId, query: 'stripe' });
  assert.doesNotMatch(capturedSql[0] ?? '', /j\.is_draft|is_draft\s*=/);

  capturedSql.length = 0;
  await new PgResumeRepository(fakePool).listByUser(userId);
  assert.doesNotMatch(capturedSql[0] ?? '', /j\.is_draft|is_draft\s*=/);

  capturedSql.length = 0;
  await new PgMuseLookupRepository(fakePool).lookup(userId, { companyName: 'Stripe', limit: 10 });
  assert.equal(capturedSql.length, 1);
  assert.match(capturedSql[0] ?? '', /FROM job_application_drafts j/);
  assert.match(capturedSql[0] ?? '', /FROM job_applications j/);
  assert.doesNotMatch(capturedSql[0] ?? '', /j\.is_draft|is_draft\s*=/);
});

test('DELETE /api/jobs/:id/draft requires session auth and deletes only drafts', async () => {
  const harness = createMuseTestHarness();
  await new Promise<void>((resolve) => harness.server.listen(0, resolve));
  const address = harness.server.address();
  const baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;

  try {
    const createDraftRes = await fetch(`${baseUrl}/api/muse/drafts`, {
      method: 'POST',
      headers: {
        'X-API-Key': harness.museApiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        externalRef: 'muse:stripe:delete-me',
        jobTitle: 'Delete Target Draft',
        companyId: harness.companiesList[0]!.id
      })
    });
    assert.equal(createDraftRes.status, 201);
    const draft = (await createDraftRes.json()) as JobApplicationDetailDto;

    const museDeleteBlocked = await fetch(`${baseUrl}/api/jobs/${draft.id}/draft`, {
      method: 'DELETE',
      headers: { 'X-API-Key': harness.museApiKey }
    });
    assert.equal(museDeleteBlocked.status, 401);

    const unauthDelete = await fetch(`${baseUrl}/api/jobs/${draft.id}/draft`, {
      method: 'DELETE'
    });
    assert.equal(unauthDelete.status, 401);

    const deleteDraftRes = await fetch(`${baseUrl}/api/jobs/${draft.id}/draft`, {
      method: 'DELETE',
      headers: { Cookie: harness.sessionCookie }
    });
    assert.equal(deleteDraftRes.status, 200);
    assert.deepEqual(await deleteDraftRes.json(), { ok: true });

    const missingDelete = await fetch(`${baseUrl}/api/jobs/${draft.id}/draft`, {
      method: 'DELETE',
      headers: { Cookie: harness.sessionCookie }
    });
    assert.equal(missingDelete.status, 404);

    const createLiveRes = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      headers: {
        Cookie: harness.sessionCookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        jobTitle: 'Live Keep Target',
        companyId: harness.companiesList[0]!.id
      })
    });
    assert.equal(createLiveRes.status, 201);
    const liveJob = (await createLiveRes.json()) as JobApplicationDetailDto;

    const deleteLiveDraftRoute = await fetch(`${baseUrl}/api/jobs/${liveJob.id}/draft`, {
      method: 'DELETE',
      headers: { Cookie: harness.sessionCookie }
    });
    assert.equal(deleteLiveDraftRoute.status, 404);

    const deleteLiveJobRoute = await fetch(`${baseUrl}/api/jobs/${liveJob.id}`, {
      method: 'DELETE',
      headers: { Cookie: harness.sessionCookie }
    });
    assert.equal(deleteLiveJobRoute.status, 404);

    const getKeptLive = await fetch(`${baseUrl}/api/jobs/${liveJob.id}`, {
      headers: { Cookie: harness.sessionCookie }
    });
    assert.equal(getKeptLive.status, 200);
  } finally {
    harness.server.close();
  }
});

test('Use cases validate UpdateDraft inputs and invalidate cache scopes', async () => {
  const cache = createFakeCache();
  const repo: JobApplicationRepository = {
    listByUser: async () => [],
    listPageByUser: async (_uid, _f, p) => ({ items: [], total: 0, page: 1, limit: p.limit, totalPages: 1 }),
    findDetailById: async () => null,
    findCautiousMatches: async () => [],
    createAtomic: async () => {
      throw new Error('unused');
    },
    updateStatus: async () => null,
    addNote: async () => null,
    update: async () => null,
    updateDraft: async () => null,
    promoteDraft: async () => null,
    setCaution: async () => null,
    setArchived: async () => null,
    deleteDraftById: async () => false,
    autoRejectStale: async () => ({ updatedCount: 0, affectedUserIds: [] })
  };
  const resumeUseCase = new CreateResumeUseCase(
    {
      listByUser: async () => [],
      listPageByUser: async (_uid, _f, p) => ({ items: [], total: 0, page: 1, limit: p.limit, totalPages: 1 }),
      findById: async () => null,
      getMaxVersionByBaseFileName: async () => 0,
      create: async () => {
        throw new Error('unused');
      },
      setArchived: async () => null
    },
    {
      ensureResumesFolder: async () => 'f',
      createResumableUploadUrl: async () => 'u',
      getFileMetadata: async () => ({
        id: '1',
        name: 'a.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 1,
        webViewLink: 'https://drive.google.com/file/d/1/view'
      })
    },
    new ResolveGoogleAccessTokenUseCase(
      {
        create: async () => {
          throw new Error('unused');
        },
        findActiveById: async () => null,
        updateAccessToken: async () => {},
        deleteById: async () => {}
      },
      {
        buildAuthorizationUrl: () => '',
        exchangeCode: async () => ({ accessToken: '', refreshToken: null, expiresInSeconds: 0 }),
        refreshAccessToken: async () => ({ accessToken: '', expiresInSeconds: 0 }),
        fetchUserProfile: async () => ({ email: '', emailVerified: false, name: null, picture: null })
      },
      new AesGcmCipher('test-secret-for-use-case-validation')
    )
  );

  const updateDraft = new UpdateDraftJobApplicationUseCase(repo, resumeUseCase, cache);
  await assert.rejects(
    () =>
      updateDraft.execute('u1', '', 'j1', {
        companyId: 'c1',
        newCompany: { name: 'Stripe' }
      }),
    (err: unknown) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  const promote = new PromoteDraftJobApplicationUseCase(repo, cache);
  await assert.rejects(
    () => promote.execute('u1', 'j1', { status: 'NOT_A_STATUS' as ApplicationStatus }),
    (err: unknown) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  const listJobs = new ListJobApplicationsUseCase(repo, cache);
  await assert.rejects(
    () => listJobs.execute('u1', { draft: 'maybe' }),
    (err: unknown) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  const createJob = new CreateJobApplicationUseCase(repo, resumeUseCase, cache);
  await assert.rejects(
    () =>
      createJob.execute(
        'u1',
        '',
        {
          jobTitle: 'Engineer',
          companyId: 'c1',
          externalRef: 'x'.repeat(201)
        },
        { forceDraft: true, source: 'muse', allowDriveVerification: false }
      ),
    (err: unknown) => err instanceof DomainError && err.code === 'VALIDATION'
  );
});

test('Muse location endpoints enforce auth scoping, search ranking, and canonical matching', async () => {
  const harness = createMuseTestHarness();
  await new Promise<void>((resolve) => harness.server.listen(0, resolve));
  const address = harness.server.address();
  const baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  const headers = { 'X-API-Key': harness.museApiKey };

  try {
    const blockedCountries = await fetch(`${baseUrl}/api/locations/countries`, { headers });
    assert.equal(blockedCountries.status, 401);

    const countriesRes = await fetch(`${baseUrl}/api/muse/locations/countries?q=ind`, { headers });
    assert.equal(countriesRes.status, 200);
    const countries = (await countriesRes.json()) as LocationCountryDto[];
    assert.deepEqual(countries, [{ name: 'India', iso2: 'IN' }]);

    const badLimit = await fetch(`${baseUrl}/api/muse/locations/countries?limit=999`, { headers });
    assert.equal(badLimit.status, 400);

    const statesRes = await fetch(`${baseUrl}/api/muse/locations/countries/IN/states?q=mah`, {
      headers
    });
    assert.equal(statesRes.status, 200);
    const states = (await statesRes.json()) as LocationStateDto[];
    assert.deepEqual(states, [{ name: 'Maharashtra', iso2: 'MH' }]);

    const citiesRes = await fetch(
      `${baseUrl}/api/muse/locations/countries/IN/states/MH/cities?q=mum`,
      { headers }
    );
    assert.equal(citiesRes.status, 200);
    const cities = (await citiesRes.json()) as LocationCityDto[];
    assert.deepEqual(cities, [{ name: 'Mumbai' }, { name: 'Navi Mumbai' }]);

    const bengaluruRes = await fetch(
      `${baseUrl}/api/muse/locations/countries/IN/states/KA/cities?q=bengal`,
      { headers }
    );
    assert.equal(bengaluruRes.status, 200);
    const bengaluru = (await bengaluruRes.json()) as LocationCityDto[];
    assert.deepEqual(bengaluru, [{ name: 'Bengaluru' }]);

    const remoteRes = await fetch(`${baseUrl}/api/muse/locations/match?q=Remote`, { headers });
    assert.equal(remoteRes.status, 200);
    const remote = (await remoteRes.json()) as MuseLocationMatchResultDto;
    assert.equal(remote.needsCountry, false);
    assert.equal(remote.needsState, false);
    assert.equal(remote.matches[0]?.formatted, 'Remote');
    assert.equal(remote.matches[0]?.exactMatch, true);

    const oneShotRes = await fetch(
      `${baseUrl}/api/muse/locations/match?city=mumbai&state=maharashtra&country=india`,
      { headers }
    );
    assert.equal(oneShotRes.status, 200);
    const oneShot = (await oneShotRes.json()) as MuseLocationMatchResultDto;
    assert.equal(oneShot.needsCountry, false);
    assert.equal(oneShot.needsState, false);
    assert.equal(oneShot.matches[0]?.formatted, 'Mumbai, Maharashtra, India');
    assert.equal(oneShot.matches[0]?.exactMatch, true);
    assert.equal(oneShot.matches[1]?.formatted, 'Navi Mumbai, Maharashtra, India');
    assert.equal(oneShot.matches[1]?.exactMatch, false);

    const fullQueryRes = await fetch(
      `${baseUrl}/api/muse/locations/match?q=${encodeURIComponent('Mumbai, Maharashtra, India')}`,
      { headers }
    );
    assert.equal(fullQueryRes.status, 200);
    const fullQuery = (await fullQueryRes.json()) as MuseLocationMatchResultDto;
    assert.equal(fullQuery.matches[0]?.formatted, 'Mumbai, Maharashtra, India');
    assert.equal(fullQuery.matches[0]?.exactMatch, true);

    const needsStateRes = await fetch(
      `${baseUrl}/api/muse/locations/match?city=mumbai&country=IN`,
      { headers }
    );
    assert.equal(needsStateRes.status, 200);
    const needsState = (await needsStateRes.json()) as MuseLocationMatchResultDto;
    assert.equal(needsState.needsCountry, false);
    assert.equal(needsState.needsState, true);
    assert.equal(needsState.matches.length, 0);
    assert.equal(needsState.stateOptions?.length, 3);

    const needsCountryRes = await fetch(`${baseUrl}/api/muse/locations/match?q=mumbai`, { headers });
    assert.equal(needsCountryRes.status, 200);
    const needsCountry = (await needsCountryRes.json()) as MuseLocationMatchResultDto;
    assert.equal(needsCountry.needsCountry, true);
    assert.equal(needsCountry.needsState, false);
    assert.equal(needsCountry.matches.length, 0);
    assert.ok(needsCountry.hint);

    const stateOnlyRes = await fetch(
      `${baseUrl}/api/muse/locations/match?q=${encodeURIComponent('Karnataka, India')}`,
      { headers }
    );
    assert.equal(stateOnlyRes.status, 200);
    const stateOnly = (await stateOnlyRes.json()) as MuseLocationMatchResultDto;
    assert.equal(stateOnly.needsCountry, false);
    assert.equal(stateOnly.needsState, false);
    assert.equal(stateOnly.matches[0]?.formatted, 'Karnataka, India');
    assert.equal(stateOnly.matches[0]?.exactMatch, true);

    const aliasMissRes = await fetch(
      `${baseUrl}/api/muse/locations/match?city=Bangalore&state=Karnataka&country=India`,
      { headers }
    );
    assert.equal(aliasMissRes.status, 200);
    const aliasMiss = (await aliasMissRes.json()) as MuseLocationMatchResultDto;
    assert.equal(aliasMiss.matches.length, 0);
    assert.match(aliasMiss.hint ?? '', /Bengaluru/);

    const emptyRes = await fetch(`${baseUrl}/api/muse/locations/match?q=`, { headers });
    assert.equal(emptyRes.status, 400);
  } finally {
    harness.server.close();
  }
});
