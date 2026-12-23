import React from 'react';

export default function ChartTooltip({ title, rows }: { title: string; rows: { label: string; color: string; value: string }[] }) {
  return (
    <div className="deals-tooltip">
      <p>{title}</p>
      {rows.map(({ label, color, value }) => (
        <div key={label}><span style={{ background: color }} /><strong>{value}</strong> {label}</div>
      ))}
    </div>
  );
}
