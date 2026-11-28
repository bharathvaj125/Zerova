import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // MapLibre loads its web worker from its own file; pre-bundling breaks that in dev
  optimizeDeps: { exclude: ["maplibre-gl"] },
  worker: { format: "es" },
  server: {
    port: 5173,
    // In real-API mode, /api calls go to the FastAPI backend
    proxy: { "/api": "http://localhost:8000" },
  },
});
