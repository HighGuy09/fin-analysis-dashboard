import { BarChart2, DollarSign, TrendingUp, TrendingDown, Activity, Scale, Percent, AlertTriangle } from 'lucide-react';
import type { StockData } from '../services/financialData';
import { formatMarketCap, formatVolume } from '../services/financialData';

interface MetricsGridProps {
  data: StockData;
}

const NA = <span className="text-slate-500 text-base">Not Found</span>;

function fmt(val: number | null | undefined, suffix = '', decimals = 1, prefix = ''): React.ReactNode {
  if (val == null) return NA;
  return `${prefix}${val.toFixed(decimals)}${suffix}`;
}

function MetricCard({ icon, label, value, sub, valueColor }: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  valueColor?: string;
  sub?: React.ReactNode;
}) {
  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 flex flex-col gap-2.5">
      <div className="flex items-center gap-2 text-slate-500">
        {icon}
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
      </div>
      <p className={`font-bold text-xl font-mono ${valueColor ?? 'text-white'}`}>{value}</p>
      {sub && <div>{sub}</div>}
    </div>
  );
}

function GrowthCard({ label, value, subLabel }: {
  label: string; value: number | null; subLabel?: string;
}) {
  const isUp = value != null && value >= 0;
  const color = value == null ? '' : isUp ? 'text-emerald-400' : 'text-red-400';

  return (
    <MetricCard
      icon={isUp ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
      label={label}
      value={value == null ? NA : `${isUp ? '+' : ''}${value.toFixed(1)}%`}
      valueColor={color}
      sub={
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {value != null && (
            <span className={`text-xs px-2 py-0.5 rounded-full ${isUp ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
              {isUp ? 'Growth' : 'Decline'}
            </span>
          )}
          {subLabel && <span className="text-xs text-slate-500">{subLabel}</span>}
        </div>
      }
    />
  );
}

export default function MetricsGrid({ data }: MetricsGridProps) {
  const f = data.fundamentals;

  const has52w = f.week52Low != null && f.week52High != null;
  const range = has52w ? f.week52High! - f.week52Low! : 0;
  const pos = has52w && range > 0
    ? Math.max(0, Math.min(100, ((data.price - f.week52Low!) / range) * 100))
    : null;

  const week52Sub = has52w ? (
    <div className="space-y-1">
      <div className="relative h-1.5 bg-slate-700 rounded-full overflow-hidden">
        <div
          className="absolute inset-y-0 left-0 bg-gradient-to-r from-blue-500 to-emerald-500 rounded-full"
          style={{ width: `${pos ?? 50}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-slate-500">
        <span>${f.week52Low!.toFixed(2)}</span>
        <span>${f.week52High!.toFixed(2)}</span>
      </div>
    </div>
  ) : undefined;

  const earningsLabel = f.earningsGrowth != null
    ? `EPS YoY: ${f.earningsGrowth >= 0 ? '+' : ''}${f.earningsGrowth.toFixed(1)}%`
    : undefined;

  return (
    <div>
      <h2 className="text-white font-semibold text-base mb-3">Key Fundamentals</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">

        <div className="col-span-2 sm:col-span-1 xl:col-span-2">
          <MetricCard
            icon={<Activity size={14} />}
            label="52-Week Range"
            value={has52w ? `$${data.price.toFixed(2)}` : NA}
            sub={week52Sub}
          />
        </div>

        <MetricCard
          icon={<BarChart2 size={14} />}
          label="Avg. Volume"
          value={f.avgVolume != null ? `${formatVolume(f.avgVolume)}/day` : NA}
        />

        <MetricCard
          icon={<DollarSign size={14} />}
          label="Market Cap"
          value={formatMarketCap(f.marketCap)}
        />

        {/* P/E TTM */}
        <MetricCard
          icon={<Scale size={14} />}
          label="P/E (TTM)"
          value={fmt(f.peRatio, 'x')}
          sub={
            f.trailingEps != null
              ? <span className="text-xs text-slate-500">EPS: <span className="text-slate-300 font-mono">${f.trailingEps.toFixed(2)}</span></span>
              : undefined
          }
        />

        {/* Forward P/E — guidance-driven */}
        <MetricCard
          icon={<Scale size={14} />}
          label="Fwd P/E (guidance)"
          value={fmt(f.currYearPE, 'x')}
          sub={
            <div className="space-y-1">
              {f.nextYearPE != null && (
                <div className="text-xs text-slate-500">
                  NTY: <span className="text-slate-300 font-mono">{f.nextYearPE.toFixed(1)}x</span>
                  {f.nextYearEps != null && <span className="text-slate-600"> (${f.nextYearEps.toFixed(2)})</span>}
                </div>
              )}
              {f.epsRevision30d != null && (
                <div className={`text-xs font-medium ${f.epsRevision30d >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  Est. {f.epsRevision30d >= 0 ? '▲' : '▼'} {Math.abs(f.epsRevision30d).toFixed(2)}% in 30d
                </div>
              )}
            </div>
          }
        />

        <GrowthCard
          label="Rev. Growth"
          value={f.revenueGrowth}
          subLabel={earningsLabel}
        />

        <MetricCard
          icon={<Percent size={14} />}
          label="Profit Margin"
          value={fmt(f.profitMargin, '%')}
          valueColor={
            f.profitMargin == null ? '' :
            f.profitMargin >= 0 ? 'text-emerald-400' : 'text-red-400'
          }
        />
      </div>

      {/* Row 2 — Alpha Vantage valuation extras */}
      {(f.forwardPE != null || f.pegRatio != null || f.beta != null || f.evToEbitda != null || f.evToRevenue != null || f.priceToBook != null) && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-3">
          <MetricCard
            icon={<Scale size={14} />}
            label="Fwd P/E (consensus)"
            value={fmt(f.forwardPE, 'x')}
            sub={<span className="text-xs text-slate-500">Analyst consensus · AV</span>}
          />
          <MetricCard
            icon={<Scale size={14} />}
            label="PEG Ratio"
            value={fmt(f.pegRatio, 'x', 2)}
            sub={<span className="text-xs text-slate-500">{f.pegRatio != null ? (f.pegRatio < 1 ? 'Potentially undervalued' : f.pegRatio < 2 ? 'Fairly valued' : 'Growth priced in') : ''}</span>}
          />
          <MetricCard
            icon={<Activity size={14} />}
            label="Beta"
            value={fmt(f.beta, '', 2)}
            sub={<span className="text-xs text-slate-500">{f.beta != null ? (f.beta > 1.5 ? 'High volatility' : f.beta > 1 ? 'Above market' : f.beta > 0 ? 'Below market' : 'Inverse') : ''}</span>}
          />
          <MetricCard
            icon={<DollarSign size={14} />}
            label="EV / EBITDA"
            value={fmt(f.evToEbitda, 'x', 1)}
          />
          <MetricCard
            icon={<DollarSign size={14} />}
            label="EV / Revenue"
            value={fmt(f.evToRevenue, 'x', 2)}
          />
          <MetricCard
            icon={<BarChart2 size={14} />}
            label="Price / Book"
            value={fmt(f.priceToBook, 'x', 2)}
          />
        </div>
      )}

      {/* Row 3 — Short interest */}
      {(f.shortPctFloat != null || f.shortRatio != null) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
          <MetricCard
            icon={<AlertTriangle size={14} />}
            label="Short % Float"
            value={fmt(f.shortPctFloat, '%', 2)}
            valueColor={
              f.shortPctFloat == null ? '' :
              f.shortPctFloat > 20 ? 'text-red-400' :
              f.shortPctFloat > 10 ? 'text-amber-400' :
              'text-white'
            }
            sub={
              f.shortPctFloat != null
                ? <span className="text-xs text-slate-500">{f.shortPctFloat > 20 ? 'Very high — squeeze risk' : f.shortPctFloat > 10 ? 'Elevated short interest' : 'Normal short interest'}</span>
                : undefined
            }
          />
          <MetricCard
            icon={<BarChart2 size={14} />}
            label="Days to Cover"
            value={fmt(f.shortRatio, 'd', 1)}
            sub={<span className="text-xs text-slate-500">Shares short / avg daily vol</span>}
          />
          {f.sharesShort != null && (
            <MetricCard
              icon={<BarChart2 size={14} />}
              label="Shares Short"
              value={`${f.sharesShort.toFixed(1)}M`}
              sub={
                f.sharesShortPrior != null
                  ? (() => {
                      const delta = f.sharesShort! - f.sharesShortPrior!;
                      const isInc = delta >= 0;
                      return (
                        <span className={`text-xs ${isInc ? 'text-red-400' : 'text-emerald-400'}`}>
                          {isInc ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}M vs prior month
                        </span>
                      );
                    })()
                  : undefined
              }
            />
          )}
        </div>
      )}
    </div>
  );
}
