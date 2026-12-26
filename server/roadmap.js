const { json, getEnv, verifyJwt, supabaseFetch, readProjectJson, readDevStudentsRegistry } = require("./_utils");

function toLimit(raw, fallback = 200, max = 500) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

function parseTiers(tiers, score) {
  const items = Array.isArray(tiers) ? tiers : [];
  const found = items.find((t) => {
    const r = Array.isArray(t.range) ? t.range : [];
    const min = Number(r[0] ?? -1);
    const max = Number(r[1] ?? 1000);
    return score >= min && score <= max;
  });
  return found || null;
}

function avg(nums) {
  if (!nums.length) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function weightRank(examWeight) {
  const w = String(examWeight || "").toLowerCase();
  if (w === "high") return 0;
  if (w === "medium") return 1;
  return 2;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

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

  const url = new URL(req.url, "http://localhost");
  const requestedStudentCode = (url.searchParams.get("student_code") || "").trim();
  const tokenStudentCode = String(student?.student_code || "").trim();
  if (!lecturer && requestedStudentCode && requestedStudentCode !== tokenStudentCode) {
    return json(res, 403, { error: "Forbidden" });
  }
  const student_code = lecturer ? requestedStudentCode : tokenStudentCode;
  if (!student_code) return json(res, 400, { error: "student_code required" });

  let blueprint;
  try {
    blueprint = readProjectJson("data/mastery_blueprint.json");
  } catch {
    return json(res, 500, { error: "Failed to load mastery blueprint" });
  }

  const passThreshold = Number(blueprint.pass_threshold || 80);
  const topics = Array.isArray(blueprint.topics) ? blueprint.topics : [];
  const papers = Array.isArray(blueprint.papers) ? blueprint.papers : [];
  const warnings = [];

  const limit = toLimit(url.searchParams.get("limit"), 300, 800);
  async function safeGet(path) {
    try {
      const r = await supabaseFetch(path, { method: "GET" });
      if (!r.ok) {
        warnings.push(`Supabase GET failed for ${path}`);
        return [];
      }
      const d = await r.json();
      return Array.isArray(d) ? d : [];
    } catch {
      warnings.push(`Supabase unavailable for ${path}`);
      return [];
    }
  }

  let attempts = await safeGet(
    `/rest/v1/step_attempts?student_code=eq.${encodeURIComponent(student_code)}&order=created_at.desc&limit=${limit}`
  );
  let comfort = await safeGet(
    `/rest/v1/student_comfort?student_code=eq.${encodeURIComponent(student_code)}&order=updated_at.desc&limit=${limit}`
  );
  let progress = await safeGet(
    `/rest/v1/learning_progress?student_code=eq.${encodeURIComponent(student_code)}&order=updated_at.desc&limit=${limit}`
  );

  const localStudent = readDevStudentsRegistry().students?.[student_code] || {};
  if (!attempts.length) attempts = localStudent.attempts || [];
  if (!comfort.length) comfort = localStudent.comfort || [];
  if (!progress.length) progress = localStudent.progress || [];

  const comfortMap = new Map();
  for (const c of comfort) {
    if (!c?.topic_id) continue;
    if (!comfortMap.has(c.topic_id)) comfortMap.set(c.topic_id, c);
  }

  const attemptsByTopic = new Map();
  for (const a of attempts) {
    if (!a?.topic_id) continue;
    if (!attemptsByTopic.has(a.topic_id)) attemptsByTopic.set(a.topic_id, []);
    attemptsByTopic.get(a.topic_id).push(a);
  }

  const progressByTopic = new Map();
  for (const p of progress) {
    if (!p?.topic_id) continue;
    if (!progressByTopic.has(p.topic_id)) progressByTopic.set(p.topic_id, []);
    progressByTopic.get(p.topic_id).push(p);
  }

  const topicStates = topics.map((topic) => {
    const tAttempts = attemptsByTopic.get(topic.topic_id) || [];
    const tComfort = comfortMap.get(topic.topic_id) || null;
    const tProgress = progressByTopic.get(topic.topic_id) || [];
    const scores = tAttempts.map((a) => Number(a.score)).filter((n) => Number.isFinite(n));
    const avgScore = scores.length ? Math.round(avg(scores)) : null;
    const latestScore = scores.length ? scores[0] : null;
    const completedCount = tProgress.filter((p) => String(p.status || "").toLowerCase() === "completed").length;
    const confidence = Number(tComfort?.confidence);
    const comfortLevel = Number.isFinite(confidence) ? confidence : null;
    const comfortable = tComfort?.comfortable === true;

    let state = "start_practice";
    if (latestScore !== null && latestScore >= passThreshold) state = "mastered";
    else if (latestScore !== null && latestScore < passThreshold) state = "repeat_to_80";
    else if (comfortable && (comfortLevel === null || comfortLevel >= 70)) state = "timed_test_now";
    else if (!comfortable || (comfortLevel !== null && comfortLevel < 70)) state = "lesson_path_recommended";

    const nextAction =
      state === "mastered"
        ? "Maintain with timed level 5 checkpoint."
        : state === "repeat_to_80"
          ? "Repeat this section until >=80%."
          : state === "timed_test_now"
            ? "Run a timed NSC level 4-5 section test now."
            : "Start lesson path + mini drills, then attempt timed level 4.";

    return {
      topic_id: topic.topic_id,
      paper_id: topic.paper_id,
      title: topic.title,
      exam_weight: topic.exam_weight,
      state,
      avg_score: avgScore,
      latest_score: latestScore,
      completed_tasks: completedCount,
      comfort: {
        comfortable,
        confidence: comfortLevel,
      },
      toolbox: topic.toolbox || [],
      mini_drills: topic.mini_drills || [],
      leakage_impact: topic.leakage_links || [],
      timed_targets: topic.timed_targets || {},
      next_action: nextAction,
    };
  });

  const usableScores = topicStates
    .map((t) => (Number.isFinite(t.latest_score) ? t.latest_score : Number.isFinite(t.avg_score) ? t.avg_score : null))
    .filter((n) => n !== null);
  const overallScore = usableScores.length ? Math.round(avg(usableScores)) : 0;
  const tier = parseTiers(blueprint.tiers, overallScore);

  const paperRoadmaps = papers.map((paper) => {
    const paperTopics = topicStates
      .filter((t) => t.paper_id === paper.id)
      .sort((a, b) => {
        const ar = weightRank(a.exam_weight);
        const br = weightRank(b.exam_weight);
        if (ar !== br) return ar - br;
        const as = Number.isFinite(a.latest_score) ? a.latest_score : -1;
        const bs = Number.isFinite(b.latest_score) ? b.latest_score : -1;
        return as - bs;
      });
    return {
      paper_id: paper.id,
      paper_title: paper.title,
      exam_focus: paper.exam_focus,
      topics: paperTopics,
    };
  });

  const rescueQuickWins = topicStates
    .filter((t) => t.state !== "mastered")
    .sort((a, b) => {
      const aw = weightRank(a.exam_weight);
      const bw = weightRank(b.exam_weight);
      if (aw !== bw) return aw - bw;
      const as = Number.isFinite(a.latest_score) ? a.latest_score : 0;
      const bs = Number.isFinite(b.latest_score) ? b.latest_score : 0;
      return as - bs;
    })
    .slice(0, 4)
    .map((t) => ({
      topic_id: t.topic_id,
      title: t.title,
      action: t.next_action,
    }));

  const distinctionBoosters = topicStates
    .filter((t) => t.state === "mastered" || t.state === "timed_test_now")
    .slice(0, 4)
    .map((t) => ({
      topic_id: t.topic_id,
      title: t.title,
      action: "Run timed level 5 and keep score >=80%."
    }));

  return json(res, 200, {
    ok: true,
    student_code,
    pass_threshold: passThreshold,
    overall_score: overallScore,
    tier,
    repeat_rule: "System pass is 80%. Sections below 80% must be repeated until passed.",
    paper_roadmaps: paperRoadmaps,
    rescue_quick_wins: rescueQuickWins,
    distinction_boosters: distinctionBoosters,
    warnings,
  });
};
