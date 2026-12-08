const state = {
  authenticated: true,
  activeView: 'applications',
  selectedJobId: 'job-1',
  selectedHrIdsForNewJob: new Set(['hr-1']),
  uploadedResumeDraft: null,
  companies: [
    {
      id: 'comp-1',
      name: 'Stripe',
      industry: 'Financial infrastructure',
      location: 'Bengaluru / Remote',
      websites: [
        { id: 'web-1', url: 'https://stripe.com', label: 'main', isPrimary: true },
        { id: 'web-2', url: 'https://stripe.com/jobs', label: 'careers', isPrimary: false }
      ]
    },
    {
      id: 'comp-2',
      name: 'Postman',
      industry: 'API development platform',
      location: 'Bengaluru / Remote',
      websites: [
        { id: 'web-3', url: 'https://postman.com', label: 'main', isPrimary: true },
        { id: 'web-4', url: 'https://postman.com/careers', label: 'careers', isPrimary: false }
      ]
    },
    {
      id: 'comp-3',
      name: 'Linear',
      industry: 'Product & software workflows',
      location: 'San Francisco / Remote',
      websites: [
        { id: 'web-5', url: 'https://linear.app', label: 'main', isPrimary: true }
      ]
    },
    {
      id: 'comp-4',
      name: 'Razorpay',
      industry: 'Payments & banking',
      location: 'Bengaluru',
      websites: [
        { id: 'web-6', url: 'https://razorpay.com', label: 'main', isPrimary: true },
        { id: 'web-7', url: 'https://razorpay.com/jobs', label: 'careers', isPrimary: false }
      ]
    }
  ],
  hrs: [
    {
      id: 'hr-1',
      companyId: 'comp-1',
      fullName: 'Priya Menon',
      roleTitle: 'Senior Technical Recruiter',
      email: 'priya.menon@stripe.com',
      phone: '+91 98450 11223',
      linkedinUrl: 'https://linkedin.com/in/priya-menon'
    },
    {
      id: 'hr-2',
      companyId: 'comp-1',
      fullName: 'Rohan Kapoor',
      roleTitle: 'Engineering Hiring Manager',
      email: 'rohan.k@stripe.com',
      phone: '+91 98450 99881',
      linkedinUrl: 'https://linkedin.com/in/rohan-kapoor'
    },
    {
      id: 'hr-3',
      companyId: 'comp-2',
      fullName: 'Ananya Verma',
      roleTitle: 'Staff Talent Partner',
      email: 'ananya@postman.com',
      phone: '+91 99100 54321',
      linkedinUrl: 'https://linkedin.com/in/ananya-verma'
    },
    {
      id: 'hr-4',
      companyId: 'comp-3',
      fullName: 'Elena Vance',
      roleTitle: 'Talent Partner',
      email: 'elena@linear.app',
      phone: '',
      linkedinUrl: 'https://linkedin.com/in/elena-vance'
    },
    {
      id: 'hr-5',
      companyId: 'comp-4',
      fullName: 'Karthik Rao',
      roleTitle: 'Lead Recruiter',
      email: 'karthik.rao@razorpay.com',
      phone: '+91 99001 44556',
      linkedinUrl: 'https://linkedin.com/in/karthik-rao'
    }
  ],
  resumes: [
    {
      id: 'res-1',
      title: 'Backend Node.js & Postgres 2026',
      fileName: 'Vyshnav_Backend_2026.pdf',
      fileSizeLabel: '248 KB',
      driveUrl: 'https://drive.google.com/file/d/1A9BackendResumeDemo/view'
    },
    {
      id: 'res-2',
      title: 'Fullstack TypeScript + React 2026',
      fileName: 'Vyshnav_Fullstack_2026.pdf',
      fileSizeLabel: '275 KB',
      driveUrl: 'https://drive.google.com/file/d/1B8FullstackResumeDemo/view'
    }
  ],
  jobs: [
    {
      id: 'job-1',
      jobTitle: 'Backend Software Engineer',
      jobUrl: 'https://stripe.com/jobs/listing/backend-engineer',
      companyId: 'comp-1',
      websiteId: 'web-2',
      hrIds: ['hr-1', 'hr-2'],
      resumeId: 'res-1',
      status: 'INTERVIEW',
      appliedAt: '2026-12-06',
      workMode: 'Hybrid',
      salaryRange: '34 - 42 LPA',
      notes: 'System design round scheduled after initial technical screen.',
      history: [
        { from: null, to: 'APPLIED', at: '2026-12-02 10:15' },
        { from: 'APPLIED', to: 'SCREENING', at: '2026-12-04 16:40' },
        { from: 'SCREENING', to: 'INTERVIEW', at: '2026-12-06 11:20' }
      ]
    },
    {
      id: 'job-2',
      jobTitle: 'API Platform Engineer',
      jobUrl: 'https://postman.com/careers',
      companyId: 'comp-2',
      websiteId: 'web-4',
      hrIds: ['hr-3'],
      resumeId: 'res-1',
      status: 'SCREENING',
      appliedAt: '2026-12-05',
      workMode: 'Hybrid',
      salaryRange: '30 - 38 LPA',
      notes: 'Recruiter screening call completed.',
      history: [
        { from: null, to: 'APPLIED', at: '2026-12-03 11:00' },
        { from: 'APPLIED', to: 'SCREENING', at: '2026-12-05 15:20' }
      ]
    },
    {
      id: 'job-3',
      jobTitle: 'Product Engineer (TypeScript)',
      jobUrl: 'https://linear.app/careers',
      companyId: 'comp-3',
      websiteId: 'web-5',
      hrIds: ['hr-4'],
      resumeId: 'res-2',
      status: 'APPLIED',
      appliedAt: '2026-12-04',
      workMode: 'Remote',
      salaryRange: '$130k - $155k',
      notes: 'Submitted Clean Architecture Node + React case study.',
      history: [
        { from: null, to: 'APPLIED', at: '2026-12-04 14:10' }
      ]
    },
    {
      id: 'job-4',
      jobTitle: 'Staff Payments Engineer',
      jobUrl: 'https://razorpay.com/jobs/api-platform',
      companyId: 'comp-4',
      websiteId: 'web-7',
      hrIds: ['hr-5'],
      resumeId: 'res-1',
      status: 'OFFER',
      appliedAt: '2026-11-28',
      workMode: 'Hybrid',
      salaryRange: '45 LPA',
      notes: 'Offer letter received; reviewing compensation breakdown.',
      history: [
        { from: null, to: 'APPLIED', at: '2026-11-18 09:30' },
        { from: 'APPLIED', to: 'INTERVIEW', at: '2026-11-24 15:00' },
        { from: 'INTERVIEW', to: 'OFFER', at: '2026-11-28 18:05' }
      ]
    }
  ]
};

const toastEl = document.getElementById('live-status');
let toastTimer = null;

function notify(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 3000);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function findCompany(companyId) {
  return state.companies.find((company) => company.id === companyId);
}

function findWebsite(companyId, websiteId) {
  const company = findCompany(companyId);
  if (!company) return null;
  return company.websites.find((site) => site.id === websiteId) ?? company.websites[0] ?? null;
}

function findResume(resumeId) {
  return state.resumes.find((resume) => resume.id === resumeId) ?? null;
}

function findHrsByIds(hrIds) {
  return hrIds.map((id) => state.hrs.find((hr) => hr.id === id)).filter(Boolean);
}

function getSelectedCompanyIdForLog() {
  const mode = document.querySelector('input[name="companyMode"]:checked').value;
  if (mode !== 'existing') return null;
  return document.getElementById('existing-company-select').value || null;
}

function renderHeaderNav() {
  const header = document.getElementById('site-header');
  header.hidden = !state.authenticated;
  document.querySelectorAll('[data-nav]').forEach((link) => {
    if (link.dataset.nav === state.activeView) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function renderApplicationsTable() {
  const companyFilterEl = document.getElementById('jobs-company-filter');
  const prevCompFilter = companyFilterEl.value || 'ALL';
  companyFilterEl.innerHTML = '<option value="ALL">Company: All</option>' +
    state.companies.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
  companyFilterEl.value = state.companies.some((c) => c.id === prevCompFilter) ? prevCompFilter : 'ALL';

  const q = document.getElementById('jobs-search').value.trim().toLowerCase();
  const statusFilter = document.getElementById('jobs-status-filter').value;
  const companyFilter = companyFilterEl.value;
  const sortMode = document.getElementById('jobs-sort-select').value;
  const tbody = document.getElementById('jobs-tbody');

  const rows = state.jobs
    .filter((job) => {
      if (statusFilter !== 'ALL' && job.status !== statusFilter) return false;
      if (companyFilter !== 'ALL' && job.companyId !== companyFilter) return false;
      if (!q) return true;
      const company = findCompany(job.companyId);
      const hrs = findHrsByIds(job.hrIds);
      return [job.jobTitle, company ? company.name : '', ...hrs.map((h) => h.fullName)]
        .join(' ')
        .toLowerCase()
        .includes(q);
    })
    .sort((a, b) => {
      if (sortMode === 'company') {
        return (findCompany(a.companyId)?.name ?? '').localeCompare(findCompany(b.companyId)?.name ?? '');
      }
      if (sortMode === 'status') {
        return a.status.localeCompare(b.status);
      }
      return b.appliedAt.localeCompare(a.appliedAt);
    });

  document.getElementById('jobs-count-label').textContent = `${rows.length} ${rows.length === 1 ? 'application' : 'applications'}`;

  if (rows.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty-cell">No job applications match the current filters.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map((job) => {
    const company = findCompany(job.companyId);
    const website = findWebsite(job.companyId, job.websiteId);
    const hrs = findHrsByIds(job.hrIds);
    const resume = findResume(job.resumeId);
    const hrTags = hrs.length > 0
      ? hrs.map((hr) => `<span class="stripe-tag">${escapeHtml(hr.fullName)}</span>`).join('')
      : '<span class="role-sub">Unassigned</span>';

    return `
      <tr>
        <th scope="row">
          <button type="button" class="role-link-btn" data-view-job="${escapeHtml(job.id)}">${escapeHtml(job.jobTitle)}</button>
          <span class="role-sub">${escapeHtml(job.workMode || 'Unspecified')}</span>
        </th>
        <td class="company-cell">${escapeHtml(company ? company.name : 'Unknown')}</td>
        <td>${website ? `<a class="stripe-link" href="${escapeHtml(website.url)}" target="_blank" rel="noreferrer">${escapeHtml(website.url.replace(/^https?:\/\//, ''))}</a>` : '—'}</td>
        <td>${job.jobUrl ? `<a class="stripe-link" href="${escapeHtml(job.jobUrl)}" target="_blank" rel="noreferrer">Job Link ↗</a>` : '—'}</td>
        <td><div class="tag-list">${hrTags}</div></td>
        <td>${resume ? `<a class="slate-link" href="${escapeHtml(resume.driveUrl)}" target="_blank" rel="noreferrer">${escapeHtml(resume.title)}</a>` : '—'}</td>
        <td><span class="status-tag status-${escapeHtml(job.status)}">${escapeHtml(job.status)}</span></td>
        <td class="tabular-cell">${escapeHtml(job.appliedAt)}</td>
        <td><button type="button" class="btn-link" data-view-job="${escapeHtml(job.id)}">View details ›</button></td>
      </tr>
    `;
  }).join('');
}

function renderJobDetails() {
  const job = state.jobs.find((item) => item.id === state.selectedJobId) ?? state.jobs[0];
  if (!job) return;
  state.selectedJobId = job.id;

  const company = findCompany(job.companyId);
  const website = findWebsite(job.companyId, job.websiteId);
  const hrs = findHrsByIds(job.hrIds);
  const resume = findResume(job.resumeId);

  document.getElementById('detail-job-title').textContent = job.jobTitle;
  document.getElementById('detail-subtitle').textContent = `${company ? company.name : ''} • Applied ${job.appliedAt}`;
  document.getElementById('detail-status-select').value = job.status;

  document.getElementById('detail-role-meta').innerHTML = `
    <dt>Status</dt><dd><span class="status-tag status-${escapeHtml(job.status)}">${escapeHtml(job.status)}</span></dd>
    <dt>Work Mode</dt><dd>${escapeHtml(job.workMode || '—')}</dd>
    <dt>Salary Range</dt><dd>${escapeHtml(job.salaryRange || '—')}</dd>
    <dt>Job URL</dt><dd>${job.jobUrl ? `<a class="stripe-link" href="${escapeHtml(job.jobUrl)}" target="_blank" rel="noreferrer">${escapeHtml(job.jobUrl)}</a>` : '—'}</dd>
    <dt>Notes</dt><dd>${escapeHtml(job.notes || '—')}</dd>
  `;

  document.getElementById('detail-company-info').innerHTML = company ? `
    <dl class="detail-dl">
      <dt>Company</dt><dd>${escapeHtml(company.name)}</dd>
      <dt>Industry</dt><dd>${escapeHtml(company.industry || '—')}</dd>
      <dt>Location</dt><dd>${escapeHtml(company.location || '—')}</dd>
      <dt>Company Website</dt><dd>${website ? `<a class="stripe-link" href="${escapeHtml(website.url)}" target="_blank" rel="noreferrer">${escapeHtml(website.url)}</a>` : '—'}</dd>
      <dt>All Websites</dt><dd><div class="tag-list">${company.websites.map((w) => `<a class="stripe-tag" href="${escapeHtml(w.url)}" target="_blank" rel="noreferrer">${escapeHtml(w.label)}: ${escapeHtml(w.url.replace(/^https?:\/\//, ''))}</a>`).join('')}</div></dd>
    </dl>
  ` : '<p class="detail-sub">No company linked.</p>';

  document.getElementById('detail-hrs-list').innerHTML = hrs.length > 0
    ? hrs.map((hr) => `
        <div class="hr-detail-item">
          <strong>${escapeHtml(hr.fullName)}</strong> <span class="role-sub">${escapeHtml(hr.roleTitle)}</span>
          <div class="role-sub">${escapeHtml(hr.email || 'No email')} ${hr.phone ? `• ${escapeHtml(hr.phone)}` : ''}</div>
          ${hr.linkedinUrl ? `<a class="stripe-link" href="${escapeHtml(hr.linkedinUrl)}" target="_blank" rel="noreferrer">LinkedIn Profile</a>` : ''}
        </div>
      `).join('')
    : '<p class="detail-sub">No HR contacts linked yet.</p>';

  document.getElementById('detail-resume-info').innerHTML = resume ? `
    <dl class="detail-dl">
      <dt>Title</dt><dd>${escapeHtml(resume.title)}</dd>
      <dt>File</dt><dd>${escapeHtml(resume.fileName)} (${escapeHtml(resume.fileSizeLabel)})</dd>
      <dt>Drive Link</dt><dd><a class="btn btn-outline btn-sm" href="${escapeHtml(resume.driveUrl)}" target="_blank" rel="noreferrer">Open in Google Drive ›</a></dd>
    </dl>
  ` : '<p class="detail-sub">No resume linked.</p>';

  document.getElementById('detail-status-history').innerHTML = [...job.history]
    .reverse()
    .map((entry) => `
      <li>
        <span class="status-tag status-${escapeHtml(entry.to)}">${escapeHtml(entry.to)}</span>
        <span class="role-sub">${entry.from ? `from ${escapeHtml(entry.from)}` : 'initial'} • ${escapeHtml(entry.at)}</span>
      </li>
    `).join('');
}

function renderCompaniesTable() {
  const q = document.getElementById('companies-search').value.trim().toLowerCase();
  const filtered = state.companies.filter((company) => {
    if (!q) return true;
    return [company.name, company.industry, company.location, ...company.websites.map((w) => w.url)]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  document.getElementById('companies-count-label').textContent = `${filtered.length} ${filtered.length === 1 ? 'company' : 'companies'}`;
  const tbody = document.getElementById('companies-tbody');
  tbody.innerHTML = filtered.map((company) => {
    const hrCount = state.hrs.filter((hr) => hr.companyId === company.id).length;
    const appCount = state.jobs.filter((job) => job.companyId === company.id).length;
    const websiteLinks = company.websites
      .map((site) => `<a class="stripe-tag" href="${escapeHtml(site.url)}" target="_blank" rel="noreferrer">${escapeHtml(site.label)}: ${escapeHtml(site.url.replace(/^https?:\/\//, ''))}</a>`)
      .join('');
    return `
      <tr>
        <th scope="row" class="company-cell">${escapeHtml(company.name)}</th>
        <td>${escapeHtml(company.industry || '—')}</td>
        <td>${escapeHtml(company.location || '—')}</td>
        <td><div class="tag-list">${websiteLinks || '—'}</div></td>
        <td class="tabular-cell">${hrCount}</td>
        <td class="tabular-cell">${appCount}</td>
        <td><button type="button" class="btn-link" data-add-website="${escapeHtml(company.id)}">+ Add website</button></td>
      </tr>
    `;
  }).join('');
}

function renderHrsTable() {
  const q = document.getElementById('hrs-search').value.trim().toLowerCase();
  const companySelect = document.getElementById('hrs-company-filter');
  const currentFilterVal = companySelect.value;
  companySelect.innerHTML = '<option value="ALL">Company: All</option>' +
    state.companies.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
  companySelect.value = state.companies.some((c) => c.id === currentFilterVal) ? currentFilterVal : 'ALL';
  const companyFilter = companySelect.value;

  const filtered = state.hrs.filter((hr) => {
    if (companyFilter !== 'ALL' && hr.companyId !== companyFilter) return false;
    if (!q) return true;
    const company = findCompany(hr.companyId);
    return [hr.fullName, hr.roleTitle, hr.email, company ? company.name : ''].join(' ').toLowerCase().includes(q);
  });

  document.getElementById('hrs-count-label').textContent = `${filtered.length} ${filtered.length === 1 ? 'contact' : 'contacts'}`;
  const tbody = document.getElementById('hrs-tbody');
  tbody.innerHTML = filtered.map((hr) => {
    const company = findCompany(hr.companyId);
    const appCount = state.jobs.filter((job) => job.hrIds.includes(hr.id)).length;
    return `
      <tr>
        <th scope="row" class="company-cell">${escapeHtml(hr.fullName)}</th>
        <td>${escapeHtml(hr.roleTitle || '—')}</td>
        <td>${escapeHtml(company ? company.name : 'Unassigned')}</td>
        <td>${escapeHtml(hr.email || '—')}</td>
        <td class="tabular-cell">${escapeHtml(hr.phone || '—')}</td>
        <td>${hr.linkedinUrl ? `<a class="stripe-link" href="${escapeHtml(hr.linkedinUrl)}" target="_blank" rel="noreferrer">Profile ↗</a>` : '—'}</td>
        <td class="tabular-cell">${appCount}</td>
      </tr>
    `;
  }).join('');
}

function toggleExistingCompanyNewWebsite() {
  const websiteSelect = document.getElementById('existing-website-select');
  document.getElementById('existing-company-new-website-wrap').hidden = websiteSelect.value !== '__new__';
}

function renderLogFormPickers() {
  const companySelect = document.getElementById('existing-company-select');
  const prevCompanyId = companySelect.value || state.companies[0]?.id || '';
  companySelect.innerHTML = state.companies
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
    .join('');
  if (prevCompanyId && state.companies.some((c) => c.id === prevCompanyId)) {
    companySelect.value = prevCompanyId;
  }

  const selectedCompany = findCompany(companySelect.value);
  const websiteSelect = document.getElementById('existing-website-select');
  const existingOptions = selectedCompany && selectedCompany.websites.length > 0
    ? selectedCompany.websites.map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.label)} — ${escapeHtml(w.url)}</option>`).join('')
    : '';
  websiteSelect.innerHTML = existingOptions + '<option value="__new__">+ Add new website for company</option>';
  toggleExistingCompanyNewWebsite();

  const resumeSelect = document.getElementById('existing-resume-select');
  resumeSelect.innerHTML = state.resumes
    .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.title)} (${escapeHtml(r.fileName)})</option>`)
    .join('');

  const appliedAtInput = document.getElementById('job-applied-at');
  if (!appliedAtInput.value) {
    appliedAtInput.value = '2026-12-07';
  }

  renderHrChecklist();
}

function renderHrChecklist() {
  const activeCompanyId = getSelectedCompanyIdForLog();
  const q = document.getElementById('hr-picker-search').value.trim().toLowerCase();
  const sortedHrs = [...state.hrs].sort((a, b) => {
    const aMatch = a.companyId === activeCompanyId ? 0 : 1;
    const bMatch = b.companyId === activeCompanyId ? 0 : 1;
    return aMatch - bMatch;
  });

  const filtered = sortedHrs.filter((hr) => {
    if (!q) return true;
    const comp = findCompany(hr.companyId);
    return [hr.fullName, hr.email, hr.roleTitle, comp ? comp.name : ''].join(' ').toLowerCase().includes(q);
  });

  document.getElementById('hr-checklist').innerHTML = filtered.map((hr) => {
    const company = findCompany(hr.companyId);
    const isMatch = activeCompanyId && hr.companyId === activeCompanyId;
    const isChecked = state.selectedHrIdsForNewJob.has(hr.id);
    return `
      <label class="hr-option ${isMatch ? 'is-company-match' : ''}">
        <input type="checkbox" value="${escapeHtml(hr.id)}" ${isChecked ? 'checked' : ''} data-hr-checkbox>
        <div>
          <strong>${escapeHtml(hr.fullName)}</strong>
          <span class="role-sub">${escapeHtml(company ? company.name : 'Independent')} • ${escapeHtml(hr.roleTitle || 'HR')}</span>
          <span class="role-sub">${escapeHtml(hr.email || '')}</span>
        </div>
      </label>
    `;
  }).join('');
}

function showView(viewName) {
  state.activeView = viewName;
  const views = ['login', 'applications', 'details', 'log', 'companies', 'hrs'];
  views.forEach((name) => {
    document.getElementById(`view-${name}`).hidden = state.authenticated ? name !== viewName : name !== 'login';
  });

  renderHeaderNav();
  updateNavLayout();

  if (!state.authenticated) return;
  if (viewName === 'applications') renderApplicationsTable();
  if (viewName === 'details') renderJobDetails();
  if (viewName === 'log') renderLogFormPickers();
  if (viewName === 'companies') renderCompaniesTable();
  if (viewName === 'hrs') renderHrsTable();
}

function syncRouteFromHash() {
  if (!state.authenticated) {
    showView('login');
    return;
  }
  const hash = location.hash.replace(/^#/, '');
  if (hash === 'companies') showView('companies');
  else if (hash === 'hrs') showView('hrs');
  else if (hash === 'log') showView('log');
  else if (hash.startsWith('details/')) {
    state.selectedJobId = hash.slice('details/'.length);
    showView('details');
  } else {
    showView('applications');
  }
}

document.getElementById('google-login-allowed-btn').addEventListener('click', () => {
  document.getElementById('login-error-box').hidden = true;
  state.authenticated = true;
  location.hash = '#applications';
  syncRouteFromHash();
  notify('Signed in as vyshnavpcnaravoor@gmail.com');
});

document.getElementById('google-login-blocked-btn').addEventListener('click', () => {
  document.getElementById('login-error-box').hidden = false;
});

document.getElementById('sign-out-btn').addEventListener('click', () => {
  state.authenticated = false;
  document.getElementById('login-error-box').hidden = true;
  showView('login');
});

document.getElementById('jobs-search').addEventListener('input', renderApplicationsTable);
document.getElementById('jobs-status-filter').addEventListener('change', renderApplicationsTable);
document.getElementById('jobs-company-filter').addEventListener('change', renderApplicationsTable);
document.getElementById('jobs-sort-select').addEventListener('change', renderApplicationsTable);
document.getElementById('jobs-filter-reset').addEventListener('click', () => {
  document.getElementById('jobs-search').value = '';
  document.getElementById('jobs-status-filter').value = 'ALL';
  document.getElementById('jobs-company-filter').value = 'ALL';
  document.getElementById('jobs-sort-select').value = 'recent';
  renderApplicationsTable();
});

document.getElementById('jobs-tbody').addEventListener('click', (event) => {
  const button = event.target.closest('[data-view-job]');
  if (!button) return;
  state.selectedJobId = button.dataset.viewJob;
  location.hash = `#details/${state.selectedJobId}`;
});

document.getElementById('detail-status-save').addEventListener('click', () => {
  const job = state.jobs.find((item) => item.id === state.selectedJobId);
  if (!job) return;
  const nextStatus = document.getElementById('detail-status-select').value;
  if (nextStatus === job.status) {
    notify('Status is already set to ' + nextStatus);
    return;
  }
  const previous = job.status;
  job.status = nextStatus;
  job.history.push({ from: previous, to: nextStatus, at: '2026-12-07 14:00' });
  renderJobDetails();
  notify(`Updated status from ${previous} to ${nextStatus}`);
});

document.querySelectorAll('input[name="companyMode"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    const isNew = document.querySelector('input[name="companyMode"]:checked').value === 'new';
    document.getElementById('company-existing-panel').hidden = isNew;
    document.getElementById('company-new-panel').hidden = !isNew;
    document.getElementById('new-company-name').required = isNew;
    renderHrChecklist();
  });
});

document.getElementById('existing-company-select').addEventListener('change', renderLogFormPickers);
document.getElementById('existing-website-select').addEventListener('change', toggleExistingCompanyNewWebsite);
document.getElementById('hr-picker-search').addEventListener('input', renderHrChecklist);

document.getElementById('hr-checklist').addEventListener('change', (event) => {
  const checkbox = event.target.closest('[data-hr-checkbox]');
  if (!checkbox) return;
  if (checkbox.checked) state.selectedHrIdsForNewJob.add(checkbox.value);
  else state.selectedHrIdsForNewJob.delete(checkbox.value);
});

document.getElementById('toggle-inline-hr-btn').addEventListener('click', () => {
  const panel = document.getElementById('inline-new-hr-panel');
  panel.hidden = !panel.hidden;
});

document.getElementById('cancel-inline-hr-btn').addEventListener('click', () => {
  document.getElementById('inline-new-hr-panel').hidden = true;
});

document.getElementById('add-inline-hr-btn').addEventListener('click', () => {
  const name = document.getElementById('inline-hr-name').value.trim();
  if (!name) {
    notify('Enter the new HR contact name first.');
    document.getElementById('inline-hr-name').focus();
    return;
  }
  const newHr = {
    id: `hr-${Date.now()}`,
    companyId: getSelectedCompanyIdForLog(),
    fullName: name,
    roleTitle: document.getElementById('inline-hr-role').value.trim() || 'HR Contact',
    email: document.getElementById('inline-hr-email').value.trim(),
    phone: document.getElementById('inline-hr-phone').value.trim(),
    linkedinUrl: document.getElementById('inline-hr-linkedin').value.trim()
  };
  state.hrs.push(newHr);
  state.selectedHrIdsForNewJob.add(newHr.id);
  document.getElementById('inline-hr-name').value = '';
  document.getElementById('inline-hr-role').value = '';
  document.getElementById('inline-hr-email').value = '';
  document.getElementById('inline-hr-phone').value = '';
  document.getElementById('inline-hr-linkedin').value = '';
  document.getElementById('inline-new-hr-panel').hidden = true;
  renderHrChecklist();
  notify(`Added and selected HR contact ${newHr.fullName}`);
});

document.querySelectorAll('input[name="resumeMode"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    const mode = document.querySelector('input[name="resumeMode"]:checked').value;
    document.getElementById('resume-existing-panel').hidden = mode !== 'existing';
    document.getElementById('resume-upload-panel').hidden = mode !== 'upload';
    document.getElementById('resume-url-panel').hidden = mode !== 'url';
  });
});

document.getElementById('upload-resume-file').addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const box = document.getElementById('upload-progress-box');
  const stage = document.getElementById('upload-stage-label');
  const pct = document.getElementById('upload-percent-label');
  const bar = document.getElementById('upload-progress-bar');
  box.hidden = false;
  stage.textContent = '1/2 Requesting resumable upload URL from backend...';
  pct.textContent = '25%';
  bar.value = 25;

  setTimeout(() => {
    stage.textContent = '2/2 PUT file bytes directly to Google Drive...';
    pct.textContent = '75%';
    bar.value = 75;
  }, 350);

  setTimeout(() => {
    stage.textContent = 'Uploaded directly to JOBBOARD Resumes on Google Drive';
    pct.textContent = '100%';
    bar.value = 100;
    const titleInput = document.getElementById('upload-resume-title');
    state.uploadedResumeDraft = {
      id: `res-${Date.now()}`,
      title: titleInput.value.trim() || file.name.replace(/\.[^.]+$/, ''),
      fileName: file.name,
      fileSizeLabel: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      driveUrl: `https://drive.google.com/file/d/demo_${Date.now()}/view`
    };
    notify('Direct Drive upload completed in prototype.');
  }, 850);
});

document.getElementById('log-job-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const summary = document.getElementById('log-form-error-summary');
  const titleInput = document.getElementById('job-title');

  if (!form.checkValidity()) {
    summary.textContent = 'Please complete the required fields highlighted below.';
    summary.hidden = false;
    form.querySelector(':invalid')?.focus();
    return;
  }
  summary.hidden = true;

  let companyId = document.getElementById('existing-company-select').value;
  let websiteId = document.getElementById('existing-website-select').value || null;
  const companyMode = document.querySelector('input[name="companyMode"]:checked').value;

  if (companyMode === 'existing' && websiteId === '__new__') {
    const extraUrl = document.getElementById('existing-company-new-website').value.trim();
    const company = findCompany(companyId);
    if (company && extraUrl) {
      const createdSite = { id: `web-${Date.now()}`, url: extraUrl, label: 'careers', isPrimary: company.websites.length === 0 };
      company.websites.push(createdSite);
      websiteId = createdSite.id;
    } else {
      websiteId = null;
    }
  } else if (companyMode === 'new') {
    const newCompId = `comp-${Date.now()}`;
    const siteUrl = document.getElementById('new-company-website').value.trim();
    const websites = siteUrl ? [{ id: `web-${Date.now()}`, url: siteUrl, label: 'main', isPrimary: true }] : [];
    state.companies.push({
      id: newCompId,
      name: document.getElementById('new-company-name').value.trim(),
      industry: document.getElementById('new-company-industry').value.trim(),
      location: document.getElementById('new-company-location').value.trim(),
      websites
    });
    companyId = newCompId;
    websiteId = websites[0]?.id ?? null;
  }

  let resumeId = document.getElementById('existing-resume-select').value;
  const resumeMode = document.querySelector('input[name="resumeMode"]:checked').value;

  if (resumeMode === 'upload' && state.uploadedResumeDraft) {
    state.resumes.push(state.uploadedResumeDraft);
    resumeId = state.uploadedResumeDraft.id;
    state.uploadedResumeDraft = null;
  } else if (resumeMode === 'url') {
    const link = document.getElementById('url-resume-link').value.trim();
    if (link) {
      const customResume = {
        id: `res-${Date.now()}`,
        title: document.getElementById('url-resume-title').value.trim() || 'Linked Drive Resume',
        fileName: 'Drive Document',
        fileSizeLabel: 'Drive URL',
        driveUrl: link
      };
      state.resumes.push(customResume);
      resumeId = customResume.id;
    }
  }

  const newJob = {
    id: `job-${Date.now()}`,
    jobTitle: titleInput.value.trim(),
    jobUrl: document.getElementById('job-url').value.trim(),
    companyId,
    websiteId,
    hrIds: [...state.selectedHrIdsForNewJob],
    resumeId,
    status: document.getElementById('job-status').value,
    appliedAt: document.getElementById('job-applied-at').value || '2026-12-07',
    workMode: document.getElementById('job-work-mode').value,
    salaryRange: document.getElementById('job-salary').value.trim(),
    notes: document.getElementById('job-notes').value.trim(),
    history: [
      { from: null, to: document.getElementById('job-status').value, at: '2026-12-07 14:00' }
    ]
  };

  state.jobs.unshift(newJob);
  form.reset();
  state.selectedHrIdsForNewJob = new Set();
  state.selectedJobId = newJob.id;
  location.hash = `#details/${newJob.id}`;
  notify(`Logged application for ${newJob.jobTitle}`);
});

document.getElementById('companies-search').addEventListener('input', renderCompaniesTable);
document.getElementById('hrs-search').addEventListener('input', renderHrsTable);
document.getElementById('hrs-company-filter').addEventListener('change', renderHrsTable);

const companyDialog = document.getElementById('company-dialog');
document.getElementById('open-company-dialog-btn').addEventListener('click', () => companyDialog.showModal());
document.getElementById('close-company-dialog-btn').addEventListener('click', () => companyDialog.close());
document.getElementById('cancel-company-dialog-btn').addEventListener('click', () => companyDialog.close());
document.getElementById('company-dialog-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = document.getElementById('dialog-company-name').value.trim();
  if (!name) return;
  const siteUrl = document.getElementById('dialog-company-website').value.trim();
  state.companies.push({
    id: `comp-${Date.now()}`,
    name,
    industry: document.getElementById('dialog-company-industry').value.trim(),
    location: document.getElementById('dialog-company-location').value.trim(),
    websites: siteUrl ? [{ id: `web-${Date.now()}`, url: siteUrl, label: 'main', isPrimary: true }] : []
  });
  event.currentTarget.reset();
  companyDialog.close();
  renderCompaniesTable();
  notify(`Added company ${name}`);
});

const websiteDialog = document.getElementById('website-dialog');
document.getElementById('view-companies').addEventListener('click', (event) => {
  const button = event.target.closest('[data-add-website]');
  if (!button) return;
  const company = findCompany(button.dataset.addWebsite);
  if (!company) return;
  document.getElementById('website-dialog-company-id').value = company.id;
  document.getElementById('website-dialog-title').textContent = `Add website for ${company.name}`;
  websiteDialog.showModal();
});
document.getElementById('close-website-dialog-btn').addEventListener('click', () => websiteDialog.close());
document.getElementById('cancel-website-dialog-btn').addEventListener('click', () => websiteDialog.close());
document.getElementById('website-dialog-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const company = findCompany(document.getElementById('website-dialog-company-id').value);
  const url = document.getElementById('dialog-website-url').value.trim();
  if (!company || !url) return;
  company.websites.push({
    id: `web-${Date.now()}`,
    url,
    label: document.getElementById('dialog-website-label').value,
    isPrimary: company.websites.length === 0
  });
  event.currentTarget.reset();
  websiteDialog.close();
  renderCompaniesTable();
  notify(`Added website for ${company.name}`);
});

const hrDialog = document.getElementById('hr-dialog');
document.getElementById('open-hr-dialog-btn').addEventListener('click', () => {
  document.getElementById('dialog-hr-company').innerHTML = state.companies
    .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`)
    .join('');
  hrDialog.showModal();
});
document.getElementById('close-hr-dialog-btn').addEventListener('click', () => hrDialog.close());
document.getElementById('cancel-hr-dialog-btn').addEventListener('click', () => hrDialog.close());
document.getElementById('hr-dialog-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const fullName = document.getElementById('dialog-hr-name').value.trim();
  if (!fullName) return;
  state.hrs.push({
    id: `hr-${Date.now()}`,
    companyId: document.getElementById('dialog-hr-company').value,
    fullName,
    roleTitle: document.getElementById('dialog-hr-role').value.trim(),
    email: document.getElementById('dialog-hr-email').value.trim(),
    phone: document.getElementById('dialog-hr-phone').value.trim(),
    linkedinUrl: document.getElementById('dialog-hr-linkedin').value.trim()
  });
  event.currentTarget.reset();
  hrDialog.close();
  renderHrsTable();
  notify(`Added HR contact ${fullName}`);
});

document.getElementById('detail-add-hr-btn').addEventListener('click', () => {
  location.hash = '#hrs';
  notify('Add or assign HR contacts from the HR directory or Log Application flow.');
});

const siteHeader = document.getElementById('site-header');
const headerGrid = siteHeader.querySelector('.header-grid');
const siteMenu = document.getElementById('site-menu');
let lastHeaderWidth = 0;

function updateNavLayout() {
  if (siteHeader.hidden) return;
  const wasOpen = siteMenu.matches(':popover-open');
  siteHeader.classList.add('is-measuring', 'is-wide');
  const fits = headerGrid.scrollWidth <= headerGrid.clientWidth;
  if (fits) {
    siteMenu.removeAttribute('popover');
  } else {
    siteHeader.classList.remove('is-wide');
    siteMenu.setAttribute('popover', 'auto');
    if (wasOpen && typeof siteMenu.showPopover === 'function') {
      siteMenu.showPopover();
    }
  }
  requestAnimationFrame(() => siteHeader.classList.remove('is-measuring'));
}

if (typeof ResizeObserver !== 'undefined') {
  const observer = new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width ?? 0;
    if (siteHeader.classList.contains('is-wide') || width > lastHeaderWidth) {
      updateNavLayout();
    }
    lastHeaderWidth = width;
  });
  observer.observe(siteHeader);
}

window.addEventListener('hashchange', syncRouteFromHash);
syncRouteFromHash();
