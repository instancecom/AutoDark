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

export const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
export function validateInstagramImage(file: { type: string; size: number }, width: number, height: number) {
  if (file.type !== "image/jpeg") return "Para Feed e Stories, envie imagens em JPG/JPEG.";
  if (file.size === 0) return "A imagem está vazia.";
  if (file.size > MAX_IMAGE_SIZE) return "A imagem deve ter até 8 MB.";
  if (width < 320 || width > 1440) return "A largura da imagem deve ficar entre 320 e 1.440 pixels.";
  const ratio = width / height;
  if (ratio < 0.8 || ratio > 1.91) return "Para publicação no Feed, use proporção entre 4:5 e 1,91:1.";
  return null;
}
