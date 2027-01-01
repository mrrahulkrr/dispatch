'use client';

import { useEffect, useState } from 'react';
import {
  fetchWatches,
  createWatch,
  deleteWatch,
  toggleWatch,
  triggerWatchNow,
  fetchSections,
  ScheduledRun,
  Section,
} from '@/lib/api';
import { useRegion } from '@/lib/region-context';
import { PageHeader } from '@/components/PageHeader';
import { Play, Pause, Trash2, Plus, Clock, Loader2, Zap } from 'lucide-react';
import clsx from 'clsx';

const fieldLabel = 'text-[13px] font-semibold text-foreground';

const FREQUENCY_LABELS: Record<string, string> = {
  'Twice Daily': 'Twice a day',
  Daily: 'Every day',
  Weekly: 'Once a week',
};

export default function MyWatches() {
  const { region } = useRegion();
  const [watches, setWatches] = useState<ScheduledRun[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [topic, setTopic] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [interval, setInterval] = useState('Daily');
  const [slackWebhook, setSlackWebhook] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [runningWatchId, setRunningWatchId] = useState<string | null>(null);

  const loadData = async (activeRegion: string) => {
    setLoading(true);
    const [wData, sData] = await Promise.all([fetchWatches(), fetchSections(activeRegion)]);
    setWatches(wData.filter((w) => w.region === activeRegion));
    setSections(sData);
    if (sData.length > 0) setSelectedSection(sData[0].slug);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchWatches(), fetchSections(region)]).then(([wData, sData]) => {
      if (!active) return;
      setWatches(wData.filter((w) => w.region === region));
      setSections(sData);
      if (sData.length > 0) setSelectedSection(sData[0].slug);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [region]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setFormError('Please enter a watch topic.');
      return;
    }
    setFormSubmitting(true);
    setFormError('');
    const res = await createWatch(region, selectedSection, topic, interval, {
      email: true,
      slack_webhook: slackWebhook.trim() || null,
      webhook_url: webhookUrl.trim() || null,
    });
    setFormSubmitting(false);

    if (res._error) {
      setFormError(String(res._error));
    } else {
      setShowForm(false);
      setTopic('');
      setSlackWebhook('');
      setWebhookUrl('');
      loadData(region);
    }
  };

  const handleToggle = async (id: string) => {
    setWatches(watches.map((w) => (w.id === id ? { ...w, is_active: !w.is_active } : w)));
    await toggleWatch(id);
    loadData(region);
  };

  const handleDelete = async (id: string) => {
    setWatches(watches.filter((w) => w.id !== id));
    await deleteWatch(id);
  };

  const handleRunNow = async (id: string) => {
    setRunningWatchId(id);
    await triggerWatchNow(id);
    setTimeout(() => {
      setRunningWatchId(null);
      loadData(region);
    }, 1500);
  };

  const activeSectionMeta = sections.find((s) => s.slug === selectedSection);
  const suggestedTopics = activeSectionMeta?.default_topics || [];

  if (loading && watches.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="animate-spin w-8 h-8 text-primary" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl pb-24">
      <PageHeader
        kicker={`Your watches · ${region}`}
        title="Watches"
        description="A watch is a topic Dispatch follows for you. When something important turns up, you get a short brief — checked against the source and ready to read."
        actions={
          <button
            type="button"
            onClick={() => setShowForm(!showForm)}
            aria-expanded={showForm}
            className="btn btn-primary"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> New watch
          </button>
        }
      />

      {showForm && (
        <form onSubmit={handleCreate} className="panel dx-rise mb-8 overflow-hidden rounded-3xl">
          <div className="panel-head">
            <span>New watch</span>
            <span>{region}</span>
          </div>
          <div className="space-y-5 p-5 sm:p-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="watch-topic" className={fieldLabel}>
                  What should we watch?
                </label>
                <input
                  id="watch-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. AI regulation, semiconductor exports"
                  className="field"
                />
                {suggestedTopics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {suggestedTopics.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTopic(t)}
                        className="tag transition-colors hover:border-transparent hover:bg-tint hover:text-secondary-foreground"
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-1.5">
                <label htmlFor="watch-agent" className={fieldLabel}>
                  Where should we look?
                </label>
                <select
                  id="watch-agent"
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  className="field"
                >
                  {sections.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <fieldset className="space-y-1.5">
              <legend className={fieldLabel + ' mb-1.5'}>How often should we send your brief?</legend>
              <div className="grid grid-cols-3 gap-2">
                {['Twice Daily', 'Daily', 'Weekly'].map((f) => (
                  <label
                    key={f}
                    className={clsx(
                      'cursor-pointer rounded-2xl border p-3 text-center text-[13.5px] transition-colors',
                      interval === f
                        ? 'border-transparent bg-primary font-semibold text-primary-foreground'
                        : 'border-border text-muted-foreground hover:border-border-strong hover:text-foreground'
                    )}
                  >
                    <input
                      type="radio"
                      name="interval"
                      value={f}
                      checked={interval === f}
                      onChange={(e) => setInterval(e.target.value)}
                      className="sr-only"
                    />
                    {FREQUENCY_LABELS[f] ?? f}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="watch-slack" className={fieldLabel}>
                  Also send to Slack (optional)
                </label>
                <input
                  id="watch-slack"
                  type="url"
                  value={slackWebhook}
                  onChange={(e) => setSlackWebhook(e.target.value)}
                  placeholder="https://hooks.slack.com/services/..."
                  className="field text-[13px]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="watch-webhook" className={fieldLabel}>
                  Or send to a webhook (optional)
                </label>
                <input
                  id="watch-webhook"
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://your-service.example.com/dispatch-hook"
                  className="field text-[13px]"
                />
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-[13.5px] text-destructive">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowForm(false)} className="btn btn-ghost">
                Cancel
              </button>
              <button type="submit" disabled={formSubmitting} className="btn btn-primary">
                {formSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4" aria-hidden="true" />
                )}
                Start watching
              </button>
            </div>
          </div>
        </form>
      )}

      {watches.length === 0 ? (
        <div className="panel dx-rise flex flex-col items-center rounded-3xl px-6 py-14 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-tint text-primary">
            <Clock className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="font-display text-[1.9rem] font-semibold leading-tight tracking-[-0.03em] text-foreground">
            No watches yet in {region}
          </p>
          <p className="mt-1.5 max-w-sm text-[14.5px] leading-relaxed text-muted-foreground">
            Pick a topic you care about and Dispatch will keep an eye on it for you.
          </p>
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="btn btn-primary mt-5"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Create your first watch
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {watches.map((w) => (
            <article key={w.id} className="panel flex flex-col overflow-hidden">
              <div className="panel-head">
                <span className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {FREQUENCY_LABELS[w.schedule_interval] ?? w.schedule_interval}
                </span>
                {w.is_active ? (
                  <span className="flex items-center gap-1.5 text-primary">
                    <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                    On
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <Pause className="h-3 w-3" aria-hidden="true" /> Paused
                  </span>
                )}
              </div>

              <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
                <h3 className="font-display text-[1.6rem] font-semibold leading-[1.1] tracking-[-0.03em] text-foreground text-balance">
                  {w.watch_topic}
                </h3>

                <div className="flex flex-wrap gap-1.5">
                  <span className="tag capitalize">{w.section_slug.replace(/-/g, ' ')}</span>
                  {w.delivery_channels?.email !== false && <span className="tag">Email</span>}
                  {w.delivery_channels?.slack_webhook && (
                    <span className="tag tag-primary">Slack</span>
                  )}
                  {w.delivery_channels?.webhook_url && (
                    <span className="tag tag-primary">Webhook</span>
                  )}
                </div>

                <dl className="space-y-1.5 text-[13px] text-muted-foreground">
                  <div className="flex justify-between gap-4">
                    <dt>Started</dt>
                    <dd className="text-right tabular-nums text-foreground/80">
                      {new Date(w.created_at).toLocaleString()}
                    </dd>
                  </div>
                  {w.last_run_at && (
                    <div className="flex justify-between gap-4">
                      <dt>Last checked</dt>
                      <dd className="text-right tabular-nums text-foreground/80">
                        {new Date(w.last_run_at).toLocaleString()}
                      </dd>
                    </div>
                  )}
                  {w.last_status && (
                    <div className="flex justify-between gap-4">
                      <dt>Last result</dt>
                      <dd
                        className={clsx(
                          'text-right font-medium',
                          w.last_status === 'failed' ? 'text-destructive' : 'text-primary'
                        )}
                      >
                        {w.last_status === 'failed' ? 'Failed' : 'Delivered'}
                      </dd>
                    </div>
                  )}
                </dl>
                {w.last_error && (
                  <p className="truncate rounded-xl bg-rust-tint px-3 py-2 font-mono text-[11px] text-destructive">
                    {w.last_error}
                  </p>
                )}

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-4">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggle(w.id)}
                      className={clsx('btn-sm', w.is_active ? 'btn btn-ghost' : 'btn btn-outline')}
                    >
                      {w.is_active ? (
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {w.is_active ? 'Pause' : 'Resume'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunNow(w.id)}
                      disabled={runningWatchId === w.id}
                      className="btn btn-ghost btn-sm hover:text-primary"
                    >
                      {runningWatchId === w.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      Run now
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(w.id)}
                    aria-label={`Delete watch ${w.watch_topic}`}
                    className="btn btn-ghost btn-sm hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
