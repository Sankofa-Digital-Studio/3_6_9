const { getEnv, json, readBody, signJwt, rateLimit, safeEqual } = require("./_utils");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  if (!rateLimit(req, res, { keyPrefix: "lecturer-auth", limit: 20, windowMs: 10 * 60 * 1000 })) {
    return json(res, 429, { error: "Too many attempts. Try again later." });
  }

  try {
    const { password } = await readBody(req);
    const expected = getEnv("LECTURER_PASSWORD");
    if (!expected) {
      return json(res, 500, { error: "LECTURER_PASSWORD not set" });
    }

    const given = String(password || "");
    const passOk = safeEqual(given, expected) || safeEqual(given.trim(), String(expected).trim());
    if (!passOk) {
      return json(res, 401, { error: "Invalid password" });
    }

    // Production: require an explicit JWT signing secret (do not derive from password).
    const secret = getEnv("LECTURER_JWT_SECRET");
    if (!secret) {
      return json(res, 500, { error: "LECTURER_JWT_SECRET not set" });
    }
    const token = signJwt({ role: "lecturer" }, secret, 6 * 60 * 60);
    return json(res, 200, { token });
  } catch (err) {
    return json(res, 400, { error: "Invalid request" });
  }
};
