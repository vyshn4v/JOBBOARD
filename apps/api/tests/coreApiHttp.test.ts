import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CautiousApplicationMatchDto,
  CompanyDto,
  CompanyWebsiteDto,
  CreateCompanyInput,
  CreateHrContactInput,
  CreateJobApplicationInput,
  HrContactDto,
  JobApplicationDetailDto,
  JobApplicationListItemDto,
  PaginatedResponseDto,
  PaginationParams,
  ResumeDto,
  UpdateJobApplicationInput
} from '@jobboard/shared';
import type { AuthSession } from '../src/domain/entities/AuthSession.js';
import type { User } from '../src/domain/entities/User.js';
import type { AuthSessionRepository } from '../src/domain/repositories/AuthSessionRepository.js';
import type { CompanyRepository } from '../src/domain/repositories/CompanyRepository.js';
import type { HrRepository } from '../src/domain/repositories/HrRepository.js';
import type { JobApplicationRepository } from '../src/domain/repositories/JobApplicationRepository.js';
import type { ResumeRepository } from '../src/domain/repositories/ResumeRepository.js';
import type { UserRepository } from '../src/domain/repositories/UserRepository.js';
import type { WebsiteRepository } from '../src/domain/repositories/WebsiteRepository.js';
import type { DriveStoragePort } from '../src/domain/services/DriveStoragePort.js';
import type { GoogleOAuthPort } from '../src/domain/services/GoogleOAuthPort.js';
import type { AppEnv } from '../src/infrastructure/config/env.js';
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

function createHttpPhase4Harness() {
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
    sessionSecret: 'phase4-http-test-session-secret-key'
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

  const companiesList: CompanyDto[] = [];
  const websitesList: CompanyWebsiteDto[] = [];
  const hrsList: HrContactDto[] = [];
  const resumesList: Array<ResumeDto & { baseFileName: string }> = [];
  const jobsMap = new Map<string, JobApplicationDetailDto>();

  const users: UserRepository = {
    findById: async (id) => (id === user.id ? user : null),
    findByEmail: async () => user,
    upsertByEmail: async () => user,
    updateDriveFolderId: async (_uid, folderId) => {
      user.driveFolderId = folderId;
    }
  };

  const authSessions: AuthSessionRepository = {
    create: async () => session,
    findActiveById: async (id) => (id === session.id ? session : null),
    updateAccessToken: async () => {},
    deleteById: async () => {}
  };

  const refreshCounts = () => {
    for (const comp of companiesList) {
      comp.cautiousApplicationCount = Array.from(jobsMap.values()).filter(
        (j) => j.company.id === comp.id && j.cautionedAt !== null
      ).length;
    }
    for (const hr of hrsList) {
      hr.cautiousApplicationCount = Array.from(jobsMap.values()).filter(
        (j) => j.cautionedAt !== null && j.hrContacts.some((linked) => linked.id === hr.id)
      ).length;
    }
    for (const job of jobsMap.values()) {
      job.company.cautiousApplicationCount =
        companiesList.find((c) => c.id === job.company.id)?.cautiousApplicationCount ?? 0;
      job.hrContacts = job.hrContacts.map((hr) => ({
        ...hr,
        cautiousApplicationCount:
          hrsList.find((item) => item.id === hr.id)?.cautiousApplicationCount ?? 0
      }));
    }
  };

  const companies: CompanyRepository = {
    listByUser: async (_uid, filters) =>
      companiesList.filter((c) => {
        const showArchived = filters?.archived === true;
        return (c.archivedAt !== null) === showArchived;
      }),
    listPageByUser: async (_uid, filters, pagination) =>
      paginateArray(
        companiesList.filter((c) => {
          const showArchived = filters.archived === true;
          return (c.archivedAt !== null) === showArchived;
        }),
        pagination
      ),
    findById: async (_uid, id) => companiesList.find((c) => c.id === id) ?? null,
    create: async (_uid, input: CreateCompanyInput) => {
      const id = `c0000000-0000-4000-8000-00000000000${companiesList.length + 1}`;
      const website: CompanyWebsiteDto[] = input.websiteUrl
        ? [
            {
              id: `w0000000-0000-4000-8000-00000000000${websitesList.length + 1}`,
              companyId: id,
              url: input.websiteUrl,
              label: input.websiteLabel ?? 'main',
              isPrimary: true,
              createdAt: new Date().toISOString()
            }
          ]
        : [];
      websitesList.push(...website);
      const created: CompanyDto = {
        id,
        name: input.name,
        industry: input.industry ?? null,
        location: input.location ?? null,
        notes: input.notes ?? null,
        websites: website,
        hrCount: 0,
        applicationCount: 0,
        cautiousApplicationCount: 0,
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      companiesList.push(created);
      return created;
    },
    update: async (_uid, id, input) => {
      const target = companiesList.find((c) => c.id === id);
      if (!target) {
        return null;
      }
      if (input.name !== undefined) target.name = input.name;
      if (input.industry !== undefined) target.industry = input.industry;
      if (input.location !== undefined) target.location = input.location;
      if (input.notes !== undefined) target.notes = input.notes;
      return target;
    },
    setArchived: async (_uid, id, archived) => {
      const target = companiesList.find((c) => c.id === id);
      if (!target) {
        return null;
      }
      target.archivedAt = archived ? (target.archivedAt ?? new Date().toISOString()) : null;
      return target;
    }
  };

  const websites: WebsiteRepository = {
    listByUser: async (_uid, companyId) =>
      companyId ? websitesList.filter((w) => w.companyId === companyId) : websitesList,
    createForCompany: async (_uid, companyId, input) => {
      const created: CompanyWebsiteDto = {
        id: `w0000000-0000-4000-8000-00000000000${websitesList.length + 1}`,
        companyId,
        url: input.url,
        label: input.label ?? 'main',
        isPrimary: input.isPrimary ?? false,
        createdAt: new Date().toISOString()
      };
      websitesList.push(created);
      const comp = companiesList.find((c) => c.id === companyId);
      if (comp) {
        comp.websites.push(created);
      }
      return created;
    },
    delete: async (_uid, id) => {
      const idx = websitesList.findIndex((w) => w.id === id);
      if (idx === -1) return false;
      websitesList.splice(idx, 1);
      return true;
    }
  };

  const hrs: HrRepository = {
    listByUser: async (_uid, filters) =>
      hrsList.filter((h) => {
        const showArchived = filters?.archived === true;
        if ((h.archivedAt !== null) !== showArchived) {
          return false;
        }
        return !filters?.companyId ? true : h.companyId === filters.companyId;
      }),
    listPageByUser: async (_uid, filters, pagination) =>
      paginateArray(
        hrsList.filter((h) => {
          const showArchived = filters.archived === true;
          if ((h.archivedAt !== null) !== showArchived) {
            return false;
          }
          return !filters.companyId ? true : h.companyId === filters.companyId;
        }),
        pagination
      ),
    findById: async (_uid, id) => hrsList.find((h) => h.id === id) ?? null,
    create: async (_uid, input: CreateHrContactInput) => {
      const comp = input.companyId ? companiesList.find((c) => c.id === input.companyId) : null;
      const emails =
        input.emails !== undefined
          ? input.emails
          : input.email
            ? [input.email]
            : [];
      const phones =
        input.phones !== undefined
          ? input.phones
          : input.phone
            ? [input.phone]
            : [];
      const created: HrContactDto = {
        id: `h0000000-0000-4000-8000-00000000000${hrsList.length + 1}`,
        companyId: input.companyId ?? null,
        companyName: comp?.name ?? null,
        fullName: input.fullName,
        email: emails[0] ?? null,
        emails,
        phone: phones[0] ?? null,
        phones,
        linkedinUrl: input.linkedinUrl ?? null,
        roleTitle: input.roleTitle ?? null,
        notes: input.notes ?? null,
        applicationCount: 0,
        cautiousApplicationCount: 0,
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      hrsList.push(created);
      return created;
    },
    update: async (_uid, id, input) => {
      const target = hrsList.find((h) => h.id === id);
      if (!target) return null;
      if (input.fullName !== undefined) target.fullName = input.fullName;
      if (input.roleTitle !== undefined) target.roleTitle = input.roleTitle;
      if (input.emails !== undefined) {
        target.emails = input.emails;
        target.email = input.emails[0] ?? null;
      } else if (input.email !== undefined) {
        const rest = (target.emails ?? []).slice(1);
        target.emails = input.email ? [input.email, ...rest.filter((v) => v.toLowerCase() !== input.email?.toLowerCase())] : rest;
        target.email = target.emails[0] ?? null;
      }
      if (input.phones !== undefined) {
        target.phones = input.phones;
        target.phone = input.phones[0] ?? null;
      } else if (input.phone !== undefined) {
        const rest = (target.phones ?? []).slice(1);
        target.phones = input.phone ? [input.phone, ...rest.filter((v) => v.toLowerCase() !== input.phone?.toLowerCase())] : rest;
        target.phone = target.phones[0] ?? null;
      }
      return target;
    },
    setArchived: async (_uid, id, archived) => {
      const target = hrsList.find((h) => h.id === id);
      if (!target) return null;
      target.archivedAt = archived ? (target.archivedAt ?? new Date().toISOString()) : null;
      return target;
    }
  };

  const resumes: ResumeRepository = {
    listByUser: async (_uid, filters) =>
      resumesList.filter((r) => {
        const showArchived = filters?.archived === true;
        if ((r.archivedAt !== null) !== showArchived) {
          return false;
        }
        if (filters?.query) {
          const q = filters.query.toLowerCase();
          return r.title.toLowerCase().includes(q) || r.fileName.toLowerCase().includes(q);
        }
        return true;
      }),
    listPageByUser: async (_uid, filters, pagination) =>
      paginateArray(
        resumesList.filter((r) => {
          const showArchived = filters.archived === true;
          if ((r.archivedAt !== null) !== showArchived) {
            return false;
          }
          if (filters.query) {
            const q = filters.query.toLowerCase();
            return r.title.toLowerCase().includes(q) || r.fileName.toLowerCase().includes(q);
          }
          return true;
        }),
        pagination
      ),
    findById: async (_uid, id) => resumesList.find((r) => r.id === id) ?? null,
    getMaxVersionByBaseFileName: async (_uid, baseFileName) => {
      let max = 0;
      for (const item of resumesList) {
        if (item.baseFileName.toLowerCase() === baseFileName.toLowerCase()) {
          max = Math.max(max, item.version);
        }
      }
      return max;
    },
    create: async (_uid, input) => {
      const created: ResumeDto & { baseFileName: string } = {
        id: `r0000000-0000-4000-8000-00000000000${resumesList.length + 1}`,
        title: input.title,
        version: input.version,
        baseFileName: input.baseFileName,
        fileName: input.fileName,
        mimeType: input.mimeType,
        fileSizeBytes: input.fileSizeBytes,
        driveFileId: input.driveFileId,
        driveUrl: input.driveUrl,
        applicationCount: 0,
        archivedAt: null,
        createdAt: new Date().toISOString()
      };
      resumesList.push(created);
      return created;
    },
    setArchived: async (_uid, id, archived) => {
      const target = resumesList.find((r) => r.id === id);
      if (!target) return null;
      target.archivedAt = archived ? (target.archivedAt ?? new Date().toISOString()) : null;
      return target;
    }
  };

  const jobs: JobApplicationRepository = {
    listByUser: async (_uid, filters) => {
      const showArchived = filters?.archived === true;
      const list: JobApplicationListItemDto[] = [];
      for (const j of jobsMap.values()) {
        if ((j.archivedAt !== null) !== showArchived) {
          continue;
        }
        if (filters?.status !== undefined && j.status !== filters.status) {
          continue;
        }
        if (filters?.cautious === true && j.cautionedAt === null) {
          continue;
        }
        if (filters?.cautious === false && j.cautionedAt !== null) {
          continue;
        }
        list.push({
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
          resumeDriveUrl: j.resume?.driveUrl ?? null,
          cautionedAt: j.cautionedAt,
          cautionReason: j.cautionReason,
          archivedAt: j.archivedAt,
          createdAt: j.createdAt,
          updatedAt: j.updatedAt
        });
      }
      return list;
    },
    listPageByUser: async (_uid, filters, pagination) =>
      paginateArray(await jobs.listByUser(_uid, filters), pagination),
    findDetailById: async (_uid, id) => jobsMap.get(id) ?? null,
    findCautiousMatches: async (_uid, params) => {
      const hrSet = new Set(params.hrIds ?? []);
      const nameLower = params.companyName?.trim().toLowerCase();
      const matches: CautiousApplicationMatchDto[] = [];
      for (const j of jobsMap.values()) {
        if (!j.cautionedAt) {
          continue;
        }
        const matchedCompany =
          (params.companyId !== undefined && j.company.id === params.companyId) ||
          (nameLower !== undefined && j.company.name.trim().toLowerCase() === nameLower);
        const matchedHrIds = j.hrContacts
          .filter((h) => hrSet.has(h.id))
          .map((h) => h.id);
        if (!matchedCompany && matchedHrIds.length === 0) {
          continue;
        }
        matches.push({
          id: j.id,
          jobTitle: j.jobTitle,
          companyId: j.company.id,
          companyName: j.company.name,
          status: j.status,
          appliedAt: j.appliedAt,
          cautionedAt: j.cautionedAt,
          cautionReason: j.cautionReason,
          archivedAt: j.archivedAt,
          matchedCompany,
          matchedHrIds,
          hrContacts: j.hrContacts.map((h) => ({
            id: h.id,
            fullName: h.fullName,
            roleTitle: h.roleTitle,
            email: h.email
          }))
        });
      }
      return matches;
    },
    createAtomic: async (_uid, input: CreateJobApplicationInput) => {
      const comp = input.newCompany
        ? await companies.create(user.id, input.newCompany)
        : companiesList.find((c) => c.id === input.companyId);
      assert.ok(comp);

      const site = input.newWebsiteUrl
        ? await websites.createForCompany(user.id, comp.id, { url: input.newWebsiteUrl })
        : comp.websites[0] ?? null;

      const hrContacts = await Promise.all(
        (input.newHrContacts ?? []).map((h) => hrs.create(user.id, { ...h, companyId: comp.id }))
      );

      const resume = input.resumeId
        ? await resumes.findById(user.id, input.resumeId)
        : null;

      const jobId = `j0000000-0000-4000-8000-00000000000${jobsMap.size + 1}`;
      const status = input.status ?? 'APPLIED';
      const detail: JobApplicationDetailDto = {
        id: jobId,
        jobTitle: input.jobTitle,
        jobUrl: input.jobUrl ?? null,
        status,
        appliedAt: input.appliedAt ?? '2026-12-07',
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
          cautiousApplicationCount: comp.cautiousApplicationCount
        },
        selectedWebsite: site,
        hrContacts,
        resume,
        statusHistory: [
          {
            id: 's0000000-0000-4000-8000-000000000001',
            fromStatus: null,
            toStatus: status,
            changedAt: new Date().toISOString()
          }
        ],
        noteEntries: input.notes
          ? [
              {
                id: 'n0000000-0000-4000-8000-000000000001',
                content: input.notes,
                createdAt: new Date().toISOString()
              }
            ]
          : [],
        cautionedAt: null,
        cautionReason: null,
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      jobsMap.set(jobId, detail);
      return detail;
    },
    updateStatus: async (_uid, id, nextStatus) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      const prev = job.status;
      job.status = nextStatus;
      job.statusHistory.unshift({
        id: `s0000000-0000-4000-8000-00000000000${job.statusHistory.length + 1}`,
        fromStatus: prev,
        toStatus: nextStatus,
        changedAt: new Date().toISOString()
      });
      return job;
    },
    addNote: async (_uid, id, content) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      const entries = job.noteEntries ?? [];
      entries.unshift({
        id: `n0000000-0000-4000-8000-00000000000${entries.length + 1}`,
        content,
        createdAt: new Date().toISOString()
      });
      job.noteEntries = entries;
      return job;
    },
    update: async (_uid, id, input: UpdateJobApplicationInput) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      if (input.jobTitle !== undefined) job.jobTitle = input.jobTitle;
      if (input.notes !== undefined) job.notes = input.notes;
      return job;
    },
    updateDraft: async () => null,
    promoteDraft: async () => null,
    setCaution: async (_uid, id, cautious, reason) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      job.cautionedAt = cautious ? (job.cautionedAt ?? new Date().toISOString()) : null;
      job.cautionReason = cautious ? reason : null;
      refreshCounts();
      return job;
    },
    setArchived: async (_uid, id, archived) => {
      const job = jobsMap.get(id);
      if (!job) return null;
      job.archivedAt = archived ? (job.archivedAt ?? new Date().toISOString()) : null;
      return job;
    },
    deleteDraftById: async (_uid, id) => {
      const existing = jobsMap.get(id);
      if (!existing?.isDraft) return false;
      return jobsMap.delete(id);
    },
    autoRejectStale: async () => ({ updatedCount: 0, affectedUserIds: [] })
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
    ensureResumesFolder: async () => 'drive-folder-001',
    createResumableUploadUrl: async (params) =>
      `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&name=${encodeURIComponent(params.fileName)}`,
    getFileMetadata: async (_tok, fileId) => ({
      id: fileId,
      name: 'Backend-CV.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 123456,
      webViewLink: `https://drive.google.com/file/d/${fileId}/view`
    })
  };

  const server = createAppServer({
    env,
    pool: null,
    databaseHealth: { checkConnectivity: async () => 'connected' },
    users,
    authSessions,
    companies,
    websites,
    hrs,
    resumes,
    jobs,
    googleOAuth,
    driveStorage
  });

  const cookie = `jobboard_sid=${encodeURIComponent(signer.sign(session.id))}`;
  return { server, cookie };
}

test('Phase 4 HTTP endpoints require authentication and support full Drive + Jobs CRUD flow', async () => {
  const { server, cookie } = createHttpPhase4Harness();
  await new Promise<void>((resolve) => server.listen(0, resolve));

  try {
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const unauthJobs = await fetch(`${baseUrl}/api/jobs`);
    assert.equal(unauthJobs.status, 401);

    const folderRes = await fetch(`${baseUrl}/api/drive/folder`, {
      method: 'POST',
      headers: { Cookie: cookie }
    });
    assert.equal(folderRes.status, 200);
    const folderJson = (await folderRes.json()) as { folderId: string };
    assert.equal(folderJson.folderId, 'drive-folder-001');

    const badOriginUpload = await fetch(`${baseUrl}/api/resumes/upload-session`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: 'https://evil.example',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fileName: 'cv.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024
      })
    });
    assert.equal(badOriginUpload.status, 403);

    const uploadSessionRes = await fetch(`${baseUrl}/api/resumes/upload-session`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: 'http://localhost:4000',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fileName: 'cv.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024
      })
    });
    assert.equal(uploadSessionRes.status, 201);
    const uploadSessionJson = (await uploadSessionRes.json()) as {
      uploadUrl: string;
      folderId: string;
      fileName: string;
      version: number;
    };
    assert.ok(uploadSessionJson.uploadUrl.includes('uploadType=resumable'));
    assert.equal(uploadSessionJson.fileName, 'cv_v1.pdf');
    assert.equal(uploadSessionJson.version, 1);

    const jobRes = await fetch(`${baseUrl}/api/jobs`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        jobTitle: 'Staff Backend Engineer',
        jobUrl: 'https://stripe.com/jobs/listing/staff-backend',
        status: 'APPLIED',
        workMode: 'Hybrid',
        newCompany: {
          name: 'Stripe',
          industry: 'Fintech',
          websiteUrl: 'https://stripe.com'
        },
        newHrContacts: [
          {
            fullName: 'Marcus Vance',
            emails: ['marcus@stripe.com', 'm.vance@stripe.com'],
            phones: ['+1 415 555 0101', '+1 415 555 0102'],
            roleTitle: 'Technical Recruiter'
          },
          {
            fullName: 'Elena Rostova',
            email: 'elena@stripe.com',
            roleTitle: 'Engineering Manager'
          }
        ],
        newResume: {
          title: 'Backend Engineer 2026',
          driveFileId: 'drive-cv-777'
        }
      })
    });

    assert.equal(jobRes.status, 201);
    const createdJob = (await jobRes.json()) as JobApplicationDetailDto;
    assert.equal(createdJob.jobTitle, 'Staff Backend Engineer');
    assert.equal(createdJob.hrContacts.length, 2);
    assert.equal(createdJob.resume?.driveFileId, 'drive-cv-777');

    const statusRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/status`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: 'INTERVIEW' })
    });
    assert.equal(statusRes.status, 200);
    const updatedJob = (await statusRes.json()) as JobApplicationDetailDto;
    assert.equal(updatedJob.status, 'INTERVIEW');
    assert.equal(updatedJob.statusHistory.length, 2);

    const holdRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/status`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: 'HOLD' })
    });
    assert.equal(holdRes.status, 200);
    const heldJob = (await holdRes.json()) as JobApplicationDetailDto;
    assert.equal(heldJob.status, 'HOLD');
    assert.equal(heldJob.statusHistory.length, 3);

    const notesPatchRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ notes: 'Hiring pause until next quarter.' })
    });
    assert.equal(notesPatchRes.status, 200);
    const notedJob = (await notesPatchRes.json()) as JobApplicationDetailDto;
    assert.equal(notedJob.notes, 'Hiring pause until next quarter.');

    const holdFilterRes = await fetch(`${baseUrl}/api/jobs?status=HOLD`, {
      headers: { Cookie: cookie }
    });
    assert.equal(holdFilterRes.status, 200);
    const holdFilteredJobs = (await holdFilterRes.json()) as JobApplicationListItemDto[];
    assert.equal(holdFilteredJobs.length, 1);
    assert.equal(holdFilteredJobs[0]?.notes, 'Hiring pause until next quarter.');

    const emptyNoteRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/notes`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ content: '   ' })
    });
    assert.equal(emptyNoteRes.status, 400);

    const addNote1Res = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/notes`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ content: 'Recruiter confirmed hiring freeze.' })
    });
    assert.equal(addNote1Res.status, 201);
    const withNote1 = (await addNote1Res.json()) as JobApplicationDetailDto;
    assert.equal(withNote1.noteEntries?.length, 1);

    const addNote2Res = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/notes`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ content: 'Follow-up scheduled for next month.' })
    });
    assert.equal(addNote2Res.status, 201);
    const withNote2 = (await addNote2Res.json()) as JobApplicationDetailDto;
    assert.equal(withNote2.noteEntries?.length, 2);
    assert.equal(withNote2.noteEntries?.[0]?.content, 'Follow-up scheduled for next month.');
    assert.equal(withNote2.noteEntries?.[1]?.content, 'Recruiter confirmed hiring freeze.');

    const missingNoteJobRes = await fetch(`${baseUrl}/api/jobs/nonexistent/notes`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ content: 'Ghost note' })
    });
    assert.equal(missingNoteJobRes.status, 404);

    const listJobsRes = await fetch(`${baseUrl}/api/jobs`, {
      headers: { Cookie: cookie }
    });
    assert.equal(listJobsRes.status, 200);
    const listedJobs = (await listJobsRes.json()) as JobApplicationListItemDto[];
    assert.equal(listedJobs.length, 1);
    assert.equal(listedJobs[0]?.hrContacts.length, 2);

    const archiveRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/archive`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ archived: true })
    });
    assert.equal(archiveRes.status, 200);
    const archivedDetail = (await archiveRes.json()) as JobApplicationDetailDto;
    assert.ok(archivedDetail.archivedAt);

    const activeAfterArchiveRes = await fetch(`${baseUrl}/api/jobs`, {
      headers: { Cookie: cookie }
    });
    assert.equal(activeAfterArchiveRes.status, 200);
    const activeAfterArchive = (await activeAfterArchiveRes.json()) as JobApplicationListItemDto[];
    assert.equal(activeAfterArchive.length, 0);

    const archivedListRes = await fetch(`${baseUrl}/api/jobs?archived=true`, {
      headers: { Cookie: cookie }
    });
    assert.equal(archivedListRes.status, 200);
    const archivedList = (await archivedListRes.json()) as JobApplicationListItemDto[];
    assert.equal(archivedList.length, 1);
    assert.equal(archivedList[0]?.id, createdJob.id);
    assert.ok(archivedList[0]?.archivedAt);

    const restoreRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/archive`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ archived: false })
    });
    assert.equal(restoreRes.status, 200);
    const restoredDetail = (await restoreRes.json()) as JobApplicationDetailDto;
    assert.equal(restoredDetail.archivedAt, null);

    const activeAfterRestoreRes = await fetch(`${baseUrl}/api/jobs`, {
      headers: { Cookie: cookie }
    });
    const activeAfterRestore = (await activeAfterRestoreRes.json()) as JobApplicationListItemDto[];
    assert.equal(activeAfterRestore.length, 1);

    const getCompanyRes = await fetch(`${baseUrl}/api/companies/${createdJob.company.id}`, {
      headers: { Cookie: cookie }
    });
    assert.equal(getCompanyRes.status, 200);
    const fetchedCompany = (await getCompanyRes.json()) as CompanyDto;
    assert.equal(fetchedCompany.name, 'Stripe');

    const updateCompanyRes = await fetch(`${baseUrl}/api/companies/${createdJob.company.id}`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ location: 'Dublin' })
    });
    assert.equal(updateCompanyRes.status, 200);
    const updatedCompany = (await updateCompanyRes.json()) as CompanyDto;
    assert.equal(updatedCompany.location, 'Dublin');

    const archiveCompanyRes = await fetch(
      `${baseUrl}/api/companies/${createdJob.company.id}/archive`,
      {
        method: 'PATCH',
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ archived: true })
      }
    );
    assert.equal(archiveCompanyRes.status, 200);
    const archivedCompany = (await archiveCompanyRes.json()) as CompanyDto;
    assert.ok(archivedCompany.archivedAt);

    const activeCompaniesAfterArchiveRes = await fetch(`${baseUrl}/api/companies`, {
      headers: { Cookie: cookie }
    });
    const activeCompaniesAfterArchive =
      (await activeCompaniesAfterArchiveRes.json()) as CompanyDto[];
    assert.equal(
      activeCompaniesAfterArchive.some((c) => c.id === createdJob.company.id),
      false
    );

    const archivedCompaniesRes = await fetch(`${baseUrl}/api/companies?archived=true`, {
      headers: { Cookie: cookie }
    });
    const archivedCompanies = (await archivedCompaniesRes.json()) as CompanyDto[];
    assert.equal(archivedCompanies.length, 1);
    assert.equal(archivedCompanies[0]?.id, createdJob.company.id);

    const restoreCompanyRes = await fetch(
      `${baseUrl}/api/companies/${createdJob.company.id}/archive`,
      {
        method: 'PATCH',
        headers: {
          Cookie: cookie,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ archived: false })
      }
    );
    assert.equal(restoreCompanyRes.status, 200);
    const restoredCompany = (await restoreCompanyRes.json()) as CompanyDto;
    assert.equal(restoredCompany.archivedAt, null);

    const firstHrId = createdJob.hrContacts[0]?.id;
    assert.ok(firstHrId);
    const getHrRes = await fetch(`${baseUrl}/api/hrs/${firstHrId}`, {
      headers: { Cookie: cookie }
    });
    assert.equal(getHrRes.status, 200);
    const fetchedHr = (await getHrRes.json()) as HrContactDto;
    assert.equal(fetchedHr.fullName, 'Marcus Vance');
    assert.equal(fetchedHr.email, 'marcus@stripe.com');
    assert.deepEqual(fetchedHr.emails, ['marcus@stripe.com', 'm.vance@stripe.com']);
    assert.equal(fetchedHr.phone, '+1 415 555 0101');
    assert.deepEqual(fetchedHr.phones, ['+1 415 555 0101', '+1 415 555 0102']);

    const updateHrRes = await fetch(`${baseUrl}/api/hrs/${firstHrId}`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        roleTitle: 'Lead Recruiter',
        emails: ['marcus.lead@stripe.com', 'm.vance@stripe.com'],
        phones: ['+1 415 555 0199', '+1 415 555 0102']
      })
    });
    assert.equal(updateHrRes.status, 200);
    const updatedHr = (await updateHrRes.json()) as HrContactDto;
    assert.equal(updatedHr.roleTitle, 'Lead Recruiter');
    assert.equal(updatedHr.email, 'marcus.lead@stripe.com');
    assert.deepEqual(updatedHr.emails, ['marcus.lead@stripe.com', 'm.vance@stripe.com']);
    assert.equal(updatedHr.phone, '+1 415 555 0199');
    assert.deepEqual(updatedHr.phones, ['+1 415 555 0199', '+1 415 555 0102']);

    const legacyPatchHrRes = await fetch(`${baseUrl}/api/hrs/${firstHrId}`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ email: 'marcus.primary@stripe.com' })
    });
    assert.equal(legacyPatchHrRes.status, 200);
    const legacyPatchedHr = (await legacyPatchHrRes.json()) as HrContactDto;
    assert.equal(legacyPatchedHr.email, 'marcus.primary@stripe.com');
    assert.deepEqual(legacyPatchedHr.emails, ['marcus.primary@stripe.com', 'm.vance@stripe.com']);

    const badMultiHrRes = await fetch(`${baseUrl}/api/hrs`, {
      method: 'POST',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fullName: 'Bad Emails HR',
        emails: ['valid@stripe.com', 'invalid-email']
      })
    });
    assert.equal(badMultiHrRes.status, 400);

    const deleteHrDisabledRes = await fetch(`${baseUrl}/api/hrs/${firstHrId}`, {
      method: 'DELETE',
      headers: { Cookie: cookie }
    });
    assert.equal(deleteHrDisabledRes.status, 404);

    const archiveHrRes = await fetch(`${baseUrl}/api/hrs/${firstHrId}/archive`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ archived: true })
    });
    assert.equal(archiveHrRes.status, 200);
    const archivedHr = (await archiveHrRes.json()) as HrContactDto;
    assert.ok(archivedHr.archivedAt);

    const activeHrsAfterArchiveRes = await fetch(`${baseUrl}/api/hrs`, {
      headers: { Cookie: cookie }
    });
    const activeHrsAfterArchive = (await activeHrsAfterArchiveRes.json()) as HrContactDto[];
    assert.equal(activeHrsAfterArchive.some((h) => h.id === firstHrId), false);

    const archivedHrsRes = await fetch(`${baseUrl}/api/hrs?archived=true`, {
      headers: { Cookie: cookie }
    });
    const archivedHrs = (await archivedHrsRes.json()) as HrContactDto[];
    assert.equal(archivedHrs.length, 1);
    assert.equal(archivedHrs[0]?.id, firstHrId);

    const restoreHrRes = await fetch(`${baseUrl}/api/hrs/${firstHrId}/archive`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ archived: false })
    });
    assert.equal(restoreHrRes.status, 200);
    const restoredHr = (await restoreHrRes.json()) as HrContactDto;
    assert.equal(restoredHr.archivedAt, null);

    const resumeId = createdJob.resume?.id;
    assert.ok(resumeId);
    const archiveResumeRes = await fetch(`${baseUrl}/api/resumes/${resumeId}/archive`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ archived: true })
    });
    assert.equal(archiveResumeRes.status, 200);
    const archivedResume = (await archiveResumeRes.json()) as ResumeDto;
    assert.ok(archivedResume.archivedAt);

    const activeResumesRes = await fetch(`${baseUrl}/api/resumes`, {
      headers: { Cookie: cookie }
    });
    const activeResumes = (await activeResumesRes.json()) as ResumeDto[];
    assert.equal(activeResumes.some((r) => r.id === resumeId), false);

    const archivedResumesRes = await fetch(`${baseUrl}/api/resumes?archived=true`, {
      headers: { Cookie: cookie }
    });
    const archivedResumes = (await archivedResumesRes.json()) as ResumeDto[];
    assert.equal(archivedResumes.length, 1);
    assert.equal(archivedResumes[0]?.id, resumeId);

    const restoreResumeRes = await fetch(`${baseUrl}/api/resumes/${resumeId}/archive`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ archived: false })
    });
    assert.equal(restoreResumeRes.status, 200);
    const restoredResume = (await restoreResumeRes.json()) as ResumeDto;
    assert.equal(restoredResume.archivedAt, null);

    const invalidCautionRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/caution`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ cautious: 'yes' })
    });
    assert.equal(invalidCautionRes.status, 400);

    const markCautionRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/caution`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ cautious: true, reason: 'Unpaid test task and hostile call.' })
    });
    assert.equal(markCautionRes.status, 200);
    const cautionedJob = (await markCautionRes.json()) as JobApplicationDetailDto;
    assert.ok(cautionedJob.cautionedAt);
    assert.equal(cautionedJob.cautionReason, 'Unpaid test task and hostile call.');
    assert.equal(cautionedJob.company.cautiousApplicationCount, 1);

    const cautiousListRes = await fetch(`${baseUrl}/api/jobs?cautious=true`, {
      headers: { Cookie: cookie }
    });
    assert.equal(cautiousListRes.status, 200);
    const cautiousList = (await cautiousListRes.json()) as JobApplicationListItemDto[];
    assert.equal(cautiousList.length, 1);
    assert.equal(cautiousList[0]?.cautionReason, 'Unpaid test task and hostile call.');

    const clearFilterRes = await fetch(`${baseUrl}/api/jobs?cautious=false`, {
      headers: { Cookie: cookie }
    });
    assert.equal(clearFilterRes.status, 200);
    assert.equal(((await clearFilterRes.json()) as JobApplicationListItemDto[]).length, 0);

    const companyAfterCaution = (await (
      await fetch(`${baseUrl}/api/companies/${createdJob.company.id}`, {
        headers: { Cookie: cookie }
      })
    ).json()) as CompanyDto;
    assert.equal(companyAfterCaution.cautiousApplicationCount, 1);

    const hrAfterCaution = (await (
      await fetch(`${baseUrl}/api/hrs/${firstHrId}`, {
        headers: { Cookie: cookie }
      })
    ).json()) as HrContactDto;
    assert.equal(hrAfterCaution.cautiousApplicationCount, 1);

    const archiveCautiousRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/archive`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ archived: true })
    });
    assert.equal(archiveCautiousRes.status, 200);

    const nameMatchesRes = await fetch(`${baseUrl}/api/jobs/cautions?companyName=%20stripe%20`, {
      headers: { Cookie: cookie }
    });
    assert.equal(nameMatchesRes.status, 200);
    const nameMatches = (await nameMatchesRes.json()) as CautiousApplicationMatchDto[];
    assert.equal(nameMatches.length, 1);
    assert.equal(nameMatches[0]?.matchedCompany, true);
    assert.ok(nameMatches[0]?.archivedAt);

    const hrMatchesRes = await fetch(`${baseUrl}/api/jobs/cautions?hrIds=${firstHrId}`, {
      headers: { Cookie: cookie }
    });
    assert.equal(hrMatchesRes.status, 200);
    const hrMatches = (await hrMatchesRes.json()) as CautiousApplicationMatchDto[];
    assert.equal(hrMatches.length, 1);
    assert.equal(hrMatches[0]?.matchedCompany, false);
    assert.deepEqual(hrMatches[0]?.matchedHrIds, [firstHrId]);

    const clearCautionRes = await fetch(`${baseUrl}/api/jobs/${createdJob.id}/caution`, {
      method: 'PATCH',
      headers: {
        Cookie: cookie,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ cautious: false })
    });
    assert.equal(clearCautionRes.status, 200);
    const clearedJob = (await clearCautionRes.json()) as JobApplicationDetailDto;
    assert.equal(clearedJob.cautionedAt, null);
    assert.equal(clearedJob.cautionReason, null);
    assert.equal(clearedJob.company.cautiousApplicationCount, 0);

    const matchesAfterClearRes = await fetch(
      `${baseUrl}/api/jobs/cautions?companyId=${createdJob.company.id}`,
      { headers: { Cookie: cookie } }
    );
    assert.equal(matchesAfterClearRes.status, 200);
    assert.deepEqual(await matchesAfterClearRes.json(), []);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
