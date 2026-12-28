// ============================================================================
// BROKER MARKET — ZERO-DEPENDENCY SERVER + DISCORD OAUTH2 LOGIN
// Jalankan dengan: node server.js
// ============================================================================

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Load .env and discord-config.json manually (zero external dependencies)
function loadEnv() {
  const jsonPath = path.join(__dirname, "discord-config.json");
  if (fs.existsSync(jsonPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
      for (const [k, v] of Object.entries(cfg)) {
        if (v !== "" && v !== null && v !== undefined && !process.env[k]) {
          process.env[k] = String(v);
        }
      }
    } catch {}
  }

  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnv();

const PORT = Number(process.env.PORT || 3000);
const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID || "";
const DISCORD_CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || "";
const DISCORD_REDIRECT_URI =
  process.env.DISCORD_REDIRECT_URI || `http://localhost:${PORT}/auth/discord/callback`;

const sessions = new Map(); // sessionId -> { id, username, displayName, avatarUrl, isDemo }
const oauthStates = new Set();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k) out[k] = decodeURIComponent(rest.join("="));
  }
  return out;
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

function redirect(res, location, extraHeaders = {}) {
  res.writeHead(302, { Location: location, ...extraHeaders });
  res.end();
}

function isDiscordConfigured() {
  return Boolean(DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET);
}

function serveStatic(reqPath, res) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  const fullPath = path.normalize(path.join(__dirname, safePath));

  // Block path traversal and sensitive files
  if (
    !fullPath.startsWith(__dirname) ||
    path.basename(fullPath).startsWith(".env") ||
    path.basename(fullPath) === "discord-config.json" ||
    path.basename(fullPath) === "server.js"
  ) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("Forbidden");
    return;
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  // 1. Check current logged-in Discord user
  if (pathname === "/api/me" && req.method === "GET") {
    const cookies = parseCookies(req);
    const sid = cookies.broker_sid;
    const user = sid ? sessions.get(sid) || null : null;
    return sendJson(res, 200, {
      user,
      discordConfigured: isDiscordConfigured(),
      redirectUri: DISCORD_REDIRECT_URI,
    });
  }

  // 2. Start Discord OAuth2 flow
  if (pathname === "/auth/discord" && req.method === "GET") {
    if (!isDiscordConfigured()) {
      return redirect(res, "/?discord_setup=1");
    }
    const state = crypto.randomBytes(16).toString("hex");
    oauthStates.add(state);
    setTimeout(() => oauthStates.delete(state), 10 * 60 * 1000);

    const params = new URLSearchParams({
      client_id: DISCORD_CLIENT_ID,
      redirect_uri: DISCORD_REDIRECT_URI,
      response_type: "code",
      scope: "identify",
      state,
    });
    return redirect(res, `https://discord.com/api/oauth2/authorize?${params.toString()}`);
  }

  // 3. Discord OAuth2 Callback
  if (pathname === "/auth/discord/callback" && req.method === "GET") {
    const code = urlObj.searchParams.get("code");
    const state = urlObj.searchParams.get("state");
    if (!code || !state || !oauthStates.has(state)) {
      return redirect(res, "/?auth_error=invalid_state");
    }
    oauthStates.delete(state);

    try {
      const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: DISCORD_CLIENT_ID,
          client_secret: DISCORD_CLIENT_SECRET,
          grant_type: "authorization_code",
          code,
          redirect_uri: DISCORD_REDIRECT_URI,
        }),
      });
      if (!tokenRes.ok) {
        return redirect(res, "/?auth_error=token_failed");
      }
      const tokenData = await tokenRes.json();

      const userRes = await fetch("https://discord.com/api/users/@me", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (!userRes.ok) {
        return redirect(res, "/?auth_error=user_failed");
      }
      const discordUser = await userRes.json();

      const avatarUrl = discordUser.avatar
        ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png?size=128`
        : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(discordUser.id) >> 22n) % 6}.png`;

      const sid = crypto.randomBytes(24).toString("hex");
      sessions.set(sid, {
        id: discordUser.id,
        username: discordUser.username,
        displayName: discordUser.global_name || discordUser.username,
        avatarUrl,
        isDemo: false,
      });

      return redirect(res, "/", {
        "Set-Cookie": `broker_sid=${sid}; HttpOnly; Path=/; SameSite=Lax`,
      });
    } catch (err) {
      return redirect(res, "/?auth_error=network_error");
    }
  }

  // 4. Demo Discord Login (untuk preview cepat sebelum isi .env)
  if (pathname === "/api/demo-login" && req.method === "POST") {
    const sid = crypto.randomBytes(24).toString("hex");
    const demoUser = {
      id: "987654321098765432",
      username: "broker_vip",
      displayName: "Broker VIP",
      avatarUrl: "https://cdn.discordapp.com/embed/avatars/0.png",
      isDemo: true,
    };
    sessions.set(sid, demoUser);
    return sendJson(
      res,
      200,
      { user: demoUser },
      { "Set-Cookie": `broker_sid=${sid}; HttpOnly; Path=/; SameSite=Lax` }
    );
  }

  // 5. Logout
  if (pathname === "/api/logout" && req.method === "POST") {
    const cookies = parseCookies(req);
    if (cookies.broker_sid) sessions.delete(cookies.broker_sid);
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": "broker_sid=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax" }
    );
  }

  // 6. Static files
  serveStatic(pathname, res);
});

server.listen(PORT, () => {
  console.log(`\n  BROKER MARKET berjalan di: http://localhost:${PORT}`);
  console.log(
    `  Discord OAuth2: ${
      isDiscordConfigured()
        ? "AKTIF (siap login dengan akun Discord asli)"
        : "BELUM DIKONFIGURASI (isi DISCORD_CLIENT_ID & DISCORD_CLIENT_SECRET di .env)"
    }\n`
  );
});
