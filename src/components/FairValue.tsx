import { useState } from 'react';
import { Scale, Info, ChevronDown, ChevronUp } from 'lucide-react';
import type { FairValueData } from '../services/financialData';

interface FairValueProps {
  data: FairValueData;
  currentPrice: number;
  ticker: string;
}

interface Model {
  key: keyof FairValueData;
  label: string;
  tooltip: string;
}

const MODELS: Model[] = [
  {
    key: 'dcf',
    label: '2-Stage DCF',
    tooltip: 'Discounted cash flow: projects FCF at stage-1 growth (yrs 1–5) then half that rate (yrs 6–10), discounts at WACC (risk-free 4.5% + beta × 5.5%), adds terminal value at 3% perpetual growth. Adjusted for net debt.',
  },
  {
    key: 'graham',
    label: 'Graham Number',
    tooltip: '√(22.5 × EPS × Book Value/Share). Benjamin Graham\'s maximum price for a defensive investor. Downweighted in composite for asset-light businesses with high P/B.',
  },
  {
    key: 'lynch',
    label: 'PEG = 1 (Lynch)',
    tooltip: 'Peter Lynch: a stock is fairly valued when P/E equals its EPS growth rate. Fair Price = Fwd EPS × min(growth%, 30). Downweighted in composite when growth > 30%.',
  },
  {
    key: 'evEbitda',
    label: 'EV/EBITDA',
    tooltip: 'Back-solves equity value using a sector-specific benchmark multiple (e.g. Tech 22×, Healthcare 18×, Energy 10×). Equity = EBITDA × target multiple − net debt, divided by shares.',
  },
  {
    key: 'ddm',
    label: 'DDM',
    tooltip: 'Gordon Growth Model (dividend discount). Fair Price = Div₁ / (WACC − g), where g = ROE × earnings retention rate. Only shown for dividend-paying stocks.',
  },
];

function pct(estimate: number | null, price: number): number | null {
  if (estimate == null) return null;
  return ((estimate - price) / price) * 100;
}

function UpDownBadge({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
      up ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
    }`}>
      {up ? '+' : ''}{value.toFixed(1)}%
    </span>
  );
}

function Tooltip({ text }: { text: string }) {
  return (
    <div className="group relative inline-flex">
      <Info size={12} className="text-slate-600 cursor-help hover:text-slate-400 transition-colors" />
      <div className="absolute left-4 top-0 z-30 hidden group-hover:block w-60 bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-300 leading-relaxed shadow-2xl pointer-events-none">
        {text}
      </div>
    </div>
  );
}

export default function FairValue({ data, currentPrice, ticker }: FairValueProps) {
  const [showSensitivity, setShowSensitivity] = useState(false);

  const hasAny = MODELS.some(m => data[m.key] != null);
  if (!hasAny) return null;

  const low  = data.low  ?? currentPrice;
  const high = data.high ?? currentPrice;
  const range = high - low;

  const pricePos = range > 0
    ? Math.max(0, Math.min(100, ((currentPrice - low) / range) * 100))
    : 50;
  const compPos = data.composite != null && range > 0
    ? Math.max(0, Math.min(100, ((data.composite - low) / range) * 100))
    : null;

  const isUndervalued = data.composite != null && data.composite > currentPrice;
  const upside = data.compositeUpside ?? 0;

  // Implied vs expected growth signal
  const impliedVsExpected = data.impliedGrowth != null && data.expectedGrowth != null
    ? data.impliedGrowth - data.expectedGrowth : null;

  // Sensitivity grid — deduplicate unique growth/wacc values
  const grid = data.sensitivityGrid ?? [];
  const waccs   = [...new Set(grid.map(r => r.wacc))].sort((a, b) => a - b);
  const growths = [...new Set(grid.map(r => r.growth))].sort((a, b) => a - b);

  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5 space-y-5">

      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-white font-semibold text-base flex items-center gap-2">
            <Scale size={15} className="text-blue-400" />
            Intrinsic Value Estimates
          </h2>
          <p className="text-slate-500 text-xs mt-0.5">
            Multi-model · weighted composite · sector-aware
          </p>
        </div>
        {data.composite != null && (
          <div className="flex flex-col items-end">
            <span className="text-slate-400 text-xs mb-0.5">Weighted composite</span>
            <span className="text-white font-bold font-mono text-xl">${data.composite.toFixed(2)}</span>
            {data.compositeUpside != null && (
              <div className="flex items-center gap-1.5 mt-0.5">
                <UpDownBadge value={data.compositeUpside} />
                <span className={`text-xs font-medium ${isUndervalued ? 'text-emerald-400' : 'text-red-400'}`}>
                  vs ${currentPrice.toFixed(2)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Implied growth signal ── */}
      {impliedVsExpected != null && (
        <div className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-xs ${
          impliedVsExpected > 5
            ? 'border-emerald-500/25 bg-emerald-500/8 text-emerald-300'
            : impliedVsExpected < -5
            ? 'border-red-500/25 bg-red-500/8 text-red-300'
            : 'border-slate-700 bg-slate-800/50 text-slate-300'
        }`}>
          <div>
            <span className="font-medium">Market-implied growth: </span>
            <span className="font-mono font-semibold">{data.impliedGrowth}%</span>
            <span className="text-slate-500 ml-2">vs analyst estimate</span>
            <span className="font-mono font-semibold ml-1">{data.expectedGrowth}%</span>
          </div>
          <span className={`font-semibold font-mono ${
            impliedVsExpected > 5 ? 'text-emerald-400' :
            impliedVsExpected < -5 ? 'text-red-400' : 'text-slate-400'
          }`}>
            {impliedVsExpected > 5
              ? `Market prices in lower growth than expected — potential upside`
              : impliedVsExpected < -5
              ? `Market prices in higher growth than estimated — stretched valuation`
              : `Implied ≈ estimated — market consensus aligned`}
          </span>
        </div>
      )}

      {/* ── Model rows ── */}
      <div className="space-y-1">
        {MODELS.map(m => {
          const val = data[m.key] as number | null;
          if (val == null && m.key === 'ddm') return null; // hide DDM row if no dividend
          const upd = pct(val, currentPrice);
          return (
            <div key={m.key} className="flex items-center justify-between gap-3 py-2.5 border-b border-slate-800/60 last:border-0">
              <div className="flex items-center gap-2 min-w-[150px]">
                <span className="text-slate-300 text-sm font-medium">{m.label}</span>
                <Tooltip text={m.tooltip} />
              </div>
              {val != null ? (
                <div className="flex items-center gap-3 ml-auto">
                  <span className="text-white font-mono font-semibold text-sm">${val.toFixed(2)}</span>
                  {upd != null && <UpDownBadge value={upd} />}
                </div>
              ) : (
                <span className="text-slate-600 text-sm ml-auto italic">insufficient data</span>
              )}
            </div>
          );
        })}
      </div>

      {/* ── DCF assumptions ── */}
      {data.dcfInputs && (
        <div className="bg-slate-800/40 rounded-xl px-3 py-2.5 text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
          <span className="text-slate-400 font-medium">DCF inputs:</span>
          <span>FCF/sh <span className="text-slate-300">${data.dcfInputs.fcfPerShare}</span></span>
          <span>WACC <span className="text-slate-300">{data.dcfInputs.wacc}%</span></span>
          <span>Growth yr1-5 <span className="text-slate-300">{data.dcfInputs.growthStage1}%</span></span>
          <span>Growth yr6-10 <span className="text-slate-300">{data.dcfInputs.growthStage2}%</span></span>
          <span>Terminal <span className="text-slate-300">{data.dcfInputs.terminalGrowth}%</span></span>
        </div>
      )}

      {/* ── EV/EBITDA context ── */}
      {data.evEbitdaMultiple != null && data.actualEvEbitda != null && (
        <div className="bg-slate-800/40 rounded-xl px-3 py-2.5 text-xs text-slate-500 flex gap-4">
          <span className="text-slate-400 font-medium">EV/EBITDA:</span>
          <span>Sector benchmark <span className="text-slate-300">{data.evEbitdaMultiple}×</span></span>
          <span>Current <span className={`font-mono font-semibold ${
            data.actualEvEbitda > data.evEbitdaMultiple ? 'text-red-400' : 'text-emerald-400'
          }`}>{data.actualEvEbitda}×</span></span>
          <span className={`${data.actualEvEbitda > data.evEbitdaMultiple ? 'text-red-400' : 'text-emerald-400'}`}>
            ({data.actualEvEbitda > data.evEbitdaMultiple ? 'above' : 'below'} benchmark)
          </span>
        </div>
      )}

      {/* ── Range gauge ── */}
      {range > 0 && (
        <div>
          <div className="flex justify-between text-xs text-slate-500 mb-2">
            <span>Model low <span className="text-slate-300 font-mono">${low.toFixed(0)}</span></span>
            <span>Model high <span className="text-slate-300 font-mono">${high.toFixed(0)}</span></span>
          </div>
          <div className="relative h-2 bg-slate-800 rounded-full">
            <div className="absolute inset-0 rounded-full bg-gradient-to-r from-red-500/40 via-amber-500/40 to-emerald-500/40" />
            {compPos != null && (
              <div
                className="absolute top-1/2 -translate-y-1/2 w-px h-4 bg-blue-400/70"
                style={{ left: `${compPos}%` }}
              />
            )}
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-2 border-blue-500 shadow-lg shadow-blue-500/40"
              style={{ left: `calc(${pricePos}% - 6px)` }}
            />
          </div>
          <div className="flex justify-between mt-2 text-xs">
            <span className="text-slate-400">Current <span className="text-white font-mono font-semibold">${currentPrice.toFixed(2)}</span></span>
            {data.composite && (
              <span className="text-slate-400">Composite <span className="text-blue-300 font-mono font-semibold">${data.composite.toFixed(2)}</span></span>
            )}
          </div>
        </div>
      )}

      {/* ── Verdict ── */}
      {data.compositeUpside != null && (
        <div className={`text-center text-xs font-medium py-2.5 rounded-xl border ${
          upside > 20
            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
            : upside > -10
            ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
            : 'bg-red-500/10 text-red-400 border-red-500/20'
        }`}>
          {upside > 20
            ? `${ticker} appears undervalued — ${upside.toFixed(1)}% upside to composite fair value`
            : upside > -10
            ? `${ticker} appears fairly valued near composite estimate`
            : `${ticker} appears overvalued — ${Math.abs(upside).toFixed(1)}% above composite fair value`}
        </div>
      )}

      {/* ── DCF Sensitivity Grid (collapsible) ── */}
      {grid.length > 0 && (
        <div>
          <button
            onClick={() => setShowSensitivity(s => !s)}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
          >
            {showSensitivity ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            DCF sensitivity — WACC vs growth rate
          </button>

          {showSensitivity && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="text-slate-500 text-left py-1 pr-3 font-medium whitespace-nowrap">
                      WACC ↓ / Growth →
                    </th>
                    {growths.map(g => (
                      <th key={g} className={`text-center py-1 px-2 font-medium whitespace-nowrap ${
                        Math.abs(g - (data.dcfInputs?.growthStage1 ?? 0)) < 0.1 ? 'text-blue-400' : 'text-slate-500'
                      }`}>
                        {g.toFixed(1)}%
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {waccs.map(w => (
                    <tr key={w} className="border-t border-slate-800">
                      <td className={`py-1.5 pr-3 font-medium whitespace-nowrap ${
                        Math.abs(w - (data.dcfInputs?.wacc ?? 0)) < 0.1 ? 'text-blue-400' : 'text-slate-500'
                      }`}>
                        {w.toFixed(1)}%
                      </td>
                      {growths.map(g => {
                        const cell = grid.find(r => r.wacc === w && r.growth === g);
                        const val = cell?.value ?? 0;
                        const diff = val - currentPrice;
                        const isBase = Math.abs(w - (data.dcfInputs?.wacc ?? 0)) < 0.1 &&
                                       Math.abs(g - (data.dcfInputs?.growthStage1 ?? 0)) < 0.1;
                        return (
                          <td key={g} className={`text-center py-1.5 px-2 font-mono rounded ${
                            isBase ? 'bg-blue-600/20 text-blue-200 font-semibold' :
                            diff > 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}>
                            ${val.toFixed(0)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-slate-600 text-xs mt-2">Base case highlighted in blue. All values are DCF-only fair value per share.</p>
            </div>
          )}
        </div>
      )}

      <p className="text-slate-600 text-xs">
        Model outputs only — not financial advice. DCF is highly sensitive to growth and discount rate assumptions. Composite uses smart weighting by model reliability for this stock type.
      </p>
    </div>
  );
}
