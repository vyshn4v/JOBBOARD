import { useLayoutEffect, useRef, type MouseEvent } from 'react';
import type { AppRoute, AuthUserDto, DriveFolderStatus } from '../../types/index.js';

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
  const headerRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);

  useLayoutEffect(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const menu = menuRef.current;
    if (!header || !inner || !menu) {
      return;
    }

    let rafId = 0;
    let lastCollapsedWidth = 0;

    const measureLayout = () => {
      const currentlyWide = header.classList.contains('is-wide');
      if (!currentlyWide && inner.clientWidth <= lastCollapsedWidth) {
        return;
      }

      const wasPopoverOpen =
        menu.hasAttribute('popover') &&
        (() => {
          try {
            return menu.matches(':popover-open');
          } catch {
            return false;
          }
        })();

      header.classList.add('is-measuring');
      header.classList.add('is-wide');
      menu.removeAttribute('popover');

      const fitsInline = inner.scrollWidth <= inner.clientWidth;

      if (fitsInline) {
        header.classList.add('is-wide');
        menu.removeAttribute('popover');
      } else {
        lastCollapsedWidth = inner.clientWidth;
        header.classList.remove('is-wide');
        menu.setAttribute('popover', 'auto');
        if (wasPopoverOpen) {
          try {
            menu.showPopover();
          } catch {
            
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
      observer.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, [driveFolder?.folderId, user.email]);

  const closePopoverIfOpen = () => {
    const menu = menuRef.current;
    if (menu && menu.hasAttribute('popover')) {
      try {
        if (menu.matches(':popover-open')) {
          menu.hidePopover();
        }
      } catch {
        
      }
    }
  };

  const handleLinkClick = (path: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    closePopoverIfOpen();
    onNavigate(path);
  };

  const navItems: Array<{ label: string; path: string; view: AppRoute['view'] }> = [
    { label: 'Applications', path: '/', view: 'applications' },
    { label: 'Companies', path: '/companies', view: 'companies' },
    { label: 'HR Contacts', path: '/hrs', view: 'hrs' },
    { label: 'Resumes', path: '/resumes', view: 'resumes' },
    { label: 'LeetCode', path: '/leetcode', view: 'leetcode' },
    { label: 'Useful Links', path: '/useful-links', view: 'usefulLinks' },
    { label: 'Hacker News', path: '/hacker-news', view: 'hackerNews' },
    { label: 'Archive', path: '/archive', view: 'archive' }
  ];

  const menuButtonAttrs = {
    popovertarget: 'site-menu',
    popovertargetaction: 'toggle'
  } as Record<string, string>;

  const initialPopoverAttrs =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover')
      ? ({ popover: 'auto' } as Record<string, string>)
      : {};

  return (
    <header ref={headerRef} className="stripe-header">
      <div ref={innerRef} className="stripe-container header-grid">
        <a className="brand-lockup" href="/" onClick={handleLinkClick('/')}>
          <span className="brand-strong">jobboard</span>
          <span className="brand-light">tracker</span>
        </a>

        <nav className="header-nav" aria-label="Primary">
          <button
            className="menu-button"
            type="button"
            aria-controls="site-menu"
            {...menuButtonAttrs}
          >
            Menu
          </button>
          <ul ref={menuRef} id="site-menu" className="header-nav-list" {...initialPopoverAttrs}>
            {navItems.map((item) => (
              <li key={item.path}>
                <a
                  href={item.path}
                  className="nav-link"
                  aria-current={activeView === item.view ? 'page' : undefined}
                  onClick={handleLinkClick(item.path)}
                >
                  {item.label}
                </a>
              </li>
            ))}
            <li className="nav-actions-item">
              <div className="header-actions">
                {driveFolder?.folderId && driveFolder.folderUrl ? (
                  <a
                    className="drive-pill"
                    href={driveFolder.folderUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={`Google Drive folder ID: ${driveFolder.folderId}`}
                  >
                    Drive folder
                  </a>
                ) : (
                  <button
                    type="button"
                    className="drive-pill"
                    disabled={ensuringDriveFolder}
                    onClick={() => {
                      closePopoverIfOpen();
                      onEnsureDriveFolder();
                    }}
                  >
                    {ensuringDriveFolder ? 'Creating Drive folder...' : 'Setup Drive folder'}
                  </button>
                )}
                <span className="account-email" title={user.email}>
                  {user.email}
                </span>
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    closePopoverIfOpen();
                    onSignOut();
                  }}
                >
                  Sign out
                </button>
                <a
                  href="/log"
                  className="btn btn-stripe"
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
