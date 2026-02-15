const { getEnv, json, readBody, signJwt, rateLimit, safeEqual } = require("./_utils");

function getStudentPasswords(){
  const raw = getEnv("STUDENT_PASSWORDS_JSON");
  if(!raw) return null;
  try{
    const obj = JSON.parse(raw);
    return (obj && typeof obj === "object") ? obj : null;
  } catch {
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  if (!rateLimit(req, res, { keyPrefix: "student-auth", limit: 60, windowMs: 10 * 60 * 1000 })) {
    return json(res, 429, { error: "Too many attempts. Try again later." });
  }

  try {
    const { student_code, password } = await readBody(req);
    if(!student_code || !password){
      return json(res, 400, { error: "student_code and password required" });
    }

    const passwords = getStudentPasswords();
    if(!passwords){
      return json(res, 500, { error: "STUDENT_PASSWORDS_JSON not set (or invalid JSON)" });
    }

    const expected = passwords[String(student_code)] || "";
    if(!expected){
      return json(res, 401, { error: "Invalid credentials" });
    }
    if(!safeEqual(String(password), String(expected))){
      return json(res, 401, { error: "Invalid credentials" });
    }

    // Production: require an explicit student signing secret.
    const secret = getEnv("STUDENT_JWT_SECRET");
    if(!secret) return json(res, 500, { error: "STUDENT_JWT_SECRET not set" });

    const token = signJwt(
      { role: "student", student_code: String(student_code) },
      secret,
      7 * 24 * 60 * 60
    );
    return json(res, 200, { token });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};

