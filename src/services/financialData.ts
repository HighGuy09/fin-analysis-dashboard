// Financial Data Service — live only (yfinance + Finnhub via FastAPI backend).
// All fields are nullable; the UI renders "Not Found" for anything missing.

const API_BASE = import.meta.env.DEV ? 'http://localhost:8000' : '';

export interface PriceTargets {
  median: number | null;
  max: number | null;
  min: number | null;
  analystCount: number;
}

export interface VolumeMonth {
  month: string;
  buyVolume: number;
  sellVolume: number;
  totalVolume: number;
}

export interface PricePoint {
  date: string;
  price: number;
  stockRel: number | null;
  spyRel: number | null;
}

export interface EarningsQuarter {
  quarter: string;
  reported: number | null;
  estimated: number | null;
  surprisePct: number | null;
  beat: boolean;
}

export interface AnalystRatings {
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}

export interface FundamentalMetrics {
  week52Low: number | null;
  week52High: number | null;
  avgVolume: number | null;       // daily, millions
  marketCap: number | null;       // billions
  peRatio: number | null;         // trailing twelve months
  trailingEps: number | null;
  // Guidance-based forward estimates from eps_trend (updated each earnings call)
  currYearEps: number | null;
  nextYearEps: number | null;
  currYearPE: number | null;
  nextYearPE: number | null;
  epsRevision30d: number | null;
  revenueGrowth: number | null;
  earningsGrowth: number | null;
  profitMargin: number | null;
  // Short interest
  shortPctFloat: number | null;   // % of float shorted
  sharesShort: number | null;     // millions
  sharesShortPrior: number | null;
  shortRatio: number | null;      // days to cover
  // Alpha Vantage extras
  forwardPE: number | null;
  pegRatio: number | null;
  beta: number | null;
  evToEbitda: number | null;
  evToRevenue: number | null;
  priceToBook: number | null;
}

export interface FairValueData {
  dcf: number | null;
  dcfInputs?: { fcfPerShare: number; wacc: number; growthStage1: number; growthStage2: number; terminalGrowth: number };
  graham: number | null;
  lynch: number | null;
  evEbitda: number | null;
  evEbitdaMultiple?: number;
  actualEvEbitda?: number | null;
  ddm: number | null;
  ddmInputs?: { divPerShare: number; sustainableGrowth: number };
  impliedGrowth: number | null;
  expectedGrowth: number | null;
  sensitivityGrid?: { wacc: number; growth: number; value: number }[];
  composite: number | null;
  compositeUpside: number | null;
  low: number | null;
  high: number | null;
}

export interface StockData {
  ticker: string;
  companyName: string;
  price: number;
  change: number;
  changePct: number;
  priceTargets: PriceTargets;
  priceChart: PricePoint[];
  volumeHistory: VolumeMonth[];
  earningsHistory: EarningsQuarter[];
  nextEarningsDate: string | null;
  fundamentals: FundamentalMetrics;
  analystRatings: AnalystRatings | null;
  fairValue: FairValueData | null;
  sector: string;
  lastUpdated: string;
}

function mapApiResponse(raw: Record<string, any>): StockData {
  const f = raw.fundamentals ?? {};
  const pt = raw.priceTargets ?? {};
  return {
    ticker: raw.ticker,
    companyName: raw.companyName,
    price: raw.price,
    change: raw.change,
    changePct: raw.changePct,
    sector: raw.sector ?? 'Equity',
    lastUpdated: raw.lastUpdated ?? new Date().toLocaleString(),
    priceTargets: {
      median:       pt.median       ?? null,
      max:          pt.max          ?? null,
      min:          pt.min          ?? null,
      analystCount: pt.analystCount ?? 0,
    },
    priceChart: raw.priceChart ?? [],
    volumeHistory: raw.volumeHistory ?? [],
    earningsHistory: raw.earningsHistory ?? [],
    nextEarningsDate: raw.nextEarningsDate ?? null,
    fundamentals: {
      week52Low:        f.week52Low          ?? null,
      week52High:       f.week52High         ?? null,
      avgVolume:        f.avgVolumeMillion   ?? null,
      marketCap:        f.marketCapBillions  ?? null,
      peRatio:          f.peRatio            ?? null,
      trailingEps:      f.trailingEps        ?? null,
      currYearEps:      f.currYearEps        ?? null,
      nextYearEps:      f.nextYearEps        ?? null,
      currYearPE:       f.currYearPE         ?? null,
      nextYearPE:       f.nextYearPE         ?? null,
      epsRevision30d:   f.epsRevision30d     ?? null,
      revenueGrowth:    f.revenueGrowth      ?? null,
      earningsGrowth:   f.earningsGrowth     ?? null,
      profitMargin:     f.profitMargin       ?? null,
      shortPctFloat:    f.shortPctFloat      ?? null,
      sharesShort:      f.sharesShort        ?? null,
      sharesShortPrior: f.sharesShortPrior   ?? null,
      shortRatio:       f.shortRatio         ?? null,
      forwardPE:        f.forwardPE          ?? null,
      pegRatio:         f.pegRatio           ?? null,
      beta:             f.beta               ?? null,
      evToEbitda:       f.evToEbitda         ?? null,
      evToRevenue:      f.evToRevenue        ?? null,
      priceToBook:      f.priceToBook        ?? null,
    },
    analystRatings: raw.analystRatings ?? null,
    fairValue: raw.fairValue && Object.keys(raw.fairValue).length > 0 ? raw.fairValue : null,
  };
}

export async function fetchStockData(ticker: string): Promise<StockData> {
  const res = await fetch(`${API_BASE}/api/stock/${ticker.toUpperCase()}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail ?? `HTTP ${res.status}`);
  }
  return mapApiResponse(await res.json());
}

// ── Formatting helpers ────────────────────────────────────────────────────────

export function formatMarketCap(billions: number | null): string {
  if (billions == null) return 'N/A';
  if (billions >= 1000) return `$${(billions / 1000).toFixed(2)}T`;
  if (billions >= 1)    return `$${billions.toFixed(0)}B`;
  return `$${(billions * 1000).toFixed(0)}M`;
}

export function formatVolume(millions: number | null): string {
  if (millions == null) return 'N/A';
  if (millions >= 1000) return `${(millions / 1000).toFixed(2)}B`;
  return `${millions.toFixed(1)}M`;
}

export function upsidePct(current: number, target: number | null): number | null {
  if (target == null) return null;
  return ((target - current) / current) * 100;
}

// ── Search history (localStorage) ───────────────────────────────────────────

const HISTORY_KEY = 'finsignal_history';
const MAX_HISTORY = 8;

export function getSearchHistory(): string[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function addToHistory(ticker: string): void {
  try {
    const h = getSearchHistory().filter(t => t !== ticker);
    h.unshift(ticker);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, MAX_HISTORY)));
  } catch { /* ignore */ }
}

// ── CSV export ───────────────────────────────────────────────────────────────

export function exportToCSV(data: StockData): void {
  const f = data.fundamentals;
  const rows: [string, string | number | null][] = [
    ['Ticker', data.ticker],
    ['Company', data.companyName],
    ['Price', data.price],
    ['Change', data.change],
    ['Change %', data.changePct],
    ['Sector', data.sector],
    ['Market Cap (B)', f.marketCap],
    ['P/E (TTM)', f.peRatio],
    ['Trailing EPS', f.trailingEps],
    ['Curr Year P/E', f.currYearPE],
    ['Next Year P/E', f.nextYearPE],
    ['EPS Revision 30d %', f.epsRevision30d],
    ['Revenue Growth %', f.revenueGrowth],
    ['Earnings Growth %', f.earningsGrowth],
    ['Profit Margin %', f.profitMargin],
    ['Short % Float', f.shortPctFloat],
    ['Short Ratio (days)', f.shortRatio],
    ['Forward P/E (AV)', f.forwardPE],
    ['PEG Ratio', f.pegRatio],
    ['Beta', f.beta],
    ['EV/EBITDA', f.evToEbitda],
    ['EV/Revenue', f.evToRevenue],
    ['Price/Book', f.priceToBook],
    ['Analyst Target Median', data.priceTargets.median],
    ['Analyst Target High', data.priceTargets.max],
    ['Analyst Target Low', data.priceTargets.min],
    ['Analyst Count', data.priceTargets.analystCount],
    ['Next Earnings Date', data.nextEarningsDate],
  ];

  const csv = rows.map(([k, v]) => `"${k}","${v ?? ''}"`).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.ticker}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
