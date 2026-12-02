export const MAX_VIDEO_SIZE = 250 * 1024 * 1024;
export function validateVideo(file: { type: string; size: number }) {
  if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type))
    return "Use vídeos MP4, WebM ou MOV.";
  if (file.size > MAX_VIDEO_SIZE) return "O vídeo deve ter até 250 MB.";
  if (file.size === 0) return "O arquivo está vazio.";
  return null;
}
export function validateFrame(type: string, width: number, height: number, transparent: boolean) {
  if (type !== "image/png") return "Use uma moldura PNG.";
  if (width !== 1080 || height !== 1920) return "A moldura deve ter 1080 × 1920 pixels.";
  if (!transparent) return "A moldura precisa ter transparência.";
  return null;
}
