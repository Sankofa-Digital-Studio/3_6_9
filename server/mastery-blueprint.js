const { json, getEnv, verifyJwt, readProjectJson } = require("./_utils");

function hasAccess(req) {
  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret || !studentSecret) return false;
  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
  const lecturer = verifyJwt(lecturerToken, lecturerSecret);
  const student = verifyJwt(studentToken, studentSecret);
  return !!(lecturer || student);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
  if (!hasAccess(req)) return json(res, 401, { error: "Unauthorized" });

  let blueprint;
  try {
    blueprint = readProjectJson("data/mastery_blueprint.json");
  } catch {
    return json(res, 500, { error: "Failed to load mastery blueprint" });
  }

  const url = new URL(req.url, "http://localhost");
  const paperId = (url.searchParams.get("paper_id") || "").trim().toLowerCase();
  const topicId = (url.searchParams.get("topic_id") || "").trim().toLowerCase();

  const papers = Array.isArray(blueprint.papers) ? blueprint.papers : [];
  const topics = Array.isArray(blueprint.topics) ? blueprint.topics : [];
  const filteredTopics = topics.filter((t) => {
    if (paperId && String(t.paper_id || "").toLowerCase() !== paperId) return false;
    if (topicId && String(t.topic_id || "").toLowerCase() !== topicId) return false;
    return true;
  });

  return json(res, 200, {
    ok: true,
    version: blueprint.version || 1,
    pass_threshold: Number(blueprint.pass_threshold || 80),
    tiers: blueprint.tiers || [],
    papers,
    topics: filteredTopics,
  });
};
