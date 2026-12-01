import { useState, useRef, useEffect } from 'react';
import { Search, TrendingUp, TrendingDown, RefreshCw, Download, Clock } from 'lucide-react';
import type { StockData } from '../services/financialData';
import { getSearchHistory, addToHistory, exportToCSV } from '../services/financialData';

interface HeaderProps {
  data: StockData | null;
  loading: boolean;
  onSearch: (ticker: string) => void;
}

const DEFAULTS = ['AAPL', 'NVDA', 'MSFT', 'GOOGL', 'AMZN', 'META', 'TSLA', 'JPM'];

export default function Header({ data, loading, onSearch }: HeaderProps) {
  const [input, setInput] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setHistory(getSearchHistory());
  }, []);

  // Cmd+K / Ctrl+K focuses search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const submit = (val: string) => {
    const t = (val || input).trim().toUpperCase();
    if (!t) return;
    addToHistory(t);
    setHistory(getSearchHistory());
    onSearch(t);
    setInput(t);
    setShowSuggestions(false);
  };

  const suggestions = history.length > 0 ? history : DEFAULTS;
  const isUp = data ? data.changePct >= 0 : true;

  return (
    <header className="border-b border-slate-800 bg-[#0d1220] dark:bg-[#0d1220] light:bg-white px-6 py-4 sticky top-0 z-20 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

        {/* Logo */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
            <TrendingUp size={16} className="text-white" />
          </div>
          <span className="text-white font-semibold text-lg tracking-tight">FinSignal</span>
        </div>

        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <div className="flex items-center gap-2 bg-slate-800/60 border border-slate-700 rounded-xl px-3 py-2.5 focus-within:border-blue-500 transition-colors">
            <Search size={15} className="text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value.toUpperCase())}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              onKeyDown={e => e.key === 'Enter' && submit('')}
              placeholder="Ticker — ⌘K"
              className="bg-transparent text-white placeholder-slate-500 text-sm font-mono tracking-wide outline-none w-full"
            />
            {loading && <RefreshCw size={14} className="text-blue-400 animate-spin shrink-0" />}
          </div>

          {showSuggestions && (
            <div className="absolute top-full mt-1 w-full bg-slate-900 border border-slate-700 rounded-xl overflow-hidden shadow-2xl z-30">
              {history.length > 0 && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-800">
                  <Clock size={11} className="text-slate-500" />
                  <span className="text-slate-500 text-xs">Recent</span>
                </div>
              )}
              {suggestions.map(s => (
                <button
                  key={s}
                  className="w-full text-left px-4 py-2 text-sm font-mono text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
                  onMouseDown={() => submit(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right side: price + actions */}
        <div className="flex items-center gap-3">
          {data && (
            <div className="flex items-end gap-3">
              <div>
                <p className="text-xs text-slate-500 mb-0.5">{data.companyName}</p>
                <p className="text-2xl font-bold text-white tracking-tight">
                  ${data.price.toFixed(2)}
                </p>
              </div>
              <div className={`flex items-center gap-1 pb-0.5 text-sm font-semibold ${isUp ? 'text-emerald-400' : 'text-red-400'}`}>
                {isUp ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                <span>{isUp ? '+' : ''}{data.change.toFixed(2)}</span>
                <span className="text-xs opacity-80">({isUp ? '+' : ''}{data.changePct.toFixed(2)}%)</span>
              </div>
            </div>
          )}

          {data && (
            <button
              onClick={() => exportToCSV(data)}
              title="Export to CSV"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <Download size={15} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
