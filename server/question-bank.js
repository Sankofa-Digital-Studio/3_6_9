const { readProjectJson } = require("./_utils");

const GENERIC_DISTRACTORS = [
  "Guess the answer before choosing a method.",
  "Skip the restriction or condition check.",
  "Write the final answer before verifying the structure.",
  "Substitute values before identifying the required formula.",
  "Ignore the interval or domain and solve blindly.",
];

function buildDistractors(question) {
  const traps = Array.isArray(question?.commonTraps) ? question.commonTraps : [];
  return traps
    .map((trap) => `Trap step: ${trap}`)
    .concat(GENERIC_DISTRACTORS)
    .filter(Boolean)
    .slice(0, 4);
}

function normalizeGeneratedQuestion(question, sourceKind) {
  const correctOrder = Array.isArray(question?.methodPath) ? question.methodPath.slice() : [];
  const distractors = buildDistractors(question);
  const seen = new Set(correctOrder);
  const pool = correctOrder.concat(
    distractors.filter((step) => {
      if (seen.has(step)) return false;
      seen.add(step);
      return true;
    })
  );
  return {
    id: question.id,
    prompt: question.prompt,
    step_pool: pool,
    correct_order: correctOrder,
    marks: question.marks,
    topic_id: question.topicId,
    paper_id: question.paperId,
    source_kind: sourceKind || question.sourceKind || "generated_bank",
    expected_outcome: question.expectedOutcome,
    decoder: question.decoder,
    why_this_path: question.whyThisPath,
    context: question.context,
    examiner_focus: question.examinerFocus,
    learning_intent: question.learningIntent,
    common_traps: Array.isArray(question.commonTraps) ? question.commonTraps : [],
    recovery_drills: Array.isArray(question.recoveryDrills) ? question.recoveryDrills : [],
    cbt_frame: question.cbtFrame || null,
    source_evidence: question.sourceEvidence || {},
  };
}

function normalizeGeneratedTopic(meta, payload) {
  const topicEvidence = payload?.questions?.[0]?.sourceEvidence || {};
  const topicCbt = payload?.questions?.[0]?.cbtFrame || {};
  return {
    topic_id: meta.topicId,
    title: meta.title,
    paper_id: meta.paperId,
    toolbox: Array.isArray(topicEvidence.toolbox) ? topicEvidence.toolbox : [],
    mini_drills: Array.isArray(topicEvidence.miniDrills) ? topicEvidence.miniDrills : [],
    leakage_links: Array.isArray(topicEvidence.patternKeys) ? topicEvidence.patternKeys : [],
    timed_targets: {},
    cbt: {
      encouragement: topicCbt.coachResponse || "Calm method beats panic speed.",
      doubt_trigger: topicCbt.panicThought || "Doubt rises when method order is skipped.",
    },
    source_kind: meta.sourceKind || "generated_bank",
  };
}

function loadGeneratedCatalog() {
  try {
    const catalog = readProjectJson("data/question_bank_catalog.json");
    return Array.isArray(catalog?.topics) ? catalog.topics : [];
  } catch {
    return [];
  }
}

function loadCuratedQuestionBank() {
  try {
    const parsed = readProjectJson("data/question_bank_curated.json");
    return Array.isArray(parsed?.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

function locateCuratedQuestion(topicId, questionId) {
  const match = loadCuratedQuestionBank().find(
    (question) => String(question?.topicId) === String(topicId) && String(question?.id) === String(questionId)
  );
  if (!match) return { topic: null, question: null };
  return {
    topic: normalizeGeneratedTopic(
      {
        topicId: match.topicId,
        title: match.topicTitle || match.topicId,
        paperId: match.paperId,
        sourceKind: "curated_bank",
      },
      { questions: [match] }
    ),
    question: normalizeGeneratedQuestion({ ...match, sourceKind: "curated_bank" }, "curated_bank"),
  };
}

function locateGeneratedQuestion(topicId, questionId) {
  const topicMeta = loadGeneratedCatalog().find((topic) => String(topic.topicId) === String(topicId));
  if (!topicMeta) return { topic: null, question: null };

  let payload = null;
  try {
    payload = readProjectJson(topicMeta.dataPath.replace(/^\.\//, ""));
  } catch {
    return { topic: null, question: null };
  }

  const questions = Array.isArray(payload?.questions) ? payload.questions : [];
  const rawQuestion = questions.find((question) => String(question.id) === String(questionId));
  if (!rawQuestion) return { topic: normalizeGeneratedTopic(topicMeta, payload), question: null };

  return {
    topic: normalizeGeneratedTopic(topicMeta, payload),
    question: normalizeGeneratedQuestion(rawQuestion, topicMeta.sourceKind),
  };
}

function locateQuestion(blueprint, topicId, questionId) {
  const curated = locateCuratedQuestion(topicId, questionId);
  if (curated.topic && curated.question) return curated;

  const topics = Array.isArray(blueprint?.topics) ? blueprint.topics : [];
  const topic = topics.find((item) => String(item.topic_id) === String(topicId));
  if (topic) {
    const questions = Array.isArray(topic.questions) ? topic.questions : [];
    const question = questions.find((item) => String(item.id) === String(questionId)) || null;
    if (question) return { topic, question };
  }
  return locateGeneratedQuestion(topicId, questionId);
}

module.exports = {
  locateQuestion,
};
