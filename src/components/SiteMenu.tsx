import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from './Auth';
import { SITE_NAV } from './siteNav';

function SiteMenu() {
  const location = useLocation();
  const { account } = useAuth();
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = openedAt === location.key;

  // Clear the previous location's state so Back cannot reopen its menu.
  if (openedAt !== null && !open) setOpenedAt(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !wrapper.current?.contains(event.target)) {
        setOpenedAt(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenedAt(null);
        button.current?.focus();
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const accountLink = !account && location.pathname !== '/login'
    ? `/login?next=${encodeURIComponent(location.pathname)}`
    : '/login';

  return (
    <div className="site-menu" ref={wrapper}>
      <button
        ref={button}
        type="button"
        className="menu-button"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="site-menu-panel"
        onClick={() => setOpenedAt(open ? null : location.key)}
      >
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d={open ? 'M6 6l12 12M18 6L6 18' : 'M3 6h18M3 12h18M3 18h18'} />
        </svg>
      </button>
      {open && (
        <nav id="site-menu-panel" className="site-menu-panel" aria-label="Site">
          <ul>
            {SITE_NAV.map(({ label, to }) => (
              <li key={to}><NavLink to={to} end>{label}</NavLink></li>
            ))}
            {account?.isAdmin && <li><NavLink to="/deals">Deals</NavLink></li>}
            <li><NavLink to={accountLink} end>{account ? 'Account' : 'Log in'}</NavLink></li>
          </ul>
        </nav>
      )}
    </div>
  );
}

export default SiteMenu;
