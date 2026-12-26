const {
  json,
  readBody,
  getEnv,
  verifyJwt,
  supabaseFetch,
  readProjectJson,
  readDevStudentsRegistry,
  writeDevStudentsRegistry,
} = require("./_utils");
const { locateQuestion } = require("./question-bank");

function toNumber(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toMode(val) {
  const m = String(val || "practice").toLowerCase();
  return m === "timed" ? "timed" : "practice";
}

function toLevel(val) {
  const l = String(val || "level4").toLowerCase();
  return l === "level5" ? "level5" : "level4";
}

function scoreAttempt(correctOrder, selectedSteps) {
  const expected = Array.isArray(correctOrder) ? correctOrder : [];
  const chosen = Array.isArray(selectedSteps) ? selectedSteps : [];
  const total = expected.length;
  if (!total) return { score: 0, exactMatches: [], misplaced: [], missing: expected };

  const exactMatches = [];
  const misplaced = [];
  const missing = [];
  let exactCount = 0;
  let partialCount = 0;
  const expectedSet = new Set(expected);

  for (let i = 0; i < total; i += 1) {
    const exp = expected[i];
    const got = chosen[i];
    if (got === exp) {
      exactCount += 1;
      exactMatches.push(exp);
    } else if (got && expectedSet.has(got)) {
      partialCount += 1;
      misplaced.push({ expected: exp, got });
    } else {
      if (exp) missing.push(exp);
    }
  }

  const raw = ((exactCount + partialCount * 0.5) / total) * 100;
  const score = Math.max(0, Math.min(100, Math.round(raw)));
  return { score, exactMatches, misplaced, missing };
}

function saveLocalAttempt(studentCode, payload) {
  const registry = readDevStudentsRegistry();
  const existing = registry.students[studentCode] || { display_name: studentCode };
  const attempts = Array.isArray(existing.attempts) ? existing.attempts : [];
  registry.students[studentCode] = {
    ...existing,
    attempts: [payload, ...attempts].slice(0, 400),
  };
  writeDevStudentsRegistry(registry);
  return payload;
}
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });

  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret || !studentSecret) return json(res, 500, { error: "Server not configured" });

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
  const rawLecturer = verifyJwt(lecturerToken, lecturerSecret);
  const rawStudent = verifyJwt(studentToken, studentSecret);
  const lecturer = rawLecturer && rawLecturer.role === "lecturer" ? rawLecturer : null;
  const student = rawStudent && rawStudent.role === "student" ? rawStudent : null;
  if (!lecturer && !student) return json(res, 401, { error: "Unauthorized" });

  let body;
  try {
    body = await readBody(req);
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }

  const requestedStudentCode = String(body.student_code || "").trim();
  const tokenStudentCode = String(student?.student_code || "").trim();
  if (!lecturer && requestedStudentCode && requestedStudentCode !== tokenStudentCode) {
    return json(res, 403, { error: "Forbidden" });
  }
  const student_code = lecturer ? requestedStudentCode : tokenStudentCode;
  if (!student_code) return json(res, 400, { error: "student_code required" });

  const paper_id = String(body.paper_id || "").trim();
  const topic_id = String(body.topic_id || "").trim();
  const question_id = String(body.question_id || "").trim();
  const selected_steps = Array.isArray(body.selected_steps) ? body.selected_steps.map((s) => String(s)) : [];
  const duration_sec = Math.max(0, Math.floor(toNumber(body.duration_sec, 0)));
  const mode = toMode(body.mode);
  const test_level = toLevel(body.test_level);

  if (!paper_id || !topic_id || !question_id) {
    return json(res, 400, { error: "paper_id, topic_id and question_id required" });
  }

  let blueprint;
  try {
    blueprint = readProjectJson("data/mastery_blueprint.json");
  } catch {
    return json(res, 500, { error: "Failed to load mastery blueprint" });
  }

  const passThreshold = Number(blueprint.pass_threshold || 80);
  const { topic, question } = locateQuestion(blueprint, topic_id, question_id);
  if (!topic || !question) return json(res, 404, { error: "Topic/question not found in blueprint" });
  if (String(topic.paper_id) !== paper_id) {
    return json(res, 400, { error: "paper_id does not match topic paper mapping" });
  }

  const scoring = scoreAttempt(question.correct_order, selected_steps);
  let score = scoring.score;
  const timedTargetMinutes = Number(topic.timed_targets?.[`${test_level}_minutes`] || 0);
  const timedTargetSec = timedTargetMinutes > 0 ? timedTargetMinutes * 60 : 0;
  let timePenalty = 0;
  if (mode === "timed" && timedTargetSec > 0 && duration_sec > timedTargetSec) {
    // Small capped penalty for over-time execution in timed mode.
    timePenalty = Math.min(10, Math.round(((duration_sec - timedTargetSec) / timedTargetSec) * 10));
    score = Math.max(0, score - timePenalty);
  }

  const passed = score >= passThreshold;
  const repeat_required = !passed;
  const encouragement = topic?.cbt?.encouragement || "Calm method beats panic speed.";
  const doubtTrigger = topic?.cbt?.doubt_trigger || "Doubt grows when step order becomes rushed.";
  const toolbox = topic?.toolbox?.length ? topic.toolbox : (question?.source_evidence?.toolbox || []);
  const miniDrills = topic?.mini_drills?.length ? topic.mini_drills : (question?.source_evidence?.miniDrills || question?.recovery_drills || []);
  const leakageImpact = topic?.leakage_links?.length ? topic.leakage_links : (question?.common_traps || question?.source_evidence?.patternKeys || []);
  const cbtThought = question?.cbt_frame?.panicThought || "If I rush, I will lose this question.";
  const cbtEvidence = question?.why_this_path || doubtTrigger;
  const cbtReframe = question?.cbt_frame?.coachResponse || encouragement;
  const cbtAction = passed
    ? "Move to timed level 5 for this topic."
    : (question?.cbt_frame?.firstAction || "Repeat this section until your score is 80% or above.");

  const feedback = {
    pass_threshold: passThreshold,
    score,
    passed,
    repeat_required,
    encouragement,
    what_you_did_right: scoring.exactMatches,
    where_doubt_crept_in: scoring.misplaced.map((m) => `Expected "${m.expected}" but selected "${m.got}"`),
    missing_steps: scoring.missing,
    corrective_order: question.correct_order || [],
    toolbox,
    mini_drills: miniDrills,
    leakage_impact: leakageImpact,
    decoder: question?.decoder || "",
    learning_intent: question?.learning_intent || "",
    expected_outcome: question?.expected_outcome || null,
    cbt_frame: {
      thought: cbtThought,
      evidence: cbtEvidence,
      reframe: cbtReframe,
      next_action: cbtAction,
    },
    timing: {
      mode,
      level: test_level,
      duration_sec,
      target_sec: timedTargetSec,
      penalty: timePenalty
    }
  };

  const payload = {
    student_code,
    paper_id,
    topic_id,
    question_id,
    selected_steps,
    expected_steps: question.correct_order || [],
    score,
    passed,
    mode,
    test_level,
    duration_sec,
    feedback,
    created_at: new Date().toISOString(),
  };

  let resp;
  try {
    resp = await supabaseFetch("/rest/v1/step_attempts", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(payload),
    });
  } catch {
    const attempt = saveLocalAttempt(student_code, payload);
    return json(res, 200, {
      ok: true,
      attempt,
      feedback,
      warnings: ["Saved to the local development registry because Supabase is not configured."],
    });
  }

  if (!resp.ok) {
    const t = await resp.text();
    return json(res, 500, { error: "Supabase error", detail: t });
  }

  const rows = await resp.json();
  return json(res, 200, {
    ok: true,
    attempt: rows[0] || payload,
    feedback,
  });
};
