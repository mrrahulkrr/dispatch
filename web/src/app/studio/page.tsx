'use client';

import { useEffect, useState } from 'react';
import {
  fetchAgents,
  fetchMcpTools,
  createCustomAgent,
  dryRunCustomAgent,
  AgentConfigItem,
  McpToolMeta,
  DigestItem,
} from '@/lib/api';
import { useRegion } from '@/lib/region-context';
import { VerifiedBadge } from '@/components/EvidenceDrawer';
import { RejectedDocsPanel } from '@/components/RejectedDocsPanel';
import { Wand2, Play, Plus, Loader2, CheckCircle2 } from 'lucide-react';

export default function WatchStudioPage() {
  const { region, regions } = useRegion();
  const [agents, setAgents] = useState<AgentConfigItem[]>([]);
  const [tools, setTools] = useState<McpToolMeta[]>([]);
  const [loading, setLoading] = useState(true);

  const [customRegion, setCustomRegion] = useState<string | null>(null);
  const agentRegion = customRegion ?? region;
  const setAgentRegion = setCustomRegion;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [classifyPrompt, setClassifyPrompt] = useState(
    'The document is relevant if it directly discusses {watch_topic} policy, enforcement, or market filings.'
  );
  const [summaryStyle, setSummaryStyle] = useState(
    'Executive brief. Highlight issuing body, core change, and concrete compliance or market deadline.'
  );
  const [defaultTopicsText, setDefaultTopicsText] = useState('artificial intelligence, semiconductors');
  const [testTopic, setTestTopic] = useState('artificial intelligence');

  const [runningDry, setRunningDry] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [publishSuccess, setPublishSuccess] = useState('');
  const [dryRunResult, setDryRunResult] = useState<{
    synthesis: string;
    digest_draft: DigestItem[];
    rejected_docs?: Array<{
      id: string;
      title: string;
      source: string;
      url: string;
      drop_stage: string;
      similarity_score?: number | null;
      reason: string;
    }>;
    warnings?: string[];
    telemetry?: { total_tokens: number; estimated_usd_cost: number };
  } | null>(null);

  const loadData = async () => {
    setLoading(true);
    const [aData, tData] = await Promise.all([fetchAgents(), fetchMcpTools()]);
    setAgents(aData);
    const searchTools = tData.filter((t) => t.name.startsWith('search_'));
    setTools(searchTools);
    if (searchTools.length > 0 && selectedTools.length === 0) {
      setSelectedTools([searchTools[0].name]);
    }
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchAgents(), fetchMcpTools()]).then(([aData, tData]) => {
      if (!active) return;
      setAgents(aData);
      const searchTools = tData.filter((t) => t.name.startsWith('search_'));
      setTools(searchTools);
      if (searchTools.length > 0) {
        setSelectedTools((prev) => (prev.length === 0 ? [searchTools[0].name] : prev));
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleTool = (toolName: string) => {
    setSelectedTools((prev) =>
      prev.includes(toolName) ? prev.filter((t) => t !== toolName) : [...prev, toolName]
    );
  };

  const handleDryRun = async () => {
    if (!testTopic.trim() || selectedTools.length === 0) {
      setErrorMsg('Select at least one MCP tool and enter a test topic.');
      return;
    }
    setErrorMsg('');
    setRunningDry(true);
    setDryRunResult(null);
    try {
      const res = await dryRunCustomAgent({
        region: agentRegion,
        name: name || 'Preview Agent',
        mcp_tools: selectedTools,
        classify_prompt: classifyPrompt,
        summary_style: summaryStyle,
        watch_topic: testTopic,
      });
      setDryRunResult(res);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Dry-run failed');
    } finally {
      setRunningDry(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim() || selectedTools.length === 0) {
      setErrorMsg('Name, description, and at least one MCP tool are required.');
      return;
    }
    setErrorMsg('');
    setPublishSuccess('');
    setPublishing(true);
    try {
      const topics = defaultTopicsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await createCustomAgent({
        name,
        region: agentRegion,
        description,
        mcp_tools: selectedTools,
        classify_prompt: classifyPrompt,
        summary_style: summaryStyle,
        default_topics: topics,
      });
      setPublishSuccess(`Published live as slug "${res.slug}" in ${res.region}!`);
      setName('');
      setDescription('');
      await loadData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish agent');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto pb-20 space-y-8">
      <header>
        <h1 className="text-3xl font-bold glow-text mb-2 flex items-center gap-2">
          <Wand2 className="w-7 h-7 text-primary" /> Watch Studio
        </h1>
        <p className="text-muted-foreground">
          Compose custom intelligence agents from MCP tools, preview with a 5-doc dry run, and deploy live without restart.
        </p>
      </header>

      <form onSubmit={handlePublish} className="glass-panel p-6 rounded-xl border border-primary/25 space-y-5">
        <h2 className="text-lg font-semibold text-foreground">Create Custom Intelligence Agent</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Agent Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Semiconductor Export Radar"
              className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Region</label>
            <select
              value={agentRegion}
              onChange={(e) => setAgentRegion(e.target.value)}
              className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-sm text-foreground"
            >
              {regions.map((r) => (
                <option key={r.code} value={r.code} className="bg-background">
                  {r.flag} {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Default Topics (comma-separated)</label>
            <input
              type="text"
              value={defaultTopicsText}
              onChange={(e) => setDefaultTopicsText(e.target.value)}
              className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-sm text-foreground"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What filings, bills, or markets does this agent track?"
            className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-sm text-foreground"
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium text-muted-foreground">
            MCP Data Connectors ({selectedTools.length} selected)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {tools.map((t) => {
              const active = selectedTools.includes(t.name);
              return (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => toggleTool(t.name)}
                  className={`text-left p-2.5 rounded-lg border text-xs transition-colors ${
                    active
                      ? 'border-primary bg-primary/15 text-foreground'
                      : 'border-border/60 bg-background/30 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <p className="font-mono font-semibold truncate">{t.name}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Classification Prompt</label>
            <textarea
              value={classifyPrompt}
              onChange={(e) => setClassifyPrompt(e.target.value)}
              rows={3}
              className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-xs text-foreground"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Summary Style Instructions</label>
            <textarea
              value={summaryStyle}
              onChange={(e) => setSummaryStyle(e.target.value)}
              rows={3}
              className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-xs text-foreground"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-border/50 flex flex-col sm:flex-row gap-3 items-end justify-between">
          <div className="flex-1 w-full sm:max-w-xs space-y-1">
            <label className="text-xs text-muted-foreground">Dry-Run Test Topic</label>
            <input
              type="text"
              value={testTopic}
              onChange={(e) => setTestTopic(e.target.value)}
              className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-xs text-foreground"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleDryRun}
              disabled={runningDry}
              className="px-4 py-2 rounded-md border border-primary/40 text-primary text-sm font-medium hover:bg-primary/10 flex items-center gap-2"
            >
              {runningDry ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              Test Dry-Run (5 docs)
            </button>
            <button
              type="submit"
              disabled={publishing}
              className="px-5 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 flex items-center gap-2"
            >
              {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Publish Agent Live
            </button>
          </div>
        </div>

        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
        {publishSuccess && (
          <p className="text-xs text-green-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" /> {publishSuccess}
          </p>
        )}
      </form>

      {dryRunResult && (
        <div className="glass-panel p-6 rounded-xl border border-primary/30 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-primary">Dry-Run Preview Result (Not Persisted)</h3>
            {dryRunResult.telemetry && (
              <span className="text-xs text-muted-foreground font-mono">
                {dryRunResult.telemetry.total_tokens} tok • ${dryRunResult.telemetry.estimated_usd_cost.toFixed(5)}
              </span>
            )}
          </div>
          {dryRunResult.synthesis && (
            <p className="text-sm text-foreground/90 leading-relaxed">{dryRunResult.synthesis}</p>
          )}
          {dryRunResult.digest_draft?.map((item, idx) => (
            <div key={idx} className="p-4 rounded-lg bg-secondary/20 border border-border/50 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">{item.title}</h4>
                <VerifiedBadge item={item} />
              </div>
              <p className="text-xs text-foreground/90">{item.summary}</p>
            </div>
          ))}
          <RejectedDocsPanel
            docs={dryRunResult.rejected_docs}
            digestId="live"
            watchTopic={testTopic}
            sectionSlug="dry-run"
          />
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Registered Agents ({agents.length})
        </h2>
        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin text-primary" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {agents.map((a) => (
              <div key={a.slug} className="glass-panel p-4 rounded-xl border border-border/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-foreground">{a.name}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] px-2 py-0.5 rounded bg-secondary text-muted-foreground">
                      {a.region}
                    </span>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded ${
                        a.is_builtin ? 'bg-zinc-500/20 text-zinc-300' : 'bg-primary/20 text-primary'
                      }`}
                    >
                      {a.is_builtin ? 'Built-in' : 'Custom'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{a.description}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {a.mcp_tools.map((t) => (
                    <span key={t} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-background/50 text-muted-foreground">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
