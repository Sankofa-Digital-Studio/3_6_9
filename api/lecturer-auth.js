const { getEnv, json, readBody, signJwt } = require("./_utils");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  try {
    const { password } = await readBody(req);
    const expected = getEnv("LECTURER_PASSWORD");
    if (!expected) {
      return json(res, 500, { error: "LECTURER_PASSWORD not set" });
    }

    if (password !== expected) {
      return json(res, 401, { error: "Invalid password" });
    }

    const secret = getEnv("LECTURER_JWT_SECRET", expected);
    const token = signJwt({ role: "lecturer" }, secret, 6 * 60 * 60);
    return json(res, 200, { token });
  } catch (err) {
    return json(res, 400, { error: "Invalid request" });
  }
};
