const { json, readBody, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

function getUrl(req) {
  return new URL(req.url, "http://localhost");
}

function isDateKey(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function getLecturer(req) {
  const token = (req.headers["x-lecturer-token"] || "").toString();
  const secret = getEnv("LECTURER_JWT_SECRET");
  if (!secret) return null;
  const payload = verifyJwt(token, secret);
  if (!payload || payload.role !== "lecturer") return null;
  return payload;
}

function getStudent(req) {
  const token = (req.headers["x-student-token"] || "").toString();
  const secret = getEnv("STUDENT_JWT_SECRET");
  if (!secret) return null;
  const payload = verifyJwt(token, secret);
  if (!payload || payload.role !== "student" || !payload.student_code) return null;
  return payload;
}

async function getSessionRow(session_date) {
  const q = `/rest/v1/attendance_sessions?select=session_date,code&session_date=eq.${encodeURIComponent(session_date)}&limit=1`;
  const resp = await supabaseFetch(q, { method: "GET" });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Supabase error: ${t}`);
  }
  const rows = await resp.json();
  return rows[0] || null;
}

async function getMarks(session_date) {
  const q = `/rest/v1/attendance_marks?select=session_date,student_code,status,note&session_date=eq.${encodeURIComponent(session_date)}&order=student_code.asc&limit=2000`;
  const resp = await supabaseFetch(q, { method: "GET" });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Supabase error: ${t}`);
  }
  return await resp.json();
}

async function upsertMarks(items) {
  const resp = await supabaseFetch(
    "/rest/v1/attendance_marks?on_conflict=session_date,student_code",
    {
      method: "POST",
      headers: { Prefer: "return=representation,resolution=merge-duplicates" },
      body: JSON.stringify(items),
    },
  );
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Supabase error: ${t}`);
  }
  return await resp.json();
}

async function upsertSession(session_date, code) {
  const resp = await supabaseFetch(
    "/rest/v1/attendance_sessions?on_conflict=session_date",
    {
      method: "POST",
      headers: { Prefer: "return=representation,resolution=merge-duplicates" },
      body: JSON.stringify({ session_date, code }),
    },
  );
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Supabase error: ${t}`);
  }
  const rows = await resp.json();
  return rows[0] || null;
}

async function deleteMarks(session_date) {
  const resp = await supabaseFetch(
    `/rest/v1/attendance_marks?session_date=eq.${encodeURIComponent(session_date)}`,
    { method: "DELETE", headers: { Prefer: "return=representation" } },
  );
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`Supabase error: ${t}`);
  }
  return await resp.json();
}

module.exports = async function handler(req, res) {
  const url = getUrl(req);

  // Default to today, but allow selecting another date for lecturer register views.
  const dateParam = (url.searchParams.get("date") || "").trim();
  const session_date = isDateKey(dateParam) ? dateParam : todayKey();

  const lecturer = getLecturer(req);
  const student = getStudent(req);

  if (req.method === "GET") {
    if (lecturer) {
      try {
        const [session, marks] = await Promise.all([
          getSessionRow(session_date),
          getMarks(session_date),
        ]);
        return json(res, 200, {
          ok: true,
          role: "lecturer",
          session: session || { session_date, code: "" },
          marks,
        });
      } catch (err) {
        return json(res, 500, { error: "Supabase error", detail: String(err?.message || err) });
      }
    }

    if (student) {
      try {
        const q = `/rest/v1/attendance_marks?select=session_date,student_code,status,note&session_date=eq.${encodeURIComponent(session_date)}&student_code=eq.${encodeURIComponent(String(student.student_code))}&limit=1`;
        const resp = await supabaseFetch(q, { method: "GET" });
        if (!resp.ok) {
          const t = await resp.text();
          return json(res, 500, { error: "Supabase error", detail: t });
        }
        const rows = await resp.json();
        return json(res, 200, { ok: true, role: "student", mark: rows[0] || null });
      } catch {
        return json(res, 500, { error: "Server not configured" });
      }
    }

    return json(res, 401, { error: "Unauthorized" });
  }

  if (req.method === "POST") {
    // Lecturer: set/rotate code. Student: submit code and mark present.
    let body = {};
    try {
      body = await readBody(req);
    } catch {
      body = {};
    }

    if (lecturer) {
      const code = String(body.code || "").trim();
      const nextCode = code ? code.toUpperCase() : "";
      if (!nextCode) return json(res, 400, { error: "code required" });
      if (nextCode.length > 32) return json(res, 400, { error: "code too long" });

      try {
        const row = await upsertSession(session_date, nextCode);
        return json(res, 200, { ok: true, role: "lecturer", session: row || { session_date, code: nextCode } });
      } catch (err) {
        return json(res, 500, { error: "Supabase error", detail: String(err?.message || err) });
      }
    }

    if (student) {
      const code = String(body.code || "").trim().toUpperCase();
      if (!code) return json(res, 400, { error: "code required" });
      if (!isDateKey(body.date || session_date) && body.date) {
        return json(res, 400, { error: "Invalid date" });
      }
      const markDate = isDateKey(body.date) ? String(body.date) : session_date;

      let session;
      try {
        session = await getSessionRow(markDate);
      } catch (err) {
        return json(res, 500, { error: "Supabase error", detail: String(err?.message || err) });
      }
      if (!session?.code) return json(res, 400, { error: "Attendance code not set for this date" });
      if (String(session.code).toUpperCase() !== code) return json(res, 401, { error: "Incorrect code" });

      try {
        const [row] = await upsertMarks([
          {
            session_date: markDate,
            student_code: String(student.student_code),
            status: "present",
            note: "",
          },
        ]);
        return json(res, 200, { ok: true, role: "student", mark: row || null });
      } catch (err) {
        return json(res, 500, { error: "Supabase error", detail: String(err?.message || err) });
      }
    }

    return json(res, 401, { error: "Unauthorized" });
  }

  if (req.method === "PUT") {
    if (!lecturer) return json(res, 401, { error: "Unauthorized" });

    let body = {};
    try {
      body = await readBody(req);
    } catch {
      body = {};
    }
    const items = Array.isArray(body.items) ? body.items : Array.isArray(body) ? body : [body];
    const payload = [];
    for (const it of items) {
      const d = String(it?.date || it?.session_date || session_date).trim();
      const student_code = String(it?.student_code || "").trim();
      const status = String(it?.status || "").trim();
      const note = it?.note === undefined || it?.note === null ? "" : String(it.note);
      if (!isDateKey(d) || !student_code || !status) continue;
      payload.push({ session_date: d, student_code, status, note });
    }
    if (!payload.length) return json(res, 400, { error: "items required" });

    try {
      const rows = await upsertMarks(payload);
      return json(res, 200, { ok: true, role: "lecturer", marks: rows });
    } catch (err) {
      return json(res, 500, { error: "Supabase error", detail: String(err?.message || err) });
    }
  }

  if (req.method === "DELETE") {
    if (!lecturer) return json(res, 401, { error: "Unauthorized" });

    try {
      await deleteMarks(session_date);
      return json(res, 200, { ok: true, role: "lecturer", deleted: true });
    } catch (err) {
      return json(res, 500, { error: "Supabase error", detail: String(err?.message || err) });
    }
  }

  return json(res, 405, { error: "Method not allowed" });
};

