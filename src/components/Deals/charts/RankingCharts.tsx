import React from 'react';
import type { DealsStats } from '../dealsApi';
import { ENOUGH_VOTES } from './BarTable';
import ShareLines, { type SharePoint } from './ShareLines';
import { formatShare, type Series } from './series';

const PICKS: Series[] = [
  { key: 'top', label: 'Top', color: '#257de0' },
  { key: 'uncertain', label: 'Uncertain', color: '#00b894' },
  { key: 'random', label: 'Random', color: '#f47230' },
];
const RANKINGS: Series[] = [
  { key: 'claude', label: "Claude's rating", color: '#f47230' },
  { key: 'model', label: 'The model', color: '#257de0' },
];

export function PickChart({ title, note, weeks, votes, picks = PICKS.map(({ key }) => key) }: {
  title: string; note: string; weeks: string[]; votes: DealsStats['votesByPick']; picks?: string[];
}) {
  const points: SharePoint[] = weeks.map((week) => ({
    bucket: week,
    shares: Object.fromEntries(votes.filter((row) => row.week === week).map((row) => [row.pickedAs, {
      value: row.up / row.votes, text: `${formatShare(row.up / row.votes)} of ${row.votes}`, faint: row.votes < ENOUGH_VOTES,
    }])),
  }));
  return (
    <ShareLines title={title} unit="week" points={points} series={PICKS.filter(({ key }) => picks.includes(key))}
      note={`${note} Faded points have fewer than ${ENOUGH_VOTES} votes.`} />
  );
}

export function AccuracyChart({ title, note, accuracy }: { title: string; note: string; accuracy: DealsStats['accuracy'] }) {
  const points: SharePoint[] = accuracy.map(({ day, claude, model }) => ({
    bucket: day,
    shares: {
      ...(claude !== null && { claude: { value: claude, text: claude.toFixed(2) } }),
      ...(model !== null && { model: { value: model, text: model.toFixed(2) } }),
    },
  }));
  return (
    <ShareLines title={title} note={note} unit="day" points={points} series={RANKINGS}
      format={(value) => value.toFixed(2)} reference={{ value: 0.5, label: 'Coin flip: 0.5' }} />
  );
}
