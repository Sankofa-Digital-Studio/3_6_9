const { getEnv, json, verifyJwt } = require("./_utils");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const token = (req.headers["x-lecturer-token"] || "").toString();
  const secret = getEnv("LECTURER_JWT_SECRET");
  if (!secret) return json(res, 500, { ok: false, error: "Server not configured" });
  const payload = verifyJwt(token, secret);
  if(!payload || payload.role !== "lecturer"){
    return json(res, 401, { ok: false, error: "Unauthorized" });
  }

  return json(res, 200, { ok: true, role: "lecturer" });
};
