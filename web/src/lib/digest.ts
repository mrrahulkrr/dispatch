import type { DigestDoc, DigestItem, SourceSnapshot } from '@/lib/api';

export interface BriefEntry {
  key: string;
  digest: DigestDoc;
  item: DigestItem;
  itemIndex: number;
  snapshot: SourceSnapshot | null;
}

const stripMarkdown = (text: string) =>
  text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/[*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function itemTitle(item: DigestItem, fallbackIndex?: number): string {
  if (item.title?.trim()) return item.title.trim();

  const match = (item.summary || '').match(
    /(?:^|\n)\s*(?:#{1,4}\s*)?(?:\*\*)?Summary(?:\*\*)?:\s*([^\n]+)/i
  );
  if (match?.[1]) {
    const raw = match[1].split(/\s*(?:\*\*)?Source(?:\s+URL)?(?:\*\*)?\s*:/i)[0];
    const cleaned = stripMarkdown(raw);
    if (cleaned) return cleaned;
  }

  const firstLine = (item.summary || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (firstLine) {
    const cleaned = stripMarkdown(firstLine);
    if (cleaned) {
      return cleaned.length > 120 ? `${cleaned.slice(0, 117).trimEnd()}…` : cleaned;
    }
  }

  return fallbackIndex != null ? `Briefing item ${fallbackIndex + 1}` : 'Briefing item';
}

export function itemSourceLabel(item: DigestItem, sectionSlug?: string): string {
  if (item.source?.trim()) return item.source.replace(/[_-]+/g, ' ').trim();
  if (item.source_url) {
    try {
      return new URL(item.source_url).hostname.replace(/^www\./, '');
    } catch {
      // Fall through to the section label when the URL is malformed.
    }
  }
  return sectionSlug ? sectionSlug.replace(/-/g, ' ') : 'Source';
}

export function itemExcerpt(item: DigestItem, maxLength = 190): string {
  const bodyLines = (item.summary || '').split(/\r?\n/).filter((line) => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    if (/^#{1,6}\s/.test(trimmed)) return false;
    if (/^(?:\*\*)?Summary(?:\*\*)?:/i.test(trimmed)) return false;
    if (/^(?:\*\*)?Source(?:\s+URL)?(?:\*\*)?:/i.test(trimmed)) return false;
    // Skip standalone numbered section labels such as "**1. Core Contribution**".
    if (/^(?:\*\*)?\d+\.\s+[A-Z][A-Za-z ]{2,40}(?:\*\*)?:?$/.test(trimmed)) return false;
    return true;
  });

  const plain = stripMarkdown(bodyLines.join(' '));
  if (plain.length <= maxLength) return plain;

  const cut = plain.slice(0, maxLength);
  const breakAt = cut.lastIndexOf(' ');
  return `${cut.slice(0, breakAt > maxLength * 0.6 ? breakAt : maxLength).trimEnd()}…`;
}

// The modal header already shows the title and source link, so drop the summary's
// duplicated "Summary:" heading and leading Source citation line.
export function itemSummaryBody(item: DigestItem): string {
  return (item.summary || '')
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (/^#{1,6}\s*Summary\b/i.test(trimmed)) return false;
      if (/^(?:\*\*)?Source(?:\s+URL)?(?:\*\*)?:/i.test(trimmed)) return false;
      return true;
    })
    .join('\n')
    .trim();
}

export function readingMinutes(entry: BriefEntry): number {
  const words = `${entry.item.summary || ''} ${entry.item.impact_note || ''}`
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 210));
}

export function collectBriefEntries(digests: DigestDoc[]): BriefEntry[] {
  return digests.flatMap((digest) =>
    (digest.digest_draft || []).map((item, itemIndex) => ({
      key: `${digest.id}:${itemIndex}`,
      digest,
      item,
      itemIndex,
      snapshot: item.id ? digest.source_snapshots?.[item.id] ?? null : null,
    }))
  );
}

export function searchableText(entry: BriefEntry): string {
  const { item, digest } = entry;
  return [
    item.title,
    item.summary,
    item.impact_note,
    item.source,
    item.source_url,
    digest.section_slug,
    digest.watch_topic,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}
