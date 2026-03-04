export function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatDate(value) {
  if (!value) return "--";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "--";
  return d.toLocaleString();
}

export function setButtonBusy(button, busy, busyLabel = "Working...") {
  if (!button) return () => {};
  if (busy) {
    if (!button.dataset.defaultLabel) button.dataset.defaultLabel = button.textContent || "";
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.classList.add("loading");
    button.textContent = busyLabel;
    return () => setButtonBusy(button, false);
  }
  button.disabled = false;
  button.removeAttribute("aria-busy");
  button.classList.remove("loading");
  if (button.dataset.defaultLabel) {
    button.textContent = button.dataset.defaultLabel;
  }
  return () => {};
}

export function escapeForSelector(value) {
  const raw = String(value || "");
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(raw);
  }
  return raw.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function debounce(fn, delayMs = 180) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
}

export function parseBooleanish(value, fallback = false) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const text = String(value || "").trim().toLowerCase();
  if (!text) return fallback;
  if (["1", "true", "yes", "on", "enabled"].includes(text)) return true;
  if (["0", "false", "no", "off", "disabled"].includes(text)) return false;
  return fallback;
}

export function evaluatePasswordPolicy(password) {
  const value = String(password || "");
  return {
    length: value.length >= 8,
    upper: /[A-Z]/.test(value),
    lower: /[a-z]/.test(value),
    digit: /[0-9]/.test(value),
    symbol: /[^A-Za-z0-9]/.test(value),
  };
}

export function isPasswordPolicyValid(password) {
  const p = evaluatePasswordPolicy(password);
  return p.length && p.upper && p.lower && p.digit && p.symbol;
}

export function createSignupSuffix() {
  return Math.random().toString(36).slice(2, 6);
}

export function buildSignupCode(displayName, suffix) {
  const rawName = String(displayName || "").toLowerCase();
  const base = rawName
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
  const stem = base || "student";
  const tail = String(suffix || "").replace(/[^a-z0-9]/g, "").slice(0, 6) || createSignupSuffix();
  return `${stem}_${tail}`.slice(0, 32);
}

