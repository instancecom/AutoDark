import { describe, expect, it } from 'vitest';
import { canPublish, projectQueue } from '../lib/queue';
import { constrainBox, modelSchema, defaultModel } from '../lib/models';
const video = { id: 'a', created_at: '2026-12-01T00:00:00Z', status: 'approved', frame_id: null, processed_path: null, metadata: { queue_enabled: true } };
describe('fila e modelos', () => {
  it('não publica moldura antes de renderizar', () => {
    expect(canPublish({ ...video, frame_id: 'frame' })).toBe(false);
    expect(canPublish({ ...video, frame_id: 'frame', processed_path: 'owner/render.mp4' })).toBe(true);
  });
  it('não publica vídeo retirado da fila', () => { expect(canPublish({ ...video, metadata: { queue_enabled: false } })).toBe(false); });
  it('projeta FIFO sem antecipar o horário de Brasília', () => {
    const result = projectQueue([{ ...video, id: 'b', created_at: '2026-12-02T00:00:00Z' }, video], [{ day: 2, time: '10:00' }], 'America/Sao_Paulo', new Date('2026-12-08T12:59:00Z'));
    expect(result.map(r => [r.video.id, r.at?.toISOString()])).toEqual([['a','2026-12-08T13:00:00.000Z'], ['b','2026-12-15T13:00:00.000Z']]);
  });
  it('mantém a caixa do vídeo dentro de 1080 por 1920', () => {
    expect(constrainBox({ x: 1000, y: 1900, width: 600, height: 800, fit: 'cover' })).toEqual({ x: 480, y: 1120, width: 600, height: 800, fit: 'cover' });
    expect(modelSchema.safeParse({ ...defaultModel(), videoBox: { x: 1000, y: 0, width: 1080, height: 1920, fit: 'cover' } }).success).toBe(false);
  });
});
