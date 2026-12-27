import fs from "node:fs";
const TOKEN = fs.readFileSync("/home/sandbox/.vault/vercel-68edc7/password", "utf8").trim();
const PROJECT = "prj_Vs7V6VcH3iWCWGzyLznA6B1d3ADz";
const dep = process.argv[2]; const alias = process.argv[3];
if (!dep) {
  const r = await fetch(`https://api.vercel.com/v9/projects/${PROJECT}/domains`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  console.log(JSON.stringify(await r.json()));
} else {
  const r = await fetch(`https://api.vercel.com/v2/deployments/${dep}/aliases`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ alias }),
  });
  console.log(r.status, JSON.stringify(await r.json()));
}
