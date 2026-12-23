import React, { useId, useState, type ReactNode } from 'react';
import type { Series } from './series';

type Props = {
  title: string;
  note?: string;
  empty: boolean;
  series?: Series[];
  // The numbers behind the chart. Left out for a chart that shows them all.
  table?: { columns: string[]; rows: (string | number)[][] };
  children: ReactNode;
};

// A chart's title, legend and "Show numbers" table.
export default function ChartFigure({ title, note, empty, series = [], table, children }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section className="deals-chart" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {note && <p className="deals-chart-note">{note}</p>}
      {empty ? <p>Nothing yet</p> : (
        <>
          {series.length > 1 && (
            <ul className="deals-legend">
              {series.map(({ key, label, color }) => (
                <li key={key}><span style={{ background: color }} aria-hidden="true" />{label}</li>
              ))}
            </ul>
          )}
          {children}
          {table && (
            <>
              <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
                {open ? 'Hide numbers' : 'Show numbers'}
              </button>
              {open && (
                <div className="deals-table-box" tabIndex={0} role="region" aria-label={`${title}, numbers`}>
                  <table className="deals-table">
                    <thead><tr>{table.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
                    <tbody>
                      {table.rows.map(([name, ...cells]) => (
                        <tr key={name}>
                          <th scope="row">{name}</th>
                          {cells.map((cell, index) => <td key={table.columns[index + 1]}>{cell}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
