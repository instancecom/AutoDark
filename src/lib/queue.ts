import type { Json } from '@/integrations/supabase/types';
import { zonedToUtc, type Slot } from './publishing';
export type QueueVideo = { id: string; created_at: string; status: string; frame_id: string | null; processed_path: string | null; metadata: Json };
export function metadataObject(metadata: Json): Record<string, Json | undefined> {
  return metadata && typeof metadata === 'object' && !Array.isArray(metadata) ? metadata : {};
}
export function needsRendering(video: Pick<QueueVideo, 'frame_id' | 'processed_path'>) {
  return Boolean(video.frame_id && !video.processed_path);
}
export function canPublish(video: QueueVideo) {
  return ['imported', 'customizing', 'review', 'approved'].includes(video.status)
    && metadataObject(video.metadata)['queue_enabled'] !== false && !needsRendering(video);
}
export function queuedVideos<T extends QueueVideo>(videos: T[]): T[] {
  return videos.filter(v => ['imported', 'customizing', 'review', 'approved'].includes(v.status) && metadataObject(v.metadata)['queue_enabled'] !== false)
    .sort((a,b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}
export function projectQueue<T extends QueueVideo>(videos: T[], slots: Slot[], timezone: string, now: Date, reserved: string[] = []) {
  const queue = queuedVideos(videos);
  const dates: Date[] = [];
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (key: string) => Number(parts.find(p => p.type === key)?.value ?? 0);
  const base = Date.UTC(part('year'), part('month') - 1, part('day'), 12);
  const used = new Set(reserved);
  for (let day = 0; day < 366 && dates.length < queue.length; day++) {
    const date = new Date(base + day * 86400000);
    for (const slot of slots.filter(s => s.day === date.getUTCDay()).sort((a,b) => a.time.localeCompare(b.time))) {
      const [h = '0', m = '0'] = slot.time.split(':');
      const at = zonedToUtc(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), Number(h), Number(m), timezone);
      if (at > now && !used.has(at.toISOString())) dates.push(at);
      if (dates.length >= queue.length) break;
    }
  }
  return queue.map((video,i) => ({ video, at: dates[i] ?? null, blocked: needsRendering(video) }));
}
export const videoStatus: Record<string,string> = { imported: 'Na biblioteca', customizing: 'Em preparação', review: 'Em revisão', approved: 'Na fila', scheduled: 'Enviando', published: 'Publicado', failed: 'Falhou' };
