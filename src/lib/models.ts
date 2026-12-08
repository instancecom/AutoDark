import { z } from 'zod';
import type { Json } from '@/integrations/supabase/types';

export const videoBoxSchema = z.object({
  x: z.number().min(0).max(1080), y: z.number().min(0).max(1920),
  width: z.number().min(80).max(1080), height: z.number().min(80).max(1920),
  fit: z.enum(['cover', 'contain']),
}).refine(b => b.x + b.width <= 1080 && b.y + b.height <= 1920);
const textSchema = z.object({ id: z.string(), text: z.string().max(500), x: z.number(), y: z.number(), width: z.number(), fontSize: z.number().min(12).max(160), color: z.string(), bold: z.boolean() });
const imageSchema = z.object({ id: z.string(), path: z.string(), x: z.number(), y: z.number(), width: z.number(), height: z.number() });
export const modelSchema = z.object({ version: z.literal(1), background: z.string(), videoBox: videoBoxSchema, texts: z.array(textSchema).max(20), images: z.array(imageSchema).max(20) });
export type VisualModel = z.infer<typeof modelSchema>;
export type VideoBox = VisualModel['videoBox'];
export function defaultModel(): VisualModel {
  return { version: 1, background: 'background', videoBox: { x: 0, y: 360, width: 1080, height: 1200, fit: 'cover' }, texts: [], images: [] };
}
export function readModel(metadata: Json): VisualModel {
  const parsed = modelSchema.safeParse(metadata);
  return parsed.success ? parsed.data : defaultModel();
}
export function constrainBox(box: VideoBox): VideoBox {
  const width = Math.max(80, Math.min(1080, Math.round(box.width)));
  const height = Math.max(80, Math.min(1920, Math.round(box.height)));
  return { ...box, width, height, x: Math.max(0, Math.min(1080 - width, Math.round(box.x))), y: Math.max(0, Math.min(1920 - height, Math.round(box.y))) };
}
