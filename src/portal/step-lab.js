export function ensureStepDefaults(ctx) {
  const {
    state,
    getBlueprintPapers,
    getBlueprintTopics,
    getTopicById,
    getQuestionByIds,
  } = ctx;

  const papers = getBlueprintPapers();
  const topics = getBlueprintTopics();
  if (!state.stepConfig.paperId && papers[0]) state.stepConfig.paperId = papers[0].id;

  const paperTopics = topics.filter((t) => t.paper_id === state.stepConfig.paperId);
  if (!paperTopics.some((t) => t.topic_id === state.stepConfig.topicId)) {
    state.stepConfig.topicId = paperTopics[0]?.topic_id || "";
  }

  const currentTopic = getTopicById(state.stepConfig.topicId);
  const topicQuestions = Array.isArray(currentTopic?.questions) ? currentTopic.questions : [];
  if (!topicQuestions.some((q) => q.id === state.stepConfig.questionId)) {
    state.stepConfig.questionId = topicQuestions[0]?.id || "";
  }

  const question = getQuestionByIds(state.stepConfig.topicId, state.stepConfig.questionId);
  const slotCount = Array.isArray(question?.correct_order) ? question.correct_order.length : 0;
  if (slotCount !== state.stepConfig.selections.length) {
    state.stepConfig.selections = Array.from({ length: slotCount }, (_, i) => state.stepConfig.selections[i] || "");
  }
}

export function renderStepLabSelectors(ctx) {
  const {
    $,
    state,
    getBlueprintPapers,
    getBlueprintTopics,
    getTopicById,
    escapeHtml,
    ensureStepDefaults,
  } = ctx;

  ensureStepDefaults();
  const papers = getBlueprintPapers();
  const topics = getBlueprintTopics();
  const paperSelect = $("paperSelect");
  const topicSelect = $("topicSelect");
  const questionSelect = $("questionSelect");
  if (!paperSelect || !topicSelect || !questionSelect) return;

  paperSelect.innerHTML = papers
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)}</option>`)
    .join("");
  paperSelect.value = state.stepConfig.paperId || papers[0]?.id || "";

  const paperTopics = topics.filter((t) => t.paper_id === state.stepConfig.paperId);
  topicSelect.innerHTML = paperTopics
    .map((t) => `<option value="${escapeHtml(t.topic_id)}">${escapeHtml(t.title)}</option>`)
    .join("");
  topicSelect.value = state.stepConfig.topicId || paperTopics[0]?.topic_id || "";

  const topic = getTopicById(state.stepConfig.topicId);
  const questions = topic?.questions || [];
  questionSelect.innerHTML = questions
    .map((q) => `<option value="${escapeHtml(q.id)}">${escapeHtml(q.prompt)}</option>`)
    .join("");
  questionSelect.value = state.stepConfig.questionId || questions[0]?.id || "";

  $("attemptMode").value = state.stepConfig.mode;
  $("testLevel").value = state.stepConfig.testLevel;
}

export function getStepLabSelectionSummary(ctx) {
  const { state } = ctx;
  const selections = Array.isArray(state.stepConfig.selections) ? state.stepConfig.selections : [];
  const normalized = selections.map((s) => String(s || "").trim()).filter(Boolean);
  const counts = new Map();
  for (const step of normalized) {
    counts.set(step, (counts.get(step) || 0) + 1);
  }
  const duplicates = Array.from(counts.entries())
    .filter(([, count]) => count > 1)
    .map(([step]) => step);

  return {
    total: selections.length,
    filled: normalized.length,
    duplicates,
  };
}

export function updateStepLabActionState(ctx) {
  const { $, getStepLabSelectionSummary } = ctx;
  const completion = $("stepCompletionLabel");
  const duplicate = $("stepDuplicateLabel");
  const submitBtn = $("submitStepBtn");
  const summary = getStepLabSelectionSummary();
  const done = summary.total > 0 && summary.filled === summary.total;
  const hasDupes = summary.duplicates.length > 0;

  if (completion) {
    completion.textContent = `${summary.filled}/${summary.total} slots filled`;
    completion.className = done ? "pill ok" : "pill warn";
  }
  if (duplicate) {
    duplicate.textContent = hasDupes
      ? `Duplicate: ${summary.duplicates[0]}${summary.duplicates.length > 1 ? " +" : ""}`
      : "No duplicate steps";
    duplicate.className = hasDupes ? "pill err" : "pill ok";
  }
  if (submitBtn) {
    submitBtn.disabled = !(done && !hasDupes);
  }
}

export function resetStepSelections(ctx, { silent = false } = {}) {
  const { state, renderStepLabQuestion, setStatus } = ctx;
  state.stepConfig.selections = state.stepConfig.selections.map(() => "");
  renderStepLabQuestion();
  if (!silent) {
    setStatus("Step slots reset. Rebuild the method order and submit again.", "info");
  }
}

export function renderStepLabQuestion(ctx) {
  const {
    $,
    state,
    getTopicById,
    getQuestionByIds,
    escapeHtml,
    ensureStepDefaults,
    updateStepLabActionState,
  } = ctx;

  ensureStepDefaults();
  const topic = getTopicById(state.stepConfig.topicId);
  const question = getQuestionByIds(state.stepConfig.topicId, state.stepConfig.questionId);
  const prompt = $("questionPrompt");
  const slots = $("stepSlots");
  if (!prompt || !slots) return;

  if (!question || !topic) {
    prompt.textContent = "Select topic/question.";
    slots.innerHTML = `<div class="empty">No question loaded.</div>`;
    state.stepConfig.selections = [];
    updateStepLabActionState();
    return;
  }

  prompt.textContent = question.prompt || "Question prompt unavailable.";
  const pool = Array.isArray(question.step_pool) ? question.step_pool : [];
  const slotCount = Array.isArray(question.correct_order) ? question.correct_order.length : 0;
  const rows = [];
  for (let i = 0; i < slotCount; i += 1) {
    const selected = state.stepConfig.selections[i] || "";
    const options = [`<option value="">Select step...</option>`]
      .concat(
        pool.map(
          (step) => `<option value="${escapeHtml(step)}"${selected === step ? " selected" : ""}>${escapeHtml(step)}</option>`
        )
      )
      .join("");
    rows.push(`
      <div class="step-slot">
        <div class="slot-title">Step Slot ${i + 1}</div>
        <select data-step-slot="${i}">${options}</select>
      </div>
    `);
  }

  slots.innerHTML = rows.join("");
  updateStepLabActionState();
}

export function selectedStepsFromUi() {
  const out = [];
  for (const select of document.querySelectorAll("[data-step-slot]")) {
    const idx = Number(select.getAttribute("data-step-slot"));
    out[idx] = select.value || "";
  }
  return out;
}

export function bindStepLabEvents(ctx) {
  const {
    $,
    state,
    ensureStepDefaults,
    renderStepLabSelectors,
    renderStepLabQuestion,
    updateStepLabActionState,
  } = ctx;

  $("paperSelect")?.addEventListener("change", (e) => {
    state.stepConfig.paperId = e.target.value || "";
    state.stepConfig.topicId = "";
    state.stepConfig.questionId = "";
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
  });

  $("topicSelect")?.addEventListener("change", (e) => {
    state.stepConfig.topicId = e.target.value || "";
    state.stepConfig.questionId = "";
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
  });

  $("questionSelect")?.addEventListener("change", (e) => {
    state.stepConfig.questionId = e.target.value || "";
    ensureStepDefaults();
    renderStepLabQuestion();
  });

  $("attemptMode")?.addEventListener("change", (e) => {
    state.stepConfig.mode = e.target.value || "practice";
  });

  $("testLevel")?.addEventListener("change", (e) => {
    state.stepConfig.testLevel = e.target.value || "level4";
  });

  $("stepSlots")?.addEventListener("change", (e) => {
    const target = e.target.closest("[data-step-slot]");
    if (!target) return;
    const idx = Number(target.getAttribute("data-step-slot"));
    state.stepConfig.selections[idx] = target.value || "";
    updateStepLabActionState();
  });
}

