// Move data from Firebase (Firestore) to Neon, or restore a Drive backup into Neon.
//
//   FIREBASE_PROJECT=contacts-dashboard-61737 FIREBASE_API_KEY=... FIREBASE_EMAIL=you@x.com FIREBASE_PASSWORD=... \
//     node tools/migrate.mjs export            -> writes firestore-export.json (read only; Firebase is not changed)
//   DATABASE_URL=postgresql://... node tools/migrate.mjs import [file.json]
//
// "import" also accepts a marketing-hub-backup.json from the Drive backup, so it doubles as the restore tool.
import fs from "node:fs";

const [cmd, fileArg] = process.argv.slice(2);
const KEEP = ["contacts", "lists", "users", "settings"]; // temporary passwords ("admin") and old login logs are not moved

function decode(v) {
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return Date.parse(v.timestampValue);
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decode);
  if ("mapValue" in v)
    return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decode(x)]));
  return null;
}

async function exportAll() {
  const { FIREBASE_PROJECT: P, FIREBASE_API_KEY: K, FIREBASE_EMAIL: E, FIREBASE_PASSWORD: W } = process.env;
  if (!P || !K || !E || !W) throw new Error("Set FIREBASE_PROJECT, FIREBASE_API_KEY, FIREBASE_EMAIL and FIREBASE_PASSWORD.");
  const a = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${K}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: E, password: W, returnSecureToken: true }),
  });
  const aj = await a.json();
  if (!a.ok) throw new Error("Firebase sign-in failed: " + (aj.error?.message || a.status));
  const out = {};
  for (const col of KEEP) {
    out[col] = {};
    let page = "";
    do {
      const r = await fetch(
        `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents/${col}?pageSize=100${page ? "&pageToken=" + page : ""}`,
        { headers: { authorization: "Bearer " + aj.idToken } },
      );
      const j = await r.json();
      if (!r.ok) throw new Error(`Reading ${col} failed: ` + (j.error?.message || r.status));
      for (const d of j.documents || [])
        out[col][d.name.split("/").pop()] = decode({ mapValue: { fields: d.fields || {} } });
      page = j.nextPageToken || "";
    } while (page);
    console.log(col.padEnd(10), Object.keys(out[col]).length, "documents");
  }
  fs.writeFileSync("firestore-export.json", JSON.stringify({ app: "marketing-hub", collections: out }));
  console.log("Saved firestore-export.json. Keep it private: it holds your contacts.");
}

async function importAll() {
  const { neon } = await import("@neondatabase/serverless");
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL.");
  const file = fileArg || "firestore-export.json";
  const data = JSON.parse(fs.readFileSync(file, "utf8")).collections;
  const sql = neon(process.env.DATABASE_URL);
  await sql.query(`create table if not exists docs (col text not null, id text not null, data jsonb not null,
    updated_at timestamptz not null default now(), primary key (col, id))`);
  for (const col of KEEP.concat(["logins"])) {
    const docs = Object.entries(data[col] || {});
    for (let i = 0; i < docs.length; i += 50) {
      const part = docs.slice(i, i + 50);
      await sql.query(
        `insert into docs(col,id,data) select $1, x.id, x.data from jsonb_to_recordset($2::jsonb) as x(id text, data jsonb)
         on conflict (col,id) do update set data=excluded.data, updated_at=now()`,
        [col, JSON.stringify(part.map(([id, d]) => ({ id, data: d })))],
      );
    }
    console.log(col.padEnd(10), docs.length, "documents imported");
  }
  const n = await sql.query("select col, count(*)::int n from docs group by col order by col");
  console.log("Now in Neon:", n.map((r) => `${r.col} ${r.n}`).join(", "));
}

if (cmd === "export") await exportAll();
else if (cmd === "import") await importAll();
else console.log("Usage: node tools/migrate.mjs export | import [file.json]");
