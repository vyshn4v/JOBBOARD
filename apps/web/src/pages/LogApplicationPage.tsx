import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createJobApplication, fetchCautiousMatches } from '../api/jobsApi.js';
import {
  createResumeRecord,
  createResumeUploadSession,
  inferResumeMimeType,
  uploadFileDirectlyToDrive
} from '../api/resumesApi.js';
import { CautionMatchesBanner } from '../components/common/CautionMatchesBanner.js';
import { ContactValueListField } from '../components/common/ContactValueListField.js';
import { HrMultiSelect } from '../components/common/HrMultiSelect.js';
import { LocationPicker } from '../components/common/LocationPicker.js';
import {
  ALLOWED_RESUME_MIME_TYPES,
  APPLICATION_STATUSES,
  MAX_RESUME_FILE_SIZE_BYTES,
  WORK_MODES,
  type ApplicationStatus,
  type CautiousApplicationMatchDto,
  type CompanyDto,
  type CreateHrContactInput,
  type CreateJobApplicationInput,
  type HrContactDto,
  type ResumeDto
} from '../types/index.js';
import { attachFormValidationAccessibility } from '../utils/formAccessibility.js';
import { cleanDraftContactValues } from '../utils/hrContacts.js';

interface LogApplicationPageProps {
  companies: CompanyDto[];
  hrs: HrContactDto[];
  resumes: ResumeDto[];
  onNavigate: (path: string) => void;
  onRefreshAll: () => Promise<void>;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
}

type PendingNewHr = Omit<CreateHrContactInput, 'companyId'> & { tempId: string };

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function LogApplicationPage({
  companies,
  hrs,
  resumes,
  onNavigate,
  onRefreshAll,
  onNotify
}: LogApplicationPageProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const errorSummaryRef = useRef<HTMLDivElement | null>(null);

  const [jobTitle, setJobTitle] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [status, setStatus] = useState<ApplicationStatus>('APPLIED');
  const [appliedAt, setAppliedAt] = useState(getTodayIsoDate);
  const [workMode, setWorkMode] = useState<string>('Remote');
  const [salaryRange, setSalaryRange] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  const [companyMode, setCompanyMode] = useState<'existing' | 'new'>(
    companies.length > 0 ? 'existing' : 'new'
  );
  const [existingCompanyId, setExistingCompanyId] = useState<string>(companies[0]?.id ?? '');
  const [existingWebsiteChoice, setExistingWebsiteChoice] = useState<string>('');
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
  const [selectedResumeId, setSelectedResumeId] = useState<string>(resumes[0]?.id ?? '');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadStage, setUploadStage] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [urlResumeTitle, setUrlResumeTitle] = useState('');
  const [urlResumeLink, setUrlResumeLink] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cautiousMatches, setCautiousMatches] = useState<CautiousApplicationMatchDto[]>([]);
  const [cautionLookupError, setCautionLookupError] = useState<string | null>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form) {
      return;
    }
    return attachFormValidationAccessibility(form);
  }, []);

  useEffect(() => {
    if (companies.length > 0 && !existingCompanyId) {
      setExistingCompanyId(companies[0]?.id ?? '');
    }
  }, [companies, existingCompanyId]);

  useEffect(() => {
    if (resumes.length > 0 && !selectedResumeId) {
      setSelectedResumeId(resumes[0]?.id ?? '');
    }
  }, [resumes, selectedResumeId]);

  const selectedResume = useMemo(
    () => resumes.find((resume) => resume.id === selectedResumeId) ?? null,
    [resumes, selectedResumeId]
  );

  const selectedCompany = useMemo(
    () => companies.find((company) => company.id === existingCompanyId) ?? null,
    [companies, existingCompanyId]
  );

  useEffect(() => {
    if (companyMode === 'existing' && selectedCompany) {
      const firstSite = selectedCompany.websites[0]?.id ?? '';
      setExistingWebsiteChoice((prev) =>
        prev === '__new__' || selectedCompany.websites.some((w) => w.id === prev)
          ? prev
          : firstSite
      );
    }
  }, [companyMode, selectedCompany]);

  const selectedHrIdsKey = useMemo(
    () => Array.from(selectedHrIds).sort().join(','),
    [selectedHrIds]
  );

  useEffect(() => {
    const trimmedCompanyName = newCompanyName.trim();
    const companyIdParam = companyMode === 'existing' && existingCompanyId ? existingCompanyId : undefined;
    const companyNameParam =
      companyMode === 'new' && trimmedCompanyName.length >= 2 ? trimmedCompanyName : undefined;
    const hrIdsParam = selectedHrIdsKey ? selectedHrIdsKey.split(',') : undefined;

    if (!companyIdParam && !companyNameParam && !hrIdsParam) {
      setCautiousMatches([]);
      setCautionLookupError(null);
      return;
    }

    const controller = new AbortController();
    const delayMs = companyNameParam ? 180 : 0;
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
        setCautionLookupError(null);
      } catch (error) {
        if (!controller.signal.aborted) {
          setCautiousMatches([]);
          setCautionLookupError(
            error instanceof Error
              ? `Could not check caution history: ${error.message}`
              : 'Could not check caution history for this company or HR.'
          );
        }
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [companyMode, existingCompanyId, newCompanyName, selectedHrIdsKey]);

  const companyCautionMatches = useMemo(
    () => cautiousMatches.filter((match) => match.matchedCompany),
    [cautiousMatches]
  );

  const hrOnlyCautionMatches = useMemo(
    () => cautiousMatches.filter((match) => !match.matchedCompany && match.matchedHrIds.length > 0),
    [cautiousMatches]
  );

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
    onNotify(`Added HR contact ${cleanName} to this application draft.`);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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

    setSubmitting(true);
    try {
      let resolvedResumeId: string | null = null;
      let newResumePayload: CreateJobApplicationInput['newResume'];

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

      const payload: CreateJobApplicationInput = {
        jobTitle: jobTitle.trim(),
        jobUrl: jobUrl.trim() || null,
        status,
        appliedAt,
        workMode: workMode || null,
        salaryRange: salaryRange.trim() || null,
        location: location.trim() || null,
        notes: notes.trim() || null,
        hrContactIds: Array.from(selectedHrIds)
      };

      if (pendingNewHrs.length > 0) {
        payload.newHrContacts = pendingNewHrs.map(({ tempId: _ignored, ...hr }) => hr);
      }

      if (companyMode === 'existing') {
        payload.companyId = existingCompanyId;
        if (existingWebsiteChoice === '__new__' && existingCompanyNewWebsiteUrl.trim()) {
          payload.newWebsiteUrl = existingCompanyNewWebsiteUrl.trim();
        } else if (existingWebsiteChoice && existingWebsiteChoice !== '__new__') {
          payload.websiteId = existingWebsiteChoice;
        }
      } else {
        payload.newCompany = {
          name: newCompanyName.trim(),
          industry: newCompanyIndustry.trim() || null,
          location: newCompanyLocation.trim() || null,
          websiteUrl: newCompanyWebsiteUrl.trim() || null
        };
      }

      if (resolvedResumeId) {
        payload.resumeId = resolvedResumeId;
      } else if (newResumePayload) {
        payload.newResume = newResumePayload;
      }

      const created = await createJobApplication(payload);
      await onRefreshAll();
      onNotify(`Saved ${created.jobTitle} at ${created.company.name}.`);
      onNavigate(`/jobs/${created.id}`);
    } catch (error) {
      setUploadStage(null);
      setFormError(
        error instanceof Error ? error.message : 'Unable to save job application.'
      );
      errorSummaryRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="stripe-container narrow-container">
      <div className="breadcrumb-row">
        <a
          href="/"
          className="accent-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
        >
          ‹ Back to applications
        </a>
      </div>

      <div className="hero-strip compact-strip">
        <h1>
          Log job application.{' '}
          <span className="headline-muted">
            Store company, websites, HRs, and Drive resume link.
          </span>
        </h1>
      </div>

      <form
        ref={formRef}
        className="stripe-form-panel"
        onSubmit={handleSubmit}
        noValidate
      >
        {formError ? (
          <div
            ref={errorSummaryRef}
            tabIndex={-1}
            className="alert-error"
            role="alert"
          >
            <div>{formError}</div>
            {formError.toLowerCase().includes('re-authorize google drive') ? (
              <div style={{ marginBlockStart: '8px' }}>
                <a className="btn btn-outline btn-sm" href="/api/auth/google?consent=1">
                  Re-authorize Google Drive ›
                </a>
              </div>
            ) : null}
          </div>
        ) : null}

        <fieldset className="stripe-fieldset">
          <legend>1. Job details</legend>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="job-title">
                Job Title <span aria-hidden="true">*</span>
              </label>
              <input
                id="job-title"
                name="jobTitle"
                type="text"
                required
                placeholder="e.g. Backend Software Engineer"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                data-error="job-title-error"
              />
              <span id="job-title-error" className="error-msg">
                Please enter the job title.
              </span>
            </div>

            <div className="field">
              <label htmlFor="job-url">Job Posting URL</label>
              <input
                id="job-url"
                name="jobUrl"
                type="url"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://stripe.com/jobs/listing/..."
                value={jobUrl}
                onChange={(e) => setJobUrl(e.target.value)}
                data-error="job-url-error"
              />
              <span id="job-url-error" className="error-msg">
                Enter a valid URL starting with https:// or http://.
              </span>
            </div>

            <div className="field">
              <label htmlFor="job-status">Initial Status</label>
              <select
                id="job-status"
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
              <label htmlFor="job-applied-at">Applied Date</label>
              <input
                id="job-applied-at"
                name="appliedAt"
                type="date"
                required
                value={appliedAt}
                onChange={(e) => setAppliedAt(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="job-work-mode">Work Mode</label>
              <select
                id="job-work-mode"
                name="workMode"
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
              >
                {WORK_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="job-salary">Salary Range</label>
              <input
                id="job-salary"
                name="salaryRange"
                type="text"
                placeholder="e.g. 30 - 40 LPA"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
              />
            </div>

            <div className="span-two">
              <LocationPicker
                idPrefix="job-location"
                legend="Role Location"
                value={location}
                onChange={setLocation}
              />
            </div>

            <div className="field span-two">
              <label htmlFor="job-notes">Notes</label>
              <textarea
                id="job-notes"
                name="notes"
                rows={2}
                placeholder="Role context, referral, interview prep..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="stripe-fieldset">
          <legend>2. Company &amp; website</legend>
          <div className="mode-tabs">
            <label className="mode-tab">
              <input
                type="radio"
                name="companyMode"
                value="existing"
                checked={companyMode === 'existing'}
                disabled={companies.length === 0}
                onChange={() => setCompanyMode('existing')}
              />
              <span>Select existing company</span>
            </label>
            <label className="mode-tab">
              <input
                type="radio"
                name="companyMode"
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
                <label htmlFor="existing-company-select">
                  Company <span aria-hidden="true">*</span>
                </label>
                <select
                  id="existing-company-select"
                  name="companyId"
                  required
                  value={existingCompanyId}
                  onChange={(e) => setExistingCompanyId(e.target.value)}
                >
                  {companies.map((company) => (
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
                <label htmlFor="existing-website-select">Company Website</label>
                <select
                  id="existing-website-select"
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
                  <label htmlFor="existing-company-new-website">
                    New Company Website URL
                  </label>
                  <input
                    id="existing-company-new-website"
                    name="newWebsiteUrl"
                    type="url"
                    required
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="https://careers.company.com"
                    value={existingCompanyNewWebsiteUrl}
                    onChange={(e) => setExistingCompanyNewWebsiteUrl(e.target.value)}
                    data-error="existing-company-new-website-error"
                  />
                  <span id="existing-company-new-website-error" className="error-msg">
                    Enter a valid URL starting with https:// or http://.
                  </span>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="new-company-name">
                  Company Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="new-company-name"
                  name="newCompanyName"
                  type="text"
                  required
                  placeholder="e.g. Stripe"
                  value={newCompanyName}
                  onChange={(e) => setNewCompanyName(e.target.value)}
                  data-error="new-company-name-error"
                />
                <span id="new-company-name-error" className="error-msg">
                  Please enter the company name.
                </span>
              </div>

              <div className="field">
                <label htmlFor="new-company-industry">Industry</label>
                <input
                  id="new-company-industry"
                  name="newCompanyIndustry"
                  type="text"
                  placeholder="e.g. Financial Infrastructure"
                  value={newCompanyIndustry}
                  onChange={(e) => setNewCompanyIndustry(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="new-company-website">Company Website URL</label>
                <input
                  id="new-company-website"
                  name="newCompanyWebsite"
                  type="url"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="https://stripe.com"
                  value={newCompanyWebsiteUrl}
                  onChange={(e) => setNewCompanyWebsiteUrl(e.target.value)}
                  data-error="new-company-website-error"
                />
                <span id="new-company-website-error" className="error-msg">
                  Enter a valid URL starting with https:// or http://.
                </span>
              </div>

              <div className="span-two">
                <LocationPicker
                  idPrefix="new-company-location"
                  legend="Location"
                  value={newCompanyLocation}
                  onChange={setNewCompanyLocation}
                />
              </div>
            </div>
          )}

          {cautionLookupError ? (
            <div className="alert-error" role="alert">
              {cautionLookupError}
            </div>
          ) : null}

          <CautionMatchesBanner
            heading={
              companyCautionMatches.length === 1
                ? 'Caution: You previously flagged an application at this company'
                : `Caution: You previously flagged ${companyCautionMatches.length} applications at this company`
            }
            description="Review why you marked this company cautious before applying again. Links open in a new tab so your draft stays intact."
            matches={companyCautionMatches}
            openInNewTab
          />
        </fieldset>

        <fieldset className="stripe-fieldset">
          <legend>3. HR contacts (select available &amp; add new)</legend>
          <div className="hr-picker-grid">
            <HrMultiSelect
              id="job-hr-select"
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
                  <label htmlFor="inline-hr-name">Full Name</label>
                  <input
                    id="inline-hr-name"
                    type="text"
                    placeholder="e.g. Ananya Nair"
                    value={inlineHrName}
                    onChange={(e) => setInlineHrName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="inline-hr-role">Role Title</label>
                  <input
                    id="inline-hr-role"
                    type="text"
                    placeholder="e.g. Technical Recruiter"
                    value={inlineHrRole}
                    onChange={(e) => setInlineHrRole(e.target.value)}
                  />
                </div>
                <ContactValueListField
                  idPrefix="inline-hr-email"
                  namePrefix="inlineHrEmails"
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
                  idPrefix="inline-hr-phone"
                  namePrefix="inlineHrPhones"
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
                  <label htmlFor="inline-hr-linkedin">LinkedIn URL</label>
                  <input
                    id="inline-hr-linkedin"
                    type="url"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="https://linkedin.com/in/ananya"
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

          {cautionLookupError ? (
            <div className="alert-error" role="alert">
              {cautionLookupError}
            </div>
          ) : null}

          <CautionMatchesBanner
            heading={
              hrOnlyCautionMatches.length === 1
                ? 'Caution: A selected HR contact is linked to a flagged application'
                : `Caution: Selected HR contacts are linked to ${hrOnlyCautionMatches.length} flagged applications`
            }
            description="Review these earlier experiences before proceeding. Links open in a new tab so your draft stays intact."
            matches={hrOnlyCautionMatches}
            openInNewTab
          />
        </fieldset>

        <fieldset className="stripe-fieldset">
          <legend>4. Resume (Google Drive)</legend>
          <div className="mode-tabs">
            <label className="mode-tab">
              <input
                type="radio"
                name="resumeMode"
                value="existing"
                checked={resumeMode === 'existing'}
                onChange={() => setResumeMode('existing')}
              />
              <span>Select existing resume</span>
            </label>
            <label className="mode-tab">
              <input
                type="radio"
                name="resumeMode"
                value="upload"
                checked={resumeMode === 'upload'}
                onChange={() => setResumeMode('upload')}
              />
              <span>Upload new to Drive</span>
            </label>
            <label className="mode-tab">
              <input
                type="radio"
                name="resumeMode"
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
                <label htmlFor="existing-resume-select">Saved Drive Resumes</label>
                <select
                  id="existing-resume-select"
                  name="resumeId"
                  title={
                    selectedResume
                      ? `${selectedResume.title} (v${selectedResume.version} • ${selectedResume.fileName})`
                      : 'None attached'
                  }
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                >
                  <option value="">None attached</option>
                  {resumes.map((resume) => (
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
                <label htmlFor="upload-resume-title">
                  Resume Title <span aria-hidden="true">*</span>
                </label>
                <input
                  id="upload-resume-title"
                  name="uploadResumeTitle"
                  type="text"
                  required
                  placeholder="e.g. Backend Node.js Resume 2026"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="upload-resume-file">
                  Select PDF / DOC / DOCX (Direct PUT to Drive)
                </label>
                <input
                  id="upload-resume-file"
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
                <span className="field-hint">
                  Max 10 MB. Uploaded directly from browser to your Google Drive folder.
                </span>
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
                <label htmlFor="url-resume-title">
                  Resume Title <span aria-hidden="true">*</span>
                </label>
                <input
                  id="url-resume-title"
                  name="urlResumeTitle"
                  type="text"
                  required
                  placeholder="e.g. Tailored Fullstack Resume"
                  value={urlResumeTitle}
                  onChange={(e) => setUrlResumeTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="url-resume-link">
                  Google Drive URL <span aria-hidden="true">*</span>
                </label>
                <input
                  id="url-resume-link"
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

        {cautiousMatches.length > 0 ? (
          <div className="caution-reminder-bar" role="status" aria-live="polite">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            <span>
              Heads up: {cautiousMatches.length} previous cautious{' '}
              {cautiousMatches.length === 1 ? 'application matches' : 'applications match'} this
              company or selected HR contact. You can still save if you choose to proceed.
            </span>
          </div>
        ) : null}

        <div className="form-footer">
          <a
            href="/"
            className="btn btn-outline"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
          >
            Cancel
          </a>
          <button type="submit" className="btn btn-stripe" disabled={submitting}>
            {submitting ? 'Saving application...' : 'Save application ›'}
          </button>
        </div>
      </form>
    </section>
  );
}
