import { Target, TrendingUp, TrendingDown, Users } from 'lucide-react';
import type { StockData } from '../services/financialData';
import { upsidePct } from '../services/financialData';

interface PriceTargetsProps {
  data: StockData;
}

function TargetRow({ label, target, current, color }: {
  label: string; target: number | null; current: number; color: string;
}) {
  const pct = upsidePct(current, target);
  const isUp = pct != null && pct >= 0;

  return (
    <div className="flex items-center justify-between py-3 border-b border-slate-800 last:border-0">
      <div className="flex items-center gap-2">
        <span className={`w-2 h-2 rounded-full ${color}`} />
        <span className="text-slate-400 text-sm">{label}</span>
      </div>
      <div className="flex items-center gap-4">
        <span className="text-white font-mono font-semibold text-sm">
          {target != null ? `$${target.toFixed(2)}` : <span className="text-slate-500">Not Found</span>}
        </span>
        {pct != null ? (
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 ${isUp ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
            {isUp ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {isUp ? '+' : ''}{pct.toFixed(1)}%
          </span>
        ) : (
          <span className="text-xs text-slate-600 px-2 py-0.5">—</span>
        )}
      </div>
    </div>
  );
}

export default function PriceTargets({ data }: PriceTargetsProps) {
  const { price, priceTargets: pt } = data;

  // Gauge only renders when we have all three targets
  const hasTargets = pt.min != null && pt.max != null && pt.median != null;
  const range = hasTargets ? pt.max! - pt.min! : 0;
  const currentPos = hasTargets && range > 0
    ? Math.max(0, Math.min(100, ((price - pt.min!) / range) * 100)) : 50;
  const medianPos = hasTargets && range > 0
    ? Math.max(0, Math.min(100, ((pt.median! - pt.min!) / range) * 100)) : 50;

  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4 h-full">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white font-semibold text-base flex items-center gap-2">
            <Target size={16} className="text-blue-400" />
            Analyst Price Targets
          </h2>
          <p className="text-slate-500 text-xs mt-0.5">
            {pt.analystCount > 0 ? `Consensus from ${pt.analystCount} analysts` : 'No analyst data available'}
          </p>
        </div>
        {pt.analystCount > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-slate-400 bg-slate-800 px-2.5 py-1 rounded-lg">
            <Users size={11} />
            <span>{pt.analystCount} analysts</span>
          </div>
        )}
      </div>

      <div>
        <TargetRow label="Median Target" target={pt.median} current={price} color="bg-blue-400" />
        <TargetRow label="High Target"   target={pt.max}    current={price} color="bg-emerald-400" />
        <TargetRow label="Low Target"    target={pt.min}    current={price} color="bg-red-400" />
      </div>

      {hasTargets ? (
        <div className="mt-auto">
          <div className="flex justify-between text-xs text-slate-500 mb-2">
            <span>Low ${pt.min!.toFixed(0)}</span>
            <span>High ${pt.max!.toFixed(0)}</span>
          </div>
          <div className="relative h-2 bg-slate-800 rounded-full">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-red-500 via-blue-500 to-emerald-500"
              style={{ width: `${currentPos}%` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-px h-4 bg-blue-300/70"
              style={{ left: `${medianPos}%` }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 border-blue-500 shadow-lg shadow-blue-500/40"
              style={{ left: `calc(${currentPos}% - 6px)` }}
            />
          </div>
          <div className="flex justify-between mt-3 text-xs">
            <span className="text-slate-400">Current <span className="text-white font-mono font-semibold">${price.toFixed(2)}</span></span>
            <span className="text-slate-400">Median <span className="text-blue-300 font-mono font-semibold">${pt.median!.toFixed(2)}</span></span>
          </div>
        </div>
      ) : (
        <div className="mt-auto text-center py-3 text-slate-600 text-xs border border-dashed border-slate-800 rounded-xl">
          Gauge unavailable — no analyst targets found
        </div>
      )}
    </div>
  );
}
