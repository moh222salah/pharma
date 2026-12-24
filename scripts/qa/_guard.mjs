import pg from "pg";
import fs from "node:fs";

/** A QA script may only drive a shift on a branch marked is_test. A script that can close a
 *  real drawer writes a false financial row into the shop's history, and no test is worth that. */
export async function assertTestBranch(email) {
  const db = new pg.Client({
    connectionString: fs.readFileSync("/tmp/pharma-db-url", "utf8").trim(),
    ssl: { rejectUnauthorized: false },
  });
  await db.connect();
  const { rows } = await db.query(
    `select b.code, b.is_test from users u join branches b on b.id = u.branch_id where u.email = $1`,
    [email],
  );
  await db.end();
  const b = rows[0];
  if (!b) throw new Error(`guard: no branch for ${email}`);
  if (!b.is_test) throw new Error(`guard: ${email} is on ${b.code}, a real branch. This script only runs on a test branch.`);
  return b.code;
}
