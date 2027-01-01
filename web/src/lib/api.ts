import axios from 'axios';

// Calls go through the same-origin Next.js proxy (/api/engine), which forwards
// to the hosted FastAPI engine at https://dispatch-1um0.onrender.com (override
// with DISPATCH_ENGINE_URL). Set NEXT_PUBLIC_API_BASE_URL only to bypass the
// proxy, e.g. when pointing at a local backend.
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || '/api/engine';

export const api = axios.create({
  baseURL: API_BASE_URL,
});

// The UI renders an offline state when the FastAPI service is unreachable, so
// read failures are expected there and should not be reported as app errors.
const logApiFailure = (label: string, err: unknown) => {
  if (process.env.NODE_ENV === 'development') {
    console.warn(`[dispatch] ${label}`, err);
  }
};

export interface RegionAgentSummary {
  slug: string;
  name: string;
  description: string;
  default_topics: string[];
}

export interface RegionInfo {
  code: string;
  name: string;
  flag: string;
  agents: RegionAgentSummary[];
}

export interface HealthStatus {
  status: string;
  database: string;
  scheduler: string;
  providers: Record<string, boolean>;
  email_configured?: boolean;
  sections_loaded: number;
}

export interface DeliveryChannels {
  email?: boolean;
  slack_webhook?: string | null;
  webhook_url?: string | null;
}

export interface ScheduledRun {
  id: string;
  region: string;
  section_slug: string;
  watch_topic: string;
  schedule_interval: string;
  is_active: boolean;
  delivery_channels?: DeliveryChannels;
  created_at: string;
  last_run_at: string | null;
  last_status?: string | null;
  last_error?: string | null;
}

export interface Section {
  name: string;
  slug: string;
  description: string;
  default_topics?: string[];
  region?: string;
}

export interface VerifiedClaim {
  claim: string;
  exact_quote: string;
  verified: boolean;
  match_type: string;
  char_start?: number | null;
  char_end?: number | null;
}

export interface ItemVerification {
  verified_count: number;
  total_claims: number;
  ground_score: number;
  claims: VerifiedClaim[];
}

export interface SourceSnapshot {
  id: string;
  title: string;
  source: string;
  url: string;
  date?: string;
  raw_text: string;
}

export interface DigestItem {
  id?: string;
  title?: string;
  source?: string;
  summary: string;
  impact_note: string;
  source_url: string;
  verification?: ItemVerification;
}

export interface RejectedDoc {
  id: string;
  title: string;
  source: string;
  url: string;
  drop_stage: string;
  similarity_score?: number | null;
  reason: string;
}

export interface DigestDoc {
  id: string;
  thread_id: string;
  created_at: string;
  region: string;
  section_slug: string;
  watch_topic: string;
  synthesis: string;
  digest_draft: DigestItem[];
  rejected_docs?: RejectedDoc[];
  source_snapshots?: Record<string, SourceSnapshot>;
  approval_status: string;
  delivered_at: string;
}

export interface PendingDraft {
  run_id: string;
  slug: string;
  region: string;
  watch_topic: string;
  item_count: number;
}

export interface RunTelemetrySummary {
  run_id: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_usd_cost: number;
  fallback_count: number;
  node_latencies_ms: Record<string, number>;
}

export interface StreamResultPayload {
  type: 'result';
  run_id: string;
  status: 'awaiting_review' | 'completed';
  region: string;
  watch_topic: string;
  synthesis: string;
  digest_draft: DigestItem[];
  rejected_docs?: RejectedDoc[];
  source_snapshots?: Record<string, SourceSnapshot>;
  extracted_entities?: Array<{ name: string; type: string; entity_key: string; source_url?: string }>;
  dedup_skipped_count?: number;
  calibrated_threshold?: number;
  warnings?: string[];
  embedding_filter_skipped?: boolean;
  telemetry?: RunTelemetrySummary | null;
}

export interface EvalMetricsResponse {
  live_feedback: {
    total: number;
    useful: number;
    not_relevant: number;
    recovered_false_negative: number;
    precision: number | null;
    recall_proxy: number | null;
    f1: number | null;
  };
  hitl_edits: {
    approve: number;
    edit: number;
    reject: number;
  };
  sections: Array<{
    slug: string;
    name: string;
    region: string;
    golden_docs_count: number;
    precision: number | null;
    recall: number | null;
    f1: number | null;
    evaluated: boolean;
  }>;
  recent_feedback: Array<{
    id: string;
    doc_id: string;
    title: string;
    section_slug: string;
    watch_topic: string;
    rating: string;
    similarity_score?: number | null;
    promoted_to_golden: boolean;
    created_at: string | null;
  }>;
}

export interface TelemetrySummaryResponse {
  totals: {
    tracked_runs: number;
    total_digests: number;
    llm_calls: number;
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
    total_usd_cost: number;
    avg_cost_per_run: number;
    fallback_count: number;
    fallback_rate: number;
  };
  provider_breakdown: Record<
    string,
    {
      calls: number;
      errors: number;
      tokens: number;
      usd_cost: number;
      avg_latency_ms: number;
      p95_latency_ms: number;
    }
  >;
  node_latencies: Record<
    string,
    {
      count: number;
      avg_ms: number;
      p95_ms: number;
    }
  >;
  delivery_receipts: Record<string, { sent: number; skipped: number; failed: number }>;
  top_entities: Array<{
    entity_name: string;
    entity_type: string;
    entity_key: string;
    mention_count: number;
  }>;
  recent_runs: Array<{
    run_id: string;
    section_slug: string;
    watch_topic: string;
    tokens: number;
    usd_cost: number;
    fallbacks: number;
    created_at: string | null;
  }>;
}

export interface SourceHealthEntry {
  source: string;
  state: 'closed' | 'open' | 'half_open';
  failure_count: number;
  total_calls: number;
  cache_hits: number;
  last_latency_ms?: number | null;
  last_error?: string | null;
}

export interface SourceHealthResponse {
  total_sources: number;
  open_breakers: string[];
  sources: Record<string, SourceHealthEntry>;
}

export interface McpToolMeta {
  name: string;
  description: string;
}

export interface AgentConfigItem {
  id?: string;
  slug: string;
  name: string;
  region: string;
  description: string;
  mcp_tools: string[];
  classify_prompt: string;
  summary_style: string;
  default_topics: string[];
  is_builtin: boolean;
  is_active: boolean;
  version: number;
}

export const fetchHealth = async (): Promise<HealthStatus | null> => {
  try {
    const res = await api.get('/health', { timeout: 10000 });
    return res.data;
  } catch {
    return null;
  }
};

export const fetchRegions = async (): Promise<RegionInfo[]> => {
  try {
    const res = await api.get('/regions');
    return res.data;
  } catch (err) {
    logApiFailure('Error fetching regions:', err);
    return [];
  }
};

export const fetchWatches = async (): Promise<ScheduledRun[]> => {
  try {
    const res = await api.get('/watches');
    return res.data;
  } catch (err) {
    logApiFailure('Error fetching watches:', err);
    return [];
  }
};

export const createWatch = async (
  region: string,
  section_slug: string,
  watch_topic: string,
  schedule_interval: string,
  delivery_channels?: DeliveryChannels
): Promise<Record<string, unknown>> => {
  try {
    const res = await api.post('/watches', {
      region,
      section_slug,
      watch_topic,
      schedule_interval,
      delivery_channels,
    });
    return res.data;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to create watch';
    return { _error: msg };
  }
};

export const deleteWatch = async (watch_id: string): Promise<Record<string, unknown>> => {
  try {
    const res = await api.delete(`/watches/${watch_id}`);
    return res.data;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to delete watch';
    return { _error: msg };
  }
};

export const toggleWatch = async (watch_id: string): Promise<Record<string, unknown>> => {
  try {
    const res = await api.post(`/watches/${watch_id}/toggle`);
    return res.data;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to toggle watch';
    return { _error: msg };
  }
};

export const triggerWatchNow = async (watch_id: string): Promise<Record<string, unknown>> => {
  try {
    const res = await api.post(`/watches/${watch_id}/run`);
    return res.data;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to trigger watch';
    return { _error: msg };
  }
};

export const fetchSections = async (region: string): Promise<Section[]> => {
  try {
    const res = await api.get('/sections', { params: { region } });
    return res.data;
  } catch (err) {
    logApiFailure('Error fetching sections:', err);
    return [];
  }
};

export const fetchFeed = async (region: string): Promise<DigestDoc[]> => {
  try {
    const res = await api.get('/digests', { params: { region } });
    return res.data;
  } catch (err) {
    logApiFailure('Error fetching feed:', err);
    return [];
  }
};

export const fetchPendingDrafts = async (): Promise<PendingDraft[]> => {
  try {
    const res = await api.get('/drafts/pending');
    return res.data;
  } catch (err) {
    logApiFailure('Error fetching pending drafts:', err);
    return [];
  }
};

export const fetchDraft = async (region: string, slug: string, run_id: string) => {
  try {
    const res = await api.get(`/regions/${region}/sections/${slug}/runs/${encodeURIComponent(run_id)}/draft`);
    return res.data;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch draft';
    return { _error: msg };
  }
};

export const fetchRunState = async (slug: string, run_id: string) => {
  try {
    const res = await api.get(`/sections/${slug}/runs/${encodeURIComponent(run_id)}`);
    return res.data;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch run state';
    return { _error: msg };
  }
};

export const resumeRun = async (
  region: string,
  slug: string,
  run_id: string,
  action: 'approve' | 'reject' | 'edit',
  digest_draft: DigestItem[] = [],
  synthesis: string = ''
) => {
  try {
    const res = await api.post(
      `/regions/${region}/sections/${slug}/runs/${encodeURIComponent(run_id)}/resume`,
      {
        action,
        digest_draft,
        synthesis,
      }
    );
    return res.data;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to resume run';
    return { _error: msg };
  }
};

export interface FeedbackRecord {
  id: string;
  digest_id: string | null;
  item_index: number | null;
  doc_id: string;
  rating: 'useful' | 'not_relevant' | 'recovered_false_negative' | string;
}

export const submitFeedback = async (
  digestId: string,
  payload: {
    item_index?: number;
    doc_id: string;
    title?: string;
    source_url?: string;
    watch_topic?: string;
    section_slug?: string;
    rating: 'useful' | 'not_relevant';
    doc_snippet?: string;
    similarity_score?: number | null;
  }
) => {
  const res = await api.post(`/digests/${digestId}/feedback`, payload);
  return res.data;
};

export const fetchFeedback = async (limit = 200): Promise<FeedbackRecord[]> => {
  try {
    const res = await api.get('/feedback', { params: { limit } });
    return res.data;
  } catch {
    return [];
  }
};

export const recoverRejectedDoc = async (
  digestId: string,
  payload: {
    doc_id: string;
    title?: string;
    source_url?: string;
    watch_topic?: string;
    section_slug?: string;
    doc_snippet?: string;
    similarity_score?: number | null;
  }
) => {
  const res = await api.post(`/digests/${digestId || 'live'}/recover`, payload);
  return res.data;
};

export const fetchEvalMetrics = async (): Promise<EvalMetricsResponse | null> => {
  try {
    const res = await api.get('/evals/metrics');
    return res.data;
  } catch {
    return null;
  }
};

export const promoteFeedbackToGolden = async (feedbackId: string) => {
  const res = await api.post(`/evals/promote/${feedbackId}`);
  return res.data;
};

export const fetchTelemetrySummary = async (): Promise<TelemetrySummaryResponse | null> => {
  try {
    const res = await api.get('/telemetry/summary');
    return res.data;
  } catch {
    return null;
  }
};

export const fetchSourceHealth = async (): Promise<SourceHealthResponse | null> => {
  try {
    const res = await api.get('/health/sources');
    return res.data;
  } catch {
    return null;
  }
};

export const fetchAgents = async (region?: string): Promise<AgentConfigItem[]> => {
  try {
    const res = await api.get('/agents', { params: region ? { region } : {} });
    return res.data;
  } catch {
    return [];
  }
};

export const fetchMcpTools = async (): Promise<McpToolMeta[]> => {
  try {
    const res = await api.get('/agents/tools');
    return res.data;
  } catch {
    return [];
  }
};

export const createCustomAgent = async (payload: {
  name: string;
  region: string;
  description: string;
  mcp_tools: string[];
  classify_prompt: string;
  summary_style: string;
  default_topics: string[];
}) => {
  const res = await api.post('/agents', payload);
  return res.data;
};

export const dryRunCustomAgent = async (payload: {
  region: string;
  name: string;
  mcp_tools: string[];
  classify_prompt: string;
  summary_style: string;
  watch_topic: string;
}) => {
  const res = await api.post('/agents/dry-run', payload);
  return res.data;
};

export async function streamRegionRun(
  region: string,
  slug: string,
  watchTopic: string,
  options: {
    requireReview?: boolean;
    deduplicate?: boolean;
    sinceTimestamp?: string | null;
    signal?: AbortSignal;
    onProgress?: (node: string) => void;
    onResult?: (payload: StreamResultPayload) => void;
    onError?: (message: string) => void;
  }
) {
  const response = await fetch(
    `${API_BASE_URL}/regions/${region}/sections/${slug}/runs`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        watch_topic: watchTopic,
        require_review: options.requireReview ?? true,
        deduplicate: options.deduplicate ?? false,
        since_timestamp: options.sinceTimestamp ?? null,
      }),
      signal: options.signal,
    }
  );

  if (!response.ok || !response.body) {
    const detail = await response.text();
    throw new Error(detail || `HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data: ')) continue;
      const jsonStr = line.slice(6);
      try {
        const evt = JSON.parse(jsonStr);
        if (evt.type === 'progress' && evt.node) {
          options.onProgress?.(evt.node);
        } else if (evt.type === 'result') {
          options.onResult?.(evt as StreamResultPayload);
        } else if (evt.type === 'error') {
          options.onError?.(evt.detail || 'Run failed');
        }
      } catch {
        // Ignore malformed SSE fragments
      }
    }
  }
}
