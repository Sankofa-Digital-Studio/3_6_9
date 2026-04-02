export function createPortalApi({ state, fetchImpl = window.fetch.bind(window), location = window.location } = {}) {
  function getApiBase() {
    const { protocol, hostname, port } = location;
    if ((hostname === "127.0.0.1" || hostname === "localhost") && port === "8080") {
      return `${protocol}//127.0.0.1:3000`;
    }
    return "";
  }

  function buildApiUrl(path) {
    const normalizedPath = String(path || "").startsWith("/") ? String(path) : `/${String(path || "")}`;
    const base = getApiBase();
    return base ? `${base}${normalizedPath}` : normalizedPath;
  }

  async function api(path, { method = "GET", body, auth = "none" } = {}) {
    const headers = {};
    if (auth === "student" || auth === "either") {
      if (state.studentToken) headers["x-student-token"] = state.studentToken;
    }
    if (auth === "lecturer" || auth === "either") {
      if (state.lecturerToken) headers["x-lecturer-token"] = state.lecturerToken;
    }
    const init = { method, headers };
    if (typeof body !== "undefined") {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    const resp = await fetchImpl(buildApiUrl(path), init);
    const text = await resp.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { parsed = null; }
    if (!resp.ok) {
      const message = parsed?.error || parsed?.detail || text || `Request failed (${resp.status})`;
      throw new Error(message);
    }
    return parsed || {};
  }

  return {
    getApiBase,
    buildApiUrl,
    api,
  };
}
