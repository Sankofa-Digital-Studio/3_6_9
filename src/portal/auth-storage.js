export function createAuthStorage({
  studentPasswordsKey,
  lecturerPasswordKey,
  studentCodeKey,
}) {
  function readLocalJson(key, fallbackValue) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallbackValue;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : fallbackValue;
    } catch {
      return fallbackValue;
    }
  }

  function writeLocalJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage quota/privacy-mode errors
    }
  }

  function normalizeStudentCode(code) {
    return String(code || "").trim().toLowerCase();
  }

  function getSavedStudentPasswords() {
    return readLocalJson(studentPasswordsKey, {});
  }

  function getSavedStudentPassword(code) {
    const map = getSavedStudentPasswords();
    return String(map[normalizeStudentCode(code)] || "");
  }

  function saveStudentPassword(code, password, remember) {
    const map = getSavedStudentPasswords();
    const key = normalizeStudentCode(code);
    if (!key) return;
    if (remember) map[key] = String(password || "");
    else delete map[key];
    writeLocalJson(studentPasswordsKey, map);
  }

  function getSavedLecturerPassword() {
    try {
      return String(localStorage.getItem(lecturerPasswordKey) || "");
    } catch {
      return "";
    }
  }

  function saveLecturerPassword(password, remember) {
    try {
      if (remember) localStorage.setItem(lecturerPasswordKey, String(password || ""));
      else localStorage.removeItem(lecturerPasswordKey);
    } catch {
      // ignore storage quota/privacy-mode errors
    }
  }

  function resolveLockedStudentCode() {
    try {
      const params = new URLSearchParams(window.location.search || "");
      const fromUrl = normalizeStudentCode(params.get("student") || "");
      if (fromUrl) return fromUrl;
    } catch {
      // ignore URL parsing issues
    }

    try {
      const fromLocal = normalizeStudentCode(localStorage.getItem(studentCodeKey) || "");
      if (fromLocal) return fromLocal;
    } catch {
      // ignore storage read issues
    }

    const saved = getSavedStudentPasswords();
    return Object.keys(saved)[0] || "";
  }

  function persistLockedStudentCode(code) {
    const normalized = normalizeStudentCode(code);
    if (!normalized) return;
    try {
      localStorage.setItem(studentCodeKey, normalized);
    } catch {
      // ignore storage quota/privacy-mode errors
    }
  }

  return {
    normalizeStudentCode,
    getSavedStudentPasswords,
    getSavedStudentPassword,
    saveStudentPassword,
    getSavedLecturerPassword,
    saveLecturerPassword,
    resolveLockedStudentCode,
    persistLockedStudentCode,
  };
}

