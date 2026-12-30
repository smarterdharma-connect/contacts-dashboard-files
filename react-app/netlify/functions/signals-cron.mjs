// Runs every 3 hours: pulls the latest real estate news into the Signals feed.
import { neon } from "@neondatabase/serverless";
import { refreshSignals } from "../lib/signals.mjs";

export const config = { schedule: "0 */3 * * *" };

export default async () => {
  const sql = neon(process.env.DATABASE_URL);
  const r = await refreshSignals(sql);
  console.log("signals", JSON.stringify({ added: r.added, seen: r.seen, failed: r.sources.filter((x) => !x.ok).length }));
};
