const crypto = require("crypto");
const {
  getEnv,
  json,
  readBody,
  verifyJwt,
  readDevStudentsRegistry,
  writeDevStudentsRegistry,
} = require("./_utils");

function isLocalRequest(req) {
  const host = String(req?.headers?.host || "").toLowerCase();
  return host.startsWith("127.0.0.1:") || host.startsWith("localhost:") || host === "127.0.0.1" || host === "localhost";
}

function parseObjectEnv(name) {
  const raw = getEnv(name);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" ? obj : {};
  } catch {
    return {};
  }
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
}

function generateStudentCode(displayName, existing) {
  const stem = slugify(displayName) || "student";
  let code = stem;
  let attempt = 0;
  while (existing.has(code)) {
    attempt += 1;
    const suffix = crypto.randomBytes(2).toString("hex");
    code = `${stem}_${suffix}`.slice(0, 32);
    if (attempt > 20) break;
  }
  return code;
}

function generatePassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#$!";
  const pick = (chars) => chars[Math.floor(Math.random() * chars.length)];
  const raw = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  const extraChars = upper + lower + digits;
  while (raw.length < 10) raw.push(pick(extraChars));
  return raw.sort(() => Math.random() - 0.5).join("");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  if (!isLocalRequest(req)) return json(res, 403, { error: "Student provisioning is available in local development only" });

  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  if (!lecturerSecret) return json(res, 500, { error: "Server not configured" });
  const token = String(req.headers["x-lecturer-token"] || "");
  const payload = verifyJwt(token, lecturerSecret);
  if (!payload || payload.role !== "lecturer") return json(res, 401, { error: "Unauthorized" });

  let body = {};
  try {
    body = await readBody(req);
  } catch {
    return json(res, 400, { error: "Invalid JSON body" });
  }

  const displayName = String(body.display_name || "").trim();
  const requestedCode = String(body.student_code || "").trim().toLowerCase();
  const requestedPassword = String(body.password || "").trim();
  if (!displayName) return json(res, 400, { error: "display_name is required" });

  const envProfiles = parseObjectEnv("STUDENT_PROFILES_JSON");
  const envPasswords = parseObjectEnv("STUDENT_PASSWORDS_JSON");
  const registry = readDevStudentsRegistry();
  const students = registry.students || {};
  const existing = new Set([
    ...Object.keys(envProfiles || {}).map((code) => String(code || "").toLowerCase()),
    ...Object.keys(envPasswords || {}).map((code) => String(code || "").toLowerCase()),
    ...Object.keys(students || {}).map((code) => String(code || "").toLowerCase()),
  ]);

  let studentCode = requestedCode;
  if (studentCode && !/^[a-z0-9_-]{3,32}$/.test(studentCode)) {
    return json(res, 400, { error: "student_code must be 3-32 chars [a-z0-9_-]" });
  }
  if (!studentCode) studentCode = generateStudentCode(displayName, existing);
  if (existing.has(studentCode)) return json(res, 409, { error: "Student code already exists" });

  const password = requestedPassword || generatePassword();
  students[studentCode] = {
    student_code: studentCode,
    display_name: displayName,
    password,
    created_at: new Date().toISOString(),
    invite_status: "invited",
    invited_by: "lecturer",
    must_reset_password: true,
  };

  writeDevStudentsRegistry({ students });
  return json(res, 201, {
    ok: true,
    student: {
      student_code: studentCode,
      display_name: displayName,
      password,
      invite_status: "invited",
      share_message: `Welcome to NSC Maths Sankofa. Login with code ${studentCode} and temporary password ${password}.`,
    },
  });
};
