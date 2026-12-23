import React from 'react';
import type { TaskStatus } from './dealsApi';
import { formatAgo } from './format';

// A problem counts until a later run finishes without one.
function currentProblem({ lastRun, lastProblem }: TaskStatus) {
  if (lastRun?.problem) return lastRun.problem;
  return lastProblem && (!lastRun || Date.parse(lastProblem.startedAt) > Date.parse(lastRun.finishedAt)) ? lastProblem.problem : null;
}

export default function SiteStatus({ tasks }: { tasks: TaskStatus[] }) {
  if (!tasks.length) return <p>Nothing has been collected yet.</p>;
  return (
    <ul className="deals-status">
      {tasks.map((status) => {
        const { task, lastRun, quiet } = status;
        const problem = currentProblem(status);
        return (
          <li key={task} className={quiet || problem ? 'deals-status-problem' : undefined}>
            <strong>{task}</strong>{' '}
            {lastRun ? `finished ${formatAgo(lastRun.finishedAt)}` : 'has never finished'}
            {lastRun && lastRun.listings !== null && ` with ${lastRun.listings} listings`}
            {quiet && '. Quiet for two days or more'}
            {problem && `. Problem: ${problem}`}
          </li>
        );
      })}
    </ul>
  );
}
