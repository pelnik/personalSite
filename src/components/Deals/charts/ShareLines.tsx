import React from 'react';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartFigure from './ChartFigure';
import ChartTooltip from './ChartTooltip';
import { formatShare, shortDay, type Series } from './series';

// `text` is what the tooltip and table say. A faint value rests on too few
// votes to trust.
export type Share = { value: number; text: string; faint?: boolean };
export type SharePoint = { bucket: string; shares: Record<string, Share | undefined> };

// Lines for numbers from 0 to 1.
export default function ShareLines({ title, note, points, series, unit, reference, format = formatShare }: {
  title: string; note?: string; points: SharePoint[]; series: Series[]; unit: 'day' | 'week';
  reference?: { value: number; label: string }; format?: (value: number) => string;
}) {
  const name = (bucket: string) => (unit === 'week' ? `Week of ${shortDay(bucket)}` : shortDay(bucket));
  const filled = points.filter(({ shares }) => Object.keys(shares).length);
  return (
    <ChartFigure title={title} note={note} empty={!filled.length} series={series} table={{
      columns: [unit === 'week' ? 'Week' : 'Day', ...series.map(({ label }) => label)],
      rows: filled.map(({ bucket, shares }) => [name(bucket), ...series.map(({ key }) => shares[key]?.text ?? '–')]).reverse(),
    }}>
      <div className="deals-plot">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#e1e5e8" />
            <XAxis dataKey="bucket" tickFormatter={shortDay} minTickGap={28} tickLine={false} />
            <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickFormatter={format} width={44} axisLine={false} tickLine={false} />
            {reference && (
              <ReferenceLine y={reference.value} stroke="#5a696d" strokeWidth={1.5} strokeDasharray="6 4"
                label={{ value: reference.label, position: 'insideBottomRight', fill: '#46505c', fontSize: 13 }} />
            )}
            <Tooltip content={({ active, payload }) => {
              const point = payload?.[0]?.payload as SharePoint | undefined;
              return active && point ? (
                <ChartTooltip title={name(point.bucket)} rows={series.flatMap(({ key, label, color }) => {
                  const share = point.shares[key];
                  return share ? [{ label, color, value: share.text }] : [];
                })} />
              ) : null;
            }} />
            {series.map(({ key, label, color }) => (
              <Line key={key} dataKey={(point: SharePoint) => point.shares[key]?.value} name={label} stroke={color} strokeWidth={2}
                connectNulls isAnimationActive={false} activeDot={{ r: 6 }}
                dot={({ cx, cy, payload }) => (
                  <circle key={payload.bucket} cx={cx} cy={cy ?? 0} r={cy === null || !payload.shares[key] ? 0 : 5} fill={color}
                    stroke="#fff" strokeWidth={2} opacity={payload.shares[key]?.faint ? 0.4 : 1} />
                )} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartFigure>
  );
}
