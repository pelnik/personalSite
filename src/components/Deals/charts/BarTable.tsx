import React from 'react';
import ChartFigure from './ChartFigure';
import { formatShare, type Series } from './series';

// A share of fewer votes than this says little, so it's faded.
export const ENOUGH_VOTES = 10;

// Horizontal bars, as a table with every number showing. With `share`, a last
// column gives the first series as a share of the row.
export default function BarTable({ title, note, heading, rows, series, share }: {
  title: string; note?: string; heading: string; series: Series[]; share?: string;
  rows: { name: string; values: Record<string, number> }[];
}) {
  const most = Math.max(1, ...rows.flatMap(({ values }) => series.map(({ key }) => values[key] ?? 0)));
  return (
    <ChartFigure title={title} note={note} empty={!rows.length} series={series}>
      <table className="deals-table deals-bars">
        <thead>
          <tr>
            <th scope="col">{heading}</th>
            <th scope="col">{series.map(({ label }) => label).join(' and ')}</th>
            {share && <th scope="col">{share}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, values }) => {
            const total = series.reduce((sum, { key }) => sum + (values[key] ?? 0), 0);
            return (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>
                  {series.map(({ key, label, color }) => (
                    <div key={key} className="deals-bar-line">
                      {/* Leaves room for the number beside the longest bar. */}
                      <span style={{ background: color, width: `calc((100% - 3.5rem) * ${(values[key] ?? 0) / most})` }} aria-hidden="true" />
                      {(values[key] ?? 0).toLocaleString('en-US')}
                      {series.length > 1 && <span className="deals-hidden"> {label}</span>}
                    </div>
                  ))}
                </td>
                {share && (
                  <td className={total < ENOUGH_VOTES ? 'deals-faint' : undefined}>
                    {formatShare((values[series[0].key] ?? 0) / total)} of {total}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </ChartFigure>
  );
}
