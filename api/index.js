const routes = {
  "analysis-ingest": () => require("./analysis-ingest"),
  "analysis-list": () => require("./analysis-list"),
  "attendance-session": () => require("./attendance-session"),
  "comfort-list": () => require("./comfort-list"),
  "comfort-save": () => require("./comfort-save"),
  "dev-health": () => require("./dev-health"),
  "error-log": () => require("./error-log"),
  "feedback-archive-list": () => require("./feedback-archive-list"),
  "feedback-archive-save": () => require("./feedback-archive-save"),
  "feedback-get": () => require("./feedback-get"),
  "feedback-save": () => require("./feedback-save"),
  "feedback-sources": () => require("./feedback-sources"),
  "learning-content": () => require("./learning-content"),
  "lecturer-auth": () => require("./lecturer-auth"),
  "lecturer-verify": () => require("./lecturer-verify"),
  "mastery-blueprint": () => require("./mastery-blueprint"),
  "portal-lecturer": () => require("./portal-lecturer"),
  "portal-student": () => require("./portal-student"),
  "progress-list": () => require("./progress-list"),
  "progress-save": () => require("./progress-save"),
  "resources-list": () => require("./resources-list"),
  roadmap: () => require("./roadmap"),
  "step-assessment-submit": () => require("./step-assessment-submit"),
  "step-attempts-list": () => require("./step-attempts-list"),
  "student-auth": () => require("./student-auth"),
  "student-signup": () => require("./student-signup"),
  "students-list": () => require("./students-list"),
  "students-me": () => require("./students-me"),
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
  const apiPath = extractApiPath(req.url);
  const resolver = routes[apiPath];

  if (!resolver) {
    return sendJson(res, 404, { error: "Not found" });
  }

  const routeHandler = resolver();
  return routeHandler(req, res);
};
