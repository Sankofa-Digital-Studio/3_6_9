const { json, readBody, getEnv, verifyJwt } = require("./_utils");
const { loadTaxonomy } = require("./cognitive-error-taxonomy");
const {
  loadRubrics,
  getRubricForQuestion,
  validateRubrics,
  evaluateMarkEvents,
} = require("./mark-events");

function getTaxonomyIdSet() {
  const taxonomy = loadTaxonomy();
  return new Set((taxonomy.categories || []).map((c) => c.id));
}

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    try {
      const url = new URL(req.url || "/api/marking-rubrics", "http://localhost");
      const questionId = url.searchParams.get("question_id") || "";
      const topicId = url.searchParams.get("topic_id") || "";
      const doc = loadRubrics();

      if (questionId) {
        const rubric = getRubricForQuestion(questionId, doc);
        if (!rubric) {
          return json(res, 404, { error: "Rubric not found", question_id: questionId });
        }
        return json(res, 200, {
          ok: true,
          version: doc.version,
          rubric,
        });
      }

      const rubrics = topicId
        ? (doc.rubrics || []).filter((r) => r.topic_id === topicId)
        : doc.rubrics || [];

      return json(res, 200, {
        ok: true,
        version: doc.version,
        description: doc.description,
        count: rubrics.length,
        rubrics,
      });
    } catch (err) {
      return json(res, 500, { error: "Failed to load marking rubrics" });
    }
  }

  if (req.method === "POST") {
    const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
    if (!lecturerSecret) {
      return json(res, 500, { error: "Server not configured" });
    }

    const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
    const lecturer = verifyJwt(lecturerToken, lecturerSecret);
    if (!lecturer) {
      return json(res, 401, { error: "Lecturer authentication required" });
    }

    try {
      const body = await readBody(req);
      const action = String(body?.action || "validate").trim().toLowerCase();
      const taxonomyIds = getTaxonomyIdSet();

      if (action === "evaluate") {
        const doc = loadRubrics();
        const rubric = body?.rubric
          ? body.rubric
          : getRubricForQuestion(body?.question_id, doc);
        if (!rubric) {
          return json(res, 404, { error: "Rubric not found" });
        }
        const validation = validateRubrics(
          { version: "1.0.0", description: "Lecturer review", rubrics: [rubric] },
          taxonomyIds
        );
        if (!validation.ok) {
          return json(res, 400, { ok: false, errors: validation.errors });
        }
        const result = evaluateMarkEvents(
          rubric,
          body?.observed_steps,
          body?.options || {}
        );
        return json(res, 200, { ok: true, action: "evaluate", result });
      }

      if (action === "validate" || action === "review") {
        const rubricsList = Array.isArray(body?.rubrics)
          ? body.rubrics
          : body?.rubric
            ? [body.rubric]
            : [];
        const docToValidate = {
          version: body?.version || "1.0.0",
          description: body?.description || "Lecturer rubric validation payload",
          rubrics: rubricsList,
        };
        const validation = validateRubrics(docToValidate, taxonomyIds);
        if (!validation.ok) {
          return json(res, 400, { ok: false, errors: validation.errors });
        }
        return json(res, 200, {
          ok: true,
          action,
          count: rubricsList.length,
          rubrics: rubricsList,
        });
      }

      return json(res, 400, { error: `Unsupported action: ${action}` });
    } catch {
      return json(res, 400, { error: "Invalid request" });
    }
  }

  return json(res, 405, { error: "Method not allowed" });
};
