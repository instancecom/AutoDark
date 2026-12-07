import { describe, expect, it } from "vitest";
import { dueOccurrences, instagramCaption } from "../lib/publishing";

const tz = "America/Sao_Paulo"; // UTC-3
describe("agendamento semanal", () => {
  it("dispara sexta 15:00 no horário de Brasília", () => {
    const now = new Date("2026-12-04T18:05:00Z"); // sexta 15:05 local
    expect(dueOccurrences([{ day: 5, time: "15:00:00" }], tz, now, 20).map((d) => d.toISOString())).toEqual(["2026-12-04T18:00:00.000Z"]);
  });
  it("não dispara antes do horário nem depois da janela", () => {
    expect(dueOccurrences([{ day: 5, time: "15:00:00" }], tz, new Date("2026-12-04T17:59:00Z"), 20)).toEqual([]);
    expect(dueOccurrences([{ day: 5, time: "15:00:00" }], tz, new Date("2026-12-04T18:30:00Z"), 20)).toEqual([]);
  });
  it("não dispara em outro dia da semana", () => {
    expect(dueOccurrences([{ day: 6, time: "15:00:00" }], tz, new Date("2026-12-04T18:05:00Z"), 20)).toEqual([]);
  });
  it("junta legenda e hashtags", () => {
    expect(instagramCaption(" Oi ", "#meme")).toBe("Oi\n\n#meme");
  });
});
