import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
const localeLayout = read("src/app/[locale]/layout.tsx");
const shell = read("src/components/Shell.tsx");
const css = read("src/app/globals.css");
const db = read("src/lib/db.ts");
const sync = read("src/lib/sync-client.ts");
const enManifest = JSON.parse(read("public/manifest.webmanifest"));
const arManifest = JSON.parse(read("public/manifest-ar.webmanifest"));

assert.match(localeLayout, /viewportFit:\s*"cover"/, "mobile viewport must include display cutouts safely");
assert.match(shell, /app-shell-root/, "shared application root must own viewport sizing");
assert.match(css, /min-height:\s*100dvh/, "mobile layout must use the dynamic viewport height");
assert.match(css, /safe-area-inset-top/, "mobile header must respect the top safe area");
assert.match(css, /safe-area-inset-bottom/, "mobile navigation must respect the bottom safe area");
assert.match(css, /\.tw-fab\s*\{[^}]*height:\s*64px/s, "phone shortcut must use the compact mobile footprint");
assert.equal(enManifest.display, "standalone", "English PWA must launch as a standalone app");
assert.equal(arManifest.display, "standalone", "Arabic PWA must launch as a standalone app");
assert.equal(enManifest.start_url, "/en/pos", "English PWA must open the existing POS route");
assert.equal(arManifest.start_url, "/ar/pos", "Arabic PWA must open the existing POS route");
assert.match(db, /process\.env\.DATABASE_URL/, "server must continue using the project's central PostgreSQL connection");
assert.match(sync, /fetch\("\/api\/sync\/push"/, "mobile/PWA sync must use the existing same-origin sync endpoint");
assert.match(sync, /fetch\(\`\/api\/bootstrap\?branch_id=/, "mobile/PWA catalogue must use the existing same-origin bootstrap endpoint");

console.log("Mobile shell checks passed: viewport, safe areas, compact shortcut, bilingual PWA routes, and shared PostgreSQL API.");
