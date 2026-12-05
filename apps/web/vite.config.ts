import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Local preview mirrors the production nginx rules: the dashboard lives under
// /admin, and the dashboard URLs that used to sit at the site root redirect
// there. Production nginx owns the same list in infrastructure/nginx.
const LEGACY_DASHBOARD_PATHS =
  /^\/(administration|audit-logs|dashboard|discount-approvals|expenses|inventory|pos|products\/barcodes|promotions|purchases|quarterly-closing|quick-access|reports|roles|sales|shifts|store|suppliers|users)(\/.*)?$/;

function adminRouting(): Plugin {
  return {
    name: "az-admin-routing",
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? "/";
        const path = (url.split("?")[0] ?? "/") || "/";
        if (path.startsWith("/admin") || path.startsWith("/api/")) return next();
        if (path === "/") {
          response.writeHead(301, { Location: `/admin/${url.slice(1)}` });
          response.end();
          return;
        }
        if (LEGACY_DASHBOARD_PATHS.test(path)) {
          response.writeHead(301, { Location: `/admin${url}` });
          response.end();
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  // The dashboard lives under /admin; the storefront owns the site root.
  base: "/admin/",
  plugins: [react(), tailwindcss(), adminRouting()],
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
