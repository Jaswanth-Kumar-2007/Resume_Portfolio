import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
import YAML from "yaml";

const profile = YAML.parse(readFileSync("content/profile.yml", "utf8")) as { site_url: string; name: string; headline: string; positioning: string };

/** Replaces %SITE_URL% etc. in index.html from content/profile.yml (single source of truth). */
function profileTokens(): Plugin {
  return {
    name: "profile-tokens",
    transformIndexHtml: (html) =>
      html
        .replaceAll("%SITE_URL%", profile.site_url.replace(/\/$/, ""))
        .replaceAll("%NAME%", profile.name)
        .replaceAll("%HEADLINE%", profile.headline),
  };
}

export default defineConfig({
  plugins: [profileTokens()],
  build: { assetsDir: "bundle", target: "es2022", chunkSizeWarningLimit: 700, sourcemap: false },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
} as never);
