export interface VideoEmbedInfo {
  kind: 'direct' | 'youtube' | 'vimeo' | 'external';
  embedUrl: string;
}

export function resolveVideoEmbed(rawUrl: string): VideoEmbedInfo {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { kind: 'external', embedUrl: '' };
  }

  if (trimmed.startsWith('/api/files/') || trimmed.startsWith('blob:')) {
    return { kind: 'direct', embedUrl: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    if (host.includes('youtube.com')) {
      const vid = parsed.searchParams.get('v');
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return { kind: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${vid}` };
      }
      const embedMatch = parsed.pathname.match(/\/embed\/([a-zA-Z0-9_-]{6,20})/);
      if (embedMatch) {
        return { kind: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${embedMatch[1]}` };
      }
    }

    if (host === 'youtu.be') {
      const vid = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return { kind: 'youtube', embedUrl: `https://www.youtube-nocookie.com/embed/${vid}` };
      }
    }

    if (host.includes('vimeo.com')) {
      const idMatch = parsed.pathname.match(/\/(\d{6,14})/);
      if (idMatch) {
        return { kind: 'vimeo', embedUrl: `https://player.vimeo.com/video/${idMatch[1]}` };
      }
    }

    if (/\.(mp4|webm|mov)(\?.*)?$/i.test(parsed.pathname)) {
      return { kind: 'direct', embedUrl: trimmed };
    }

    return { kind: 'external', embedUrl: trimmed };
  } catch {
    return { kind: 'external', embedUrl: '' };
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'External link';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatShortDate(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ms));
}

export function inferAssetTypeFromFile(fileName: string, mimeType: string): 'video' | 'document' | 'template' | 'deck' {
  const lower = fileName.toLowerCase();
  if (mimeType.startsWith('video/') || /\.(mp4|webm|mov)$/.test(lower)) {
    return 'video';
  }
  if (/\.(xlsx|xls|csv)$/.test(lower)) {
    return 'template';
  }
  if (/\.(pptx|ppt)$/.test(lower)) {
    return 'deck';
  }
  return 'document';
}

export const CATEGORY_LABELS: Record<string, string> = {
  training_guide: 'Training Guide',
  master_data: 'Master Data',
  sop: 'SOP',
  video_walkthrough: 'Video Walkthrough',
  cutover: 'Cutover',
  reference: 'Reference',
};

export const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  in_review: 'In Review',
  published: 'Published',
  archived: 'Archived',
  superseded: 'Superseded',
};

export const ASSET_TYPE_LABELS: Record<string, string> = {
  video: 'Video',
  document: 'Document',
  template: 'Template',
  deck: 'Deck',
};
