import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Lets the background remover use several threads in the back office (same headers as the Node server sends there).
  server: { headers: { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "credentialless" } },
  optimizeDeps: { exclude: ["onnxruntime-web"] }, // it finds its .wasm file next to itself
  worker: { format: "es" },
});
