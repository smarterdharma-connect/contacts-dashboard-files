// One-time: lets the server save files in YOUR Google Drive. Run on your own computer.
//   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... node tools/drive-authorize.mjs
// Then paste the refresh token it prints into GOOGLE_REFRESH_TOKEN (Netlify and .env).
// Needs this redirect URI on the OAuth client: http://localhost:53682/callback
import http from "node:http";

const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) throw new Error("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
const redirect = "http://localhost:53682/callback";
const url =
  "https://accounts.google.com/o/oauth2/v2/auth?" +
  new URLSearchParams({
    client_id: id,
    redirect_uri: redirect,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/drive.file",
    access_type: "offline",
    prompt: "consent",
  });
console.log("\nOpen this address in your browser and allow access:\n\n" + url + "\n");

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, redirect);
  if (u.pathname !== "/callback") return res.end();
  const code = u.searchParams.get("code");
  if (!code) {
    res.end("No code received. Try again.");
    return;
  }
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: "authorization_code" }),
  });
  const j = await r.json();
  res.end(j.refresh_token ? "Done. You can close this tab and go back to the terminal." : "Google did not return a refresh token.");
  console.log(j.refresh_token ? "\nGOOGLE_REFRESH_TOKEN=" + j.refresh_token + "\n" : "\nNo refresh token: " + JSON.stringify(j));
  server.close();
});
server.listen(53682);
