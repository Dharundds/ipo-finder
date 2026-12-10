import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The published page may only load from, and send data to, its own address. If
// bad code ever got in, this stops it fetching a saved PAN out to another site.
const csp: Plugin = {
  name: "csp",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      injectTo: "head-prepend",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content:
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'",
      },
    },
  ],
};

export default defineConfig({
  // GitHub Pages serves the site under /<repo name>/; the scheduled job sets this.
  base: process.env.VITE_BASE ?? "/",
  plugins: [react(), tailwindcss(), csp],
  server: {
    port: 5173,
    proxy: { "/api": "http://localhost:8080" },
  },
});
