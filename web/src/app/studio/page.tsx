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

const fieldLabel = 'text-[13px] font-semibold text-foreground';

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
    <div className="mx-auto max-w-5xl space-y-10 pb-24">
      <PageHeader
        kicker="Watch studio · Build your own"
        title="Watch studio"
        description="For power users: put together your own source agent from our connectors, try it on a few documents, then make it available in every watch."
      />

      <form onSubmit={handlePublish} className="panel overflow-hidden">
        <div className="panel-head">
          <span>Build a source agent</span>
          <span>Goes live straight away</span>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="agent-name" className={fieldLabel}>
                Name your agent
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
                Starter topics (comma-separated)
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
              What should this agent track?
            </label>
            <input
              id="agent-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What filings, bills, or markets should it follow?"
              className="field"
            />
          </div>

          <fieldset className="space-y-2">
            <legend className={fieldLabel + ' mb-2'}>
              Where it can search ({selectedTools.length} chosen)
            </legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
              {tools.map((t) => {
                const active = selectedTools.includes(t.name);
                return (
                  <button
                    key={t.name}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTool(t.name)}
                    className={clsx(
                      'truncate rounded-full border px-3 py-2 text-left text-[12.5px] transition-colors',
                      active
                        ? 'border-transparent bg-primary font-semibold text-primary-foreground'
                        : 'border-border bg-well text-muted-foreground hover:border-border-strong hover:text-foreground'
                    )}
                  >
                    {t.name.replace(/^search_/, '')}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="agent-classify" className={fieldLabel}>
                How it decides what&apos;s relevant
              </label>
              <textarea
                id="agent-classify"
                value={classifyPrompt}
                onChange={(e) => setClassifyPrompt(e.target.value)}
                rows={3}
                className="field font-mono text-[12px] leading-relaxed"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="agent-summary" className={fieldLabel}>
                How it should write the summary
              </label>
              <textarea
                id="agent-summary"
                value={summaryStyle}
                onChange={(e) => setSummaryStyle(e.target.value)}
                rows={3}
                className="field font-mono text-[12px] leading-relaxed"
              />
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="w-full space-y-1.5 sm:max-w-xs">
              <label htmlFor="agent-test-topic" className={fieldLabel}>
                Topic to test it with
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
                Try a test run (5 documents)
              </button>
              <button type="submit" disabled={publishing} className="btn btn-primary">
                {publishing ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="w-4 h-4" aria-hidden="true" />
                )}
                Put it live
              </button>
            </div>
          </div>

          {errorMsg && (
            <p role="alert" className="text-[13.5px] text-destructive">
              {errorMsg}
            </p>
          )}
          {publishSuccess && (
            <p className="flex items-center gap-1.5 text-[13.5px] text-primary">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" /> {publishSuccess}
            </p>
          )}
        </div>
      </form>

      {dryRunResult && (
        <section className="panel overflow-hidden">
          <div className="panel-head">
            <span>Test run preview · nothing is saved yet</span>
            {dryRunResult.telemetry && (
              <span className="font-normal tabular-nums">
                {dryRunResult.telemetry.total_tokens} tokens · $
                {dryRunResult.telemetry.estimated_usd_cost.toFixed(5)}
              </span>
            )}
          </div>
          <div className="space-y-5 p-5 sm:p-6">
            {dryRunResult.synthesis && (
              <p className="max-w-[68ch] text-[16px] leading-[1.65] text-foreground">
                {dryRunResult.synthesis}
              </p>
            )}
            {dryRunResult.digest_draft?.map((item, idx) => (
              <div key={idx} className="space-y-2 rounded-2xl bg-well p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="max-w-[52ch] font-display text-[1.2rem] font-semibold leading-snug tracking-[-0.02em] text-foreground text-balance">
                    {item.title}
                  </h4>
                  <VerifiedBadge item={item} />
                </div>
                <p className="text-[13.5px] leading-relaxed text-foreground/85">{item.summary}</p>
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
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="kicker">Ready to use</p>
            <h2 className="font-display text-[1.85rem] font-semibold leading-none tracking-[-0.03em] text-foreground">
              Source agents
            </h2>
          </div>
          <span className="tag tabular-nums">{agents.length}</span>
        </div>
        {loading ? (
          <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {agents.map((a) => (
              <article key={a.slug} className="panel space-y-3 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-[1.25rem] font-semibold leading-tight tracking-[-0.02em] text-foreground">
                    {a.name}
                  </h3>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="tag">{a.region}</span>
                    <span className={`tag ${a.is_builtin ? '' : 'tag-primary'}`}>
                      {a.is_builtin ? 'Built-in' : 'Custom'}
                    </span>
                  </div>
                </div>
                <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                  {a.description}
                </p>
                <div className="flex flex-wrap gap-1.5 border-t border-border pt-3">
                  {a.mcp_tools.map((t) => (
                    <span key={t} className="tag">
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
