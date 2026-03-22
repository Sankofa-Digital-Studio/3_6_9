const { json, readBody, getEnv, verifyJwt } = require("./_utils");
const { publishCuratedQuestions } = require("./question-bank-repository");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });

  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  if (!lecturerSecret) return json(res, 500, { error: "Server not configured" });

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const lecturer = verifyJwt(lecturerToken, lecturerSecret);
  if (!lecturer) return json(res, 401, { error: "Unauthorized" });

  let body;
  try {
    body = await readBody(req);
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }

  const questions = Array.isArray(body?.questions) ? body.questions : [];
  if (!questions.length) return json(res, 400, { error: "questions required" });

  try {
    const result = publishCuratedQuestions({ questions });
    return json(res, 200, {
      ok: true,
      count: result.count,
      published_ids: result.publishedIds,
    });
  } catch (error) {
    return json(res, 500, {
      error: "Question bank publish failed",
      detail: error?.message || String(error),
    });
  }
};
