import { useCallback, useEffect, useState } from 'react';
import {
  ensureDriveFolder,
  fetchCurrentSession,
  fetchDriveFolderStatus,
  logoutSession
} from './api/authApi.js';
import { fetchCompanies } from './api/companiesApi.js';
import { fetchHrContacts } from './api/hrsApi.js';
import { fetchResumes } from './api/resumesApi.js';
import { ToastRegion, type ToastNotice } from './components/common/ToastRegion.js';
import { Navbar } from './components/layout/Navbar.js';
import { ApplicationDetailsPage } from './pages/ApplicationDetailsPage.js';
import { ApplicationsPage } from './pages/ApplicationsPage.js';
import { ArchivePage } from './pages/ArchivePage.js';
import { CompaniesPage } from './pages/CompaniesPage.js';
import { CompanyDetailsPage } from './pages/CompanyDetailsPage.js';
import { DraftDetailsPage } from './pages/DraftDetailsPage.js';
import { DraftViewPage } from './pages/DraftViewPage.js';
import { DraftsPage } from './pages/DraftsPage.js';
import { HrContactsPage } from './pages/HrContactsPage.js';
import { HrDetailsPage } from './pages/HrDetailsPage.js';
import { HackerNewsPage } from './pages/HackerNewsPage.js';
import { LeetCodePage } from './pages/LeetCodePage.js';
import { LogApplicationPage } from './pages/LogApplicationPage.js';
import { LoginPage } from './pages/LoginPage.js';
import { ResumesPage } from './pages/ResumesPage.js';
import { UsefulLinksPage } from './pages/UsefulLinksPage.js';
import type {
  AppRoute,
  AuthSessionStateDto,
  CompanyDto,
  DriveFolderStatus,
  HrContactDto,
  ResumeDto
} from './types/index.js';

function parseRouteFromLocation(locationPath: string): AppRoute {
  const parsedUrl = new URL(locationPath, 'http://localhost');
  const pathname = parsedUrl.pathname;

  if (pathname === '/login') {
    return { view: 'login' };
  }
  if (pathname === '/drafts') {
    return { view: 'drafts' };
  }
  const draftEditMatch = pathname.match(/^\/drafts\/([^/]+)\/edit$/);
  if (draftEditMatch?.[1]) {
    return {
      view: 'draftEdit',
      jobId: decodeURIComponent(draftEditMatch[1])
    };
  }
  const draftMatch = pathname.match(/^\/drafts\/([^/]+)$/);
  if (draftMatch?.[1]) {
    return {
      view: 'draftDetails',
      jobId: decodeURIComponent(draftMatch[1])
    };
  }
  if (pathname === '/archive') {
    return { view: 'archive' };
  }
  if (pathname === '/log') {
    return { view: 'log' };
  }
  if (pathname === '/companies') {
    return { view: 'companies' };
  }
  const companyMatch = pathname.match(/^\/companies\/([^/]+)$/);
  if (companyMatch?.[1]) {
    return {
      view: 'companyDetails',
      companyId: decodeURIComponent(companyMatch[1])
    };
  }
  if (pathname === '/hrs') {
    return { view: 'hrs' };
  }
  if (pathname === '/resumes') {
    return { view: 'resumes' };
  }
  if (pathname === '/leetcode') {
    return { view: 'leetcode', tab: 'dashboard' };
  }
  if (pathname === '/leetcode/board') {
    return { view: 'leetcode', tab: 'board' };
  }
  if (pathname === '/leetcode/search') {
    return { view: 'leetcode', tab: 'search' };
  }
  if (pathname === '/useful-links') {
    return { view: 'usefulLinks' };
  }
  if (pathname === '/hacker-news') {
    return { view: 'hackerNews' };
  }
  const hrMatch = pathname.match(/^\/hrs\/([^/]+)$/);
  if (hrMatch?.[1]) {
    return {
      view: 'hrDetails',
      hrId: decodeURIComponent(hrMatch[1])
    };
  }
  const jobMatch = pathname.match(/^\/jobs\/([^/]+)$/);
  if (jobMatch?.[1]) {
    return { view: 'details', jobId: decodeURIComponent(jobMatch[1]) };
  }
  return { view: 'applications' };
}

export function App() {
  const [locationUrl, setLocationUrl] = useState(
    () => `${window.location.pathname}${window.location.search}`
  );
  const [authErrorCode, setAuthErrorCode] = useState(() =>
    new URLSearchParams(window.location.search).get('error')
  );
  const [session, setSession] = useState<AuthSessionStateDto | null>(null);
  const [driveFolder, setDriveFolder] = useState<DriveFolderStatus | null>(null);
  const [ensuringFolder, setEnsuringFolder] = useState(false);

  const [companies, setCompanies] = useState<CompanyDto[]>([]);
  const [hrs, setHrs] = useState<HrContactDto[]>([]);
  const [resumes, setResumes] = useState<ResumeDto[]>([]);
  const [notice, setNotice] = useState<ToastNotice | null>(null);

  const notify = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    setNotice({ id: Date.now(), message, tone });
  }, []);

  const navigate = useCallback((path: string) => {
    const nextUrl = new URL(path, window.location.origin);
    const nextLocation = `${nextUrl.pathname}${nextUrl.search}`;
    const currentLocation = `${window.location.pathname}${window.location.search}`;
    if (currentLocation !== nextLocation) {
      window.history.pushState(null, '', nextLocation);
      setLocationUrl(nextLocation);
      setAuthErrorCode(nextUrl.searchParams.get('error'));
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setLocationUrl(`${window.location.pathname}${window.location.search}`);
      setAuthErrorCode(new URLSearchParams(window.location.search).get('error'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshSharedData = useCallback(async () => {
    const [folderInfo, companyRows, hrRows, resumeRows] = await Promise.all([
      fetchDriveFolderStatus(),
      fetchCompanies(),
      fetchHrContacts(),
      fetchResumes()
    ]);
    setDriveFolder(folderInfo);
    setCompanies(companyRows);
    setHrs(hrRows);
    setResumes(resumeRows);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchCurrentSession(controller.signal)
      .then((state) => {
        setSession(state);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSession({ authenticated: false, user: null });
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!session?.authenticated) {
      return;
    }
    void refreshSharedData().catch((error) => {
      notify(
        error instanceof Error ? error.message : 'Unable to load workspace data.',
        'error'
      );
    });
  }, [session?.authenticated, refreshSharedData, notify]);

  useEffect(() => {
    const viewTitles: Record<AppRoute['view'], string> = {
      login: 'Sign in',
      applications: 'Applications',
      drafts: 'Drafts',
      draftDetails: 'Draft details',
      draftEdit: 'Edit draft',
      archive: 'Archive',
      log: 'Log application',
      details: 'Application details',
      companies: 'Companies',
      companyDetails: 'Company details',
      hrs: 'HR Contacts',
      hrDetails: 'HR contact details',
      resumes: 'Resumes',
      leetcode: 'LeetCode Dashboard',
      usefulLinks: 'Useful Links',
      hackerNews: 'Hacker News'
    };
    const activeRoute = parseRouteFromLocation(locationUrl);
    const activeTitle = session?.authenticated
      ? activeRoute.view === 'leetcode'
        ? activeRoute.tab === 'board'
          ? 'LeetBoard'
          : activeRoute.tab === 'search'
            ? 'Search LeetCode Questions'
            : 'LeetCode Dashboard'
        : viewTitles[activeRoute.view]
      : 'Sign in';
    document.title = `${activeTitle} | jobboard tracker`;
  }, [locationUrl, session?.authenticated]);

  const handleEnsureDriveFolder = async () => {
    setEnsuringFolder(true);
    try {
      const folder = await ensureDriveFolder();
      setDriveFolder(folder);
      notify(`Google Drive folder ready (${folder.folderId}).`);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Unable to setup Google Drive folder.',
        'error'
      );
    } finally {
      setEnsuringFolder(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await logoutSession();
      setSession({ authenticated: false, user: null });
      setDriveFolder(null);
      setCompanies([]);
      setHrs([]);
      setResumes([]);
      navigate('/login');
      notify('Signed out of JOBBOARD.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Unable to sign out.', 'error');
    }
  };

  if (session === null) {
    return (
      <main className="page-main">
        <p className="loading-state">Checking session...</p>
      </main>
    );
  }

  if (!session.authenticated || !session.user) {
    return (
      <>
        <main className="page-main">
          <LoginPage authErrorCode={authErrorCode} />
        </main>
        <ToastRegion notice={notice} onDismiss={() => setNotice(null)} />
      </>
    );
  }

  const route = parseRouteFromLocation(locationUrl);
  const effectiveView =
    route.view === 'login'
      ? 'applications'
      : route.view === 'draftDetails' || route.view === 'draftEdit'
        ? 'drafts'
        : route.view;

  return (
    <>
      <Navbar
        user={session.user}
        activeView={effectiveView}
        driveFolder={driveFolder}
        ensuringDriveFolder={ensuringFolder}
        onNavigate={navigate}
        onEnsureDriveFolder={handleEnsureDriveFolder}
        onSignOut={handleSignOut}
      />

      <main className="page-main">
        {route.view === 'log' ? (
          <LogApplicationPage
            companies={companies}
            hrs={hrs}
            resumes={resumes}
            onNavigate={navigate}
            onRefreshAll={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'details' ? (
          <ApplicationDetailsPage
            jobId={route.jobId}
            allHrs={hrs}
            allResumes={resumes}
            onNavigate={navigate}
            onRefreshShared={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'companies' ? (
          <CompaniesPage
            onNavigate={navigate}
            onRefresh={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'companyDetails' ? (
          <CompanyDetailsPage
            companyId={route.companyId}
            allHrs={hrs}
            onNavigate={navigate}
            onRefreshShared={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'hrs' ? (
          <HrContactsPage
            companies={companies}
            onNavigate={navigate}
            onRefresh={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'hrDetails' ? (
          <HrDetailsPage
            hrId={route.hrId}
            companies={companies}
            onNavigate={navigate}
            onRefreshShared={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'resumes' ? (
          <ResumesPage
            onRefresh={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'leetcode' ? (
          <LeetCodePage
            activeTab={route.tab}
            onNavigate={navigate}
            onNotify={notify}
          />
        ) : route.view === 'usefulLinks' ? (
          <UsefulLinksPage onNotify={notify} />
        ) : route.view === 'hackerNews' ? (
          <HackerNewsPage onNotify={notify} />
        ) : route.view === 'drafts' ? (
          <DraftsPage
            companies={companies}
            onNavigate={navigate}
          />
        ) : route.view === 'draftDetails' ? (
          <DraftViewPage
            jobId={route.jobId}
            onNavigate={navigate}
            onRefreshAll={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'draftEdit' ? (
          <DraftDetailsPage
            jobId={route.jobId}
            companies={companies}
            hrs={hrs}
            resumes={resumes}
            onNavigate={navigate}
            onRefreshAll={refreshSharedData}
            onNotify={notify}
          />
        ) : route.view === 'archive' ? (
          <ArchivePage
            companies={companies}
            onNavigate={navigate}
            onRefreshShared={refreshSharedData}
            onNotify={notify}
          />
        ) : (
          <ApplicationsPage
            companies={companies}
            onNavigate={navigate}
          />
        )}
      </main>

      <ToastRegion notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}
