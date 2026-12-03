
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  // Usa Vercel na implantação da Vercel.
  // Mantém o destino padrão do Lovable nos demais ambientes.
  nitro: {
    ...(process.env["VERCEL"] ? { preset: "vercel" } : {}),
  },

  tanstackStart: {
    server: { entry: "server" },
  },
});
