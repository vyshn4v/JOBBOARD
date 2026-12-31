import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CompanyDto,
  CompanyWebsiteDto,
  HrContactDto,
  JobApplicationDetailDto,
  ResumeDto
} from '@jobboard/shared';
import {
  CreateCompanyUseCase,
  GetCompanyUseCase,
  ListCompaniesUseCase,
  SetCompanyArchiveUseCase,
  UpdateCompanyUseCase
} from '../src/application/useCases/companies/CompanyUseCases.js';
import {
  CreateHrContactUseCase,
  GetHrContactUseCase,
  ListHrContactsUseCase,
  SetHrArchiveUseCase,
  UpdateHrContactUseCase
} from '../src/application/useCases/hrs/HrUseCases.js';
import {
  CreateJobApplicationUseCase,
  FindCautiousMatchesUseCase,
  ListJobApplicationsUseCase,
  SetJobArchiveUseCase,
  SetJobCautionUseCase,
  UpdateJobStatusUseCase
} from '../src/application/useCases/jobs/JobApplicationUseCases.js';
import { CreateResumeUseCase } from '../src/application/useCases/resumes/ResumeUseCases.js';
import { CreateWebsiteUseCase } from '../src/application/useCases/websites/WebsiteUseCases.js';
import { DomainError } from '../src/domain/errors/DomainError.js';
import type { CompanyRepository } from '../src/domain/repositories/CompanyRepository.js';
import type { HrRepository } from '../src/domain/repositories/HrRepository.js';
import type { JobApplicationRepository } from '../src/domain/repositories/JobApplicationRepository.js';
import type { ResumeRepository } from '../src/domain/repositories/ResumeRepository.js';
import type { WebsiteRepository } from '../src/domain/repositories/WebsiteRepository.js';
import type { DriveStoragePort } from '../src/domain/services/DriveStoragePort.js';
import { ResolveGoogleAccessTokenUseCase } from '../src/application/useCases/auth/ResolveGoogleAccessTokenUseCase.js';
import { AesGcmCipher } from '../src/infrastructure/security/AesGcmCipher.js';

const dummyCompany: CompanyDto = {
  id: 'c1',
  name: 'Stripe',
  industry: null,
  location: null,
  notes: null,
  websites: [],
  hrCount: 0,
  applicationCount: 0,
  cautiousApplicationCount: 0,
  archivedAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
};

const dummySite: CompanyWebsiteDto = {
  id: 'w1',
  companyId: 'c1',
  url: 'https://stripe.com',
  label: 'main',
  isPrimary: true,
  createdAt: new Date().toISOString()
};

const dummyHr: HrContactDto = {
  id: 'h1',
  companyId: 'c1',
  companyName: 'Stripe',
  fullName: 'Ava Recruiter',
  email: 'ava@stripe.com',
  phone: null,
  linkedinUrl: null,
  roleTitle: null,
  notes: null,
  applicationCount: 0,
  cautiousApplicationCount: 0,
  archivedAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
};

const dummyResume: ResumeDto = {
  id: 'r1',
  title: 'CV',
  version: 1,
  fileName: 'cv_v1.pdf',
  mimeType: 'application/pdf',
  fileSizeBytes: 1000,
  driveFileId: null,
  driveUrl: 'https://drive.google.com/file/d/123/view',
  applicationCount: 0,
  archivedAt: null,
  createdAt: new Date().toISOString()
};

test('Company, Website, and HR use cases validate inputs and map NOT_FOUND cleanly', async () => {
  let capturedCompanyFilters: {
    archived?: boolean;
    cautious?: boolean;
    hasApplications?: boolean;
    sort?: string;
  } | undefined;
  const companiesRepo: CompanyRepository = {
    listByUser: async (_uid, filters) => {
      capturedCompanyFilters = filters;
      return [];
    },
    listPageByUser: async (_uid, filters, pagination) => {
      capturedCompanyFilters = filters;
      return { items: [], total: 0, page: 1, limit: pagination.limit, totalPages: 1 };
    },
    findById: async () => null,
    create: async (_uid, input) => ({ ...dummyCompany, name: input.name }),
    update: async () => null,
    setArchived: async () => null
  };
  const websitesRepo: WebsiteRepository = {
    listByUser: async () => [],
    createForCompany: async (_uid, _cid, input) => ({ ...dummySite, url: input.url }),
    delete: async () => false
  };
  let capturedHrArchivedFilter: boolean | undefined;
  const hrsRepo: HrRepository = {
    listByUser: async (_uid, filters) => {
      capturedHrArchivedFilter = filters?.archived;
      return [];
    },
    listPageByUser: async (_uid, filters, pagination) => {
      capturedHrArchivedFilter = filters.archived;
      return { items: [], total: 0, page: 1, limit: pagination.limit, totalPages: 1 };
    },
    findById: async () => null,
    create: async (_uid, input) => ({ ...dummyHr, fullName: input.fullName }),
    update: async () => null,
    setArchived: async () => null
  };

  await assert.rejects(
    () => new CreateCompanyUseCase(companiesRepo).execute('u1', { name: '   ' }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () =>
      new CreateCompanyUseCase(companiesRepo).execute('u1', {
        name: 'Stripe',
        websiteLabel: 'invalid-label',
        websiteUrl: 'https://stripe.com'
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => new GetCompanyUseCase(companiesRepo).execute('u1', 'missing'),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );
  await assert.rejects(
    () => new UpdateCompanyUseCase(companiesRepo).execute('u1', 'missing', { name: 'Valid' }),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );
  await assert.rejects(
    () => new ListCompaniesUseCase(companiesRepo).execute('u1', { archived: 'nope' }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await new ListCompaniesUseCase(companiesRepo).execute('u1', { archived: 'true' });
  assert.equal(capturedCompanyFilters?.archived, true);
  await assert.rejects(
    () => new ListCompaniesUseCase(companiesRepo).execute('u1', { cautious: 'maybe' }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => new ListCompaniesUseCase(companiesRepo).execute('u1', { hasApplications: '1' }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => new ListCompaniesUseCase(companiesRepo).execute('u1', { sort: 'invalid' }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await new ListCompaniesUseCase(companiesRepo).execute('u1', {
    cautious: 'true',
    hasApplications: 'false',
    sort: 'cautious'
  });
  assert.equal(capturedCompanyFilters?.cautious, true);
  assert.equal(capturedCompanyFilters?.hasApplications, false);
  assert.equal(capturedCompanyFilters?.sort, 'cautious');
  await assert.rejects(
    () => new SetCompanyArchiveUseCase(companiesRepo).execute('u1', 'c1', 'yes'),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => new SetCompanyArchiveUseCase(companiesRepo).execute('u1', 'missing', true),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );

  await assert.rejects(
    () => new CreateWebsiteUseCase(websitesRepo).execute('u1', 'c1', { url: 'ftp://bad.example' }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await assert.rejects(
    () =>
      new CreateHrContactUseCase(hrsRepo).execute('u1', {
        fullName: 'Ava',
        email: 'not-an-email'
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => new GetHrContactUseCase(hrsRepo).execute('u1', 'missing'),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );
  await assert.rejects(
    () => new UpdateHrContactUseCase(hrsRepo).execute('u1', 'missing', { fullName: 'Ava' }),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );
  await assert.rejects(
    () => new ListHrContactsUseCase(hrsRepo).execute('u1', { archived: 'nope' }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await new ListHrContactsUseCase(hrsRepo).execute('u1', { archived: 'true' });
  assert.equal(capturedHrArchivedFilter, true);
  await assert.rejects(
    () => new SetHrArchiveUseCase(hrsRepo).execute('u1', 'h1', 'yes'),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => new SetHrArchiveUseCase(hrsRepo).execute('u1', 'missing', true),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );

  let createdHrPayload: unknown = null;
  let updatedHrPayload: unknown = null;
  const capturingHrsRepo: HrRepository = {
    ...hrsRepo,
    create: async (_uid, input) => {
      createdHrPayload = input;
      return {
        ...dummyHr,
        fullName: input.fullName,
        email: input.email ?? null,
        emails: input.emails ?? [],
        phone: input.phone ?? null,
        phones: input.phones ?? []
      };
    },
    update: async (_uid, _hid, input) => {
      updatedHrPayload = input;
      return {
        ...dummyHr,
        email: input.email ?? dummyHr.email,
        emails: input.emails ?? dummyHr.emails ?? [],
        phone: input.phone ?? dummyHr.phone,
        phones: input.phones ?? dummyHr.phones ?? []
      };
    }
  };

  await new CreateHrContactUseCase(capturingHrsRepo).execute('u1', {
    fullName: 'Ava Recruiter',
    emails: ['  ava@stripe.com ', 'AVA@STRIPE.COM', '', 'ava.alt@stripe.com'],
    phones: [' +91 98765 43210 ', '', '+91 98765 43210', '+91 91234 56789']
  });
  assert.deepEqual(createdHrPayload, {
    companyId: null,
    fullName: 'Ava Recruiter',
    email: 'ava@stripe.com',
    emails: ['ava@stripe.com', 'ava.alt@stripe.com'],
    phone: '+91 98765 43210',
    phones: ['+91 98765 43210', '+91 91234 56789'],
    linkedinUrl: null,
    roleTitle: null,
    notes: null
  });

  await new CreateHrContactUseCase(capturingHrsRepo).execute('u1', {
    fullName: 'Legacy Single',
    email: 'single@stripe.com',
    phone: '+1 555 0100'
  });
  assert.deepEqual(createdHrPayload, {
    companyId: null,
    fullName: 'Legacy Single',
    email: 'single@stripe.com',
    emails: ['single@stripe.com'],
    phone: '+1 555 0100',
    phones: ['+1 555 0100'],
    linkedinUrl: null,
    roleTitle: null,
    notes: null
  });

  await assert.rejects(
    () =>
      new CreateHrContactUseCase(capturingHrsRepo).execute('u1', {
        fullName: 'Bad Multi',
        emails: ['ok@stripe.com', 'not-valid']
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () =>
      new CreateHrContactUseCase(capturingHrsRepo).execute('u1', {
        fullName: 'Too Many',
        phones: Array.from({ length: 21 }, (_, idx) => `+1 555 01${String(idx).padStart(2, '0')}`)
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () =>
      new UpdateHrContactUseCase(capturingHrsRepo).execute('u1', 'h1', {
        emails: 'ava@stripe.com' as unknown as string[]
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await new UpdateHrContactUseCase(capturingHrsRepo).execute('u1', 'h1', {
    emails: ['primary@stripe.com', 'secondary@stripe.com'],
    phones: ['+1 555 0101', '+1 555 0102']
  });
  assert.deepEqual(updatedHrPayload, {
    email: 'primary@stripe.com',
    emails: ['primary@stripe.com', 'secondary@stripe.com'],
    phone: '+1 555 0101',
    phones: ['+1 555 0101', '+1 555 0102']
  });

  await new UpdateHrContactUseCase(capturingHrsRepo).execute('u1', 'h1', {
    email: 'legacy-primary@stripe.com'
  });
  assert.deepEqual(updatedHrPayload, {
    email: 'legacy-primary@stripe.com'
  });
});

test('Job application use cases enforce status, date, company XOR, and resume rules', async () => {
  let capturedInput: unknown = null;
  let capturedArchivedFilter: boolean | undefined;
  let capturedCautiousFilter: boolean | undefined;
  let capturedCautionLookup: unknown = null;
  let capturedSetCaution: { jobId: string; cautious: boolean; reason: string | null } | null = null;
  const jobsRepo: JobApplicationRepository = {
    listByUser: async (_uid, filters) => {
      capturedArchivedFilter = filters?.archived;
      capturedCautiousFilter = filters?.cautious;
      return [];
    },
    listPageByUser: async (_uid, filters, pagination) => {
      capturedArchivedFilter = filters.archived;
      capturedCautiousFilter = filters.cautious;
      return { items: [], total: 0, page: 1, limit: pagination.limit, totalPages: 1 };
    },
    findDetailById: async () => null,
    findCautiousMatches: async (_uid, params) => {
      capturedCautionLookup = params;
      return [];
    },
    createAtomic: async (_uid, input) => {
      capturedInput = input;
      return {
        id: 'j1',
        jobTitle: input.jobTitle,
        jobUrl: input.jobUrl ?? null,
        status: input.status ?? 'APPLIED',
        appliedAt: input.appliedAt ?? '2026-12-07',
        workMode: null,
        salaryRange: null,
        location: null,
        notes: null,
        company: {
          id: 'c1',
          name: 'Stripe',
          industry: null,
          location: null,
          notes: null,
          websites: [],
          cautiousApplicationCount: 0
        },
        selectedWebsite: null,
        hrContacts: [],
        resume: dummyResume,
        statusHistory: [],
        cautionedAt: null,
        cautionReason: null,
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      } satisfies JobApplicationDetailDto;
    },
    updateStatus: async () => null,
    addNote: async () => null,
    update: async () => null,
    updateDraft: async () => null,
    promoteDraft: async () => null,
    setCaution: async (_uid, jobId, cautious, reason) => {
      capturedSetCaution = { jobId, cautious, reason };
      if (jobId === 'missing') {
        return null;
      }
      return {
        id: jobId,
        jobTitle: 'Engineer',
        jobUrl: null,
        status: 'APPLIED',
        appliedAt: '2026-12-07',
        workMode: null,
        salaryRange: null,
        location: null,
        notes: null,
        company: {
          id: 'c1',
          name: 'Stripe',
          industry: null,
          location: null,
          notes: null,
          websites: [],
          cautiousApplicationCount: cautious ? 1 : 0
        },
        selectedWebsite: null,
        hrContacts: [],
        resume: dummyResume,
        statusHistory: [],
        cautionedAt: cautious ? new Date().toISOString() : null,
        cautionReason: cautious ? reason : null,
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      } satisfies JobApplicationDetailDto;
    },
    setArchived: async () => null,
    deleteDraftById: async () => false,
    autoRejectStale: async () => ({ updatedCount: 0, affectedUserIds: [] })
  };

  const resumesRepo: ResumeRepository = {
    listByUser: async () => [],
    listPageByUser: async (_uid, _filters, pagination) => ({
      items: [],
      total: 0,
      page: 1,
      limit: pagination.limit,
      totalPages: 1
    }),
    findById: async () => null,
    getMaxVersionByBaseFileName: async () => 0,
    create: async () => dummyResume,
    setArchived: async () => null
  };
  const driveStorage: DriveStoragePort = {
    ensureResumesFolder: async () => 'f1',
    createResumableUploadUrl: async () => 'https://upload',
    getFileMetadata: async () => ({
      id: 'd1',
      name: 'cv.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1000,
      webViewLink: 'https://drive.google.com/file/d/d1/view'
    })
  };
  const resolveToken = new ResolveGoogleAccessTokenUseCase(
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
      exchangeCode: async () => ({ accessToken: '', refreshToken: null, expiresInSeconds: 1 }),
      refreshAccessToken: async () => ({ accessToken: '', expiresInSeconds: 1 }),
      fetchUserProfile: async () => ({
        email: '',
        emailVerified: true,
        name: null,
        picture: null
      })
    },
    new AesGcmCipher('secret')
  );
  const createResume = new CreateResumeUseCase(resumesRepo, driveStorage, resolveToken);
  const createJob = new CreateJobApplicationUseCase(jobsRepo, createResume);

  await assert.rejects(
    () =>
      new ListJobApplicationsUseCase(jobsRepo).execute('u1', {
        status: 'BOGUS'
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await assert.rejects(
    () =>
      new ListJobApplicationsUseCase(jobsRepo).execute('u1', {
        archived: 'maybe'
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await new ListJobApplicationsUseCase(jobsRepo).execute('u1', {});
  assert.equal(capturedArchivedFilter, undefined);

  await new ListJobApplicationsUseCase(jobsRepo).execute('u1', { archived: 'false' });
  assert.equal(capturedArchivedFilter, false);

  await new ListJobApplicationsUseCase(jobsRepo).execute('u1', { archived: 'true' });
  assert.equal(capturedArchivedFilter, true);

  await assert.rejects(
    () =>
      new ListJobApplicationsUseCase(jobsRepo).execute('u1', {
        cautious: 'invalid'
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await new ListJobApplicationsUseCase(jobsRepo).execute('u1', { cautious: 'true' });
  assert.equal(capturedCautiousFilter, true);
  await new ListJobApplicationsUseCase(jobsRepo).execute('u1', { cautious: 'false' });
  assert.equal(capturedCautiousFilter, false);

  await assert.rejects(
    () => new SetJobCautionUseCase(jobsRepo).execute('u1', 'j1', 'yes', 'bad'),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => new SetJobCautionUseCase(jobsRepo).execute('u1', 'j1', true, 'a'.repeat(1001)),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );
  await assert.rejects(
    () => new SetJobCautionUseCase(jobsRepo).execute('u1', 'missing', true, 'Unhealthy call'),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );
  await new SetJobCautionUseCase(jobsRepo).execute('u1', 'j1', true, '  Unhealthy interview  ');
  assert.deepEqual(capturedSetCaution, {
    jobId: 'j1',
    cautious: true,
    reason: 'Unhealthy interview'
  });
  await new SetJobCautionUseCase(jobsRepo).execute('u1', 'j1', false, 'should clear');
  assert.deepEqual(capturedSetCaution, {
    jobId: 'j1',
    cautious: false,
    reason: null
  });

  const emptyMatches = await new FindCautiousMatchesUseCase(jobsRepo).execute('u1', {
    companyId: '  ',
    companyName: '',
    hrIds: ' , '
  });
  assert.deepEqual(emptyMatches, []);
  assert.equal(capturedCautionLookup, null);

  await new FindCautiousMatchesUseCase(jobsRepo).execute('u1', {
    companyName: '  Stripe  ',
    hrIds: ' h1 , h2,h1 '
  });
  assert.deepEqual(capturedCautionLookup, {
    companyName: 'Stripe',
    hrIds: ['h1', 'h2']
  });

  await assert.rejects(
    () => new SetJobArchiveUseCase(jobsRepo).execute('u1', 'j1', 'true'),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await assert.rejects(
    () => new SetJobArchiveUseCase(jobsRepo).execute('u1', 'j1', true),
    (err) => err instanceof DomainError && err.code === 'NOT_FOUND'
  );

  await assert.rejects(
    () =>
      createJob.execute('u1', 's1', {
        jobTitle: 'Engineer',
        companyId: 'c1',
        newCompany: { name: 'Dup' }
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await assert.rejects(
    () =>
      createJob.execute('u1', 's1', {
        jobTitle: 'Engineer',
        companyId: 'c1',
        appliedAt: '2026-02-30'
      }),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  await assert.rejects(
    () => new UpdateJobStatusUseCase(jobsRepo).execute('u1', 'j1', 'INVALID_STAGE'),
    (err) => err instanceof DomainError && err.code === 'VALIDATION'
  );

  const created = await createJob.execute('u1', 's1', {
    jobTitle: '  Platform Engineer  ',
    companyId: 'c1',
    appliedAt: '2026-12-07',
    hrContactIds: ['h1', 'h1'],
    newResume: {
      title: 'Manual Link Resume',
      driveUrl: 'https://drive.google.com/file/d/abc/view'
    }
  });

  assert.equal(created.jobTitle, 'Platform Engineer');
  assert.ok(capturedInput);
});
