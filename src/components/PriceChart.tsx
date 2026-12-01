import { useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Legend,
} from 'recharts';
import type { PricePoint } from '../services/financialData';

interface PriceChartProps {
  data: PricePoint[];
  ticker: string;
}

type Mode = 'price' | 'relative';

function CustomTooltip({ active, payload, label, mode }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 shadow-2xl text-sm min-w-[160px]">
      <p className="text-slate-400 text-xs mb-2">{label}</p>
      {payload.map((p: any) => (
        <div key={p.dataKey} className="flex items-center gap-2 justify-between">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: p.color }} />
            <span className="text-slate-400 text-xs">{p.name}</span>
          </div>
          <span className="text-white font-mono text-xs font-semibold">
            {mode === 'price'
              ? `$${Number(p.value).toFixed(2)}`
              : `${Number(p.value) >= 0 ? '+' : ''}${Number(p.value).toFixed(2)}%`}
          </span>
        </div>
      ))}
    </div>
  );
}

// Thin every-N-th point so the chart stays fast with ~250 daily points
function thin<T>(arr: T[], maxPoints = 120): T[] {
  if (arr.length <= maxPoints) return arr;
  const step = Math.ceil(arr.length / maxPoints);
  return arr.filter((_, i) => i % step === 0 || i === arr.length - 1);
}

// Show only month labels, spaced reasonably
function tickFormatter(date: string, _index: number, all: string[]): string {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const month = d.toLocaleString('default', { month: 'short' });
  const year  = d.getFullYear();
  // Show year only when it changes
  const idx = all.indexOf(date);
  const prev = idx > 0 ? new Date(all[idx - 1]) : null;
  if (!prev || prev.getFullYear() !== year) return `${month} '${String(year).slice(2)}`;
  return month;
}

export default function PriceChart({ data, ticker }: PriceChartProps) {
  const [mode, setMode] = useState<Mode>('price');

  const hasRelative = data.some(d => d.stockRel != null && d.spyRel != null);
  const thinned = thin(data);
  const dates = thinned.map(d => d.date);

  // Compute y-domain with 5% padding
  const vals = thinned.map(d => mode === 'price' ? d.price : (d.stockRel ?? 0));
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const pad  = (maxV - minV) * 0.08 || 1;
  const domain: [number, number] = [minV - pad, maxV + pad];

  const firstDate = data[0]?.date ?? '';
  const lastDate  = data[data.length - 1]?.date ?? '';

  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5">
      <div className="flex items-start justify-between mb-4 gap-3 flex-wrap">
        <div>
          <h2 className="text-white font-semibold text-base">Price History</h2>
          <p className="text-slate-500 text-xs mt-0.5">
            {firstDate && lastDate ? `${firstDate} → ${lastDate}` : 'Trailing 12 months'}
          </p>
        </div>

        {hasRelative && (
          <div className="flex items-center gap-1 bg-slate-800 rounded-lg p-1">
            <button
              onClick={() => setMode('price')}
              className={`text-xs px-3 py-1 rounded-md transition-colors ${
                mode === 'price' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Price
            </button>
            <button
              onClick={() => setMode('relative')}
              className={`text-xs px-3 py-1 rounded-md transition-colors ${
                mode === 'relative' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              vs SPY
            </button>
          </div>
        )}
      </div>

      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={thinned} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v) => tickFormatter(v, 0, dates)}
            tick={{ fill: '#64748b', fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
            minTickGap={40}
          />
          <YAxis
            domain={domain}
            tickFormatter={v => mode === 'price' ? `$${v.toFixed(0)}` : `${v.toFixed(0)}%`}
            tick={{ fill: '#64748b', fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={56}
          />
          <Tooltip
            content={<CustomTooltip mode={mode} />}
            cursor={{ stroke: '#334155', strokeWidth: 1 }}
          />
          {mode === 'relative' && <ReferenceLine y={0} stroke="#475569" strokeDasharray="4 2" />}
          {mode === 'relative' && hasRelative && (
            <Legend
              wrapperStyle={{ fontSize: 11, color: '#94a3b8', paddingTop: 8 }}
              iconType="circle"
              iconSize={7}
            />
          )}

          {mode === 'price' ? (
            <Line
              type="monotone"
              dataKey="price"
              name={ticker}
              stroke="#3b82f6"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: '#3b82f6' }}
            />
          ) : (
            <>
              <Line
                type="monotone"
                dataKey="stockRel"
                name={ticker}
                stroke="#3b82f6"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, fill: '#3b82f6' }}
              />
              <Line
                type="monotone"
                dataKey="spyRel"
                name="SPY"
                stroke="#94a3b8"
                strokeWidth={1.5}
                strokeDasharray="4 2"
                dot={false}
                activeDot={{ r: 3, fill: '#94a3b8' }}
              />
            </>
          )}
        </LineChart>
      </ResponsiveContainer>

      {mode === 'relative' && hasRelative && (() => {
        const last = data[data.length - 1];
        const alpha = last.stockRel != null && last.spyRel != null
          ? last.stockRel - last.spyRel : null;
        return alpha != null ? (
          <p className="text-xs text-slate-500 mt-2 text-right">
            Alpha vs SPY:{' '}
            <span className={`font-semibold ${alpha >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              {alpha >= 0 ? '+' : ''}{alpha.toFixed(1)}%
            </span>
          </p>
        ) : null;
      })()}
    </div>
  );
}
