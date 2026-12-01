import React, { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { STATS_LINKS, archiveUrl } from './Utilities/stats_links';

// Also listed in public/llms.txt: update both.
const STATS: string[] = [
  'College Degree: Chemical Engineering',
  'College GPA: 3.76',
  'ACT: 34',
];

// Shown over the About page at /about/stats. Closing it goes back to /about.
function AboutStats() {
  const navigate = useNavigate();
  const closeLink = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    closeLink.current?.focus();

    function handleKeyDown(evt: KeyboardEvent) {
      if (evt.key === 'Escape') navigate('/about');
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [navigate]);

  function handleBackdropClick(evt: React.MouseEvent<HTMLDivElement>) {
    if (evt.target === evt.currentTarget) navigate('/about');
  }

  return (
    <div className="stats-backdrop" onClick={handleBackdropClick}>
      <div
        className="stats-overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="stats-title"
      >
        <Link
          to="/about"
          className="stats-close"
          aria-label="Close stats"
          ref={closeLink}
        >
          ×
        </Link>
        <h2 id="stats-title" className="section-title">
          Stats
        </h2>
        <ul className="stats-list">
          {STATS.map((stat, idx) => {
            return <li key={idx}>{stat}</li>;
          })}
        </ul>
        <h3 id="stats-links-title" className="stats-links-title">Links</h3>
        <ul className="stats-links" aria-labelledby="stats-links-title">
          {STATS_LINKS.map((link) => (
            <li key={link.href}>
              <a
                className="stats-link"
                target="_blank"
                rel="noreferrer"
                href={link.href}
              >
                {link.label}
              </a>{' '}
              <a
                className="archive-link"
                target="_blank"
                rel="noreferrer"
                href={archiveUrl(link.href)}
                title={`Archived copy of ${link.label} on archive.org`}
              >
                archived
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default AboutStats;
