const { json, readBody, getEnv, verifyJwt } = require("./_utils");
const { publishLibraryRecords } = require("./library-repository");

function isLocalRequest(req) {
  const host = String(req?.headers?.host || "").toLowerCase();
  return host.startsWith("127.0.0.1:") || host.startsWith("localhost:") || host === "127.0.0.1" || host === "localhost";
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  if (!isLocalRequest(req)) {
    return json(res, 403, { error: "Library publish is available in local development only" });
  }

  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  if (!lecturerSecret) return json(res, 500, { error: "Server not configured" });

  const token = String(req.headers["x-lecturer-token"] || "");
  const lecturer = verifyJwt(token, lecturerSecret);
  if (!lecturer || lecturer.role !== "lecturer") return json(res, 401, { error: "Unauthorized" });

  let body = {};
  try {
    body = await readBody(req);
  } catch {
    return json(res, 400, { error: "Invalid JSON body" });
  }

  const lessons = Array.isArray(body?.lessons) ? body.lessons : [];
  const manifestItems = Array.isArray(body?.manifest_items) ? body.manifest_items : [];
  if (!lessons.length || !manifestItems.length) {
    return json(res, 400, { error: "lessons and manifest_items are required" });
  }

  try {
    const published = publishLibraryRecords({ lessons, manifestItems });
    return json(res, 200, {
      ok: true,
      lesson_count: published.lessonCount,
      manifest_count: published.manifestCount,
      published_count: lessons.length,
      published_ids: published.publishedIds,
    });
  } catch (err) {
    return json(res, 500, { error: "Failed to publish library records", detail: err.message });
  }
};
