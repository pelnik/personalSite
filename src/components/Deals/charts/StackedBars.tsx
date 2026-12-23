import React from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartFigure from './ChartFigure';
import ChartTooltip from './ChartTooltip';
import { fullDay, shortDay, type Point, type Series } from './series';

export default function StackedBars({ title, note, points, series, unit }: {
  title: string; note?: string; points: Point[]; series: Series[]; unit: 'day' | 'week';
}) {
  const name = (bucket: string) => (unit === 'week' ? `Week of ${shortDay(bucket)}` : fullDay(bucket));
  return (
    <ChartFigure title={title} note={note} empty={!series.length} series={series} table={{
      columns: [unit === 'week' ? 'Week' : 'Day', ...series.map(({ label }) => label)],
      rows: points.map(({ bucket, values }) => [name(bucket), ...series.map(({ key }) => values[key] ?? 0)]).reverse(),
    }}>
      <div className="deals-plot">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#e1e5e8" />
            <XAxis dataKey="bucket" tickFormatter={shortDay} minTickGap={28} tickLine={false} />
            <YAxis allowDecimals={false} width={44} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: '#20282c', fillOpacity: 0.06 }} content={({ active, payload }) => {
              const point = payload?.[0]?.payload as Point | undefined;
              return active && point ? (
                <ChartTooltip title={name(point.bucket)} rows={series.filter(({ key }) => point.values[key])
                  .map(({ key, label, color }) => ({ label, color, value: String(point.values[key]) }))} />
              ) : null;
            }} />
            {series.map(({ key, label, color }) => (
              <Bar key={key} dataKey={(point: Point) => point.values[key] ?? 0} name={label} stackId="all" fill={color}
                stroke="#fff" strokeWidth={1} maxBarSize={24} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartFigure>
  );
}
