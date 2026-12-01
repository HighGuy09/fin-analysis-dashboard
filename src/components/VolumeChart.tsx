import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer,
} from 'recharts';
import type { VolumeMonth } from '../services/financialData';
import { formatVolume } from '../services/financialData';

interface VolumeChartProps {
  data: VolumeMonth[];
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 shadow-2xl text-sm max-w-xs">
      <p className="text-slate-300 font-semibold mb-2">{label}</p>
      {payload.map((p: any) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: p.fill }} />
          <span className="text-slate-400">{p.name}:</span>
          <span className="text-white font-mono">{formatVolume(p.value)}sh</span>
        </div>
      ))}
      <p className="text-slate-600 text-xs mt-2 leading-snug border-t border-slate-800 pt-2">
        Volume weighted by close position in daily range (Chaikin MFM) — not trade-level classification
      </p>
    </div>
  );
}

export default function VolumeChart({ data }: VolumeChartProps) {
  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5">
      <div className="mb-4">
        <h2 className="text-white font-semibold text-base">Monthly Money-Flow Volume</h2>
        <p className="text-slate-500 text-xs mt-0.5">
          Trailing 12 months · Buying vs. Selling Pressure (Chaikin MFM · millions of shares)
        </p>
      </div>

      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} barCategoryGap="25%" barGap={2}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={v => formatVolume(v)}
            tick={{ fill: '#64748b', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={50}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Legend
            wrapperStyle={{ fontSize: 12, color: '#94a3b8', paddingTop: 8 }}
            iconType="circle"
            iconSize={8}
          />
          <Bar dataKey="buyVolume"  name="Buying Pressure"  fill="#3b82f6" radius={[3, 3, 0, 0]} />
          <Bar dataKey="sellVolume" name="Selling Pressure" fill="#f43f5e" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
