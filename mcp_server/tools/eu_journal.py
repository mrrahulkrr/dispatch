import httpx
from .utils import get_async_client
from typing import Dict, Any


async def search_eu_official_journal(query: str = "", limit: int = 10) -> Dict[str, Any]:
    """Search EUR-Lex CELLAR for recent publications via SPARQL."""
    url = "https://publications.europa.eu/webapi/rdf/sparql"

    sparql_query = f"""
    PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
    PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
    SELECT DISTINCT ?work ?title ?date
    WHERE {{
      ?work a cdm:act .
      ?work cdm:resource_legal_date_document ?date .
      ?work rdfs:label ?title .
      FILTER (lang(?title) = 'en')
    }}
    ORDER BY DESC(?date)
    LIMIT {max(limit * 5, 25)}
    """

    params = {
        "query": sparql_query,
        "format": "application/sparql-results+json",
    }
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "application/sparql-results+json",
    }

    async with get_async_client(timeout=20.0, follow_redirects=True, headers=headers) as client:
        try:
            response = await client.get(url, params=params)
            response.raise_for_status()
            data = response.json()

            results = []
            bindings = data.get("results", {}).get("bindings", [])
            for item in bindings:
                title = item.get("title", {}).get("value", "")
                date = item.get("date", {}).get("value", "")
                work_uri = item.get("work", {}).get("value", "")

                if query and query.lower() not in title.lower():
                    continue

                celex = work_uri.split("/")[-1]
                link = f"https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:{celex}"

                results.append({
                    "title": title,
                    "published": date,
                    "link": link,
                    "description": title,
                })
                if len(results) >= limit:
                    break

            return {"eu_journal_entries": results, "totalResults": len(results)}

        except httpx.HTTPStatusError as e:
            raise RuntimeError(f"EUR-Lex SPARQL error: {e.response.status_code} - {e.response.text}")
        except Exception as e:
            raise RuntimeError(f"Failed to query EUR-Lex SPARQL: {e}")
