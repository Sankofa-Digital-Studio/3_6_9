const { getEnv, json, readBody, signJwt } = require("./_utils");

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
    if(String(password) !== String(expected)){
      return json(res, 401, { error: "Invalid credentials" });
    }

    const secret =
      getEnv("STUDENT_JWT_SECRET") ||
      getEnv("LECTURER_JWT_SECRET") ||
      getEnv("LECTURER_PASSWORD");
    if(!secret){
      return json(res, 500, { error: "STUDENT_JWT_SECRET not set" });
    }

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

