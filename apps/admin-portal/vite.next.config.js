// Redesign prototype (AWP-33). Sample data only: no Firebase, no PWA, and it
// is not part of the production build (that still uses vite.config.js).
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const serveAtRoot = {
  name: "next-at-root",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url === "/" || req.url.startsWith("/?")) req.url = "/next.html";
      next();
    });
  },
};

export default defineConfig({
  plugins: [react(), serveAtRoot],
  build: { outDir: "dist-next", emptyOutDir: true, rollupOptions: { input: "next.html" } },
});
