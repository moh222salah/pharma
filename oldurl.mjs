import fs from "node:fs";
const TOKEN=fs.readFileSync("/home/sandbox/.vault/vercel-68edc7/password","utf8").trim();
const r=await fetch("https://api.vercel.com/v13/deployments/dpl_CvGSknrCrc8npN4a916cHEM8bvgL",{headers:{Authorization:`Bearer ${TOKEN}`}});
const j=await r.json(); console.log(j.url, j.readyState, j.meta?.githubCommitSha);
