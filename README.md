# Dispatch — Multi-Region AI Intelligence Platform

Dispatch is a full-stack, agentic intelligence platform that monitors government legislation, regulatory filings, financial disclosures, and scientific research across **5 regions** (`US`, `UK`, `EU`, `CA`, `IN`) and **9 built-in agents** (plus dynamically compiled custom agents). Given a topic or scheduled watch, Dispatch ingests documents via Model Context Protocol (MCP) connectors, filters noise with semantic embeddings + LLM classification, verifies summary claims deterministically against captured source text, pauses optionally for Human-in-the-Loop (HITL) editorial review, and delivers intelligence digests via the web feed, Email, Slack Block Kit, or HMAC-SHA256 signed webhooks.

---

## Key Features

- **Multi-Region Agentic Pipeline (`LangGraph`)**: 8-node stateful workflow (`ingest → classify → summarize → impact_analyst → verify_citations → synthesize → hitl_review / deliver`) backed by `AsyncPostgresSaver` checkpointing.
- **Claim-Level Grounding & Evidence Inspector**: Deterministically verifies extracted LLM `exact_quote` claims against captured source snapshots (`exact`, `normalized`, `token_overlap`, `unverified`) with character offsets highlighted in the UI.
- **Feedback Loop & Threshold Calibration**: Tracks `useful`, `not_relevant`, and `recovered_false_negative` signals from the Feed and Filtered-Out panels to calibrate cosine similarity thresholds (`[0.35, 0.70]`) and promote examples into section golden evaluation datasets.
- **MCP Tooling with Circuit Breakers & TTL Cache**: 16 upstream connectors + `get_source_health`, wrapped with 3-failure circuit breakers (`closed` / `open` / `half_open`, 60s recovery timeout) and in-memory TTL response caching; supports Streamable HTTP, stdio JSON-RPC, and resilient in-process execution.
- **No-Code Watch Studio & Dry-Run Preview**: Compose custom agents from MCP tools, run an in-memory 5-document preview (`POST /agents/dry-run`) without DB writes, and publish live graphs without restarting the server.
- **Automated Watches, Hash Dedup & Multi-Channel Delivery**: APScheduler cron/interval jobs run non-interactively (`require_review=False`) with SHA-256 content-hash deduplication and deliver to SMTP Email (`aiosmtplib`), Slack Block Kit webhooks, and signed JSON webhooks (`X-Dispatch-Signature`).
- **Telemetry & Unit Economics**: Tracks per-run LLM token counts, estimated USD costs, provider failovers, node P95 latencies, and cross-digest extracted entities.

---

## Tech Stack

| Layer | Technologies & Verified Versions |
|-------|----------------------------------|
| **Primary Frontend** | Next.js `16.3.2` (App Router, Turbopack), React `19.2.8`, TypeScript `5`, Tailwind CSS `4`, `lucide-react` `1.33.0`, `axios` `1.19.0`, `clsx` `2.1.1` |
| **Backend API** | Python `3.13`, FastAPI `0.141.1`, Uvicorn `0.52.1`, Pydantic `2.13.4` |
| **Agent Orchestration** | LangGraph `1.2.10`, `langgraph-checkpoint-postgres` `3.1.1`, `langchain-core` `1.5.3` |
| **Database & Migrations** | PostgreSQL `15+` (or Neon/Supabase), SQLAlchemy `2.0.51`, Alembic `1.20.1`, `psycopg[binary]` `3.3.4`, `psycopg_pool` |
| **Scheduling & Delivery** | APScheduler `3.11.3` (`SQLAlchemyJobStore`), `aiosmtplib` `5.1.3`, `httpx` `0.28.1` |
| **LLM Providers & Retries** | `google-genai` `2.16.0`, `groq` `1.6.0`, `openai` `2.53.0` (OpenRouter), `tenacity` `9.1.4` |
| **MCP Tool Server** | `mcp` `2.0.0` (backend client), `fastmcp` (standalone MCP server), `respx` + `pytest` + `pytest-asyncio` for tests |

---

## Project Structure

```text
dispatch/
├── alembic.ini                        # Alembic migration configuration
├── docker-compose.yml                 # 4-service stack: db, backend, mcp_server, web
├── Dockerfile                         # Python 3.13-slim image for backend and mcp_server
├── .env.example                       # Template environment variables
│
├── backend/
│   ├── alembic/                       # Schema migrations (0001_phase1_baseline, 0002_phase2_features)
│   ├── api/
│   │   ├── main.py                    # FastAPI app, lifespan (DB/checkpointer/scheduler/agent seeding), /health
│   │   ├── state.py                   # Shared in-memory registry (REGIONS, CONFIGS, graphs, checkpointer)
│   │   └── routes/
│   │       ├── agents.py              # Custom agent CRUD, MCP tool listing, /agents/dry-run
│   │       ├── digests.py             # Digest feed & region/section queries
│   │       ├── feedback.py            # /digests/{id}/feedback, /recover, /evals/metrics, /evals/promote
│   │       ├── runs.py                # SSE streaming runs, /drafts/pending, HITL resume, legacy aliases
│   │       ├── sections.py            # /regions, /sections, /evals/{slug}
│   │       ├── telemetry.py           # /telemetry/summary and /health/sources
│   │       └── watches.py             # Scheduled watch CRUD, pause/resume toggle, /watches/{id}/run
│   ├── db/
│   │   ├── models.py                  # 10 SQLAlchemy tables (Digest, ScheduledRun, DigestFeedback, etc.)
│   │   └── session.py                 # Async/sync URL normalization, AsyncSessionLocal, get_async_session
│   ├── evals/
│   │   ├── run_evals.py               # Precision/Recall/F1 evaluator CLI + golden_set_rel_path helper
│   │   ├── golden_sets/               # Per-section golden evaluation JSON datasets
│   │   └── eval_results_*.json        # Saved evaluation outputs
│   ├── graph/
│   │   ├── graph.py                   # LangGraph StateGraph wiring & conditional HITL routing
│   │   ├── nodes.py                   # ingest, classify, summarize, impact_analyst, verify_citations, synthesize, hitl_review, deliver
│   │   ├── state.py                   # DispatchState Pydantic model
│   │   └── verifier.py                # Content hashing, 3-stage quote verification, heuristic entities
│   ├── llm/
│   │   ├── llm_client.py              # Failover chain (Gemini / Groq / OpenRouter) + embeddings
│   │   └── telemetry.py               # ContextVar TelemetryCollector, NodeTimer, USD cost estimation
│   ├── sections/                      # 9 built-in regional SectionConfig definitions
│   ├── services/
│   │   └── delivery.py                # HTML email, Slack Block Kit, and HMAC-SHA256 webhook delivery
│   ├── templates/email.html           # Responsive HTML email digest template
│   ├── mcp_client.py                  # 3-tier MCP client (Streamable HTTP -> stdio -> resilient local)
│   ├── scheduler.py                   # APScheduler initialization and autonomous watch execution
│   └── requirements.txt
│
├── mcp_server/
│   ├── server.py                      # FastMCP server exposing 16 resilient tools + get_source_health
│   ├── resilience.py                  # Circuit breaker (3 failures / 60s recovery) & TTL response cache
│   ├── requirements.txt
│   └── tools/                         # Congress, Regulations, Federal Register, arXiv, SEC, UK, EU, CA, IN
│
├── web/                               # Primary Next.js 16 frontend
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── app/
│       │   ├── page.tsx               # My Feed (verified badges, feedback buttons, rejected docs)
│       │   ├── research/page.tsx      # Research Station (SSE live logs, dedup toggle, telemetry)
│       │   ├── queue/page.tsx         # Human Review Queue (edit synthesis/items, approve/reject)
│       │   ├── watches/page.tsx       # Scheduled Watches (Email / Slack / Signed Webhook channels)
│       │   ├── archive/page.tsx       # Searchable Archive + Checkpoint state inspection
│       │   ├── evals/page.tsx         # Eval & Drift Console + golden-set promotion
│       │   ├── analytics/page.tsx     # Cost/token telemetry, node P95 latencies, circuit breakers, entities
│       │   └── studio/page.tsx        # No-Code Watch Studio + 5-doc Dry-Run preview
│       ├── components/
│       │   ├── EvidenceDrawer.tsx     # Slide-over claim verification & source snapshot highlighter
│       │   ├── RejectedDocsPanel.tsx  # Collapsible filtered-out docs viewer + False Negative recovery
│       │   └── Sidebar.tsx            # Navigation, persistent Region selector, backend health indicator
│       └── lib/
│           ├── api.ts                 # Typed Axios/Fetch SSE API client
│           └── region-context.tsx     # Global region, pending count, & health context
│
└── tests/                             # Pytest suite (23 tests across 5 test files)
```

---

## Prerequisites

- **Python**: `3.13+` (recommended; matches `Dockerfile` `python:3.13-slim`)
- **Node.js & npm**: `Node 22+` (Next.js `web/Dockerfile` uses `node:22-alpine`)
- **PostgreSQL**: `15+` (local Postgres, Docker container, Neon, or Supabase)
- **LLM API Keys**: At least one of `GEMINI_API_KEY`, `GROQ_API_KEY`, or `OPENROUTER_API_KEY` (note: semantic embedding pre-filtering uses Gemini embeddings; when `GEMINI_API_KEY` is unavailable, `classify` explicitly logs a warning and evaluates the top 10 documents with the chat LLM)
- **Docker & Docker Compose**: Optional, for containerized multi-service startup

---

## Installation & Setup

### 1. Clone and Configure Environment

```bash
git clone <your-repo-url>
cd dispatch
cp .env.example .env.local
```

Edit `.env.local` with your database URL and API keys:

| Variable | Required | Default / Example | Description |
|----------|----------|-------------------|-------------|
| `DATABASE_URL` | **Yes** | `postgresql://postgres:password@localhost:5432/dispatch` | PostgreSQL connection URI (normalized automatically for SQLAlchemy/psycopg3) |
| `GEMINI_API_KEY` | **At least 1 LLM key** | — | Google Gemini API key (also powers `gemini-embedding-2` pre-filtering) |
| `GROQ_API_KEY` | Optional | — | Groq API key (default `classify` primary provider preference) |
| `OPENROUTER_API_KEY` | Optional | — | OpenRouter API key (fallback provider) |
| `GEMINI_MODEL` | Optional | `gemini-3.1-flash-lite` | Override Gemini chat model |
| `GEMINI_EMBED_MODEL` | Optional | `gemini-embedding-2` | Override Gemini embedding model |
| `GROQ_MODEL` | Optional | `openai/gpt-oss-20b` | Override Groq chat model |
| `OPENROUTER_MODEL` | Optional | `nvidia/nemotron-3.5-lightning:free` | Override OpenRouter chat model |
| `CORS_ALLOWED_ORIGINS` | Optional | `http://localhost:3000,http://127.0.0.1:3000,http://localhost:8501,http://127.0.0.1:8501` | Comma-separated allowed CORS origins |
| `DISPATCH_ENGINE_URL` | Optional | `https://dispatch-1um0.onrender.com` | FastAPI engine targeted by the Next.js `/api/engine/*` proxy |
| `NEXT_PUBLIC_API_BASE_URL` | Optional | — | Bypass the `/api/engine` proxy and call this FastAPI base URL directly from the browser (e.g. `http://127.0.0.1:8000` for a local backend) |
| `CONGRESS_GOV_API_KEY` | Optional | `DEMO_KEY` | API key for Congress.gov (`govinfo.gov`) |
| `REGULATIONS_GOV_API_KEY` | Optional | `DEMO_KEY` | API key for Regulations.gov |
| `SEC_API_USER_AGENT` | Optional | `DispatchIntelligence contact@example.com` | User-Agent header required by SEC EDGAR |
| `COMPANIES_HOUSE_API_KEY` | Optional | — | UK Companies House REST API key |
| `MCP_SERVER_URL` | Optional | — | Streamable HTTP MCP server URL (if omitted, falls back to stdio or in-process tools) |
| `USE_MCP_PROTOCOL` | Optional | `false` | Set `true` to spawn `mcp_server.server` over stdio JSON-RPC |
| `MCP_TRANSPORT` | Optional | `stdio` | Transport mode when running `mcp_server/server.py` directly |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Optional | `onboarding@resend.dev` | Free-tier Resend HTTPS email delivery (checked before SMTP) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `TARGET_EMAIL` | Optional | Port `587` | SMTP fallback credentials and recipient for email digest delivery |
| `DISPATCH_WEBHOOK_SECRET` | Optional | `dispatch-webhook-secret` | Fallback HMAC-SHA256 secret for `X-Dispatch-Signature` webhooks |

### 2. Local Backend & MCP Virtual Environments

```bash
# Backend environment
python -m venv backend/venv
# Windows PowerShell: .\backend\venv\Scripts\Activate.ps1
# macOS/Linux: source backend/venv/bin/activate
pip install -r backend/requirements.txt

# Standalone MCP server environment (optional if running MCP over HTTP/stdio)
python -m venv mcp_server/venv
# Activate mcp_server/venv, then:
pip install -r mcp_server/requirements.txt
```

Apply PostgreSQL schema migrations from the repository root:

```bash
alembic upgrade head
```

### 3. Next.js Frontend Dependencies

```bash
cd web
npm install
cd ..
```

---

## How to Run

### Local Development (Recommended: Separate Terminals)

1. **Terminal 1 — FastAPI Backend** (from `dispatch/`):
   ```bash
   uvicorn backend.api.main:app --reload --port 8000
   ```
   - Health check: `http://127.0.0.1:8000/health`
   - Swagger UI: `http://127.0.0.1:8000/docs`

2. **Terminal 2 — Next.js Primary UI** (from `dispatch/web/`):
   ```bash
   npm run dev
   ```
   - Dashboard: `http://localhost:3000`

3. **Terminal 3 — Optional Standalone MCP Server**:
   ```bash
   python -m mcp_server.server --transport streamable-http
   ```
   *(Set `MCP_SERVER_URL` in `.env.local` to match the MCP endpoint before starting the backend if you want remote Streamable HTTP MCP calls instead of in-process resilient execution.)*

### Production Build & Startup

```bash
# Run migrations & production backend
alembic upgrade head
uvicorn backend.api.main:app --host 0.0.0.0 --port 8000

# Build & serve Next.js production bundle
cd web
npm run lint
npm run build
npm run start
```

### Docker Compose

Run the full 4-service stack (`db`, `backend`, `mcp_server`, `web`):

```bash
docker compose up --build
```

- Next.js UI: `http://localhost:3000`
- FastAPI API / Swagger: `http://localhost:8000/docs`

### Evaluations CLI

Run classifier precision/recall/F1 benchmarks against any section's golden set in `backend/evals/golden_sets/`:

```bash
python -m backend.evals.run_evals --section policy-radar
python -m backend.evals.run_evals --section research-radar
python -m backend.evals.run_evals --section markets-radar
```

---

## Implementation Details

### Architecture Overview

```text
Next.js UI (web/) ──SSE / REST──▶ FastAPI API (backend/api/)
                                        │
        ┌───────────────────────────────┼───────────────────────────────┐
        ▼                               ▼                               ▼
  LangGraph Engine             APScheduler Worker               PostgreSQL (Neon / PG15)
  (8-Node Pipeline)         (Autonomous Cron Jobs)           (10 Tables + Checkpoints)
        │
        ├──▶ LLM Failover Client (Gemini ↔ Groq ↔ OpenRouter) + TelemetryCollector
        └──▶ MCPToolClient (HTTP -> stdio -> RESILIENT_TOOLS w/ Circuit Breakers & Cache)
```

### LangGraph Data Flow (`backend/graph/`)

1. **`ingest`**: Runs section `search_*` tools via `MCPToolClient`, normalizes schemas across 8 data formats, computes SHA-256 content fingerprints (`compute_content_hash`), stores `source_snapshots`, applies `since_timestamp` filtering, and skips already-delivered hashes when `deduplicate=True`.
2. **`classify`**: Calibrates cosine similarity threshold (`[0.35, 0.70]`) from `digest_feedback` rows, filters via `gemini-embedding-2` embeddings (with explicit warning fallback to top 10 docs if embeddings fail), classifies relevance via LLM JSON output, and extracts heuristic + LLM entities.
3. **`summarize`**: Generates summaries and structured `claims` (`[{"claim", "exact_quote"}]`) for the top 5 relevant items.
4. **`impact_analyst`**: Generates watch-topic-specific `"why this matters"` analysis per item.
5. **`verify_citations`**: Deterministically verifies each `exact_quote` against the captured source text using 3 stages (`exact` substring, whitespace-normalized match, ≥75% content-word `token_overlap`), attaching `verification` metadata and character offsets.
6. **`synthesize`**: Produces an executive synthesis across all verified draft items.
7. **`hitl_review`** *(conditional)*: Executed only when `require_review=True`, `dry_run=False`, and `digest_draft` is non-empty. Uses LangGraph `interrupt()` and records human decisions in `hitl_edit_logs`.
8. **`deliver`**: Skips persistence/delivery if `dry_run=True` or rejected. Otherwise persists `Digest`, `EntityMention`, and `SeenDocument` rows, dispatches multi-channel notifications (`Email`, `Slack Block Kit`, `HMAC-SHA256 Webhook`), and saves `DeliveryReceipt` records.

### Built-in Regional Agents

| Region | Slug | Data Sources (`mcp_tools`) |
|--------|------|----------------------------|
| `US` | `policy-radar` | `search_bills`, `get_bill_detail`, `search_regulations`, `get_docket_comments`, `search_federal_register` |
| `US` | `research-radar` | `search_arxiv` |
| `US` | `markets-radar` | `search_sec_filings` |
| `US` | `statements-radar` | `search_presidential_documents`, `search_federal_register` |
| `UK` | `uk-policy-radar` | `search_uk_bills`, `get_uk_bill_detail`, `search_uk_legislation`, `search_uk_statutory_instruments` |
| `UK` | `uk-markets-radar` | `search_companies_house` |
| `CA` | `canada-policy-radar` | `search_canada_bills` |
| `EU` | `eu-policy-radar` | `search_eu_official_journal` |
| `IN` | `india-markets-radar` | `search_nse_announcements` |

---

## API / Usage Reference

### Core Endpoints

| Group | Method & Path | Description |
|-------|---------------|-------------|
| **System** | `GET /health` | Checks PostgreSQL connectivity, APScheduler state, configured LLM providers, and loaded graphs |
| **Regions & Sections** | `GET /regions`, `GET /sections?region=US` | Lists regions and available built-in + custom agents |
| **Pipeline Runs** | `POST /regions/{region}/sections/{slug}/runs` | Streams SSE progress events (`type: progress`) and final result (`type: result`) |
| **HITL Queue** | `GET /drafts/pending`, `GET /regions/{region}/sections/{slug}/runs/{run_id}/draft`, `POST .../resume` | Inspect paused runs and resume with `approve`, `edit`, or `reject` |
| **Digests** | `GET /digests?region=US`, `GET /regions/{region}/sections/{slug}/digests` | Fetches delivered digests including `rejected_docs` and `source_snapshots` |
| **Watches** | `GET /watches`, `POST /watches`, `POST /watches/{id}/toggle`, `POST /watches/{id}/run`, `DELETE /watches/{id}` | Manage scheduled recurring watches and Email/Slack/Webhook channels |
| **Feedback & Evals** | `POST /digests/{id}/feedback`, `POST /digests/{id}/recover`, `GET /feedback`, `GET /evals/metrics`, `POST /evals/promote/{feedback_id}` | Submit relevance ratings, recover false negatives, view live P/R/F1, promote to golden sets |
| **Telemetry & Health** | `GET /telemetry/summary`, `GET /health/sources` | Token/USD cost unit economics, node P95 latencies, entities, and MCP circuit breaker states |
| **Watch Studio** | `GET /agents/tools`, `GET /agents`, `POST /agents`, `POST /agents/dry-run` | Discover MCP tools, test 5-doc dry runs, and deploy custom LangGraph agents live |

*(Legacy compatibility routes `POST /run`, `GET /stream/{run_id}`, `POST /sections/{slug}/runs`, `GET /sections/{slug}/runs/{run_id}`, `GET /sections/{slug}/digests`, and `GET /evals/{slug}` remain active.)*

### Examples

```bash
# Check system health
curl http://127.0.0.1:8000/health

# Run an in-memory 5-doc dry run without DB persistence
curl -X POST http://127.0.0.1:8000/agents/dry-run \
  -H "Content-Type: application/json" \
  -d '{
    "region": "US",
    "name": "AI Preview",
    "mcp_tools": ["search_federal_register"],
    "classify_prompt": "Relevant if discussing {watch_topic}.",
    "summary_style": "Concise brief.",
    "watch_topic": "artificial intelligence"
  }'

# Stream an interactive run via SSE
curl -N -X POST http://127.0.0.1:8000/regions/US/sections/policy-radar/runs \
  -H "Content-Type: application/json" \
  -d '{"watch_topic": "artificial intelligence", "require_review": true, "deduplicate": false}'
```

---

## Testing

Run the full backend test suite (mocked HTTP/LLM + in-memory `MemorySaver` graph checks):

```bash
python -m pytest tests/ -v
```

Run frontend linting and production TypeScript build checks:

```bash
cd web
npm run lint
npm run build
```

### Test Coverage Summary (22 Tests)

- `tests/test_nodes.py`: JSON extraction, empty tool ingestion, embedding + LLM classification, explicit `EmbeddingUnavailableError` warning fallback, and summarization.
- `tests/test_mcp_tools.py`: Mocked (`respx`) tests for Federal Register, Regulations.gov, Congress/GovInfo, SEC EDGAR unknown-ticker warning (no synthetic fallback), and EU Journal empty result honesty.
- `tests/test_graph_integration.py`: Full compiled LangGraph test verifying autonomous delivery (`require_review=False`) and HITL `interrupt()` + `Command(resume=...)` editing, citation verification metadata, and `source_snapshots`.
- `tests/test_api_phase1.py`: Region filtering on `/sections`, scheduler `api_state.graphs` usage check, and `Digest` schema column assertions.
- `tests/test_phase2_features.py`: 3-stage quote verification, SHA-256 content hashing + heuristic entities, `TelemetryCollector` + `NodeTimer`, MCP circuit breaker trip/cache hits, Slack Block Kit + HMAC-SHA256 webhook signatures, ingest deduplication, Phase 2 route resolution (`/evals/metrics` priority), and LLM 4xx non-retry failover filtering.

---

## Troubleshooting / FAQ

- **LLM calls hang or take ~60s+ before failing over**: Check whether a model override (`GROQ_MODEL`, `OPENROUTER_MODEL`, `GEMINI_MODEL`) is invalid/deprecated. Permanent `400`/`401`/`403`/`404` responses now fail over immediately without retry backoff, while `429`/5xx errors retry up to 4 attempts via `tenacity`.
- **Classification logs `"Semantic pre-filter skipped"`**: `GEMINI_API_KEY` is missing or embeddings failed; `classify` falls back cleanly to LLM classification on the first 10 ingested documents.
- **Email receipts show `"skipped"`**: Email delivery requires `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and `TARGET_EMAIL` in `.env.local`. Slack webhooks and signed JSON webhooks still deliver independently when configured per watch.
- **Database errors after pulling updates**: Run `alembic upgrade head` against your `DATABASE_URL` before starting Uvicorn (`normalize_db_url` strips `channel_binding` query parameters automatically for `psycopg` compatibility).
- **`/health/sources` is empty on fresh startup**: Circuit breakers are tracked lazily per upstream source (`get_breaker`) on first connector invocation in that server process.

---

## Contributing & License

1. Create a feature branch, make focused changes, and add corresponding unit/integration tests under `tests/`.
2. Ensure `python -m pytest tests/ -v`, `cd web && npm run lint && npm run build`, and `alembic upgrade head` succeed cleanly before opening a PR.

**License:** No dedicated `LICENSE` file is currently present in this repository; this project is provided for personal and educational use.
