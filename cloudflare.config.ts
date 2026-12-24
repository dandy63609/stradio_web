import { defineConfig } from "cf/config";

// Hosting on Cloudflare. A push to main builds the site and runs `npm run deploy`.
export default defineConfig({
  worker: {
    name: "stradio",
    compatibilityDate: "2026-12-17",
  },
});
