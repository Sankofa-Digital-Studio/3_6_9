const { readProjectJson, writeProjectJson } = require("./_utils");

const CURATED_PATH = "data/question_bank_curated.json";

function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function cleanArray(values) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => cleanText(value))
        .filter(Boolean)
    )
  );
}

function normalizeExpectedOutcome(value) {
  if (!value || typeof value !== "object") return { kind: "note", value: "" };
  return {
    kind: cleanText(value.kind || "note"),
    value: cleanText(value.value || ""),
  };
}

function normalizeCbtFrame(value) {
  return {
    panicThought: cleanText(value?.panicThought || ""),
    coachResponse: cleanText(value?.coachResponse || ""),
    firstAction: cleanText(value?.firstAction || ""),
  };
}

function normalizeQuestion(record) {
  const topicId = cleanText(record?.topicId || record?.topic_id || "");
  const prompt = cleanText(record?.prompt || "");
  const baseId = cleanText(record?.id || `${topicId}_${prompt.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`);
  return {
    id: baseId.slice(0, 96),
    sourceKind: "curated_bank",
    paperId: cleanText(record?.paperId || record?.paper_id || "paper1"),
    topicId,
    topicTitle: cleanText(record?.topicTitle || record?.topic_title || topicId),
    subskill: cleanText(record?.subskill || ""),
    difficulty: cleanText(record?.difficulty || "core"),
    marks: Number.isFinite(Number(record?.marks)) ? Number(record.marks) : 4,
    calculatorAllowed: Boolean(record?.calculatorAllowed),
    prompt,
    context: cleanText(record?.context || ""),
    learningIntent: cleanText(record?.learningIntent || ""),
    decoder: cleanText(record?.decoder || ""),
    whyThisPath: cleanText(record?.whyThisPath || record?.why_this_path || ""),
    examinerFocus: cleanText(record?.examinerFocus || record?.examiner_focus || ""),
    methodPath: cleanArray(record?.methodPath || record?.correct_order),
    successChecks: cleanArray(record?.successChecks),
    commonTraps: cleanArray(record?.commonTraps || record?.common_traps),
    cbtFrame: normalizeCbtFrame(record?.cbtFrame || record?.cbt_frame),
    recoveryDrills: cleanArray(record?.recoveryDrills || record?.recovery_drills),
    expectedOutcome: normalizeExpectedOutcome(record?.expectedOutcome || record?.expected_outcome),
    sourceRefs: cleanArray(record?.sourceRefs),
    sourceEvidence: {
      toolbox: cleanArray(record?.sourceEvidence?.toolbox),
      miniDrills: cleanArray(record?.sourceEvidence?.miniDrills || record?.recoveryDrills || record?.recovery_drills),
      lessonAnchors: cleanArray(record?.sourceEvidence?.lessonAnchors),
      patternKeys: cleanArray(record?.sourceEvidence?.patternKeys || record?.commonTraps || record?.common_traps),
      taskIds: cleanArray(record?.sourceEvidence?.taskIds),
    },
    variantOf: cleanText(record?.variantOf || ""),
    reviewState: cleanText(record?.reviewState || "approved"),
    archiveReason: cleanText(record?.archiveReason || record?.archive_reason || ""),
    archivedAt: cleanText(record?.archivedAt || record?.archived_at || ""),
    updatedAt: cleanText(record?.updatedAt || new Date().toISOString()),
  };
}

function loadCuratedQuestionBank() {
  try {
    const parsed = readProjectJson(CURATED_PATH, { useCache: false });
    return {
      version: Number(parsed?.version || 1),
      updated_at: cleanText(parsed?.updated_at || new Date().toISOString()),
      items: Array.isArray(parsed?.items) ? parsed.items.map(normalizeQuestion) : [],
    };
  } catch {
    return {
      version: 1,
      updated_at: new Date().toISOString(),
      items: [],
    };
  }
}

function publishCuratedQuestions({ questions }) {
  const current = loadCuratedQuestionBank();
  const map = new Map(current.items.map((question) => [question.id, normalizeQuestion(question)]));
  for (const question of Array.isArray(questions) ? questions : []) {
    const normalized = normalizeQuestion(question);
    if (!normalized.id || !normalized.topicId || !normalized.prompt) continue;
    map.set(normalized.id, normalized);
  }
  const items = Array.from(map.values()).sort((a, b) => {
    const topicCompare = cleanText(a.topicId).localeCompare(cleanText(b.topicId));
    if (topicCompare !== 0) return topicCompare;
    return cleanText(a.prompt).localeCompare(cleanText(b.prompt));
  });
  const next = {
    version: current.version || 1,
    updated_at: new Date().toISOString(),
    items,
  };
  writeProjectJson(CURATED_PATH, next);
  return {
    count: items.length,
    items,
    publishedIds: items.map((item) => item.id),
  };
}

module.exports = {
  normalizeQuestion,
  loadCuratedQuestionBank,
  publishCuratedQuestions,
};

