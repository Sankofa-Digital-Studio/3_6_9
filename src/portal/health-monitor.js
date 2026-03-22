export function summarizeHealthIssues(health) {
  const missing = Array.isArray(health?.missing_env) ? health.missing_env : [];
  const invalidJson = Array.isArray(health?.invalid_json_env) ? health.invalid_json_env : [];
  const placeholders = Array.isArray(health?.placeholder_env) ? health.placeholder_env : [];
  const tableChecks = health && typeof health.table_checks === "object" && health.table_checks
    ? health.table_checks
    : {};
  const missingTables = Object.entries(tableChecks)
    .filter(([, ok]) => !ok)
    .map(([name]) => name);
  return { missing, invalidJson, placeholders, missingTables };
}

export function getHealthWarningMessages(health) {
  const issues = summarizeHealthIssues(health);
  const messages = [];
  if (issues.missing.length) messages.push(`Missing env: ${issues.missing.join(", ")}`);
  if (issues.invalidJson.length) messages.push(`Invalid JSON env: ${issues.invalidJson.join(", ")}`);
  if (issues.placeholders.length) messages.push(`Placeholder secrets: ${issues.placeholders.join(", ")}`);
  if (issues.missingTables.length) messages.push(`Missing Supabase tables: ${issues.missingTables.join(", ")}`);
  return messages;
}

export function createHealthMonitor({
  state,
  api,
  setStatus,
  escapeHtml,
  parseBooleanish,
  getStartupWarningsEl,
  getHealthOutputEl,
}) {
  function renderStartupWarnings(health) {
    const box = getStartupWarningsEl?.();
    if (!box) return;
    const messages = getHealthWarningMessages(health);
    if (!messages.length) {
      box.classList.add("hidden");
      box.innerHTML = "";
      return;
    }

    const items = messages.slice();
    if (messages.some((message) => message.startsWith("Missing Supabase tables:"))) {
      items.push("Run supabase/schema.sql against the current project, then refresh diagnostics.");
      items.push("Library ingestion can continue locally while Supabase provisioning is completed.");
    }

    box.classList.remove("hidden");
    box.innerHTML = items
      .map((message) => `<div class="warning-item">${escapeHtml(message)}</div>`)
      .join("");
  }

  async function reportHealthIssues(health) {
    const messages = getHealthWarningMessages(health);
    if (!messages.length) return;
    const key = JSON.stringify(messages);
    if (state.lastHealthWarningKey === key) return;
    state.lastHealthWarningKey = key;

    try {
      await api("/api/error-log", {
        method: "POST",
        body: {
          title: "Provisioning blockers detected",
          detail: messages.join(" | "),
          context: {
            source: "startup_health",
            ...summarizeHealthIssues(health),
          },
          url: window.location.href,
        },
      });
    } catch {
      // Best-effort only. Do not block login or boot.
    }
  }

  function applyHealthState(health, { setWarnStatus = false } = {}) {
    state.latestHealth = health || null;
    state.signupEnabled = parseBooleanish(health?.features?.student_signup_enabled, state.signupEnabled);

    const output = getHealthOutputEl?.();
    if (output) output.textContent = JSON.stringify(health, null, 2);

    renderStartupWarnings(health);
    const messages = getHealthWarningMessages(health);
    if (setWarnStatus && messages.length) {
      const issues = summarizeHealthIssues(health);
      const summary = [
        issues.placeholders.length ? `${issues.placeholders.length} placeholder secret${issues.placeholders.length === 1 ? "" : "s"}` : "",
        issues.missingTables.length ? `${issues.missingTables.length} missing table${issues.missingTables.length === 1 ? "" : "s"}` : "",
        issues.missing.length ? `${issues.missing.length} missing env value${issues.missing.length === 1 ? "" : "s"}` : "",
        issues.invalidJson.length ? `${issues.invalidJson.length} invalid JSON env value${issues.invalidJson.length === 1 ? "" : "s"}` : "",
      ].filter(Boolean).join(" | ");
      setStatus(`Provisioning incomplete: ${summary}. Library ingest can continue locally.`, "warn");
    }

    void reportHealthIssues(health);
  }

  return {
    applyHealthState,
    getHealthWarningMessages,
    summarizeHealthIssues,
  };
}
