import { Calendar, TrendingUp, TrendingDown } from 'lucide-react';
import type { EarningsQuarter } from '../services/financialData';

interface EarningsCardProps {
  history: EarningsQuarter[];
  nextDate: string | null;
}

export default function EarningsCard({ history, nextDate }: EarningsCardProps) {
  if (!history.length && !nextDate) return null;

  const daysUntil = nextDate ? (() => {
    const diff = new Date(nextDate).getTime() - Date.now();
    return Math.ceil(diff / 86_400_000);
  })() : null;

  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div>
          <h2 className="text-white font-semibold text-base flex items-center gap-2">
            <Calendar size={15} className="text-blue-400" />
            Earnings
          </h2>
          <p className="text-slate-500 text-xs mt-0.5">Last 4 quarters · EPS beat/miss</p>
        </div>
        {nextDate && daysUntil != null && (
          <div className={`text-xs font-medium px-3 py-1 rounded-full border ${
            daysUntil <= 14
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
              : 'border-slate-700 bg-slate-800 text-slate-300'
          }`}>
            {daysUntil > 0
              ? `Next: ${nextDate} (${daysUntil}d)`
              : daysUntil === 0
                ? 'Earnings today!'
                : `Next: ${nextDate}`}
          </div>
        )}
      </div>

      {history.length > 0 ? (
        <div className="space-y-2">
          {history.map((q, i) => (
            <div key={i} className="flex items-center justify-between py-2.5 border-b border-slate-800 last:border-0">
              <span className="text-slate-400 text-sm font-mono w-20 shrink-0">{q.quarter}</span>

              <div className="flex items-center gap-4 flex-1 justify-end">
                <div className="text-right text-xs text-slate-500 hidden sm:block">
                  Est <span className="text-slate-300 font-mono">{q.estimated != null ? `$${q.estimated.toFixed(2)}` : '—'}</span>
                </div>
                <div className="text-right text-xs">
                  Actual <span className="text-white font-mono font-semibold">
                    {q.reported != null ? `$${q.reported.toFixed(2)}` : '—'}
                  </span>
                </div>
                {q.surprisePct != null ? (
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 w-20 justify-center ${
                    q.beat
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-red-500/15 text-red-400'
                  }`}>
                    {q.beat ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                    {q.beat ? '+' : ''}{q.surprisePct.toFixed(1)}%
                  </span>
                ) : (
                  <span className="text-slate-600 text-xs w-20 text-center">—</span>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-slate-500 text-xs py-2">No earnings history available</p>
      )}
    </div>
  );
}
