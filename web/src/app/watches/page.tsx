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
import { Play, Pause, Trash2, Plus, Clock, Activity, Loader2, Zap } from 'lucide-react';
import clsx from 'clsx';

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
        <Loader2 className="animate-spin w-8 h-8 text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto pb-20">
      <div className="flex justify-between items-end mb-10">
        <header>
          <h1 className="text-3xl font-bold glow-text mb-2">⏱️ My Watches ({region})</h1>
          <p className="text-muted-foreground">Automated recurring agents monitoring your topics.</p>
        </header>
        <button
          onClick={() => setShowForm(!showForm)}
          className="bg-primary text-primary-foreground px-4 py-2 rounded-md font-medium hover:bg-primary/90 transition-colors flex items-center gap-2 shadow-[0_0_15px_var(--color-primary)] opacity-90 hover:opacity-100"
        >
          <Plus className="w-4 h-4" /> New Watch
        </button>
      </div>

      {showForm && (
        <div className="glass-panel p-6 rounded-xl border border-primary/30 mb-8">
          <h2 className="text-xl font-semibold mb-4 text-foreground">Configure New Watch ({region})</h2>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Topic / Keyword</label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. AI regulation, AAPL"
                  className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-foreground focus:outline-none focus:border-primary/50"
                />
                {suggestedTopics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {suggestedTopics.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTopic(t)}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-secondary/70 border border-border hover:border-primary/50 text-muted-foreground hover:text-primary"
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Agent (Data Source)</label>
                <select
                  value={selectedSection}
                  onChange={(e) => setSelectedSection(e.target.value)}
                  className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-foreground focus:outline-none focus:border-primary/50"
                >
                  {sections.map((s) => (
                    <option key={s.slug} value={s.slug} className="bg-background text-foreground">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Frequency</label>
              <div className="flex gap-4">
                {['Twice Daily', 'Daily', 'Weekly'].map((f) => (
                  <label
                    key={f}
                    className={clsx(
                      'flex-1 border rounded-lg p-3 cursor-pointer transition-all text-center text-sm',
                      interval === f
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border hover:border-primary/50 text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <input
                      type="radio"
                      name="interval"
                      value={f}
                      checked={interval === f}
                      onChange={(e) => setInterval(e.target.value)}
                      className="hidden"
                    />
                    {f}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Slack Webhook URL (Optional)</label>
                <input
                  type="url"
                  value={slackWebhook}
                  onChange={(e) => setSlackWebhook(e.target.value)}
                  placeholder="https://hooks.slack.com/services/..."
                  className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-muted-foreground">Signed JSON Webhook URL (Optional)</label>
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://your-service.example.com/dispatch-hook"
                  className="w-full bg-background/50 border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/50"
                />
              </div>
            </div>

            {formError && <p className="text-red-400 text-sm mt-2">{formError}</p>}

            <div className="pt-4 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 text-muted-foreground hover:text-foreground transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={formSubmitting}
                className="bg-primary text-primary-foreground px-6 py-2 rounded-md font-medium hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center gap-2"
              >
                {formSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                Start Tracking
              </button>
            </div>
          </form>
        </div>
      )}

      {watches.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground glass-panel rounded-xl border border-dashed border-border/50">
          <Clock className="w-12 h-12 mx-auto mb-4 opacity-20" />
          <p>You don&apos;t have any active watches in {region}.</p>
          <button onClick={() => setShowForm(true)} className="mt-4 text-primary hover:underline text-sm">
            Create your first watch
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {watches.map((w) => (
            <div key={w.id} className="glass-panel p-6 rounded-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4">
                {w.is_active ? (
                  <span className="flex items-center gap-1.5 text-xs font-medium text-green-400 bg-green-400/10 px-2 py-1 rounded">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse"></span> Active
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs font-medium text-yellow-400 bg-yellow-400/10 px-2 py-1 rounded">
                    <Pause className="w-2.5 h-2.5" /> Paused
                  </span>
                )}
              </div>

              <h3 className="text-xl font-bold text-foreground mb-1 pr-24">{w.watch_topic}</h3>
              <div className="flex items-center gap-3 text-xs text-muted-foreground mb-4">
                <span className="bg-secondary/50 px-2 py-0.5 rounded">{w.schedule_interval}</span>
                <span className="flex items-center gap-1">
                  <Activity className="w-3 h-3" /> Agent: {w.section_slug}
                </span>
              </div>

              <div className="text-xs text-muted-foreground/70 mb-6 space-y-1">
                <p>Created: {new Date(w.created_at).toLocaleString()}</p>
                {w.last_run_at && <p>Last Run: {new Date(w.last_run_at).toLocaleString()}</p>}
                {w.last_status && (
                  <p>
                    Last Status:{' '}
                    <span className={w.last_status === 'failed' ? 'text-red-400' : 'text-green-400'}>
                      {w.last_status}
                    </span>
                  </p>
                )}
                {w.last_error && <p className="text-red-400 truncate">Error: {w.last_error}</p>}
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {w.delivery_channels?.email !== false && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-secondary/60 text-muted-foreground">Email</span>
                  )}
                  {w.delivery_channels?.slack_webhook && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-primary/15 text-primary">Slack Block Kit</span>
                  )}
                  {w.delivery_channels?.webhook_url && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-green-500/15 text-green-400">HMAC Webhook</span>
                  )}
                </div>
              </div>

              <div className="flex justify-between items-center border-t border-border/50 pt-4 mt-auto gap-2">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleToggle(w.id)}
                    className={clsx(
                      'text-xs flex items-center gap-1.5 px-3 py-1.5 rounded transition-colors',
                      w.is_active ? 'text-yellow-400 hover:bg-yellow-400/10' : 'text-green-400 hover:bg-green-400/10'
                    )}
                  >
                    {w.is_active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {w.is_active ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    onClick={() => handleRunNow(w.id)}
                    disabled={runningWatchId === w.id}
                    className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded text-primary hover:bg-primary/10 transition-colors disabled:opacity-50"
                  >
                    {runningWatchId === w.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Zap className="w-3.5 h-3.5" />
                    )}
                    Run Now
                  </button>
                </div>

                <button
                  onClick={() => handleDelete(w.id)}
                  className="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded text-red-400/70 hover:text-red-400 hover:bg-red-400/10 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
