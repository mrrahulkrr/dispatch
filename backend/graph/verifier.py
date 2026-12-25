import hashlib
import re
from typing import Any, Dict, List, Optional, Tuple


def _normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "")).strip()


def compute_content_hash(doc: Dict[str, Any]) -> str:
    """Compute a deterministic fingerprint for deduplicating recurring document ingestion."""
    basis = "|".join([
        str(doc.get("source", "")),
        str(doc.get("url") or doc.get("id") or ""),
        _normalize_whitespace(str(doc.get("title", ""))).lower(),
        _normalize_whitespace(str(doc.get("raw_text", ""))[:1000]).lower(),
    ])
    return hashlib.sha256(basis.encode("utf-8")).hexdigest()


def verify_quote_against_source(quote: str, raw_text: str) -> Tuple[bool, Optional[int], Optional[int], str]:
    """
    Deterministically check whether an exact_quote from the LLM matches raw_text.
    Returns (verified, char_start, char_end, match_type).
    """
    clean_quote = _normalize_whitespace(quote)
    if not clean_quote or not raw_text:
        return False, None, None, "empty"

    # 1. Direct case-insensitive substring match on original text
    idx = raw_text.lower().find(clean_quote.lower())
    if idx != -1:
        return True, idx, idx + len(clean_quote), "exact"

    # 2. Whitespace-normalized match
    norm_raw = _normalize_whitespace(raw_text)
    norm_idx = norm_raw.lower().find(clean_quote.lower())
    if norm_idx != -1:
        # Map back approximately for preview highlighting using first 4 words anchor
        anchor = " ".join(clean_quote.split()[:4])
        approx_idx = raw_text.lower().find(anchor.lower()) if anchor else -1
        if approx_idx != -1:
            return True, approx_idx, min(len(raw_text), approx_idx + len(clean_quote)), "normalized"
        return True, 0, min(len(raw_text), len(clean_quote)), "normalized"

    # 3. Token overlap fallback (>= 75% content-word overlap for minor punctuation differences)
    q_tokens = {t for t in re.findall(r"[a-z0-9]{3,}", clean_quote.lower())}
    r_tokens = {t for t in re.findall(r"[a-z0-9]{3,}", norm_raw.lower())}
    if q_tokens and (len(q_tokens & r_tokens) / len(q_tokens)) >= 0.75:
        return True, None, None, "token_overlap"

    return False, None, None, "unverified"


def verify_draft_item(item: Dict[str, Any], raw_text: str) -> Dict[str, Any]:
    """Attach deterministic claim-level verification metadata to a digest item."""
    claims = item.get("claims") or []
    verified_claims: List[Dict[str, Any]] = []

    if not claims and item.get("summary"):
        # Backwards-compatible fallback when a mock/model returns plain summary without structured claims
        verified_claims.append({
            "claim": item["summary"][:200],
            "exact_quote": "",
            "verified": False,
            "match_type": "unstructured",
            "char_start": None,
            "char_end": None,
        })
    else:
        for c in claims:
            claim_text = str(c.get("claim", "")).strip()
            quote_text = str(c.get("exact_quote", "")).strip()
            is_ok, start, end, match_type = verify_quote_against_source(quote_text, raw_text)
            verified_claims.append({
                "claim": claim_text,
                "exact_quote": quote_text,
                "verified": is_ok,
                "match_type": match_type,
                "char_start": start,
                "char_end": end,
            })

    total = len(verified_claims)
    verified_count = sum(1 for c in verified_claims if c["verified"])
    score = round(verified_count / total, 4) if total > 0 else 0.0

    updated = dict(item)
    updated["verification"] = {
        "verified_count": verified_count,
        "total_claims": total,
        "ground_score": score,
        "claims": verified_claims,
    }
    return updated


def normalize_entity_key(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (name or "").strip().lower()).strip("-")


def extract_heuristic_entities(text: str, title: str = "") -> List[Dict[str, str]]:
    """Lightweight deterministic fallback entity extractor (tickers, bills, regulators) when LLM omits entities."""
    combined = f"{title}\n{text[:2000]}"
    found: Dict[str, Dict[str, str]] = {}

    # US Bills (H.R. 4521, S. 1234) and EU Regulations
    for match in re.findall(r"\b(?:H\.R\.|S\.|Regulation\s*\(EU\))\s*\d+(?:/\d+)?\b", combined):
        key = normalize_entity_key(match)
        if key:
            found[key] = {"name": match.strip(), "type": "statute", "entity_key": key}

    # Well-known regulators / agencies
    for agency in ("FTC", "SEC", "NIST", "FDA", "DOJ", "OFCOM", "FCA", "ESMA", "SEBI", "EU Commission"):
        if re.search(rf"\b{re.escape(agency)}\b", combined):
            key = normalize_entity_key(agency)
            found[key] = {"name": agency, "type": "regulator", "entity_key": key}

    return list(found.values())
