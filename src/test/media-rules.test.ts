import { describe, it, expect } from "vitest";
import { validateFrame, validateVideo } from "../lib/media-rules";
describe("Arquivos seguros", () => {
  it("aceita PNG com transparência", () => {
    expect(validateFrame("image/png", 1080, 1920, true)).toBeNull();
    expect(validateFrame("image/png", 1080, 1920, false)).not.toBeNull();
  });
  it("rejeita formatos que não são vídeo", () => {
    expect(validateVideo({ type: "text/plain", size: 100 })).not.toBeNull();
    expect(validateVideo({ type: "video/mp4", size: 100 })).toBeNull();
  });
});
