const { applyCors } = require("../server/_utils");

const routes = {
  "analysis-ingest": () => require("../server/analysis-ingest"),
  "analysis-list": () => require("../server/analysis-list"),
  "attendance-session": () => require("../server/attendance-session"),
  "comfort-list": () => require("../server/comfort-list"),
  "comfort-save": () => require("../server/comfort-save"),
  "dev-health": () => require("../server/dev-health"),
  "diagnostic-inference": () => require("../server/diagnostic-inference-api"),
  "error-log": () => require("../server/error-log"),
  "feedback-archive-list": () => require("../server/feedback-archive-list"),
  "feedback-archive-save": () => require("../server/feedback-archive-save"),
  "feedback-get": () => require("../server/feedback-get"),
  "feedback-save": () => require("../server/feedback-save"),
  "feedback-sources": () => require("../server/feedback-sources"),
  "learning-content": () => require("../server/learning-content"),
  "library-publish": () => require("../server/library-publish"),
  "lecturer-auth": () => require("../server/lecturer-auth"),
  "lecturer-verify": () => require("../server/lecturer-verify"),
  "marking-rubrics": () => require("../server/marking-rubrics-api"),
  "mastery-blueprint": () => require("../server/mastery-blueprint"),
  "portal-lecturer": () => require("../server/portal-lecturer"),
  "portal-student": () => require("../server/portal-student"),
  "progress-list": () => require("../server/progress-list"),
  "progress-save": () => require("../server/progress-save"),
  "question-bank-publish": () => require("../server/question-bank-publish"),
  "question-pack-save": () => require("../server/question-pack-save"),
  "reasoning-events-ingest": () => require("../server/reasoning-events-ingest"),
  "reasoning-events-list": () => require("../server/reasoning-events-list"),
  remediation: () => require("../server/remediation-api"),
  "resources-list": () => require("../server/resources-list"),
  roadmap: () => require("../server/roadmap"),
  "step-assessment-submit": () => require("../server/step-assessment-submit"),
  "step-attempts-list": () => require("../server/step-attempts-list"),
  "student-auth": () => require("../server/student-auth"),
  "student-create": () => require("../server/student-create"),
  "student-signup": () => require("../server/student-signup"),
  "students-list": () => require("../server/students-list"),
  "students-me": () => require("../server/students-me"),
};

function extractApiPath(url) {
  const pathname = new URL(url || "/api", "http://localhost").pathname;
  if (!pathname.startsWith("/api")) return "";
  return pathname.replace(/^\/api\/?/, "").replace(/\/+$/, "");
}

function sendJson(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

module.exports = async function handler(req, res) {
  applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const apiPath = extractApiPath(req.url);
  const resolver = routes[apiPath];

  if (!resolver) {
    return sendJson(res, 404, { error: "Not found" });
  }

  const routeHandler = resolver();
  return routeHandler(req, res);
};



