/** Opens a new pharmacy organisation: owner, first branch, roles and settings in one transaction.
    ORG_NAME, OWNER_EMAIL, OWNER_NAME, OWNER_PASSWORD, BRANCH_CODE, BRANCH_AR, BRANCH_EN */
import pg from "pg";
import { randomBytes, scryptSync } from "node:crypto";

const url = process.env.DATABASE_URL;
const { ORG_NAME, OWNER_EMAIL, OWNER_NAME, OWNER_PASSWORD, BRANCH_CODE = "BR1", BRANCH_AR, BRANCH_EN } = process.env;
if (!url || !ORG_NAME || !OWNER_EMAIL || !OWNER_NAME || !BRANCH_AR || !BRANCH_EN || (OWNER_PASSWORD?.length ?? 0) < 10) {
  console.error("DATABASE_URL, ORG_NAME, OWNER_EMAIL, OWNER_NAME, OWNER_PASSWORD (10+ chars), BRANCH_AR and BRANCH_EN are required");
  process.exit(1);
}

const salt = randomBytes(16);
const key = scryptSync(OWNER_PASSWORD, salt, 64, { N: 16384, r: 8, p: 1 });
const hash = `scrypt$16384$8$1$${salt.toString("base64")}$${key.toString("base64")}`;

const client = new pg.Client({
  connectionString: url,
  ssl: url.includes("sslmode=require") || url.includes("neon.tech") ? { rejectUnauthorized: false } : undefined,
});
await client.connect();
const { rows } = await client.query(
  "select app_create_organization($1,$2,$3,$4,$5,$6,$7) as id",
  [ORG_NAME, OWNER_EMAIL, OWNER_NAME, hash, BRANCH_CODE, BRANCH_AR, BRANCH_EN],
);
await client.end();
console.log(`organisation ${rows[0].id} created`);
