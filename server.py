"""
Financial data API:
  • yfinance       — price, fundamentals, volume history, eps_trend, earnings
  • Finnhub        — analyst price targets
  • Alpha Vantage  — ForwardPE, PEG, Beta, EV ratios, analyst rating breakdown

Run: uvicorn server:app --port 8000 --reload
"""
import os
# Must be set before curl_cffi (imported by yfinance) initialises its SSL backend.
# Fixes "TLS connect error: invalid library (0)" on macOS with curl_cffi 0.15.
from dotenv import load_dotenv
load_dotenv()
os.environ.setdefault("CURL_SSL_BACKEND", "openssl")

import math
import httpx
from datetime import datetime, timedelta
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import yfinance as yf
import finnhub

FINNHUB_KEY = os.getenv("FINNHUB_API_KEY", "")
AV_KEY      = os.getenv("ALPHA_VANTAGE_API_KEY", "")
AV_BASE     = "https://www.alphavantage.co/query"

fh = finnhub.Client(api_key=FINNHUB_KEY)

app = FastAPI(title="FinSignal API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


def safe_float(val, default=None):
    try:
        v = float(val)
        return None if (v != v) else v  # NaN check
    except (TypeError, ValueError):
        return default


def fmt_market_cap(val):
    """Return (numeric_billions, display_string)."""
    if val is None:
        return None, "N/A"
    b = val / 1e9
    if b >= 1000:
        return b, f"${b/1000:.2f}T"
    if b >= 1:
        return b, f"${b:.0f}B"
    m = val / 1e6
    return b, f"${m:.0f}M"


def _fair_value(info: dict, price: float, sector: str) -> dict:
    """
    Multi-model intrinsic value with 2-stage DCF, reverse DCF, sector-aware
    EV/EBITDA multiples, smart composite weighting, and sensitivity grid.
    """
    eps          = safe_float(info.get("trailingEps"))
    fwd_eps      = safe_float(info.get("forwardEps"))
    book_ps      = safe_float(info.get("bookValue"))
    fcf_total    = safe_float(info.get("freeCashflow"))
    op_cf        = safe_float(info.get("operatingCashflow"))
    capex        = None  # yfinance doesn't expose capex directly; derive from fcf vs opcf
    shares       = safe_float(info.get("sharesOutstanding"))
    beta         = safe_float(info.get("beta")) or 1.0
    rev_growth   = safe_float(info.get("revenueGrowth")) or 0
    earn_growth  = safe_float(info.get("earningsGrowth")) or rev_growth
    total_debt   = safe_float(info.get("totalDebt"))   or 0
    total_cash   = safe_float(info.get("totalCash"))   or 0
    ebitda       = safe_float(info.get("ebitda"))
    ev_ebitda_actual = safe_float(info.get("enterpriseToEbitda"))
    roe          = safe_float(info.get("returnOnEquity"))
    payout       = safe_float(info.get("payoutRatio")) or 0
    div_rate     = safe_float(info.get("dividendRate")) or 0   # $/share/yr — more reliable than yield
    net_income   = safe_float(info.get("netIncomeToCommon"))

    results: dict = {}

    # ── WACC (risk-free 4.5%, ERP 5.5%) ──────────────────────────────────────
    wacc = 0.045 + beta * 0.055
    wacc = max(0.07, min(wacc, 0.20))

    # ── Growth rates ──────────────────────────────────────────────────────────
    # Stage-1 (years 1-5): blend analyst estimate (fwd EPS implied) + recent revenue growth
    g1_raw  = max(earn_growth, rev_growth)
    g_stage1 = min(max(g1_raw, 0.03), 0.35)   # 3–35%
    # Stage-2 (years 6-10): fade toward GDP
    g_stage2 = min(g_stage1 * 0.5, 0.15)      # half of stage-1, max 15%
    g_term   = 0.03                             # perpetual GDP-level growth

    # ── Sector-aware EV/EBITDA benchmark multiples ───────────────────────────
    SECTOR_MULTIPLES = {
        "technology": 22, "communication services": 18, "consumer cyclical": 14,
        "consumer defensive": 16, "healthcare": 18, "financial services": 12,
        "financials": 12, "industrials": 14, "basic materials": 11,
        "energy": 10, "utilities": 12, "real estate": 20,
    }
    sec_key = (sector or "").lower()
    target_ev_ebitda = next((v for k, v in SECTOR_MULTIPLES.items() if k in sec_key), 15)

    # ── 1. Two-Stage DCF ─────────────────────────────────────────────────────
    # Uses FCF/share; falls back to operating cash flow if FCF unavailable
    base_fcf = fcf_total if (fcf_total and fcf_total > 0) else \
               (op_cf * 0.75 if op_cf and op_cf > 0 else None)

    if base_fcf and shares and shares > 0:
        try:
            fcf_ps = base_fcf / shares
            pv = 0.0
            for yr in range(1, 6):
                pv += fcf_ps * (1 + g_stage1) ** yr / (1 + wacc) ** yr
            fcf_5 = fcf_ps * (1 + g_stage1) ** 5
            for yr in range(6, 11):
                yrs_into_stage2 = yr - 5
                pv += fcf_5 * (1 + g_stage2) ** yrs_into_stage2 / (1 + wacc) ** yr
            fcf_10 = fcf_5 * (1 + g_stage2) ** 5
            tv = fcf_10 * (1 + g_term) / (wacc - g_term)
            pv += tv / (1 + wacc) ** 10
            net_debt_ps = (total_debt - total_cash) / shares
            dcf_val = round(pv - net_debt_ps, 2)
            results["dcf"] = dcf_val if dcf_val > 0 else None
            results["dcfInputs"] = {
                "fcfPerShare": round(fcf_ps, 2),
                "wacc": round(wacc * 100, 1),
                "growthStage1": round(g_stage1 * 100, 1),
                "growthStage2": round(g_stage2 * 100, 1),
                "terminalGrowth": round(g_term * 100, 1),
            }
        except Exception:
            results["dcf"] = None

    # ── 2. Graham Number ─────────────────────────────────────────────────────
    if eps and book_ps and eps > 0 and book_ps > 0:
        try:
            results["graham"] = round(math.sqrt(22.5 * eps * book_ps), 2)
        except Exception:
            results["graham"] = None

    # ── 3. Peter Lynch / PEG = 1 ─────────────────────────────────────────────
    use_eps = fwd_eps if (fwd_eps and fwd_eps > 0) else eps
    g_pct   = max(earn_growth, rev_growth, 0) * 100
    # Lynch breaks down at very high growth (>30%) — cap at 30x for the multiple
    if use_eps and use_eps > 0 and 3 <= g_pct <= 60:
        lynch_pe = min(g_pct, 30)
        results["lynch"] = round(use_eps * lynch_pe, 2)
    else:
        results["lynch"] = None

    # ── 4. Sector EV/EBITDA back-solve ───────────────────────────────────────
    if ebitda and ebitda > 0 and shares and shares > 0:
        equity_value = ebitda * target_ev_ebitda - (total_debt - total_cash)
        ev_fair = round(equity_value / shares, 2)
        results["evEbitda"] = ev_fair if ev_fair > 0 else None
        results["evEbitdaMultiple"] = target_ev_ebitda
        results["actualEvEbitda"] = round(ev_ebitda_actual, 1) if ev_ebitda_actual else None
    else:
        results["evEbitda"] = None

    # ── 5. Dividend Discount Model (Gordon Growth — only if real dividend payer) ──
    # Use dividendRate ($/sh/yr) directly — yfinance dividendYield is often un-normalized
    if div_rate and div_rate > 0.01 and price and div_rate / price < 0.20 and roe:
        try:
            div_ps = div_rate
            retention = 1 - payout
            g_ddm = min(roe * retention, 0.15)   # sustainable growth = ROE × retention
            if wacc > g_ddm + 0.01:
                ddm_val = round(div_ps * (1 + g_ddm) / (wacc - g_ddm), 2)
                results["ddm"] = ddm_val if ddm_val > 0 else None
                results["ddmInputs"] = {
                    "divPerShare": round(div_ps, 2),
                    "sustainableGrowth": round(g_ddm * 100, 1),
                }
            else:
                results["ddm"] = None
        except Exception:
            results["ddm"] = None

    # ── Reverse DCF: implied growth rate priced in at current price ───────────
    if base_fcf and shares and shares > 0 and price > 0:
        try:
            fcf_ps = base_fcf / shares
            net_debt_ps = (total_debt - total_cash) / shares
            target_equity = price + net_debt_ps  # price we need to justify via PV

            # Binary search for implied growth rate
            lo_g, hi_g = -0.10, 0.60
            for _ in range(60):
                mid_g = (lo_g + hi_g) / 2
                g2 = min(mid_g * 0.5, 0.15)
                pv = 0.0
                for yr in range(1, 6):
                    pv += fcf_ps * (1 + mid_g) ** yr / (1 + wacc) ** yr
                fcf5 = fcf_ps * (1 + mid_g) ** 5
                for yr in range(6, 11):
                    pv += fcf5 * (1 + g2) ** (yr - 5) / (1 + wacc) ** yr
                fcf10 = fcf5 * (1 + g2) ** 5
                tv = fcf10 * (1 + g_term) / (wacc - g_term) / (1 + wacc) ** 10
                pv += tv
                if pv < target_equity:
                    lo_g = mid_g
                else:
                    hi_g = mid_g

            implied_g = (lo_g + hi_g) / 2
            results["impliedGrowth"] = round(implied_g * 100, 1)
            results["expectedGrowth"] = round(g_stage1 * 100, 1)
        except Exception:
            results["impliedGrowth"] = None

    # ── DCF sensitivity grid (3 WACC × 3 growth scenarios) ───────────────────
    if base_fcf and shares and shares > 0:
        try:
            fcf_ps = base_fcf / shares
            net_debt_ps = (total_debt - total_cash) / shares
            grid = []
            wacc_steps   = [wacc - 0.015, wacc, wacc + 0.015]
            growth_steps = [g_stage1 - 0.05, g_stage1, g_stage1 + 0.05]
            for w in wacc_steps:
                for g in growth_steps:
                    w = max(0.06, w); g = min(max(g, 0.01), 0.40)
                    g2 = min(g * 0.5, 0.15)
                    pv = 0.0
                    for yr in range(1, 6):
                        pv += fcf_ps * (1 + g) ** yr / (1 + w) ** yr
                    fcf5 = fcf_ps * (1 + g) ** 5
                    for yr in range(6, 11):
                        pv += fcf5 * (1 + g2) ** (yr - 5) / (1 + w) ** yr
                    fcf10 = fcf5 * (1 + g2) ** 5
                    tv_g = 0.03
                    if w > tv_g + 0.005:
                        pv += fcf10 * (1 + tv_g) / (w - tv_g) / (1 + w) ** 10
                    val = round(pv - net_debt_ps, 2)
                    grid.append({
                        "wacc": round(w * 100, 1),
                        "growth": round(g * 100, 1),
                        "value": val if val > 0 else 0,
                    })
            results["sensitivityGrid"] = grid
        except Exception:
            results["sensitivityGrid"] = []

    # ── Composite: smart-weighted average ────────────────────────────────────
    # Weight by reliability for this stock type:
    # - DCF always included if available (most forward-looking)
    # - Graham excluded for high-PE/negative-book stocks (not applicable)
    # - Lynch excluded if growth > 35% or < 3% (formula breaks down)
    # - DDM only relevant for dividend payers
    # - EV/EBITDA always included
    model_keys = ["dcf", "graham", "lynch", "evEbitda", "ddm"]
    weights = {"dcf": 2.5, "graham": 1.0, "lynch": 1.0, "evEbitda": 2.0, "ddm": 1.5}

    # Downweight Graham if book value is very low relative to price (asset-light)
    if book_ps and price and book_ps > 0 and price / book_ps > 20:
        weights["graham"] = 0.4

    # Downweight Lynch if growth is very high (formula produces unrealistic numbers)
    if g_stage1 > 0.30:
        weights["lynch"] = 0.3

    weighted_sum = 0.0
    weight_total = 0.0
    for k in model_keys:
        v = results.get(k)
        # Sanity cap: exclude any model value more than 5× current price (data error)
        if v is not None and v > 0 and (price is None or v <= price * 5):
            w = weights.get(k, 1.0)
            weighted_sum += v * w
            weight_total += w

    if weight_total > 0:
        composite = round(weighted_sum / weight_total, 2)
        results["composite"] = composite
        results["compositeUpside"] = round((composite / price - 1) * 100, 1) if price else None
        vals = [results[k] for k in model_keys if results.get(k) and results[k] > 0]
        results["low"]  = round(min(vals), 2)
        results["high"] = round(max(vals), 2)
    else:
        results["composite"] = None

    return results


def _normalised_history(hist, base_price: float):
    """Return list of {date, price, relPct} dicts from a history DataFrame."""
    out = []
    for _, row in hist.iterrows():
        dt = row.get("Date") or row.name
        close = safe_float(row.get("Close"))
        if close is None:
            continue
        label = dt.strftime("%Y-%m-%d") if hasattr(dt, "strftime") else str(dt)
        out.append({
            "date": label,
            "price": round(close, 2),
            "relPct": round((close / base_price - 1) * 100, 2) if base_price else None,
        })
    return out


@app.get("/api/stock/{ticker}")
def get_stock(ticker: str):
    t = ticker.upper().strip()

    # ── yfinance ──────────────────────────────────────────────────────────────
    try:
        yf_ticker = yf.Ticker(t)
        info = yf_ticker.info
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"yfinance error: {e}")

    # yfinance returns a minimal stub dict for unknown tickers — check for a
    # real quote by requiring at least a price or a symbol field.
    has_price = info.get("currentPrice") or info.get("regularMarketPrice") or info.get("previousClose")
    if not info or (info.get("quoteType") is None and not has_price):
        raise HTTPException(status_code=404, detail=f"Ticker '{t}' not found on any exchange")

    price = safe_float(info.get("currentPrice") or info.get("regularMarketPrice"))
    prev_close = safe_float(info.get("previousClose") or info.get("regularMarketPreviousClose"))
    change = round(price - prev_close, 2) if price and prev_close else 0.0
    change_pct = round((change / prev_close) * 100, 2) if prev_close else 0.0

    week52_low = safe_float(info.get("fiftyTwoWeekLow"))
    week52_high = safe_float(info.get("fiftyTwoWeekHigh"))
    avg_volume = safe_float(info.get("averageVolume"))  # shares
    mktcap_raw = safe_float(info.get("marketCap"))
    pe_ratio = safe_float(info.get("trailingPE"))
    forward_pe = safe_float(info.get("forwardPE"))

    # Revenue growth: most stable YoY signal, not distorted by one-time items.
    rev_growth = safe_float(info.get("revenueGrowth"))
    if rev_growth is not None:
        rev_growth = round(rev_growth * 100, 1)

    earnings_growth = safe_float(info.get("earningsQuarterlyGrowth") or info.get("earningsGrowth"))
    if earnings_growth is not None:
        earnings_growth = round(earnings_growth * 100, 1)

    trailing_eps = safe_float(info.get("trailingEps"))
    profit_margin = safe_float(info.get("profitMargins"))
    if profit_margin is not None:
        profit_margin = round(profit_margin * 100, 1)

    # Short interest
    short_pct_float = safe_float(info.get("shortPercentOfFloat"))
    if short_pct_float is not None:
        short_pct_float = round(short_pct_float * 100, 2)
    shares_short = safe_float(info.get("sharesShort"))
    shares_short_prior = safe_float(info.get("sharesShortPriorMonth"))
    short_ratio = safe_float(info.get("shortRatio"))  # days to cover

    # ── Forward EPS from company guidance (via eps_trend) ─────────────────────
    curr_year_eps = next_year_eps = None
    curr_year_pe  = next_year_pe  = None
    eps_revision_pct = None
    try:
        trend = yf_ticker.eps_trend
        if trend is not None and not trend.empty:
            def trend_val(period):
                if period in trend.index:
                    return safe_float(trend.loc[period, "current"])
                return None

            curr_year_eps = trend_val("0y")
            next_year_eps = trend_val("+1y")

            if price and curr_year_eps:
                curr_year_pe = round(price / curr_year_eps, 1)
            if price and next_year_eps:
                next_year_pe = round(price / next_year_eps, 1)

            if "0y" in trend.index:
                row = trend.loc["0y"]
                current_est = safe_float(row.get("current"))
                ago_30 = safe_float(row.get("30daysAgo"))
                if current_est and ago_30 and ago_30 != 0:
                    eps_revision_pct = round((current_est - ago_30) / abs(ago_30) * 100, 2)
    except Exception:
        pass

    company_name = info.get("longName") or info.get("shortName") or t
    sector = info.get("sector") or info.get("quoteType") or "Equity"
    _, mktcap_display = fmt_market_cap(mktcap_raw)
    mktcap_billions = mktcap_raw / 1e9 if mktcap_raw else None

    # ── Earnings history: last 4 quarters ────────────────────────────────────
    earnings_history = []
    try:
        # Next earnings date
        cal = yf_ticker.calendar
        next_earnings = None
        if cal is not None:
            if hasattr(cal, "get"):
                ed = cal.get("Earnings Date")
            elif hasattr(cal, "loc"):
                try:
                    ed = cal.loc["Earnings Date"]
                except Exception:
                    ed = None
            else:
                ed = None
            if ed is not None:
                if hasattr(ed, "__iter__") and not isinstance(ed, str):
                    dates = list(ed)
                    if dates:
                        d0 = dates[0]
                        next_earnings = str(d0)[:10] if d0 else None
                else:
                    next_earnings = str(ed)[:10]

        # Past EPS quarters
        qe = yf_ticker.quarterly_earnings
        if qe is not None and not qe.empty:
            qe = qe.reset_index()
            for _, row in qe.tail(4).iterrows():
                quarter = str(row.get("Quarter") or row.iloc[0])
                reported = safe_float(row.get("Reported EPS") or row.get("Actual"))
                estimated = safe_float(row.get("EPS Estimate") or row.get("Estimate"))
                surprise_pct = None
                if reported is not None and estimated is not None and estimated != 0:
                    surprise_pct = round((reported - estimated) / abs(estimated) * 100, 1)
                earnings_history.append({
                    "quarter": quarter,
                    "reported": round(reported, 2) if reported is not None else None,
                    "estimated": round(estimated, 2) if estimated is not None else None,
                    "surprisePct": surprise_pct,
                    "beat": surprise_pct is not None and surprise_pct > 0,
                })
    except Exception:
        pass

    # ── Volume history: trailing 12 months (Chaikin MFM) ─────────────────────
    end = datetime.today()
    start = end - timedelta(days=370)
    hist = yf_ticker.history(start=start.strftime("%Y-%m-%d"), end=end.strftime("%Y-%m-%d"), interval="1d")

    monthly_volume: dict[str, dict] = {}
    price_history_raw = []  # daily closes for price chart

    if not hist.empty:
        hist_reset = hist.reset_index()
        date_col = "Date" if "Date" in hist_reset.columns else hist_reset.columns[0]

        for _, row in hist_reset.iterrows():
            dt = row[date_col]
            if not hasattr(dt, "month"):
                continue
            key   = dt.strftime("%Y-%m")
            label = dt.strftime("%b")
            vol   = safe_float(row.get("Volume"), 0) or 0
            high  = safe_float(row.get("High"),  0) or 0
            low   = safe_float(row.get("Low"),   0) or 0
            close = safe_float(row.get("Close"), 0) or 0

            # Chaikin MFM volume split
            rng   = high - low
            mfm   = ((close - low) - (high - close)) / rng if rng > 0 else 0.0
            mfm   = max(-1.0, min(1.0, mfm))
            buy_frac = (1 + mfm) / 2
            if key not in monthly_volume:
                monthly_volume[key] = {"month": label, "year": dt.year, "buy": 0.0, "sell": 0.0}
            monthly_volume[key]["buy"]  += buy_frac * vol
            monthly_volume[key]["sell"] += (1 - buy_frac) * vol

            # Daily price for chart
            if close > 0:
                price_history_raw.append({"date": dt.strftime("%Y-%m-%d"), "close": close})

    volume_history = []
    keys_sorted = sorted(monthly_volume.keys())[-12:]
    seen_months: dict[str, int] = {}
    for key in keys_sorted:
        m = monthly_volume[key]
        label = m["month"]
        year  = m["year"]
        # Disambiguate duplicate month labels (e.g. two Decembers spanning a year)
        if label in seen_months:
            label = f"{label} '{str(year)[2:]}"
        seen_months[label] = year
        buy_m = round(m["buy"] / 1e6, 2)
        sell_m = round(m["sell"] / 1e6, 2)
        volume_history.append({
            "month": label,
            "buyVolume": buy_m,
            "sellVolume": sell_m,
            "totalVolume": round(buy_m + sell_m, 2),
        })

    # ── Price chart: ticker vs SPY (relative performance) ────────────────────
    # Normalise both series to 100 at the first common date.
    price_chart = []
    try:
        spy_hist = yf.Ticker("SPY").history(
            start=start.strftime("%Y-%m-%d"),
            end=end.strftime("%Y-%m-%d"),
            interval="1d",
        ).reset_index()
        spy_date_col = "Date" if "Date" in spy_hist.columns else spy_hist.columns[0]

        # Build date→close maps
        stock_map = {r["date"]: r["close"] for r in price_history_raw}
        spy_map = {}
        for _, row in spy_hist.iterrows():
            dt = row[spy_date_col]
            c = safe_float(row.get("Close"))
            if hasattr(dt, "strftime") and c:
                spy_map[dt.strftime("%Y-%m-%d")] = c

        common_dates = sorted(set(stock_map) & set(spy_map))
        if common_dates:
            base_stock = stock_map[common_dates[0]]
            base_spy   = spy_map[common_dates[0]]
            for date in common_dates:
                s_close = stock_map[date]
                spy_close = spy_map[date]
                price_chart.append({
                    "date": date,
                    "price": round(s_close, 2),
                    "stockRel": round((s_close / base_stock - 1) * 100, 2),
                    "spyRel":   round((spy_close / base_spy   - 1) * 100, 2),
                })
    except Exception:
        # Fallback: just price, no comparison
        price_chart = [{"date": r["date"], "price": r["close"], "stockRel": None, "spyRel": None}
                       for r in price_history_raw]

    # ── Alpha Vantage: OVERVIEW (valuation ratios + analyst ratings) ──────────
    av = {}
    av_forward_pe   = None
    av_peg          = None
    av_beta         = None
    av_ev_ebitda    = None
    av_ev_revenue   = None
    av_pb           = None
    av_strong_buy   = None
    av_buy          = None
    av_hold         = None
    av_sell         = None
    av_strong_sell  = None
    try:
        if AV_KEY:
            resp = httpx.get(AV_BASE, params={
                "function": "OVERVIEW",
                "symbol": t,
                "apikey": AV_KEY,
            }, timeout=8)
            av = resp.json()
            if "Symbol" in av:
                def av_float(k):
                    v = av.get(k)
                    return safe_float(v) if v not in (None, "None", "-") else None

                av_forward_pe  = av_float("ForwardPE")
                av_peg         = av_float("PEGRatio")
                av_beta        = av_float("Beta")
                av_ev_ebitda   = av_float("EVToEBITDA")
                av_ev_revenue  = av_float("EVToRevenue")
                av_pb          = av_float("PriceToBookRatio")
                av_strong_buy  = int(av.get("AnalystRatingStrongBuy") or 0)
                av_buy         = int(av.get("AnalystRatingBuy") or 0)
                av_hold        = int(av.get("AnalystRatingHold") or 0)
                av_sell        = int(av.get("AnalystRatingSell") or 0)
                av_strong_sell = int(av.get("AnalystRatingStrongSell") or 0)
    except Exception:
        pass

    # ── Finnhub: price targets ────────────────────────────────────────────────
    pt_median = pt_max = pt_min = None
    analyst_count = 0
    try:
        pt_data = fh.price_target(t)
        pt_median = safe_float(pt_data.get("targetMedian") or pt_data.get("targetMean"))
        pt_max = safe_float(pt_data.get("targetHigh"))
        pt_min = safe_float(pt_data.get("targetLow"))
        analyst_count = int(pt_data.get("numberOfAnalysts") or 0)
    except Exception:
        pass

    if pt_median is None:
        pt_median = safe_float(info.get("targetMedianPrice") or info.get("targetMeanPrice"))
        pt_max = safe_float(info.get("targetHighPrice"))
        pt_min = safe_float(info.get("targetLowPrice"))
        analyst_count = int(info.get("numberOfAnalystOpinions") or 0)

    # ── Fair value models ─────────────────────────────────────────────────────
    fair_value = _fair_value(info, price, sector) if price else {}

    return {
        "ticker": t,
        "companyName": company_name,
        "price": price,
        "change": change,
        "changePct": change_pct,
        "sector": sector,
        "lastUpdated": datetime.now().strftime("%b %d, %Y %I:%M %p"),
        "priceTargets": {
            "median": pt_median,
            "max": pt_max,
            "min": pt_min,
            "analystCount": analyst_count,
        },
        "priceChart": price_chart,
        "volumeHistory": volume_history,
        "earningsHistory": earnings_history,
        "nextEarningsDate": next_earnings if earnings_history else None,
        "fundamentals": {
            "week52Low": week52_low,
            "week52High": week52_high,
            "avgVolumeMillion": round(avg_volume / 1e6, 1) if avg_volume else None,
            "marketCapBillions": round(mktcap_billions, 2) if mktcap_billions else None,
            "marketCapDisplay": mktcap_display,
            "peRatio": round(pe_ratio, 1) if pe_ratio else None,
            "trailingEps": trailing_eps,
            "currYearEps": round(curr_year_eps, 2) if curr_year_eps else None,
            "nextYearEps": round(next_year_eps, 2) if next_year_eps else None,
            "currYearPE": curr_year_pe,
            "nextYearPE": next_year_pe,
            "epsRevision30d": eps_revision_pct,
            "revenueGrowth": rev_growth,
            "earningsGrowth": earnings_growth,
            "profitMargin": profit_margin,
            "shortPctFloat": short_pct_float,
            "sharesShort": round(shares_short / 1e6, 1) if shares_short else None,
            "sharesShortPrior": round(shares_short_prior / 1e6, 1) if shares_short_prior else None,
            "shortRatio": round(short_ratio, 1) if short_ratio else None,
            # Alpha Vantage extras
            "forwardPE":   round(av_forward_pe, 1) if av_forward_pe else None,
            "pegRatio":    round(av_peg, 2)        if av_peg        else None,
            "beta":        round(av_beta, 2)       if av_beta       else None,
            "evToEbitda":  round(av_ev_ebitda, 1) if av_ev_ebitda  else None,
            "evToRevenue": round(av_ev_revenue, 2) if av_ev_revenue else None,
            "priceToBook": round(av_pb, 2)         if av_pb         else None,
        },
        "fairValue": fair_value,
        "analystRatings": {
            "strongBuy":   av_strong_buy,
            "buy":         av_buy,
            "hold":        av_hold,
            "sell":        av_sell,
            "strongSell":  av_strong_sell,
        } if av_strong_buy is not None else None,
    }


@app.get("/health")
def health():
    return {"status": "ok"}
