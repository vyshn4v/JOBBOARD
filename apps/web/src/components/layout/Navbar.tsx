import { useId, useLayoutEffect, useRef, type MouseEvent } from 'react';
import type { AppRoute, AuthUserDto, DriveFolderStatus } from '../../types/index.js';
import {
  AccountActionIcon,
  BrandLogoMark,
  MenuIcon,
  NavItemIcon
} from '../common/BrandLogo.js';

interface NavbarProps {
  user: AuthUserDto;
  activeView: AppRoute['view'];
  driveFolder: DriveFolderStatus | null;
  ensuringDriveFolder: boolean;
  onNavigate: (path: string) => void;
  onEnsureDriveFolder: () => void;
  onSignOut: () => void;
}

export function Navbar({
  user,
  activeView,
  driveFolder,
  ensuringDriveFolder,
  onNavigate,
  onEnsureDriveFolder,
  onSignOut
}: NavbarProps) {
  const siteMenuId = useId();
  const accountMenuId = useId();
  const headerRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const accountMenuRef = useRef<HTMLUListElement | null>(null);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    const accountTrigger = accountTriggerRef.current;
    const accountMenu = accountMenuRef.current;
    if (!header || !inner || !menu || !accountTrigger || !accountMenu) {
      return;
    }

    let rafId = 0;
    let lastCollapsedWidth = 0;

    const positionFallbackAccountMenu = () => {
      if (CSS.supports('position-area', 'block-end')) {
        return;
      }
      const triggerRect = accountTrigger.getBoundingClientRect();
      const menuRect = accountMenu.getBoundingClientRect();
      const gap = 8;
      const belowTop = triggerRect.bottom + gap;
      const top =
        belowTop + menuRect.height > window.innerHeight
          ? Math.max(8, triggerRect.top - menuRect.height - gap)
          : belowTop;
      const preferredLeft = triggerRect.right - menuRect.width;
      const maxLeft = Math.max(8, window.innerWidth - menuRect.width - 8);
      const left = Math.min(Math.max(8, preferredLeft), maxLeft);
      accountMenu.style.top = `${top}px`;
      accountMenu.style.left = `${left}px`;
    };

    const handleAccountToggle = (event: Event) => {
      if (!accountMenu.hasAttribute('popover')) {
        return;
      }
      const toggleEvent = event as Event & { newState?: string };
      const isOpen = toggleEvent.newState === 'open';
      accountTrigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      if (isOpen) {
        positionFallbackAccountMenu();
      }
    };

    accountMenu.addEventListener('toggle', handleAccountToggle);

    const isPopoverOpen = (el: HTMLElement): boolean => {
      if (!el.hasAttribute('popover')) {
        return false;
      }
      try {
        return el.matches(':popover-open');
      } catch {
        return false;
      }
    };

    const measureLayout = () => {
      const currentlyWide = header.classList.contains('is-wide');
      if (!currentlyWide && inner.clientWidth <= lastCollapsedWidth) {
        return;
      }

      const wasPopoverOpen = isPopoverOpen(menu);

      header.classList.add('is-measuring');
      header.classList.add('is-wide');
      menu.removeAttribute('popover');
      accountMenu.setAttribute('popover', 'auto');
      accountMenu.hidden = false;

      const fitsInline = inner.scrollWidth <= inner.clientWidth;

      if (fitsInline) {
        header.classList.add('is-wide');
        menu.removeAttribute('popover');
        accountMenu.setAttribute('popover', 'auto');
        accountMenu.hidden = false;
        accountTrigger.setAttribute('aria-expanded', isPopoverOpen(accountMenu) ? 'true' : 'false');
      } else {
        lastCollapsedWidth = inner.clientWidth;
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        accountMenu.removeAttribute('popover');
        accountMenu.hidden = true;
        accountMenu.style.top = '';
        accountMenu.style.left = '';
        accountTrigger.setAttribute('aria-expanded', 'false');
        if (wasPopoverOpen) {
          try {
            menu.showPopover();
          } catch {
            void 0;
          }
        }
      }

      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        header.classList.remove('is-measuring');
      });
    };

    measureLayout();

    const observer = new ResizeObserver(() => {
      measureLayout();
    });
    observer.observe(header);
    observer.observe(menu);

    return () => {
      accountMenu.removeEventListener('toggle', handleAccountToggle);
      observer.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, [driveFolder?.folderId, user.email]);

  const hideIfPopoverOpen = (el: HTMLElement | null) => {
    if (!el || !el.hasAttribute('popover')) {
      return;
    }
    try {
      if (el.matches(':popover-open')) {
        el.hidePopover();
      }
    } catch {
      void 0;
    }
  };

  const closePopovers = () => {
    hideIfPopoverOpen(accountMenuRef.current);
    hideIfPopoverOpen(menuRef.current);
  };

  const handleAccountTriggerClick = (event: MouseEvent<HTMLButtonElement>) => {
    const accountMenu = accountMenuRef.current;
    const accountTrigger = accountTriggerRef.current;
    if (!accountMenu || !accountTrigger || accountMenu.hasAttribute('popover')) {
      return;
    }
    event.preventDefault();
    const nextHidden = !accountMenu.hidden;
    accountMenu.hidden = nextHidden;
    accountTrigger.setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
  };

  const handleLinkClick = (path: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    closePopovers();
    onNavigate(path);
  };

  const navItems: Array<{ label: string; path: string; view: AppRoute['view'] }> = [
    { label: 'Applications', path: '/', view: 'applications' },
    { label: 'Drafts', path: '/drafts', view: 'drafts' },
    { label: 'Companies', path: '/companies', view: 'companies' },
    { label: 'HR Contacts', path: '/hrs', view: 'hrs' },
    { label: 'Resumes', path: '/resumes', view: 'resumes' },
    { label: 'LeetCode', path: '/leetcode', view: 'leetcode' },
    { label: 'Useful Links', path: '/useful-links', view: 'usefulLinks' },
    { label: 'Hacker News', path: '/hacker-news', view: 'hackerNews' },
    { label: 'Archive', path: '/archive', view: 'archive' }
  ];

  const menuButtonAttrs = {
    popovertarget: siteMenuId,
    popovertargetaction: 'toggle'
  } as Record<string, string>;

  const accountTriggerAttrs = {
    popovertarget: accountMenuId
  } as Record<string, string>;

  const initialPopoverAttrs =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover')
      ? ({ popover: 'auto' } as Record<string, string>)
      : {};

  return (
    <header ref={headerRef} className="stripe-header">
      <div ref={innerRef} className="stripe-container header-grid">
        <a className="brand-lockup" href="/" onClick={handleLinkClick('/')}>
          <BrandLogoMark size={26} />
          <span className="brand-wordmark">
            <span className="brand-strong">jobboard</span>{' '}
            <span className="brand-light">tracker</span>
          </span>
        </a>

        <nav className="header-nav" aria-label="Primary">
          <button
            className="menu-button"
            type="button"
            aria-controls={siteMenuId}
            {...menuButtonAttrs}
          >
            <MenuIcon />
            <span>Menu</span>
          </button>
          <ul ref={menuRef} id={siteMenuId} className="header-nav-list" {...initialPopoverAttrs}>
            {navItems.map((item) => (
              <li key={item.path}>
                <a
                  href={item.path}
                  className="nav-link"
                  aria-current={activeView === item.view ? 'page' : undefined}
                  onClick={handleLinkClick(item.path)}
                >
                  <NavItemIcon view={item.view} />
                  <span>{item.label}</span>
                </a>
              </li>
            ))}
            <li className="nav-actions-item">
              <div className="header-actions">
                <div className="nav-account">
                  <button
                    ref={accountTriggerRef}
                    type="button"
                    className="account-trigger"
                    aria-expanded="false"
                    aria-controls={accountMenuId}
                    {...accountTriggerAttrs}
                    onClick={handleAccountTriggerClick}
                  >
                    <span>Account</span>
                    <svg
                      className="account-chevron"
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>
                  <ul ref={accountMenuRef} id={accountMenuId} className="account-menu">
                    <li className="account-menu-email">
                      <span className="account-email" title={user.email}>
                        {user.email}
                      </span>
                    </li>
                    <li>
                      {driveFolder?.folderId && driveFolder.folderUrl ? (
                        <a
                          className="account-menu-item"
                          href={driveFolder.folderUrl}
                          target="_blank"
                          rel="noreferrer"
                          title={`Google Drive folder ID: ${driveFolder.folderId}`}
                          onClick={closePopovers}
                        >
                          <AccountActionIcon kind="drive" />
                          <span>Drive folder</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="account-menu-item"
                          disabled={ensuringDriveFolder}
                          onClick={() => {
                            closePopovers();
                            onEnsureDriveFolder();
                          }}
                        >
                          <AccountActionIcon kind="drive" />
                          <span>{ensuringDriveFolder ? 'Creating Drive folder...' : 'Setup Drive folder'}</span>
                        </button>
                      )}
                    </li>
                    <li>
                      <a
                        className="account-menu-item"
                        href="/downloads/jobboard.apk"
                        download="jobboard.apk"
                        onClick={closePopovers}
                      >
                        <AccountActionIcon kind="download" />
                        <span>Download Android app</span>
                      </a>
                    </li>
                    <li>
                      <button
                        type="button"
                        className="account-menu-item account-menu-signout"
                        onClick={() => {
                          closePopovers();
                          onSignOut();
                        }}
                      >
                        <AccountActionIcon kind="signOut" />
                        <span>Sign out</span>
                      </button>
                    </li>
                  </ul>
                </div>
                <a
                  href="/log"
                  className="btn btn-stripe header-cta"
                  aria-current={activeView === 'log' ? 'page' : undefined}
                  onClick={handleLinkClick('/log')}
                >
                  Log application ›
                </a>
              </div>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
