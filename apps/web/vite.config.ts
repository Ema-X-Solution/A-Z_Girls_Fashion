import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  // The dashboard lives under /admin; the storefront owns the site root.
  base: "/admin/",
  plugins: [react(), tailwindcss()],
  server: { proxy: { "/api": "http://127.0.0.1:3001" } },
  build: {
    // Emitted under dist/admin so nginx can serve the dashboard straight from
    // the site root with `try_files $uri $uri/ /admin/index.html`.
    outDir: "dist/admin",
    rollupOptions: {
      output: {
        manualChunks: {
          charts: ["recharts"],
          barcode: ["jsbarcode"],
          forms: ["react-hook-form", "zod", "@hookform/resolvers/zod"],
          query: ["@tanstack/react-query"],
        },
      },
    },
  },
});
