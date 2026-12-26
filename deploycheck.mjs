/* Every push must end with a deployment for that exact commit. A push accepted by GitHub can produce
   no deployment at all when the author's identity is not one the Vercel account knows, so the push
   itself proves nothing. Usage: node deploycheck.mjs <sha> [...]  -> exits 1 if any sha has none. */
import fs from "node:fs";
const TOKEN = fs.readFileSync("/home/sandbox/.vault/vercel-68edc7/password", "utf8").trim();
const PROJECT = "prj_Vs7V6VcH3iWCWGzyLznA6B1d3ADz";
const shas = process.argv.slice(2);
let missing = 0;
for (const sha of shas) {
  const res = await fetch(`https://api.vercel.com/v6/deployments?projectId=${PROJECT}&limit=100`, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  const data = await res.json();
  const hits = (data.deployments ?? []).filter((d) => (d.meta?.githubCommitSha ?? "").startsWith(sha));
  if (!hits.length) { missing += 1; console.log(`${sha} NO DEPLOYMENT`); }
  else for (const d of hits) console.log(`${sha} ${d.uid} ${d.readyState} ${d.meta?.githubCommitRef ?? ""} ${d.url}`);
}
process.exit(missing ? 1 : 0);
