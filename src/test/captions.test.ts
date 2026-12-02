import { it, expect } from "vitest";
import { readCaption, saveCaption } from "../lib/captions";
it("preserva o conteúdo sem alteração e mantém campos separados por rede", () => {
  const original = { caption: "Meu vídeo! 😄", title: "Um título", hashtags: "#memes #humor" };
  const instagram = saveCaption({}, "instagram", original);
  const youtube = saveCaption(instagram, "youtube", {
    caption: "Descrição do Shorts",
    title: "Título do Shorts",
    hashtags: "#shorts",
  });
  expect(readCaption(youtube, "instagram")).toEqual(original);
  expect(readCaption(youtube, "youtube").title).toBe("Título do Shorts");
});
