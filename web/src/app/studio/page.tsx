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
import { PageHeader } from '@/components/PageHeader';
import { RejectedDocsPanel } from '@/components/RejectedDocsPanel';
import { Play, Plus, Loader2, CheckCircle2 } from 'lucide-react';
import clsx from 'clsx';

const fieldLabel = 'font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground';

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
      setPublishSuccess(`Published live as slug "${res.slug}" in ${res.region}.`);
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
    <div className="max-w-5xl pb-20 space-y-10">
      <PageHeader
        kicker="Watch Studio · Agent builder"
        title="Watch Studio"
        description="Compose custom intelligence agents from MCP tools, preview with a 5-doc dry run, and deploy live without restart."
      />

      <form onSubmit={handlePublish} className="panel overflow-hidden">
        <div className="panel-head">
          <span>Create custom intelligence agent</span>
          <span>Deploys live</span>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="agent-name" className={fieldLabel}>
                Agent name
              </label>
              <input
                id="agent-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Semiconductor export radar"
                className="field"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="agent-region" className={fieldLabel}>
                Region
              </label>
              <select
                id="agent-region"
                value={agentRegion}
                onChange={(e) => setAgentRegion(e.target.value)}
                className="field"
              >
                {regions.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.flag} {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="agent-topics" className={fieldLabel}>
                Default topics (comma-separated)
              </label>
              <input
                id="agent-topics"
                type="text"
                value={defaultTopicsText}
                onChange={(e) => setDefaultTopicsText(e.target.value)}
                className="field"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="agent-description" className={fieldLabel}>
              Description
            </label>
            <input
              id="agent-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What filings, bills, or markets does this agent track?"
              className="field"
            />
          </div>

          <fieldset className="space-y-2">
            <legend className={fieldLabel + ' mb-2'}>
              MCP data connectors ({selectedTools.length} selected)
            </legend>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
              {tools.map((t) => {
                const active = selectedTools.includes(t.name);
                return (
                  <button
                    key={t.name}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTool(t.name)}
                    className={clsx(
                      'truncate rounded-[2px] border px-2.5 py-2 text-left font-mono text-[11px] transition-colors',
                      active
                        ? 'border-transparent bg-mark font-medium text-mark-foreground'
                        : 'border-border text-muted-foreground hover:border-border-strong hover:text-foreground'
                    )}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="agent-classify" className={fieldLabel}>
                Classification prompt
              </label>
              <textarea
                id="agent-classify"
                value={classifyPrompt}
                onChange={(e) => setClassifyPrompt(e.target.value)}
                rows={3}
                className="field font-mono text-[11px] leading-relaxed"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="agent-summary" className={fieldLabel}>
                Summary style instructions
              </label>
              <textarea
                id="agent-summary"
                value={summaryStyle}
                onChange={(e) => setSummaryStyle(e.target.value)}
                rows={3}
                className="field font-mono text-[11px] leading-relaxed"
              />
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="w-full space-y-1.5 sm:max-w-xs">
              <label htmlFor="agent-test-topic" className={fieldLabel}>
                Dry-run test topic
              </label>
              <input
                id="agent-test-topic"
                type="text"
                value={testTopic}
                onChange={(e) => setTestTopic(e.target.value)}
                className="field text-[13px]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDryRun}
                disabled={runningDry}
                className="btn btn-outline"
              >
                {runningDry ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4" aria-hidden="true" />
                )}
                Test dry-run (5 docs)
              </button>
              <button type="submit" disabled={publishing} className="btn btn-primary">
                {publishing ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="w-4 h-4" aria-hidden="true" />
                )}
                Publish agent live
              </button>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs text-destructive">
              {errorMsg}
            </p>
          )}
          {publishSuccess && (
            <p className="flex items-center gap-1.5 text-xs text-success">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> {publishSuccess}
            </p>
          )}
        </div>
      </form>

      {dryRunResult && (
        <section className="panel overflow-hidden">
          <div className="panel-head">
            <span>Dry-run preview · not persisted</span>
            {dryRunResult.telemetry && (
              <span className="normal-case tracking-normal tabular-nums">
                {dryRunResult.telemetry.total_tokens} tok · $
                {dryRunResult.telemetry.estimated_usd_cost.toFixed(5)}
              </span>
            )}
          </div>
          <div className="space-y-5 p-5 sm:p-6">
            {dryRunResult.synthesis && (
              <p className="max-w-[68ch] font-serif text-[19px] leading-[1.6] text-foreground">
                {dryRunResult.synthesis}
              </p>
            )}
            {dryRunResult.digest_draft?.map((item, idx) => (
              <div key={idx} className="space-y-2 border-t border-border-strong pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="max-w-[52ch] font-serif text-[1.25rem] font-medium leading-snug text-foreground text-balance">
                    {item.title}
                  </h4>
                  <VerifiedBadge item={item} />
                </div>
                <p className="text-xs leading-relaxed text-foreground/85">{item.summary}</p>
              </div>
            ))}
            <RejectedDocsPanel
              docs={dryRunResult.rejected_docs}
              digestId="live"
              watchTopic={testTopic}
              sectionSlug="dry-run"
            />
          </div>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4 border-b-2 border-foreground pb-3">
          <h2 className="font-serif text-[2rem] font-semibold leading-none tracking-[-0.02em] text-foreground">
            Registered agents
          </h2>
          <span className="tag tabular-nums">{agents.length}</span>
        </div>
        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {agents.map((a) => (
              <article key={a.slug} className="panel space-y-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-[1.3rem] font-medium leading-tight tracking-tight text-foreground">
                    {a.name}
                  </h3>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="tag">{a.region}</span>
                    <span className={`tag ${a.is_builtin ? '' : 'tag-primary'}`}>
                      {a.is_builtin ? 'Built-in' : 'Custom'}
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{a.description}</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-border pt-3">
                  {a.mcp_tools.map((t) => (
                    <span key={t} className="font-mono text-[10px] text-muted-foreground">
                      {t}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
