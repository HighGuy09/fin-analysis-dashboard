import type { AnalystRatings } from '../services/financialData';

interface AnalystRatingsProps {
  ratings: AnalystRatings;
}

const BARS = [
  { key: 'strongBuy'  as const, label: 'Strong Buy',  color: 'bg-emerald-500' },
  { key: 'buy'        as const, label: 'Buy',          color: 'bg-emerald-400/70' },
  { key: 'hold'       as const, label: 'Hold',         color: 'bg-slate-500' },
  { key: 'sell'       as const, label: 'Sell',         color: 'bg-red-400/70' },
  { key: 'strongSell' as const, label: 'Strong Sell',  color: 'bg-red-500' },
] as const;

export default function AnalystRatings({ ratings }: AnalystRatingsProps) {
  const total = BARS.reduce((s, b) => s + (ratings[b.key] ?? 0), 0);
  if (total === 0) return null;

  const bullish = (ratings.strongBuy + ratings.buy) / total * 100;

  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-white font-semibold text-base">Analyst Ratings</h2>
          <p className="text-slate-500 text-xs mt-0.5">{total} analysts · via Alpha Vantage</p>
        </div>
        <span className={`text-xs font-semibold px-3 py-1 rounded-full ${
          bullish >= 60 ? 'bg-emerald-500/15 text-emerald-400' :
          bullish >= 40 ? 'bg-slate-700 text-slate-300' :
          'bg-red-500/15 text-red-400'
        }`}>
          {bullish.toFixed(0)}% Bullish
        </span>
      </div>

      {/* Stacked bar */}
      <div className="flex h-2.5 rounded-full overflow-hidden gap-px mb-4">
        {BARS.map(b => {
          const pct = total > 0 ? (ratings[b.key] / total) * 100 : 0;
          return pct > 0 ? (
            <div key={b.key} className={`${b.color} h-full`} style={{ width: `${pct}%` }} />
          ) : null;
        })}
      </div>

      {/* Legend */}
      <div className="grid grid-cols-5 gap-1 text-center">
        {BARS.map(b => (
          <div key={b.key}>
            <p className="text-white font-bold font-mono text-sm">{ratings[b.key]}</p>
            <div className={`h-1 w-4 rounded-full mx-auto my-1 ${b.color}`} />
            <p className="text-slate-500 text-xs leading-tight">{b.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
