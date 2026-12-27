/** Runs once as each server instance starts, before it answers anything. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    try {
      const { repairSchema } = await import("./lib/schema-repair");
      await repairSchema();
    } catch (err) {
      console.error("schema repair failed", err);
    }
  }
}
