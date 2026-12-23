import React, { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { fullDay, shortDay } from './charts/series';
import type { RunResult } from './dealsApi';

export const RESULTS: Record<RunResult | 'none', { symbol: string; label: string }> = {
  worked: { symbol: '✓', label: 'worked' },
  problem: { symbol: '!', label: 'had a problem' },
  unfinished: { symbol: '…', label: "didn't finish" },
  running: { symbol: '▸', label: 'running now' },
  none: { symbol: '·', label: 'no run' },
};
const MOVES: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };

export type RunDay = { task: string; day: string };

// One row per task and one square per day. The squares are one stop for the
// Tab key; the arrow keys move between them.
export default function RunCalendar({ days, runDays, selected, onSelect }: {
  days: string[]; runDays: (RunDay & { result: RunResult })[]; selected: RunDay | null; onSelect: (day: RunDay) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const tasks = [...new Set(runDays.map(({ task }) => task))];
  const results = new Map(runDays.map(({ task, day, result }) => [`${task} ${day}`, result]));
  const [current, setCurrent] = useState<[number, number] | null>(null);
  const [row, column] = current && current[0] < tasks.length && current[1] < days.length ? current : [0, days.length - 1];

  // The latest days are at the right end.
  useLayoutEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth;
  }, [days.length]);

  function move(event: KeyboardEvent) {
    const step = MOVES[event.key];
    if (!step) return;
    event.preventDefault();
    const next: [number, number] = [
      Math.min(Math.max(row + step[0], 0), tasks.length - 1), Math.min(Math.max(column + step[1], 0), days.length - 1),
    ];
    setCurrent(next);
    box.current?.querySelector<HTMLButtonElement>(`[data-cell="${next.join('-')}"]`)?.focus();
  }

  if (!tasks.length) return <p>Nothing yet</p>;
  return (
    <>
      <ul className="deals-legend">
        {Object.entries(RESULTS).map(([result, { symbol, label }]) => (
          <li key={result}><span className={`run-square run-${result}`} aria-hidden="true">{symbol}</span>{label}</li>
        ))}
      </ul>
      <div className="deals-table-box" ref={box}>
        <table className="run-calendar">
          <thead>
            <tr>
              <td />
              {days.map((day, index) => (
                <th key={day} scope="col" aria-label={fullDay(day)}>{index % 7 === 0 && <span>{shortDay(day)}</span>}</th>
              ))}
            </tr>
          </thead>
          <tbody onKeyDown={move}>
            {tasks.map((task, taskIndex) => (
              <tr key={task}>
                <th scope="row">{task}</th>
                {days.map((day, dayIndex) => {
                  const result = results.get(`${task} ${day}`) ?? 'none';
                  const label = `${task}, ${fullDay(day)}: ${RESULTS[result].label}`;
                  return (
                    <td key={day}>
                      <button type="button" className={`run-square run-${result}`} aria-label={label} title={label}
                        aria-pressed={selected?.task === task && selected.day === day}
                        data-cell={`${taskIndex}-${dayIndex}`} tabIndex={taskIndex === row && dayIndex === column ? 0 : -1}
                        onClick={() => {
                          setCurrent([taskIndex, dayIndex]);
                          onSelect({ task, day });
                        }}>{RESULTS[result].symbol}</button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
