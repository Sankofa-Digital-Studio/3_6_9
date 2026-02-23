const { json, getEnv, verifyJwt, readProjectJson } = require("./_utils");

function parseUrl(req) {
  return new URL(req.url, "http://localhost");
}

function toPositiveInt(raw, fallback, max = 250) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

function contains(value, needle) {
  if (!needle) return true;
  return String(value || "").toLowerCase().includes(needle);
}

function asWebPath(p) {
  const clean = String(p || "").replace(/\\/g, "/").replace(/^\.\//, "/");
  return clean.startsWith("/") ? clean : `/${clean}`;
}

function ensureAccess(req) {
  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret || !studentSecret) {
    return { ok: false, status: 500, error: "Server not configured" };
  }

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
  const lecturer = verifyJwt(lecturerToken, lecturerSecret);
  const student = verifyJwt(studentToken, studentSecret);
  if (!lecturer && !student) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const access = ensureAccess(req);
  if (!access.ok) return json(res, access.status, { error: access.error });

  let manifest;
  try {
    manifest = readProjectJson("data/library_manifest.json");
  } catch {
    return json(res, 500, { error: "Failed to load resource manifest" });
  }

  const items = Array.isArray(manifest?.items) ? manifest.items : [];
  const url = parseUrl(req);
  const kind = (url.searchParams.get("kind") || "").trim().toLowerCase();
  const tag = (url.searchParams.get("tag") || "").trim().toLowerCase();
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();
  const limit = toPositiveInt(url.searchParams.get("limit"), 60);

  const filtered = items
    .filter((item) => {
      const tags = Array.isArray(item?.tags) ? item.tags : [];
      const kindMatch = !kind || contains(item?.kind, kind);
      const tagMatch = !tag || tags.some((t) => contains(t, tag));
      const qMatch =
        !q ||
        contains(item?.title, q) ||
        contains(item?.kind, q) ||
        tags.some((t) => contains(t, q)) ||
        contains(item?.path, q);
      return kindMatch && tagMatch && qMatch;
    })
    .slice(0, limit)
    .map((item) => ({
      ...item,
      url_path: asWebPath(item?.path),
    }));

  return json(res, 200, {
    ok: true,
    version: manifest?.version || 1,
    count: filtered.length,
    items: filtered,
  });
};
