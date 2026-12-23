import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SiteContentContainer } from '..';
import { useAuth } from '../Auth';
import applyChange from './applyChange';
import DealCard from './DealCard';
import SiteStatus from './SiteStatus';
import { buildReport, errorMessage, getStatus, getTodaysReport, type Report, type TaskStatus } from './dealsApi';
import { formatDay, isToday } from './format';
import '../../css/deals.css';

export default function DealsReport() {
  const { token } = useAuth();
  // undefined while loading; null if there has never been a report.
  const [report, setReport] = useState<Report | null>();
  const [tasks, setTasks] = useState<TaskStatus[]>();
  const [error, setError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [building, setBuilding] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { document.title = 'Deals - Matthew Pelnik'; }, []);

  useEffect(() => {
    let active = true;
    async function loadReport() {
      try {
        const result = await getTodaysReport(token);
        if (active) setReport(result.report);
      } catch (cause) {
        if (active) setError(errorMessage(cause));
      }
    }
    async function loadStatus() {
      try {
        const result = await getStatus(token);
        if (active) setTasks(result.tasks);
      } catch (cause) {
        if (active) setStatusError(errorMessage(cause));
      }
    }
    void loadReport();
    void loadStatus();
    return () => { active = false; };
  }, [token]);

  const listings = report?.listings ?? [];
  const unrated = listings.filter(({ vote, ignoredAt }) => !vote && !ignoredAt).length;

  async function makeReport() {
    setConfirming(false);
    setBuilding(true);
    setError('');
    setMessage('');
    try {
      const result = await buildReport(token);
      if (result.report && result.report.id !== report?.id) heading.current?.scrollIntoView();
      else setMessage('Nothing new to show yet.');
      setReport(result.report);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBuilding(false);
    }
  }

  return (
    <SiteContentContainer>
      <div className="deals-page">
        <div className="deals-heading">
          <h1 ref={heading}>Deals</h1>
          <Link to="/deals/all">All listings</Link>
        </div>
        {tasks && <SiteStatus tasks={tasks} />}
        {statusError && <p role="alert" className="deal-error">Collection status: {statusError}</p>}
        {report && (
          <p>Report for {formatDay(report.createdAt)}{!isToday(report.createdAt) && '. Nothing new has come in since'}.</p>
        )}
        {report === undefined && !error && <p>Loading…</p>}
        {report === null && <p>Nothing to show yet.</p>}
        {report !== undefined && (
          <div className="deals-bar">
            {listings.length > 0 && <p>{listings.length - unrated} of {listings.length} rated</p>}
            {!confirming && (
              <button type="button" disabled={building} onClick={() => (unrated ? setConfirming(true) : makeReport())}>
                New report
              </button>
            )}
            {confirming && (
              <div role="group" aria-label="New report" className="deals-confirm">
                <p>{unrated} not rated. You can still find them in All listings, under Unrated.</p>
                <button type="button" onClick={makeReport}>Make a new report</button>
                <button type="button" onClick={() => setConfirming(false)}>Cancel</button>
              </div>
            )}
          </div>
        )}
        {error && <p role="alert" className="deal-error">{error}</p>}
        <p role="status">{message}</p>
        {listings.map((listing) => (
          <DealCard key={listing.id} listing={listing} token={token} pickedAs={listing.pickedAs} restoreLabel="Undo"
            onChange={(target, change) => setReport((current) => current && {
              ...current, listings: applyChange(current.listings, target, change),
            })} />
        ))}
      </div>
    </SiteContentContainer>
  );
}
