const crypto = require("crypto");

function getEnv(name, fallback = "") {
  return process.env[name] || fallback;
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

function json(res, status, body) {
  res.statusCode = status;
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
    const payload = JSON.parse(Buffer.from(p, "base64").toString("utf-8"));
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

async function supabaseFetch(path, options = {}) {
  const url = `${getSupabaseUrl()}${path}`;
  const key = getSupabaseServiceKey();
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
  json,
  readBody,
  signJwt,
  verifyJwt,
  supabaseFetch
};
