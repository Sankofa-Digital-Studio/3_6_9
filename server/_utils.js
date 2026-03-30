const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

let _localEnvCache = null;
const _jsonCache = new Map();
const DEV_STUDENTS_PATH = "storage/dev-students.json";

function stripQuotes(v) {
  const s = String(v || "").trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function parseEnvText(text) {
  const out = {};
  const lines = String(text || "").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1);
    if (!key) continue;
    out[key] = stripQuotes(val);
  }
  return out;
}

function readLocalEnvFiles() {
  const root = path.resolve(__dirname, "..");
  const files = [".env", ".env.local"];
  const out = {};

  for (const file of files) {
    const p = path.join(root, file);
    try {
      if (!fs.existsSync(p)) continue;
      const raw = fs.readFileSync(p, "utf8");
      Object.assign(out, parseEnvText(raw));
    } catch {
      // best-effort local fallback; ignore read errors
    }
  }

  _localEnvCache = out;
  return _localEnvCache;
}

function readProjectJson(relPath, { useCache = true } = {}) {
  const key = String(relPath || "").replace(/\\/g, "/");
  if (!key) throw new Error("readProjectJson requires relPath");
  if (useCache && _jsonCache.has(key)) return _jsonCache.get(key);

  const fullPath = path.resolve(__dirname, "..", key);
  const raw = fs.readFileSync(fullPath, "utf8");
  const parsed = JSON.parse(raw);
  if (useCache) _jsonCache.set(key, parsed);
  return parsed;
}

function readProjectJsonSafe(relPath, fallbackValue) {
  try {
    return readProjectJson(relPath, { useCache: false });
  } catch {
    return fallbackValue;
  }
}

function writeProjectJson(relPath, value) {
  const key = String(relPath || "").replace(/\\/g, "/");
  if (!key) throw new Error("writeProjectJson requires relPath");
  const fullPath = path.resolve(__dirname, "..", key);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  _jsonCache.delete(key);
  return value;
}

function readDevStudentsRegistry() {
  const parsed = readProjectJsonSafe(DEV_STUDENTS_PATH, { students: {} });
  if (!parsed || typeof parsed !== "object") return { students: {} };
  if (!parsed.students || typeof parsed.students !== "object") return { students: {} };
  return { students: parsed.students };
}

function writeDevStudentsRegistry(registry) {
  const fullPath = path.resolve(__dirname, "..", DEV_STUDENTS_PATH);
  const dir = path.dirname(fullPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(fullPath, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
}

function getEnv(name, fallback = "") {
  if (Object.prototype.hasOwnProperty.call(process.env, name)) {
    const raw = process.env[name];
    return typeof raw === "string" ? raw : fallback;
  }

  const local = readLocalEnvFiles();
  const localValue = local[name];
  if (typeof localValue === "string" && localValue.trim()) return localValue;

  return fallback;
}

function getSupabaseUrl() {
  // Allow common variants so deployments don't break on naming differences.
  return (
    getEnv("SUPABASE_URL") ||
    getEnv("VITE_SUPABASE_URL") ||
    getEnv("NEXT_PUBLIC_SUPABASE_URL") ||
    ""
  );
}

function getSupabaseServiceKey() {
  // Prefer the official name. Some setups store this as "secret key".
  return (
    getEnv("SUPABASE_SERVICE_ROLE_KEY") ||
    getEnv("SUPABASE_SECRET_KEY") ||
    getEnv("SUPABASE_SERVICE_KEY") ||
    ""
  );
}

function applyCors(req, res) {
  const origin = (req?.headers?.origin || "").toString().trim();
  res.setHeader("Access-Control-Allow-Origin", origin || "*");
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-student-token, x-lecturer-token");
}

function json(res, status, body) {
  res.statusCode = status;
  try { applyCors(null, res); } catch { /* ignore */ }
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (err) {
        reject(err);
      }
    });
  });
}

function base64UrlToBase64(s) {
  // Convert base64url -> base64 for older Buffer decoders.
  const str = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = str.length % 4;
  if (pad === 2) return str + "==";
  if (pad === 3) return str + "=";
  if (pad === 0) return str;
  // Invalid base64 length.
  return str;
}

// Best-effort, per-instance rate limiting (Vercel serverless can cold start / scale out).
// Still useful to slow brute force and accidental loops.
const _RATE = new Map(); // key -> { count, resetAt }

function getClientIp(req) {
  const h = (req && req.headers) || {};
  const xf = (h["x-forwarded-for"] || "").toString();
  if (xf) return xf.split(",")[0].trim();
  return (h["x-real-ip"] || "").toString().trim() || "unknown";
}

function rateLimit(req, res, { keyPrefix, limit, windowMs }) {
  const ip = getClientIp(req);
  const key = `${keyPrefix}:${ip}`;
  const now = Date.now();
  const cur = _RATE.get(key);
  if (!cur || now >= cur.resetAt) {
    _RATE.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  cur.count += 1;
  if (cur.count > limit) {
    // Inform client when they can retry.
    const retryAfter = Math.max(1, Math.ceil((cur.resetAt - now) / 1000));
    try { res.setHeader("Retry-After", String(retryAfter)); } catch { /* ignore */ }
    return false;
  }
  return true;
}

// Minimal HS256 JWT for lecturer token
function signJwt(payload, secret, ttlSeconds = 3600) {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = { ...payload, iat: now, exp: now + ttlSeconds };

  const base64url = (obj) =>
    Buffer.from(JSON.stringify(obj))
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");

  const h = base64url(header);
  const p = base64url(fullPayload);
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${h}.${p}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${h}.${p}.${sig}`;
}

function verifyJwt(token, secret) {
  try {
    const [h, p, sig] = token.split(".");
    if (!h || !p || !sig) return null;
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${h}.${p}`)
      .digest("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
    if (expected !== sig) return null;
    // p is base64url. Decode robustly across Node versions.
    const payload = JSON.parse(Buffer.from(base64UrlToBase64(p), "base64").toString("utf-8"));
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function safeEqual(a, b) {
  // Constant-time compare to reduce timing attacks on credential checks.
  const aa = Buffer.from(String(a || ""), "utf8");
  const bb = Buffer.from(String(b || ""), "utf8");
  const len = Math.max(aa.length, bb.length);
  const ap = Buffer.concat([aa, Buffer.alloc(len - aa.length, 0)]);
  const bp = Buffer.concat([bb, Buffer.alloc(len - bb.length, 0)]);
  const same = crypto.timingSafeEqual(ap, bp);
  return same && aa.length === bb.length;
}

async function supabaseFetch(path, options = {}) {
  const url = `${getSupabaseUrl()}${path}`;
  const key = getSupabaseServiceKey();
  if (!url || !key) {
    throw new Error("Supabase not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)");
  }
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...options.headers,
  };
  return fetch(url, { ...options, headers });
}

module.exports = {
  getEnv,
  getSupabaseUrl,
  getSupabaseServiceKey,
  applyCors,
  json,
  readBody,
  readProjectJson,
  writeProjectJson,
  readDevStudentsRegistry,
  writeDevStudentsRegistry,
  rateLimit,
  signJwt,
  verifyJwt,
  safeEqual,
  supabaseFetch
};


