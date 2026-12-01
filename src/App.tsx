import { useState, useEffect, useCallback } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import Header from './components/Header';
import PriceChart from './components/PriceChart';
import VolumeChart from './components/VolumeChart';
import PriceTargets from './components/PriceTargets';
import MetricsGrid from './components/MetricsGrid';
import EarningsCard from './components/EarningsCard';
import AnalystRatingsCard from './components/AnalystRatings';
import SkeletonLoader from './components/SkeletonLoader';
import { fetchStockData, addToHistory } from './services/financialData';
import type { StockData } from './services/financialData';

export default function App() {
  const [ticker, setTicker] = useState('AAPL');
  const [data, setData] = useState<StockData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (t: string, keepStale = false) => {
    setLoading(true);
    setError(null);
    if (!keepStale) setData(null);
    try {
      const result = await fetchStockData(t);
      setData(result);
      setTicker(t);
      addToHistory(t);
    } catch (err: any) {
      const msg = err?.message ?? '';
      if (err instanceof TypeError && msg.includes('fetch')) {
        setError('Cannot reach the data server. Run: uvicorn server:app --port 8000');
      } else {
        setError(msg || `"${t}" not found. Check the ticker symbol and try again.`);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(ticker); }, []);

  const handleSearch = (t: string) => load(t, true);

  return (
    <div className="min-h-screen bg-[#0a0e1a] text-slate-100">
      <Header data={data} loading={loading} onSearch={handleSearch} />

      {/* Show skeleton only on first load (no existing data) */}
      {loading && !data && <SkeletonLoader />}

      {error && !loading && (
        <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col items-center gap-3 text-center">
          <AlertCircle size={32} className="text-red-400" />
          <p className="text-red-300 text-base">{error}</p>
        </div>
      )}

      {data && !error && (
        <main className="max-w-7xl mx-auto px-6 py-6 space-y-6 relative">
          {/* Stale-data overlay — spinner over existing content while re-fetching */}
          {loading && (
            <div className="absolute inset-0 z-10 flex items-start justify-center pt-24 pointer-events-none">
              <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-700 rounded-xl px-4 py-2.5 shadow-xl">
                <RefreshCw size={14} className="text-blue-400 animate-spin" />
                <span className="text-slate-300 text-sm">Fetching {ticker}…</span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <span className="text-xs font-medium bg-blue-600/20 text-blue-300 border border-blue-500/20 px-2.5 py-1 rounded-full">
              {data.sector}
            </span>
            <span className="text-xs text-slate-500">Last updated {data.lastUpdated}</span>
          </div>

          {/* Price chart — full width */}
          {data.priceChart.length > 0 && (
            <PriceChart data={data.priceChart} ticker={data.ticker} />
          )}

          {/* Volume + Price Targets side-by-side */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <VolumeChart data={data.volumeHistory} />
            </div>
            <div>
              <PriceTargets data={data} />
            </div>
          </div>

          <MetricsGrid data={data} />

          {/* Earnings + Analyst Ratings side-by-side on wide screens */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <EarningsCard history={data.earningsHistory} nextDate={data.nextEarningsDate} />
            {data.analystRatings && (
              <AnalystRatingsCard ratings={data.analystRatings} />
            )}
          </div>

          {/* Only show analyst ratings full-width if no earnings */}
          {!data.earningsHistory.length && data.analystRatings && (
            <AnalystRatingsCard ratings={data.analystRatings} />
          )}

          <p className="text-center text-slate-600 text-xs pb-4">
            Data sourced from yfinance, Finnhub, and Alpha Vantage
          </p>
        </main>
      )}
    </div>
  );
}
