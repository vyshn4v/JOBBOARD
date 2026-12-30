import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  deleteDraftJobApplication,
  fetchCautiousMatches,
  fetchJobApplicationDetail,
  setJobApplicationArchived,
  updateDraftJobApplication
} from '../api/jobsApi.js';
import {
  createResumeRecord,
  createResumeUploadSession,
  inferResumeMimeType,
  uploadFileDirectlyToDrive
} from '../api/resumesApi.js';
import { CautionMatchesBanner } from '../components/common/CautionMatchesBanner.js';
import { ConfirmDialog } from '../components/common/ConfirmDialog.js';
import { ContactValueListField } from '../components/common/ContactValueListField.js';
import { HrMultiSelect } from '../components/common/HrMultiSelect.js';
import { LocationPicker } from '../components/common/LocationPicker.js';
import { DraftPromoteModal } from '../components/modals/DraftPromoteModal.js';
import {
  ALLOWED_RESUME_MIME_TYPES,
  APPLICATION_STATUSES,
  MAX_RESUME_FILE_SIZE_BYTES,
  WORK_MODES,
  type ApplicationStatus,
  type CautiousApplicationMatchDto,
  type CompanyDto,
  type CreateHrContactInput,
  type HrContactDto,
  type JobApplicationDetailDto,
  type ResumeDto,
  type UpdateDraftJobApplicationInput
} from '../types/index.js';
import { attachFormValidationAccessibility } from '../utils/formAccessibility.js';
import { cleanDraftContactValues } from '../utils/hrContacts.js';
import { DraftViewCards } from './DraftViewPage.js';

export type DraftDetailTab = 'view' | 'edit';

interface DraftDetailsPageProps {
  jobId: string;
  initialTab?: DraftDetailTab;
  companies: CompanyDto[];
  hrs: HrContactDto[];
  resumes: ResumeDto[];
  onNavigate: (path: string) => void;
  onRefreshAll: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

type PendingNewHr = Omit<CreateHrContactInput, 'companyId'> & { tempId: string };

export function DraftDetailsPage({
  jobId,
  initialTab = 'view',
  companies,
  hrs,
  resumes,
  onNavigate,
  onRefreshAll,
  onNotify
}: DraftDetailsPageProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const errorSummaryRef = useRef<HTMLDivElement | null>(null);
  const resumeSectionRef = useRef<HTMLFieldSetElement | null>(null);
  const resumeSelectRef = useRef<HTMLSelectElement | null>(null);
  const viewTabRef = useRef<HTMLButtonElement | null>(null);
  const editTabRef = useRef<HTMLButtonElement | null>(null);

  const [activeTab, setActiveTab] = useState<DraftDetailTab>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'edit' || params.get('focus') === 'resume') {
      return 'edit';
    }
    return initialTab;
  });
  const [focusResumePending, setFocusResumePending] = useState(
    () => new URLSearchParams(window.location.search).get('focus') === 'resume'
  );

  const [detail, setDetail] = useState<JobApplicationDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [jobTitle, setJobTitle] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [status, setStatus] = useState<ApplicationStatus>('SAVED');
  const [appliedAt, setAppliedAt] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [salaryRange, setSalaryRange] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [externalRef, setExternalRef] = useState('');

  const [companyMode, setCompanyMode] = useState<'existing' | 'new'>('existing');
  const [existingCompanyId, setExistingCompanyId] = useState('');
  const [existingWebsiteChoice, setExistingWebsiteChoice] = useState('');
  const [existingCompanyNewWebsiteUrl, setExistingCompanyNewWebsiteUrl] = useState('');

  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyIndustry, setNewCompanyIndustry] = useState('');
  const [newCompanyLocation, setNewCompanyLocation] = useState('');
  const [newCompanyWebsiteUrl, setNewCompanyWebsiteUrl] = useState('');

  const [selectedHrIds, setSelectedHrIds] = useState<Set<string>>(new Set());
  const [pendingNewHrs, setPendingNewHrs] = useState<PendingNewHr[]>([]);
  const [showInlineHrForm, setShowInlineHrForm] = useState(false);
  const [inlineHrName, setInlineHrName] = useState('');
  const [inlineHrRole, setInlineHrRole] = useState('');
  const [inlineHrEmails, setInlineHrEmails] = useState<string[]>(['']);
  const [inlineHrPhones, setInlineHrPhones] = useState<string[]>(['']);
  const [inlineHrLinkedin, setInlineHrLinkedin] = useState('');

  const [resumeMode, setResumeMode] = useState<'existing' | 'upload' | 'url'>('existing');
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [urlResumeTitle, setUrlResumeTitle] = useState('');
  const [urlResumeLink, setUrlResumeLink] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [updatingArchive, setUpdatingArchive] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [promoteOpen, setPromoteOpen] = useState(false);

  const [cautiousMatches, setCautiousMatches] = useState<CautiousApplicationMatchDto[]>([]);
  const [cautionSettled, setCautionSettled] = useState(false);

  const syncFromDetail = useCallback((data: JobApplicationDetailDto) => {
    setJobTitle(data.jobTitle);
    setJobUrl(data.jobUrl ?? '');
    setStatus(data.status);
    setAppliedAt(data.appliedAt);
    setWorkMode(data.workMode ?? '');
    setSalaryRange(data.salaryRange ?? '');
    setLocation(data.location ?? '');
    setNotes(data.notes ?? '');
    setExternalRef(data.externalRef ?? '');

    setCompanyMode('existing');
    setExistingCompanyId(data.company.id);
    setExistingWebsiteChoice(data.selectedWebsite?.id ?? '');
    setExistingCompanyNewWebsiteUrl('');
    setNewCompanyName('');
    setNewCompanyIndustry('');
    setNewCompanyLocation('');
    setNewCompanyWebsiteUrl('');

    setSelectedHrIds(new Set(data.hrContacts.map((hr) => hr.id)));
    setPendingNewHrs([]);
    setShowInlineHrForm(false);

    setResumeMode('existing');
    setSelectedResumeId(data.resume?.id ?? '');
    setUploadTitle('');
    setUploadFile(null);
    setUploadStage(null);
    setUploadPercent(0);
    setUrlResumeTitle('');
    setUrlResumeLink('');
  }, []);

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await fetchJobApplicationDetail(jobId, signal);
        setDetail(data);
        syncFromDetail(data);
      } catch (error) {
        if (!signal?.aborted) {
          setLoadError(
            error instanceof Error ? error.message : 'Unable to load draft application.'
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [jobId, syncFromDetail]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => controller.abort();
  }, [loadDetail]);

  useEffect(() => {
    setActiveTab(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'edit' || params.get('focus') === 'resume') {
        return 'edit';
      }
      return initialTab;
    });
    setFocusResumePending(new URLSearchParams(window.location.search).get('focus') === 'resume');
  }, [jobId, initialTab]);

  useEffect(() => {
    const form = formRef.current;
    if (!form) {
      return;
    }
    return attachFormValidationAccessibility(form);
  }, [detail]);

  useEffect(() => {
    if (!detail?.isDraft || detail.archivedAt !== null || activeTab !== 'edit' || !cautionSettled || !focusResumePending) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      setFocusResumePending(false);
      resumeSectionRef.current?.scrollIntoView({ behavior: 'auto', block: 'center' });
      resumeSelectRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [detail, activeTab, cautionSettled, focusResumePending]);

  const companyOptions = useMemo(() => {
    if (!detail) {
      return companies;
    }
    if (companies.some((c) => c.id === detail.company.id)) {
      return companies;
    }
    return [
      {
        id: detail.company.id,
        name: detail.company.name,
        industry: detail.company.industry,
        location: detail.company.location,
        notes: detail.company.notes,
        websites: detail.company.websites,
        hrCount: 0,
        applicationCount: 0,
        cautiousApplicationCount: detail.company.cautiousApplicationCount,
        archivedAt: null,
        createdAt: detail.createdAt,
        updatedAt: detail.updatedAt
      },
      ...companies
    ];
  }, [companies, detail]);

  const resumeOptions = useMemo(() => {
    if (!detail?.resume) {
      return resumes;
    }
    if (resumes.some((r) => r.id === detail.resume?.id)) {
      return resumes;
    }
    return [detail.resume, ...resumes];
  }, [resumes, detail]);

  const selectedCompany = useMemo(
    () => companyOptions.find((company) => company.id === existingCompanyId) ?? null,
    [companyOptions, existingCompanyId]
  );

  const selectedResume = useMemo(
    () => resumeOptions.find((resume) => resume.id === selectedResumeId) ?? null,
    [resumeOptions, selectedResumeId]
  );

  useEffect(() => {
    if (companyMode === 'existing' && selectedCompany) {
      setExistingWebsiteChoice((prev) =>
        prev === '' ||
        prev === '__new__' ||
        selectedCompany.websites.some((w) => w.id === prev)
          ? prev
          : (selectedCompany.websites[0]?.id ?? '')
      );
    }
  }, [companyMode, selectedCompany]);

  const selectedHrIdsKey = useMemo(
    () => Array.from(selectedHrIds).sort().join(','),
    [selectedHrIds]
  );

  useEffect(() => {
    if (!detail?.isDraft) {
      return;
    }
    const trimmedCompanyName = newCompanyName.trim();
    const companyIdParam =
      companyMode === 'existing' && existingCompanyId ? existingCompanyId : undefined;
    const companyNameParam =
      companyMode === 'new' && trimmedCompanyName.length >= 2 ? trimmedCompanyName : undefined;
    const hrIdsParam = selectedHrIdsKey ? selectedHrIdsKey.split(',') : undefined;

    if (!companyIdParam && !companyNameParam && !hrIdsParam) {
      setCautiousMatches([]);
      setCautionSettled(true);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const matches = await fetchCautiousMatches(
          {
            ...(companyIdParam ? { companyId: companyIdParam } : {}),
            ...(companyNameParam ? { companyName: companyNameParam } : {}),
            ...(hrIdsParam ? { hrIds: hrIdsParam } : {})
          },
          controller.signal
        );
        setCautiousMatches(matches);
      } catch {
        if (!controller.signal.aborted) {
          setCautiousMatches([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCautionSettled(true);
        }
      }
    }, companyNameParam ? 180 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [detail?.isDraft, companyMode, existingCompanyId, newCompanyName, selectedHrIdsKey]);

  const companyCautionMatches = useMemo(
    () => cautiousMatches.filter((match) => match.matchedCompany),
    [cautiousMatches]
  );

  const hrOnlyCautionMatches = useMemo(
    () =>
      cautiousMatches.filter(
        (match) => !match.matchedCompany && match.matchedHrIds.length > 0
      ),
    [cautiousMatches]
  );

  const hasUnsavedResumeSelection = useMemo(() => {
    if (!detail) {
      return false;
    }
    if (resumeMode === 'upload') {
      return uploadFile !== null;
    }
    if (resumeMode === 'url') {
      return urlResumeLink.trim().length > 0 || urlResumeTitle.trim().length > 0;
    }
    return selectedResumeId !== (detail.resume?.id ?? '');
  }, [detail, resumeMode, selectedResumeId, uploadFile, urlResumeLink, urlResumeTitle]);

  const handleStageInlineHr = () => {
    const cleanName = inlineHrName.trim();
    if (!cleanName) {
      setFormError('Please enter a Full Name before saving the new HR contact.');
      return;
    }
    const cleanedEmails = cleanDraftContactValues(inlineHrEmails);
    for (const emailItem of cleanedEmails) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailItem)) {
        setFormError('Please enter valid email addresses for the new HR contact.');
        return;
      }
    }
    const cleanedPhones = cleanDraftContactValues(inlineHrPhones);
    const cleanLinkedin = inlineHrLinkedin.trim();
    if (cleanLinkedin) {
      try {
        const parsed = new URL(cleanLinkedin);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw new Error('protocol');
        }
      } catch {
        setFormError('Please enter a valid LinkedIn URL starting with https:// or http://.');
        return;
      }
    }
    setFormError(null);
    const staged: PendingNewHr = {
      tempId: `${Date.now()}-${Math.random()}`,
      fullName: cleanName,
      roleTitle: inlineHrRole.trim() || null,
      email: cleanedEmails[0] ?? null,
      emails: cleanedEmails,
      phone: cleanedPhones[0] ?? null,
      phones: cleanedPhones,
      linkedinUrl: cleanLinkedin || null
    };
    setPendingNewHrs((prev) => [...prev, staged]);
    setInlineHrName('');
    setInlineHrRole('');
    setInlineHrEmails(['']);
    setInlineHrPhones(['']);
    setInlineHrLinkedin('');
    setShowInlineHrForm(false);
    onNotify(`Added HR contact ${cleanName}. Save draft changes to persist.`);
  };

  const handleSaveDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detail) {
      return;
    }
    const form = event.currentTarget;
    if (!form.checkValidity()) {
      setFormError('Please complete all required fields cleanly before saving.');
      form.reportValidity();
      const firstInvalid = form.querySelector(':invalid');
      if (firstInvalid instanceof HTMLElement) {
        firstInvalid.focus();
      }
      return;
    }

    setFormError(null);

    if (companyMode === 'existing' && !existingCompanyId) {
      setFormError('Please select an existing company or switch to "Add new company".');
      return;
    }
    if (companyMode === 'new' && !newCompanyName.trim()) {
      setFormError('Please enter the new company name.');
      return;
    }

    if (resumeMode === 'upload') {
      if (!uploadTitle.trim()) {
        setFormError('Please enter a title for the resume you are uploading.');
        return;
      }
      if (!uploadFile) {
        setFormError('Please select a PDF, DOC, or DOCX resume file to upload.');
        return;
      }
      const detectedMime = inferResumeMimeType(uploadFile);
      if (!(ALLOWED_RESUME_MIME_TYPES as readonly string[]).includes(detectedMime)) {
        setFormError('Unsupported file format. Please choose a PDF, DOC, or DOCX resume.');
        return;
      }
      if (uploadFile.size <= 0 || uploadFile.size > MAX_RESUME_FILE_SIZE_BYTES) {
        setFormError('Resume file must be larger than 0 bytes and at most 10 MB.');
        return;
      }
    }

    if (resumeMode === 'url' && (!urlResumeTitle.trim() || !urlResumeLink.trim())) {
      setFormError('Please provide both Resume Title and Google Drive URL.');
      return;
    }

    setSaving(true);
    try {
      let resolvedResumeId: string | null | undefined;
      let newResumePayload: UpdateDraftJobApplicationInput['newResume'];

      if (resumeMode === 'existing') {
        resolvedResumeId = selectedResumeId || null;
      } else if (resumeMode === 'upload' && uploadFile) {
        const mimeType = inferResumeMimeType(uploadFile);
        setUploadPercent(0);
        setUploadStage('1. Requesting pre-authorized Google Drive URL...');
        const uploadSession = await createResumeUploadSession({
          fileName: uploadFile.name,
          mimeType,
          fileSizeBytes: uploadFile.size
        });

        setUploadStage(`2. Uploading ${uploadSession.fileName} directly to Google Drive...`);
        const driveUploaded = await uploadFileDirectlyToDrive(
          uploadSession.uploadUrl,
          uploadFile,
          (pct) => setUploadPercent(pct)
        );

        setUploadStage('3. Verifying uploaded resume metadata in Google Drive...');
        const savedResume = await createResumeRecord({
          title: uploadTitle.trim(),
          version: uploadSession.version,
          fileName: uploadSession.fileName,
          mimeType,
          fileSizeBytes: uploadFile.size,
          driveFileId: driveUploaded.id
        });
        resolvedResumeId = savedResume.id;
      } else if (resumeMode === 'url') {
        newResumePayload = {
          title: urlResumeTitle.trim(),
          driveUrl: urlResumeLink.trim()
        };
      }

      const payload: UpdateDraftJobApplicationInput = {
        jobTitle: jobTitle.trim(),
        jobUrl: jobUrl.trim() || null,
        status,
        appliedAt,
        workMode: workMode || null,
        salaryRange: salaryRange.trim() || null,
        location: location.trim() || null,
        notes: notes.trim() || null,
        externalRef: externalRef.trim() || null,
        hrContactIds: Array.from(selectedHrIds)
      };

      if (pendingNewHrs.length > 0) {
        payload.newHrContacts = pendingNewHrs.map(({ tempId: _ignored, ...hr }) => hr);
      }

      if (companyMode === 'existing') {
        payload.companyId = existingCompanyId;
        if (existingWebsiteChoice === '__new__' && existingCompanyNewWebsiteUrl.trim()) {
          payload.newWebsiteUrl = existingCompanyNewWebsiteUrl.trim();
        } else {
          payload.websiteId = existingWebsiteChoice || null;
        }
      } else {
        payload.newCompany = {
          name: newCompanyName.trim(),
          industry: newCompanyIndustry.trim() || null,
          location: newCompanyLocation.trim() || null,
          websiteUrl: newCompanyWebsiteUrl.trim() || null
        };
      }

      if (newResumePayload) {
        payload.newResume = newResumePayload;
      } else if (resolvedResumeId !== undefined) {
        payload.resumeId = resolvedResumeId;
      }

      const updated = await updateDraftJobApplication(detail.id, payload);
      await onRefreshAll();
      setDetail(updated);
      syncFromDetail(updated);
      setActiveTab('view');
      onNotify(`Saved draft changes for ${updated.jobTitle}.`);
    } catch (error) {
      setUploadStage(null);
      setFormError(
        error instanceof Error ? error.message : 'Unable to save draft changes.'
      );
      errorSummaryRef.current?.focus();
    } finally {
      setSaving(false);
    }
  };

  const handleSetArchived = async (archived: boolean) => {
    if (!detail) {
      return;
    }
    setUpdatingArchive(true);
    try {
      const updated = await setJobApplicationArchived(detail.id, archived);
      setDetail(updated);
      syncFromDetail(updated);
      setArchiveOpen(false);
      onNotify(archived ? 'Draft archived.' : 'Draft restored.');
      if (archived) {
        setActiveTab('view');
      }
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to update draft archive state.',
        'error'
      );
    } finally {
      setUpdatingArchive(false);
    }
  };

  const handleDelete = async () => {
    if (!detail) {
      return;
    }
    setDeleting(true);
    try {
      await deleteDraftJobApplication(detail.id);
      setDeleteOpen(false);
      await onRefreshAll();
      onNotify(`Deleted draft for ${detail.jobTitle}.`);
      onNavigate('/drafts');
    } catch (error) {
      onNotify(
        error instanceof Error ? error.message : 'Unable to delete draft.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'Home') {
      event.preventDefault();
      setActiveTab('view');
      viewTabRef.current?.focus();
    } else if (event.key === 'ArrowRight' || event.key === 'End') {
      event.preventDefault();
      setActiveTab('edit');
      editTabRef.current?.focus();
    }
  };

  if (loading) {
    return (
      <section className="stripe-container narrow-container">
        <p className="loading-state">Loading draft application...</p>
      </section>
    );
  }

  if (loadError || !detail) {
    return (
      <section className="stripe-container narrow-container">
        <div className="alert-error" role="alert">
          {loadError || 'Draft application not found.'}
        </div>
        <button type="button" className="btn btn-outline" onClick={() => onNavigate('/drafts')}>
          ‹ Back to drafts
        </button>
      </section>
    );
  }

  if (detail.isDraft !== true) {
    return (
      <section className="stripe-container narrow-container">
        <div className="draft-banner" role="status">
          <span>
            <strong>Already in Applications:</strong> This record has already been moved out of
            drafts.
          </span>
          <button
            type="button"
            className="btn btn-stripe btn-sm"
            onClick={() => onNavigate(`/jobs/${detail.id}`)}
          >
            View application ›
          </button>
        </div>
      </section>
    );
  }

  const canPromote = detail.resume !== null && detail.archivedAt === null;
  const source = detail.source === 'muse' ? 'muse' : 'web';
  const effectiveTab: DraftDetailTab = detail.archivedAt !== null ? 'view' : activeTab;

  return (
    <section className="stripe-container narrow-container">
      <div className="breadcrumb-row">
        <a
          href="/drafts"
          className="accent-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/drafts');
          }}
        >
          ‹ Back to drafts
        </a>
        <div className="action-cell-group">
          {detail.archivedAt ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={updatingArchive}
              onClick={() => handleSetArchived(false)}
            >
              {updatingArchive ? 'Restoring...' : 'Restore draft'}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setArchiveOpen(true)}
            >
              Archive draft
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setDeleteOpen(true)}
          >
            Delete draft
          </button>
        </div>
      </div>

      <div className="detail-hero">
        <div>
          <div className="caution-inline-row">
            <h1>{detail.jobTitle}</h1>
            <span className="draft-badge">Draft</span>
            <span className={`source-tag source-tag-${source}`}>
              {source === 'muse' ? 'Muse' : 'Web'}
            </span>
          </div>
          <p className="detail-sub">
            {detail.company.name} • Updated {detail.updatedAt.slice(0, 10)}
            {detail.externalRef ? ` • Ref ${detail.externalRef}` : ''}
            {detail.archivedAt ? ` • Archived ${detail.archivedAt.slice(0, 10)}` : ''}
          </p>
        </div>
      </div>

      <div className="draft-promote-bar">
        <div>
          {detail.resume ? (
            <span className="resume-ready-tag">
              Resume attached: {detail.resume.title} (v{detail.resume.version})
            </span>
          ) : (
            <span className="resume-missing-tag">Resume missing — required to move</span>
          )}
          <p className="draft-promote-hint">
            {detail.archivedAt
              ? 'Restore this archived draft before editing or moving it to Applications.'
              : detail.resume
                ? 'Review the details below before moving this draft to Applications.'
                : hasUnsavedResumeSelection
                  ? 'Save draft changes in the Edit tab to attach the selected resume, then move to Applications.'
                  : 'Attach a Drive resume in the Edit tab before moving this draft to Applications.'}
          </p>
        </div>
        <div className="action-cell-group">
          {!detail.resume && detail.archivedAt === null && effectiveTab === 'view' ? (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setActiveTab('edit');
                setFocusResumePending(true);
              }}
            >
              Attach resume
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-stripe"
            disabled={!canPromote}
            onClick={() => setPromoteOpen(true)}
          >
            Move to Applications ›
          </button>
        </div>
      </div>

      {detail.archivedAt === null ? (
        <div
          className="draft-tabs"
          role="tablist"
          aria-label="Draft view and edit mode"
          onKeyDown={handleTabKeyDown}
        >
          <button
            ref={viewTabRef}
            id="draft-tab-view"
            type="button"
            role="tab"
            className="draft-tab"
            aria-selected={effectiveTab === 'view'}
            tabIndex={effectiveTab === 'view' ? 0 : -1}
            onClick={() => setActiveTab('view')}
          >
            View
          </button>
          <button
            ref={editTabRef}
            id="draft-tab-edit"
            type="button"
            role="tab"
            className="draft-tab"
            aria-selected={effectiveTab === 'edit'}
            tabIndex={effectiveTab === 'edit' ? 0 : -1}
            onClick={() => setActiveTab('edit')}
          >
            Edit
          </button>
        </div>
      ) : null}

      <div
        role="tabpanel"
        aria-labelledby={detail.archivedAt === null ? 'draft-tab-view' : undefined}
        className="draft-tab-panel"
        hidden={effectiveTab !== 'view'}
      >
        <DraftViewCards
          detail={detail}
          cautiousMatches={cautiousMatches}
          onNavigate={onNavigate}
        />
      </div>

      <div
        role="tabpanel"
        aria-labelledby="draft-tab-edit"
        className="draft-tab-panel"
        hidden={effectiveTab !== 'edit'}
      >
      <form ref={formRef} className="stripe-form-panel" onSubmit={handleSaveDraft} noValidate>
        {formError ? (
          <div ref={errorSummaryRef} tabIndex={-1} className="alert-error" role="alert">
            {formError}
          </div>
        ) : null}

        <fieldset className="stripe-fieldset" disabled={detail.archivedAt !== null}>
          <legend>1. Job details</legend>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="draft-job-title">
                Job Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="draft-job-title"
                name="jobTitle"
                type="text"
                required
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                data-error="draft-job-title-error"
              />
              <span id="draft-job-title-error" className="error-msg">
                Please enter the job title.
              </span>
            </div>

            <div className="field">
              <label htmlFor="draft-job-url">Job Posting URL</label>
              <input
                id="draft-job-url"
                name="jobUrl"
                type="url"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://company.com/jobs/..."
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                data-error="draft-job-url-error"
              />
              <span id="draft-job-url-error" className="error-msg">
                Enter a valid URL starting with https:// or http://.
              </span>
            </div>

            <div className="field">
              <label htmlFor="draft-status">Intended Status</label>
              <select
                id="draft-status"
                name="status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
              >
                {APPLICATION_STATUSES.map((item) => (
                  <option key={item} value={item}>
                    {item.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="draft-applied-at">Applied Date</label>
              <input
                id="draft-applied-at"
                name="appliedAt"
                type="date"
                required
                value={appliedAt}
                onChange={(e) => setAppliedAt(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="draft-work-mode">Work Mode</label>
              <select
                id="draft-work-mode"
                name="workMode"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
              >
                <option value="">Unspecified</option>
                {WORK_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="draft-salary">Salary Range</label>
              <input
                id="draft-salary"
                name="salaryRange"
                type="text"
                placeholder="e.g. 30 - 40 LPA"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
              />
            </div>

            <div className="field span-two">
              <label htmlFor="draft-external-ref">External Reference</label>
              <input
                id="draft-external-ref"
                name="externalRef"
                type="text"
                maxLength={200}
                placeholder="Optional unique Muse reference"
                value={externalRef}
                onChange={(e) => setExternalRef(e.target.value)}
              />
            </div>

            <div className="span-two">
              <LocationPicker
                idPrefix="draft-location"
                legend="Role Location"
                value={location}
                onChange={setLocation}
              />
            </div>

            <div className="field span-two">
              <label htmlFor="draft-notes">Notes</label>
              <textarea
                id="draft-notes"
                name="notes"
                rows={3}
                placeholder="Role context, referral, interview prep..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="stripe-fieldset" disabled={detail.archivedAt !== null}>
          <legend>2. Company &amp; website</legend>
          <div className="mode-tabs">
            <label className="mode-tab">
              <input
                type="radio"
                name="draftCompanyMode"
                value="existing"
                checked={companyMode === 'existing'}
                onChange={() => setCompanyMode('existing')}
              />
              <span>Select existing company</span>
            </label>
            <label className="mode-tab">
              <input
                type="radio"
                name="draftCompanyMode"
                value="new"
                checked={companyMode === 'new'}
                onChange={() => setCompanyMode('new')}
              />
              <span>Add new company</span>
            </label>
          </div>

          {companyMode === 'existing' ? (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="draft-company-select">
                  Company <span aria-hidden="true">*</span>
                </label>
                <select
                  id="draft-company-select"
                  name="companyId"
                  required
                  value={existingCompanyId}
                  onChange={(e) => setExistingCompanyId(e.target.value)}
                >
                  {companyOptions.map((company) => (
                    <option key={company.id} value={company.id}>
                      {company.name}
                      {company.cautiousApplicationCount > 0
                        ? ` (Cautious — ${company.cautiousApplicationCount} flagged)`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="draft-website-select">Company Website</label>
                <select
                  id="draft-website-select"
                  name="websiteId"
                  value={existingWebsiteChoice}
                  onChange={(e) => setExistingWebsiteChoice(e.target.value)}
                >
                  <option value="">No specific website</option>
                  {selectedCompany?.websites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.label}: {site.url}
                    </option>
                  ))}
                  <option value="__new__">+ Add a new website URL for this company</option>
                </select>
              </div>

              {existingWebsiteChoice === '__new__' ? (
                <div className="field span-two">
                  <label htmlFor="draft-company-new-website">New Company Website URL</label>
                  <input
                    id="draft-company-new-website"
                    name="newWebsiteUrl"
                    type="url"
                    required
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="https://careers.company.com"
                    value={existingCompanyNewWebsiteUrl}
                    onChange={(e) => setExistingCompanyNewWebsiteUrl(e.target.value)}
                    data-error="draft-company-new-website-error"
                  />
                  <span id="draft-company-new-website-error" className="error-msg">
                    Enter a valid URL starting with https:// or http://.
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="draft-new-company-name">
                  Company Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="draft-new-company-name"
                  name="newCompanyName"
                  type="text"
                  required
                  value={newCompanyName}
                  onChange={(e) => setNewCompanyName(e.target.value)}
                  data-error="draft-new-company-name-error"
                />
                <span id="draft-new-company-name-error" className="error-msg">
                  Please enter the company name.
                </span>
              </div>

              <div className="field">
                <label htmlFor="draft-new-company-industry">Industry</label>
                <input
                  id="draft-new-company-industry"
                  type="text"
                  value={newCompanyIndustry}
                  onChange={(e) => setNewCompanyIndustry(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="draft-new-company-website">Company Website URL</label>
                <input
                  id="draft-new-company-website"
                  type="url"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="https://company.com"
                  value={newCompanyWebsiteUrl}
                  onChange={(e) => setNewCompanyWebsiteUrl(e.target.value)}
                  data-error="draft-new-company-website-error"
                />
                <span id="draft-new-company-website-error" className="error-msg">
                  Enter a valid URL starting with https:// or http://.
                </span>
              </div>

              <div className="span-two">
                <LocationPicker
                  idPrefix="draft-new-company-location"
                  legend="Location"
                  value={newCompanyLocation}
                  onChange={setNewCompanyLocation}
                />
              </div>
            </div>
          )}

          <CautionMatchesBanner
            heading={
              companyCautionMatches.length === 1
                ? 'Caution: You previously flagged an application at this company'
                : `Caution: You previously flagged ${companyCautionMatches.length} applications at this company`
            }
            description="Review why you marked this company cautious before moving this draft to Applications."
            matches={companyCautionMatches}
            openInNewTab
          />
        </fieldset>

        <fieldset className="stripe-fieldset" disabled={detail.archivedAt !== null}>
          <legend>3. HR contacts</legend>
          <div className="hr-picker-grid">
            <HrMultiSelect
              id="draft-hr-select"
              label="Saved HR Contacts"
              hrs={hrs}
              selectedIds={selectedHrIds}
              prioritizeCompanyId={companyMode === 'existing' ? existingCompanyId : ''}
              onChange={setSelectedHrIds}
            />
            <div className="field hr-create-action">
              <span className="hr-action-spacer" aria-hidden="true">
                Create new HR
              </span>
              <button
                type="button"
                className="btn btn-outline btn-block"
                aria-expanded={showInlineHrForm}
                onClick={() => setShowInlineHrForm((prev) => !prev)}
              >
                {showInlineHrForm ? 'Close HR form' : '+ Create new HR'}
              </button>
            </div>
          </div>

          {pendingNewHrs.length > 0 ? (
            <div className="tag-list" style={{ marginBlockStart: '10px' }}>
              {pendingNewHrs.map((hr) => (
                <span key={hr.tempId} className="stripe-tag">
                  New HR: {hr.fullName}
                  {hr.roleTitle ? ` (${hr.roleTitle})` : ''}
                  <button
                    type="button"
                    className="tag-remove-btn"
                    aria-label={`Remove new HR ${hr.fullName}`}
                    onClick={() =>
                      setPendingNewHrs((prev) =>
                        prev.filter((item) => item.tempId !== hr.tempId)
                      )
                    }
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {showInlineHrForm ? (
            <div className="inline-subform">
              <h3>New HR contact (attached to this company)</h3>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="draft-inline-hr-name">Full Name</label>
                  <input
                    id="draft-inline-hr-name"
                    type="text"
                    value={inlineHrName}
                    onChange={(e) => setInlineHrName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="draft-inline-hr-role">Role Title</label>
                  <input
                    id="draft-inline-hr-role"
                    type="text"
                    value={inlineHrRole}
                    onChange={(e) => setInlineHrRole(e.target.value)}
                  />
                </div>
                <ContactValueListField
                  idPrefix="draft-inline-hr-email"
                  namePrefix="draftInlineHrEmails"
                  legend="Emails"
                  itemLabel="Email"
                  addLabel="+ Add email"
                  type="email"
                  autoComplete="email"
                  placeholder="ananya@company.com"
                  values={inlineHrEmails}
                  onChange={setInlineHrEmails}
                  errorMessage="Enter a valid email address."
                />
                <ContactValueListField
                  idPrefix="draft-inline-hr-phone"
                  namePrefix="draftInlineHrPhones"
                  legend="Phones"
                  itemLabel="Phone"
                  addLabel="+ Add phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="+91 98765 43210"
                  values={inlineHrPhones}
                  onChange={setInlineHrPhones}
                />
                <div className="field span-two">
                  <label htmlFor="draft-inline-hr-linkedin">LinkedIn URL</label>
                  <input
                    id="draft-inline-hr-linkedin"
                    type="url"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={inlineHrLinkedin}
                    onChange={(e) => setInlineHrLinkedin(e.target.value)}
                  />
                </div>
              </div>
              <div className="inline-actions">
                <button
                  type="button"
                  className="btn btn-stripe btn-sm"
                  onClick={handleStageInlineHr}
                >
                  Save &amp; select HR
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowInlineHrForm(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          <CautionMatchesBanner
            heading={
              hrOnlyCautionMatches.length === 1
                ? 'Caution: A selected HR contact is linked to a flagged application'
                : `Caution: Selected HR contacts are linked to ${hrOnlyCautionMatches.length} flagged applications`
            }
            description="Review these earlier experiences before promoting this draft."
            matches={hrOnlyCautionMatches}
            openInNewTab
          />
        </fieldset>

        <fieldset
          id="draft-resume-section"
          ref={resumeSectionRef}
          className="stripe-fieldset"
          disabled={detail.archivedAt !== null}
        >
          <legend>4. Resume (Google Drive — required to move to Applications)</legend>
          <div className="mode-tabs">
            <label className="mode-tab">
              <input
                type="radio"
                name="draftResumeMode"
                value="existing"
                checked={resumeMode === 'existing'}
                onChange={() => setResumeMode('existing')}
              />
              <span>Select existing resume</span>
            </label>
            <label className="mode-tab">
              <input
                type="radio"
                name="draftResumeMode"
                value="upload"
                checked={resumeMode === 'upload'}
                onChange={() => setResumeMode('upload')}
              />
              <span>Upload new to Drive</span>
            </label>
            <label className="mode-tab">
              <input
                type="radio"
                name="draftResumeMode"
                value="url"
                checked={resumeMode === 'url'}
                onChange={() => setResumeMode('url')}
              />
              <span>Paste Drive URL</span>
            </label>
          </div>

          {resumeMode === 'existing' ? (
            <div className="form-grid">
              <div className="field span-two">
                <label htmlFor="draft-resume-select">Saved Drive Resumes</label>
                <select
                  id="draft-resume-select"
                  ref={resumeSelectRef}
                  name="resumeId"
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                >
                  <option value="">None attached</option>
                  {resumeOptions.map((resume) => (
                    <option key={resume.id} value={resume.id}>
                      {resume.title} (v{resume.version} • {resume.fileName})
                    </option>
                  ))}
                </select>
                {selectedResume ? (
                  <span className="field-hint">
                    Selected: {selectedResume.title} (v{selectedResume.version} •{' '}
                    {selectedResume.fileName})
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {resumeMode === 'upload' ? (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="draft-upload-resume-title">
                  Resume Title <span aria-hidden="true">*</span>
                </label>
                <input
                  id="draft-upload-resume-title"
                  name="uploadResumeTitle"
                  type="text"
                  required
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="draft-upload-resume-file">
                  Select PDF / DOC / DOCX (Direct PUT to Drive)
                </label>
                <input
                  id="draft-upload-resume-file"
                  name="uploadResumeFile"
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setUploadFile(file);
                    if (file && !uploadTitle.trim()) {
                      setUploadTitle(file.name.replace(/\.[^.]+$/, ''));
                    }
                  }}
                />
              </div>
              {uploadStage ? (
                <div className="span-two upload-status-box">
                  <div className="upload-meta">
                    <span>{uploadStage}</span>
                    <span>{uploadPercent}%</span>
                  </div>
                  <progress value={uploadPercent} max={100} />
                </div>
              ) : null}
            </div>
          ) : null}

          {resumeMode === 'url' ? (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="draft-url-resume-title">
                  Resume Title <span aria-hidden="true">*</span>
                </label>
                <input
                  id="draft-url-resume-title"
                  name="urlResumeTitle"
                  type="text"
                  required
                  value={urlResumeTitle}
                  onChange={(e) => setUrlResumeTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="draft-url-resume-link">
                  Google Drive URL <span aria-hidden="true">*</span>
                </label>
                <input
                  id="draft-url-resume-link"
                  name="urlResumeLink"
                  type="url"
                  required
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="https://drive.google.com/file/d/.../view"
                  value={urlResumeLink}
                  onChange={(e) => setUrlResumeLink(e.target.value)}
                />
              </div>
            </div>
          ) : null}
        </fieldset>

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              syncFromDetail(detail);
              setFormError(null);
              setActiveTab('view');
            }}
          >
            Cancel
          </button>
          <div className="action-cell-group">
            {detail.archivedAt === null ? (
              <button type="submit" className="btn btn-outline" disabled={saving}>
                {saving ? 'Saving draft...' : 'Save draft changes'}
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-stripe"
              disabled={!canPromote || saving}
              onClick={() => setPromoteOpen(true)}
            >
              Move to Applications ›
            </button>
          </div>
        </div>
      </form>
      </div>

      <DraftPromoteModal
        open={promoteOpen}
        detail={detail}
        onClose={() => setPromoteOpen(false)}
        onPromoted={async (promoted) => {
          await onRefreshAll();
          setPromoteOpen(false);
          onNotify(`Moved ${promoted.jobTitle} to Applications.`);
          onNavigate(`/jobs/${promoted.id}`);
        }}
      />

      <ConfirmDialog
        open={archiveOpen}
        title="Archive draft application?"
        description={
          <>
            This removes <strong>{detail.jobTitle}</strong> from active drafts. You can restore
            it anytime from the Archived drafts filter.
          </>
        }
        confirmLabel="Archive draft"
        busyLabel="Archiving..."
        busy={updatingArchive}
        onCancel={() => setArchiveOpen(false)}
        onConfirm={() => void handleSetArchived(true)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Delete draft permanently?"
        description={
          <>
            This permanently deletes <strong>{detail.jobTitle}</strong> from drafts. Company
            records, HR contacts, and Drive resumes will be kept.
          </>
        }
        confirmLabel="Delete draft"
        confirmVariant="danger"
        busyLabel="Deleting..."
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </section>
  );
}
