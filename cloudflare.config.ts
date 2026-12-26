import { defineConfig } from "cf/config";
import * as entrypoint from "./worker/index.js" with { type: "cf-worker" };

// Hosting on Cloudflare. A push to main runs `npm run build` and then `npm run deploy`.
export default defineConfig({
  worker: {
    name: "stradio",
    compatibilityDate: "2026-12-17",
    // Runs only for addresses that are not a file of the site
    entrypoint,
    // Keeps the answer of /api/release, also when the site itself is updated
    cache: { enabled: true, crossVersionCache: true },
  },
});
