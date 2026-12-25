import time
import os
from typing import Dict, Any, Optional, Tuple
from .utils import get_async_client

# In-memory TTL cache for SEC company_tickers.json (~1MB JSON)
_TICKER_CACHE: Optional[Tuple[float, Dict[str, Any]]] = None
_TICKER_CACHE_TTL_SECONDS = 86400  # 24 hours


def _get_sec_headers() -> Dict[str, str]:
    user_agent = os.getenv("SEC_API_USER_AGENT") or "DispatchApp/1.0 (admin@dispatch.local)"
    return {"User-Agent": user_agent}


async def _load_company_tickers(headers: Dict[str, str]) -> Optional[Dict[str, Any]]:
    global _TICKER_CACHE
    now = time.monotonic()
    if _TICKER_CACHE and (now - _TICKER_CACHE[0]) < _TICKER_CACHE_TTL_SECONDS:
        return _TICKER_CACHE[1]

    async with get_async_client(timeout=15.0) as client:
        res = await client.get("https://www.sec.gov/files/company_tickers.json", headers=headers)
        if res.status_code == 200:
            data = res.json()
            _TICKER_CACHE = (now, data)
            return data
    return None


async def search_sec_filings(query: str) -> Dict[str, Any]:
    """Search SEC EDGAR filings for a company ticker or name."""
    headers = _get_sec_headers()
    tickers_data = await _load_company_tickers(headers)

    cik = None
    q_clean = query.strip()
    if tickers_data and q_clean:
        q_upper = q_clean.upper()
        q_lower = q_clean.lower()
        # Exact ticker match first, then substring company title match
        for comp in tickers_data.values():
            if comp.get("ticker", "").upper() == q_upper:
                cik = str(comp["cik_str"]).zfill(10)
                break
        if not cik:
            for comp in tickers_data.values():
                if q_lower in comp.get("title", "").lower():
                    cik = str(comp["cik_str"]).zfill(10)
                    break

    if not cik:
        return {
            "results": [],
            "warning": f"No SEC CIK matched query '{query}'. Skipping synthetic fallback.",
        }

    url = f"https://data.sec.gov/submissions/CIK{cik}.json"
    async with get_async_client(timeout=15.0) as client:
        response = await client.get(url, headers=headers)
        if response.status_code != 200:
            return {"results": [], "warning": f"SEC EDGAR returned HTTP {response.status_code}"}

    data = response.json()
    company_name = data.get("name", q_clean)
    recent_filings = data.get("filings", {}).get("recent", {})

    results = []
    if recent_filings:
        count = min(10, len(recent_filings.get("accessionNumber", [])))
        for i in range(count):
            accession = recent_filings["accessionNumber"][i]
            primary_doc = recent_filings["primaryDocument"][i] or ""
            form = recent_filings["form"][i]
            filing_date = recent_filings["filingDate"][i]
            results.append({
                "id": accession,
                "title": f"{company_name} — Form {form} filed on {filing_date}",
                "published": filing_date,
                "summary": f"Company: {company_name} (CIK {cik}). Form {form}. Primary Document: {primary_doc}",
                "link": f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{primary_doc}",
            })

    return {"results": results}
