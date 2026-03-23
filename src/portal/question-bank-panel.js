import { escapeHtml } from "./utils.js";
import {
  assemblePackQuestions,
  getPackTypeMeta,
  questionEligibleForPack,
} from "./question-pack-rules.js";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function cleanText(value) {
  return String(value || "").trim();
}

function listToText(values) {
  return (Array.isArray(values) ? values : []).join("\n");
}

function textToList(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((line) => cleanText(line))
    .filter(Boolean);
}

function statusLabel(status) {
  return {
    draft: "Draft",
    reviewed: "Reviewed",
    approved: "Approved",
    published: "Published",
    archived: "Archived",
  }[status] || "Draft";
}

function statusClass(status) {
  if (status === "published" || status === "approved") return "ok";
  if (status === "reviewed") return "warn";
  if (status === "archived") return "danger";
  return "";
}

function reviewStateFor(question) {
  return cleanText(question?.reviewState || (String(question?.sourceKind || question?.source_kind || "").includes("curated") ? "draft" : "generated")) || "generated";
}

function sourceFilterLabel(question) {
  return String(question?.sourceKind || question?.source_kind || "").includes("curated") ? "curated" : "generated";
}

function buildVariantId(baseId) {
  const suffix = Date.now().toString().slice(-6);
  return `${cleanText(baseId || "question_variant")}_variant_${suffix}`;
}

function normalizePrompt(value) {
  return cleanText(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function computeQualityScore(question) {
  if (!question) return 0;
  const checks = [
    cleanText(question.prompt),
    cleanText(question.decoder),
    cleanText(question.whyThisPath),
    cleanText(question.examinerFocus),
    Array.isArray(question.methodPath) && question.methodPath.length >= 3,
    Array.isArray(question.commonTraps) && question.commonTraps.length >= 2,
    Array.isArray(question.recoveryDrills) && question.recoveryDrills.length >= 1,
    cleanText(question.cbtFrame?.coachResponse),
    cleanText(question.expectedOutcome?.value),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

function findPromptMatches(question, allQuestions) {
  const prompt = normalizePrompt(question?.prompt);
  if (!prompt) return [];
  return (Array.isArray(allQuestions) ? allQuestions : [])
    .filter((candidate) => candidate?.id !== question?.id)
    .filter((candidate) => {
      const candidatePrompt = normalizePrompt(candidate?.prompt);
      return candidatePrompt && (candidatePrompt === prompt || candidatePrompt.includes(prompt) || prompt.includes(candidatePrompt));
    })
    .slice(0, 4);
}

function buildModerationSummary(questions, packs) {
  const summary = {
    visible: Array.isArray(questions) ? questions.length : 0,
    curated: 0,
    draft: 0,
    reviewed: 0,
    approved: 0,
    published: 0,
    archived: 0,
    packCoverage: {
      baseline: 0,
      recovery: 0,
      cycle_closure: 0,
    },
  };
  for (const question of Array.isArray(questions) ? questions : []) {
    if (sourceFilterLabel(question) === "curated") summary.curated += 1;
    const reviewState = reviewStateFor(question);
    if (Object.prototype.hasOwnProperty.call(summary, reviewState)) summary[reviewState] += 1;
  }
  for (const pack of Array.isArray(packs) ? packs : []) {
    if (summary.packCoverage[pack.packType] !== undefined) summary.packCoverage[pack.packType] += Array.isArray(pack.questionIds) ? pack.questionIds.length : 0;
  }
  return summary;
}

function buildPackDraft(topic, packType, existingPack) {
  const meta = getPackTypeMeta(packType);
  return {
    id: cleanText(existingPack?.id || `${cleanText(topic?.id || "topic")}_${packType}`),
    title: cleanText(existingPack?.title || `${cleanText(topic?.title || topic?.label || topic?.id || "Topic")} ${meta.label}`),
    paperId: cleanText(existingPack?.paperId || topic?.paperId || "paper1"),
    topicId: cleanText(existingPack?.topicId || topic?.id || ""),
    packType,
    questionIds: Array.isArray(existingPack?.questionIds) ? existingPack.questionIds.slice() : [],
    notes: cleanText(existingPack?.notes || ""),
    ruleSummary: cleanText(existingPack?.ruleSummary || meta.rule),
    questionCountTarget: Number.isFinite(Number(existingPack?.questionCountTarget)) ? Number(existingPack.questionCountTarget) : meta.targetCount,
    marksTarget: Number.isFinite(Number(existingPack?.marksTarget)) ? Number(existingPack.marksTarget) : meta.marksTarget,
    status: cleanText(existingPack?.status || "draft"),
  };
}

function buildEmptyDraft({ paperId, topicId, topicTitle }) {
  return {
    id: buildVariantId(topicId || "question"),
    paperId: paperId || "paper1",
    topicId: topicId || "",
    topicTitle: topicTitle || topicId || "",
    subskill: "",
    difficulty: "core",
    marks: 4,
    prompt: "",
    context: "",
    learningIntent: "",
    decoder: "",
    whyThisPath: "",
    examinerFocus: "",
    methodPath: [],
    successChecks: [],
    commonTraps: [],
    recoveryDrills: [],
    expectedOutcome: { kind: "note", value: "" },
    cbtFrame: {
      panicThought: "",
      coachResponse: "",
      firstAction: "",
    },
    sourceEvidence: {
      toolbox: [],
      miniDrills: [],
      lessonAnchors: [],
      patternKeys: [],
      taskIds: [],
    },
    variantOf: "",
    reviewState: "draft",
    archiveReason: "",
    archivedAt: "",
    sourceKind: "curated_bank",
  };
}

function normalizeDraft(question, fallback = {}) {
  const base = buildEmptyDraft({
    paperId: question?.paperId || fallback.paperId,
    topicId: question?.topicId || fallback.topicId,
    topicTitle: question?.topicTitle || fallback.topicTitle,
  });
  return {
    ...base,
    ...clone(question || {}),
    paperId: cleanText(question?.paperId || fallback.paperId || base.paperId),
    topicId: cleanText(question?.topicId || fallback.topicId || base.topicId),
    topicTitle: cleanText(question?.topicTitle || fallback.topicTitle || base.topicTitle),
    sourceKind: cleanText(question?.sourceKind || question?.source_kind || base.sourceKind),
    methodPath: Array.isArray(question?.methodPath) ? question.methodPath.slice() : Array.isArray(question?.correct_order) ? question.correct_order.slice() : [],
    successChecks: Array.isArray(question?.successChecks) ? question.successChecks.slice() : [],
    commonTraps: Array.isArray(question?.commonTraps) ? question.commonTraps.slice() : Array.isArray(question?.common_traps) ? question.common_traps.slice() : [],
    recoveryDrills: Array.isArray(question?.recoveryDrills) ? question.recoveryDrills.slice() : Array.isArray(question?.recovery_drills) ? question.recovery_drills.slice() : [],
    cbtFrame: {
      panicThought: cleanText(question?.cbtFrame?.panicThought || question?.cbt_frame?.panicThought || ""),
      coachResponse: cleanText(question?.cbtFrame?.coachResponse || question?.cbt_frame?.coachResponse || ""),
      firstAction: cleanText(question?.cbtFrame?.firstAction || question?.cbt_frame?.firstAction || ""),
    },
    expectedOutcome: {
      kind: cleanText(question?.expectedOutcome?.kind || question?.expected_outcome?.kind || "note"),
      value: cleanText(question?.expectedOutcome?.value || question?.expected_outcome?.value || ""),
    },
    sourceEvidence: {
      toolbox: Array.isArray(question?.sourceEvidence?.toolbox) ? question.sourceEvidence.toolbox.slice() : [],
      miniDrills: Array.isArray(question?.sourceEvidence?.miniDrills) ? question.sourceEvidence.miniDrills.slice() : [],
      lessonAnchors: Array.isArray(question?.sourceEvidence?.lessonAnchors) ? question.sourceEvidence.lessonAnchors.slice() : [],
      patternKeys: Array.isArray(question?.sourceEvidence?.patternKeys) ? question.sourceEvidence.patternKeys.slice() : [],
      taskIds: Array.isArray(question?.sourceEvidence?.taskIds) ? question.sourceEvidence.taskIds.slice() : [],
    },
    reviewState: cleanText(question?.reviewState || "draft") || "draft",
    archiveReason: cleanText(question?.archiveReason || ""),
    archivedAt: cleanText(question?.archivedAt || ""),
  };
}

export function createQuestionBankPanel({ root, onStatus, onLoadQuestions, onPublish, onSavePack }) {
  const state = {
    paperId: "paper1",
    topicId: "",
    query: "",
    reviewFilter: "all",
    sourceFilter: "all",
    questions: [],
    generatedQuestions: [],
    curatedQuestions: [],
    packs: [],
    selectedQuestionId: "",
    draft: null,
    baseQuestion: null,
    packType: "baseline",
    packDraft: null,
    loading: false,
    publishing: false,
    savingPack: false,
    bound: false,
  };

  let currentModel = {
    visible: false,
    curatedCount: 0,
    publishHint: "",
    expertMode: false,
    topicOptionsByPaper: {
      paper1: [],
      paper2: [],
    },
  };

  function notify(message) {
    if (typeof onStatus === "function") onStatus(message);
  }

  function currentTopicOptions() {
    const options = currentModel.topicOptionsByPaper?.[state.paperId];
    return Array.isArray(options) ? options : [];
  }

  function currentTopic() {
    return currentTopicOptions().find((item) => item.id === state.topicId) || null;
  }

  function ensurePackDraft() {
    const existingPack = state.packs.find((pack) => cleanText(pack.topicId) === cleanText(state.topicId) && cleanText(pack.packType) === cleanText(state.packType)) || null;
    if (
      state.packDraft
      && cleanText(state.packDraft.topicId) === cleanText(state.topicId)
      && cleanText(state.packDraft.packType) === cleanText(state.packType)
      && !existingPack
    ) {
      return;
    }
    state.packDraft = buildPackDraft(currentTopic(), state.packType, existingPack);
  }

  function filteredQuestions() {
    const query = cleanText(state.query).toLowerCase();
    const items = Array.isArray(state.questions) ? state.questions : [];
    return items.filter((question) => {
      if (state.reviewFilter !== "all" && reviewStateFor(question) !== state.reviewFilter) return false;
      if (state.sourceFilter !== "all" && sourceFilterLabel(question) !== state.sourceFilter) return false;
      if (!query) return true;
      const haystack = [
        question.id,
        question.prompt,
        question.subskill,
        question.topicTitle,
      ].join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }

  function syncDraftIntoCollections() {
    if (!state.draft || sourceFilterLabel(state.draft) !== "curated") return;
    const normalized = normalizeDraft(state.draft, currentTopic() || {});
    const curatedIndex = state.curatedQuestions.findIndex((item) => item.id === normalized.id);
    if (curatedIndex >= 0) state.curatedQuestions.splice(curatedIndex, 1, normalized);
    else state.curatedQuestions.unshift(normalized);
    state.questions = state.curatedQuestions.concat(state.generatedQuestions.filter((item) => !state.curatedQuestions.some((curated) => curated.id === item.id)));
  }

  function resolveBaseQuestion(question) {
    if (!question) return null;
    const baseId = cleanText(question.variantOf || question.id);
    if (sourceFilterLabel(question) === "curated") {
      return state.generatedQuestions.find((item) => item.id === baseId || item.id === question.id)
        || state.curatedQuestions.find((item) => item.id === baseId && item.id !== question.id)
        || null;
    }
    return state.generatedQuestions.find((item) => item.id === question.id) || question;
  }

  function selectQuestion(question) {
    if (!question) {
      state.selectedQuestionId = "";
      state.draft = null;
      state.baseQuestion = null;
      render();
      return;
    }
    state.selectedQuestionId = question.id;
    state.draft = normalizeDraft(question, {
      paperId: state.paperId,
      topicId: state.topicId,
      topicTitle: currentTopic()?.title || state.topicId,
    });
    state.baseQuestion = resolveBaseQuestion(question);
    ensurePackDraft();
    render();
  }

  async function loadQuestionsForTopic(topicId = state.topicId) {
    if (!topicId || typeof onLoadQuestions !== "function") {
      state.questions = [];
      state.generatedQuestions = [];
      state.curatedQuestions = [];
      state.packs = [];
      selectQuestion(null);
      return;
    }
    state.loading = true;
    render();
    try {
      const bundle = await onLoadQuestions({ paperId: state.paperId, topicId });
      const questions = Array.isArray(bundle) ? bundle : Array.isArray(bundle?.questions) ? bundle.questions : [];
      const generatedQuestions = Array.isArray(bundle?.generatedQuestions) ? bundle.generatedQuestions : questions.filter((question) => sourceFilterLabel(question) === "generated");
      const curatedQuestions = Array.isArray(bundle?.curatedQuestions) ? bundle.curatedQuestions : questions.filter((question) => sourceFilterLabel(question) === "curated");
      state.generatedQuestions = generatedQuestions.map((question) => normalizeDraft(question, { paperId: state.paperId, topicId, topicTitle: currentTopic()?.title || topicId }));
      state.curatedQuestions = curatedQuestions.map((question) => normalizeDraft(question, { paperId: state.paperId, topicId, topicTitle: currentTopic()?.title || topicId }));
      state.questions = state.curatedQuestions.concat(state.generatedQuestions.filter((question) => !state.curatedQuestions.some((curated) => curated.id === question.id)));
      state.packs = Array.isArray(bundle?.packs) ? bundle.packs.slice() : [];
      ensurePackDraft();
      if (!state.questions.some((question) => question.id === state.selectedQuestionId)) {
        selectQuestion(state.questions[0] || null);
      } else {
        selectQuestion(state.questions.find((question) => question.id === state.selectedQuestionId) || null);
      }
      notify(`Loaded ${state.questions.length} questions for ${topicId}.`);
    } catch (error) {
      state.questions = [];
      state.generatedQuestions = [];
      state.curatedQuestions = [];
      state.packs = [];
      selectQuestion(null);
      notify(`Question load failed: ${error.message}`);
    } finally {
      state.loading = false;
      render();
    }
  }

  function updateDraftField(field, value) {
    if (!state.draft) return;
    state.draft[field] = value;
    syncDraftIntoCollections();
  }

  function updateNestedDraftField(path, value) {
    if (!state.draft) return;
    const parts = String(path || "").split(".");
    let cursor = state.draft;
    while (parts.length > 1) {
      const key = parts.shift();
      if (!cursor[key] || typeof cursor[key] !== "object") cursor[key] = {};
      cursor = cursor[key];
    }
    cursor[parts[0]] = value;
    syncDraftIntoCollections();
  }

  function markReviewed() {
    if (!state.draft) return;
    state.draft.reviewState = "reviewed";
    syncDraftIntoCollections();
    render();
    notify(`Reviewed ${state.draft.id}. Approve it before publishing.`);
  }

  function approveCurrent() {
    if (!state.draft) return;
    state.draft.reviewState = "approved";
    syncDraftIntoCollections();
    render();
    notify(`Approved ${state.draft.id}. It is now eligible for publish and pack assembly.`);
  }

  function archiveCurrent() {
    if (!state.draft) return;
    state.draft.reviewState = "archived";
    state.draft.archiveReason = cleanText(root.querySelector("#questionBankArchiveReason")?.value || state.draft.archiveReason || "Retired during moderation.");
    state.draft.archivedAt = new Date().toISOString();
    syncDraftIntoCollections();
    render();
    notify(`Archived ${state.draft.id}. It is now retired from live selection.`);
  }

  function restoreCurrent() {
    if (!state.draft) return;
    state.draft.reviewState = "draft";
    state.draft.archiveReason = "";
    state.draft.archivedAt = "";
    syncDraftIntoCollections();
    render();
    notify(`Restored ${state.draft.id} to draft.`);
  }

  function createVariant() {
    if (!state.draft) return;
    const variant = normalizeDraft(state.draft, {
      paperId: state.paperId,
      topicId: state.topicId,
      topicTitle: state.draft.topicTitle,
    });
    variant.id = buildVariantId(state.draft.id);
    variant.variantOf = state.draft.id;
    variant.reviewState = "draft";
    variant.sourceKind = "curated_bank";
    state.draft = variant;
    state.selectedQuestionId = variant.id;
    syncDraftIntoCollections();
    render();
    notify(`Created lecturer variant ${variant.id}.`);
  }

  function createNewQuestion() {
    const topic = currentTopicOptions().find((item) => item.id === state.topicId) || null;
    state.draft = buildEmptyDraft({
      paperId: state.paperId,
      topicId: state.topicId,
      topicTitle: topic?.title || state.topicId,
    });
    state.selectedQuestionId = state.draft.id;
    syncDraftIntoCollections();
    ensurePackDraft();
    render();
    notify(`Created a blank question draft for ${state.topicId || "the selected topic"}.`);
  }

  async function publishCurrent() {
    if (!state.draft || typeof onPublish !== "function") return;
    if (state.draft.reviewState !== "approved") {
      notify("Approve the question before publishing.");
      return;
    }
    state.publishing = true;
    render();
    try {
      await onPublish(clone(serializeDraft()));
      state.draft.reviewState = "published";
      syncDraftIntoCollections();
      notify(`Published question ${state.draft.id} to the curated bank.`);
      await loadQuestionsForTopic(state.topicId);
    } catch (error) {
      notify(`Question publish failed: ${error.message}`);
    } finally {
      state.publishing = false;
      render();
    }
  }

  function toggleCurrentQuestionInPack() {
    if (!state.draft) return;
    const draft = serializeDraft();
    if (!questionEligibleForPack(draft, state.packType)) {
      notify(`${getPackTypeMeta(state.packType).label} rules are not met yet for ${draft.id}.`);
      return;
    }
    ensurePackDraft();
    const ids = new Set(state.packDraft.questionIds || []);
    if (ids.has(draft.id)) ids.delete(draft.id);
    else ids.add(draft.id);
    state.packDraft.questionIds = Array.from(ids);
    render();
  }

  function autoAssemblePack() {
    ensurePackDraft();
    const assembled = assemblePackQuestions(state.questions, state.packType, {
      targetCount: state.packDraft.questionCountTarget,
      marksTarget: state.packDraft.marksTarget,
      preferredIds: state.packDraft.questionIds,
    });
    state.packDraft.questionIds = assembled.selectedIds;
    state.packDraft.ruleSummary = assembled.meta.rule;
    if (!state.packDraft.notes) {
      state.packDraft.notes = assembled.selectedIds.length
        ? `${assembled.meta.label} pack assembled from eligible moderated questions.`
        : `${assembled.meta.label} pack has no eligible moderated questions yet.`;
    }
    render();
    if (!assembled.selectedIds.length) {
      notify(`No eligible questions currently satisfy the ${assembled.meta.label.toLowerCase()} pack rules.`);
      return;
    }
    notify(`Auto-assembled ${assembled.selectedIds.length} ${assembled.meta.label.toLowerCase()} question${assembled.selectedIds.length === 1 ? "" : "s"}.`);
  }

  async function savePack() {
    if (!state.packDraft || typeof onSavePack !== "function") return;
    state.savingPack = true;
    render();
    try {
      await onSavePack(clone({ ...state.packDraft, status: "active" }));
      notify(`Saved ${getPackTypeMeta(state.packType).label} pack ${state.packDraft.id}.`);
      await loadQuestionsForTopic(state.topicId);
    } catch (error) {
      notify(`Question pack save failed: ${error.message}`);
    } finally {
      state.savingPack = false;
      render();
    }
  }

  function serializeDraft() {
    if (!state.draft) return null;
    return {
      ...state.draft,
      sourceKind: "curated_bank",
      marks: Number(state.draft.marks || 0),
      methodPath: textToList(root.querySelector("#questionBankMethodPath")?.value),
      successChecks: textToList(root.querySelector("#questionBankSuccessChecks")?.value),
      commonTraps: textToList(root.querySelector("#questionBankCommonTraps")?.value),
      recoveryDrills: textToList(root.querySelector("#questionBankRecoveryDrills")?.value),
      sourceEvidence: {
        toolbox: textToList(root.querySelector("#questionBankToolbox")?.value),
        miniDrills: textToList(root.querySelector("#questionBankMiniDrills")?.value),
        lessonAnchors: textToList(root.querySelector("#questionBankLessonAnchors")?.value),
        patternKeys: textToList(root.querySelector("#questionBankPatternKeys")?.value),
        taskIds: textToList(root.querySelector("#questionBankTaskIds")?.value),
      },
      expectedOutcome: {
        kind: cleanText(root.querySelector("#questionBankExpectedKind")?.value),
        value: cleanText(root.querySelector("#questionBankExpectedValue")?.value),
      },
      cbtFrame: {
        panicThought: cleanText(root.querySelector("#questionBankCbtThought")?.value),
        coachResponse: cleanText(root.querySelector("#questionBankCbtResponse")?.value),
        firstAction: cleanText(root.querySelector("#questionBankCbtAction")?.value),
      },
      archiveReason: cleanText(root.querySelector("#questionBankArchiveReason")?.value || state.draft.archiveReason),
    };
  }

  function bindEvents() {
    if (state.bound || !root) return;
    root.addEventListener("change", async (event) => {
      const target = event.target;
      if (target.id === "questionBankPaperSelect") {
        state.paperId = target.value || "paper1";
        const options = currentTopicOptions();
        state.topicId = options[0]?.id || "";
        await loadQuestionsForTopic(state.topicId);
        return;
      }
      if (target.id === "questionBankTopicSelect") {
        state.topicId = target.value || "";
        await loadQuestionsForTopic(state.topicId);
        return;
      }
      if (target.id === "questionBankQuestionSelect") {
        const question = state.questions.find((item) => item.id === target.value);
        selectQuestion(question || null);
        return;
      }
      if (target.id === "questionBankSearch") {
        state.query = target.value || "";
        render();
        return;
      }
      if (target.id === "questionBankReviewFilter") {
        state.reviewFilter = target.value || "all";
        render();
        return;
      }
      if (target.id === "questionBankSourceFilter") {
        state.sourceFilter = target.value || "all";
        render();
        return;
      }
      if (target.id === "questionBankPackTypeSelect") {
        state.packType = target.value || "baseline";
        ensurePackDraft();
        render();
        return;
      }
      if (!state.draft) return;
      if (target.matches("[data-question-field]")) {
        updateDraftField(target.getAttribute("data-question-field"), target.value);
        return;
      }
      if (target.matches("[data-question-field-nested]")) {
        updateNestedDraftField(target.getAttribute("data-question-field-nested"), target.value);
        return;
      }
      if (target.matches("[data-pack-field]")) {
        ensurePackDraft();
        state.packDraft[target.getAttribute("data-pack-field")] = target.value;
      }
    });

    root.addEventListener("input", (event) => {
      const target = event.target;
      if (target.id === "questionBankSearch") {
        state.query = target.value || "";
        render();
        return;
      }
      if (!state.draft) return;
      if (target.matches("[data-question-field]")) {
        updateDraftField(target.getAttribute("data-question-field"), target.value);
      } else if (target.matches("[data-question-field-nested]")) {
        updateNestedDraftField(target.getAttribute("data-question-field-nested"), target.value);
      } else if (target.matches("[data-pack-field]")) {
        ensurePackDraft();
        state.packDraft[target.getAttribute("data-pack-field")] = target.value;
      }
    });

    root.addEventListener("click", async (event) => {
      const target = event.target.closest("[data-question-bank-action]");
      if (!target) return;
      if (state.draft) state.draft = serializeDraft();
      const action = target.getAttribute("data-question-bank-action");
      if (action === "mark-reviewed") markReviewed();
      if (action === "approve") approveCurrent();
      if (action === "archive-current") archiveCurrent();
      if (action === "restore-current") restoreCurrent();
      if (action === "publish-current") await publishCurrent();
      if (action === "create-variant") createVariant();
      if (action === "create-new") createNewQuestion();
      if (action === "toggle-pack-question") toggleCurrentQuestionInPack();
      if (action === "auto-assemble-pack") autoAssemblePack();
      if (action === "save-pack") await savePack();
    });

    state.bound = true;
  }

  function render(model) {
    currentModel = model || currentModel;
    if (!root) return;
    bindEvents();

    const visible = !!currentModel.visible;
    root.classList.toggle("hidden", !visible);
    if (!visible) {
      root.innerHTML = "";
      return;
    }

    const topicOptions = currentTopicOptions();
    if (!state.topicId && topicOptions[0]) state.topicId = topicOptions[0].id;
    ensurePackDraft();
    const filtered = filteredQuestions();
    const selectedDraft = state.draft;
    const draftState = cleanText(selectedDraft?.reviewState || "draft") || "draft";
    const summary = buildModerationSummary(state.questions, state.packs);
    const qualityScore = computeQualityScore(selectedDraft);
    const duplicateMatches = findPromptMatches(selectedDraft, state.questions);
    const packMeta = getPackTypeMeta(state.packType);
    const packQuestions = state.questions.filter((question) => (state.packDraft?.questionIds || []).includes(question.id));
    const packMarks = packQuestions.reduce((total, question) => total + Number(question.marks || 0), 0);
    const assembledPreview = assemblePackQuestions(state.questions, state.packType, {
      targetCount: state.packDraft?.questionCountTarget || packMeta.targetCount,
      marksTarget: state.packDraft?.marksTarget || packMeta.marksTarget,
      preferredIds: state.packDraft?.questionIds || [],
    });
    const currentInPack = !!(selectedDraft && (state.packDraft?.questionIds || []).includes(selectedDraft.id));
    const diffRows = selectedDraft ? [
      ["Prompt", cleanText(state.baseQuestion?.prompt), cleanText(selectedDraft.prompt)],
      ["Decoder", cleanText(state.baseQuestion?.decoder), cleanText(selectedDraft.decoder)],
      ["Why This Path", cleanText(state.baseQuestion?.whyThisPath || state.baseQuestion?.why_this_path), cleanText(selectedDraft.whyThisPath)],
      ["Examiner Focus", cleanText(state.baseQuestion?.examinerFocus || state.baseQuestion?.examiner_focus), cleanText(selectedDraft.examinerFocus)],
      ["Method Path", listToText(state.baseQuestion?.methodPath || state.baseQuestion?.correct_order), listToText(selectedDraft.methodPath)],
      ["Common Traps", listToText(state.baseQuestion?.commonTraps || state.baseQuestion?.common_traps), listToText(selectedDraft.commonTraps)],
      ["Recovery Drills", listToText(state.baseQuestion?.recoveryDrills || state.baseQuestion?.recovery_drills), listToText(selectedDraft.recoveryDrills)],
    ].filter(([, left, right]) => left !== right) : [];
    const questionOptions = filtered
      .map((question) => `<option value="${escapeHtml(question.id)}"${question.id === state.selectedQuestionId ? " selected" : ""}>${escapeHtml(question.id)} | ${escapeHtml(question.prompt || "Untitled question")}</option>`)
      .join("");

    const questionRows = filtered.slice(0, 16).map((question) => `
      <button class="question-bank-item ${question.id === state.selectedQuestionId ? "active" : ""}" type="button" data-question-bank-pick="${escapeHtml(question.id)}">
        <strong>${escapeHtml(question.id)}</strong>
        <span>${escapeHtml(question.prompt || "Untitled question")}</span>
        <span class="meta">${escapeHtml(sourceFilterLabel(question))} | ${escapeHtml(statusLabel(reviewStateFor(question)))}</span>
      </button>
    `).join("");

    root.innerHTML = `
      <section class="card question-bank-shell">
        <div class="section-head">
          <div>
            <h3>Question Bank Review and Publish</h3>
            <p class="meta">Curated bank: ${escapeHtml(String(currentModel.curatedCount || 0))} published question${Number(currentModel.curatedCount || 0) === 1 ? "" : "s"}.</p>
          </div>
          <span class="pill ${statusClass(draftState)}">${escapeHtml(statusLabel(draftState))}</span>
        </div>
        <p class="desk-helper">${escapeHtml(currentModel.publishHint || "Review generated questions, create variants, and publish curated records into the local question bank.")}</p>
        <div class="question-bank-summary">
          <span class="pill">Visible: ${summary.visible}</span>
          <span class="pill">Curated: ${summary.curated}</span>
          <span class="pill">Draft: ${summary.draft}</span>
          <span class="pill">Approved: ${summary.approved}</span>
          <span class="pill">Published: ${summary.published}</span>
          <span class="pill">Archived: ${summary.archived}</span>
          <span class="pill">Packs B/R/C: ${summary.packCoverage.baseline}/${summary.packCoverage.recovery}/${summary.packCoverage.cycle_closure}</span>
        </div>
        <div class="question-bank-controls">
          <div>
            <label for="questionBankPaperSelect">Paper</label>
            <select id="questionBankPaperSelect">
              <option value="paper1"${state.paperId === "paper1" ? " selected" : ""}>Paper 1</option>
              <option value="paper2"${state.paperId === "paper2" ? " selected" : ""}>Paper 2</option>
            </select>
          </div>
          <div>
            <label for="questionBankTopicSelect">Topic</label>
            <select id="questionBankTopicSelect">
              ${topicOptions.map((topic) => `<option value="${escapeHtml(topic.id)}"${topic.id === state.topicId ? " selected" : ""}>${escapeHtml(topic.title || topic.label || topic.id)}</option>`).join("")}
            </select>
          </div>
          <div>
            <label for="questionBankReviewFilter">Review State</label>
            <select id="questionBankReviewFilter">
              <option value="all"${state.reviewFilter === "all" ? " selected" : ""}>All</option>
              <option value="draft"${state.reviewFilter === "draft" ? " selected" : ""}>Draft</option>
              <option value="reviewed"${state.reviewFilter === "reviewed" ? " selected" : ""}>Reviewed</option>
              <option value="approved"${state.reviewFilter === "approved" ? " selected" : ""}>Approved</option>
              <option value="published"${state.reviewFilter === "published" ? " selected" : ""}>Published</option>
              <option value="archived"${state.reviewFilter === "archived" ? " selected" : ""}>Archived</option>
            </select>
          </div>
          <div>
            <label for="questionBankSourceFilter">Source</label>
            <select id="questionBankSourceFilter">
              <option value="all"${state.sourceFilter === "all" ? " selected" : ""}>All</option>
              <option value="generated"${state.sourceFilter === "generated" ? " selected" : ""}>Generated</option>
              <option value="curated"${state.sourceFilter === "curated" ? " selected" : ""}>Curated</option>
            </select>
          </div>
          <div>
            <label for="questionBankSearch">Search</label>
            <input id="questionBankSearch" type="text" value="${escapeHtml(state.query)}" placeholder="prompt, id, subskill..." />
          </div>
        </div>
        <div class="question-bank-layout">
          <div class="question-bank-list card">
            <div class="section-head">
              <h4>Questions</h4>
              <span class="meta">${state.loading ? "Loading..." : `${filtered.length} visible`}</span>
            </div>
            <select id="questionBankQuestionSelect" size="8">
              ${questionOptions}
            </select>
            <div class="question-bank-list-rows">${questionRows || '<div class="empty">No questions loaded for this topic yet.</div>'}</div>
          </div>
          <div class="question-bank-editor card">
            <div class="question-bank-actions">
              <button class="btn small" type="button" data-question-bank-action="create-variant" ${selectedDraft ? "" : "disabled"}>Create Variant</button>
              <button class="btn small" type="button" data-question-bank-action="create-new">Create New Question</button>
              <button class="btn small" type="button" data-question-bank-action="mark-reviewed" ${selectedDraft ? "" : "disabled"}>Mark Reviewed</button>
              <button class="btn small" type="button" data-question-bank-action="approve" ${selectedDraft ? "" : "disabled"}>Approve</button>
              <button class="btn small" type="button" data-question-bank-action="${draftState === "archived" ? "restore-current" : "archive-current"}" ${selectedDraft ? "" : "disabled"}>${draftState === "archived" ? "Restore Draft" : "Archive / Retire"}</button>
              <button class="btn primary small" type="button" data-question-bank-action="publish-current" ${(selectedDraft && draftState === "approved" && !state.publishing) ? "" : "disabled"}>${state.publishing ? "Publishing..." : "Publish Current"}</button>
            </div>
            ${selectedDraft ? `
              <div class="question-bank-summary expert-inline">
                <span class="pill ${qualityScore >= 80 ? "ok" : qualityScore >= 60 ? "warn" : "danger"}">Quality: ${qualityScore}%</span>
                <span class="pill ${questionEligibleForPack(selectedDraft, "baseline") ? "ok" : ""}">Baseline ${questionEligibleForPack(selectedDraft, "baseline") ? "ready" : "hold"}</span>
                <span class="pill ${questionEligibleForPack(selectedDraft, "recovery") ? "ok" : ""}">Recovery ${questionEligibleForPack(selectedDraft, "recovery") ? "ready" : "hold"}</span>
                <span class="pill ${questionEligibleForPack(selectedDraft, "cycle_closure") ? "ok" : ""}">Closure ${questionEligibleForPack(selectedDraft, "cycle_closure") ? "ready" : "hold"}</span>
              </div>
              ${currentModel.expertMode ? `
                <div class="question-bank-expert-grid">
                  <div class="question-bank-expert-card">
                    <strong>Moderation Notes</strong>
                    <ul>
                      <li>${escapeHtml(qualityScore < 70 ? "Raise decoder, why-path, or drill depth before release." : "Quality threshold is acceptable for moderated release.")}</li>
                      <li>${escapeHtml(questionEligibleForPack(selectedDraft, state.packType) ? `${packMeta.label} rules satisfied for current pack type.` : `${packMeta.label} rules are not met yet for the current draft.`)}</li>
                    </ul>
                  </div>
                  <div class="question-bank-expert-card">
                    <strong>Prompt Similarity</strong>
                    <ul>${(duplicateMatches.length ? duplicateMatches.map((match) => `${match.id} | ${match.prompt}`) : ["No close prompt duplicates detected in this topic."]).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
                  </div>
                </div>
              ` : ""}
              <div class="grid two">
                <div>
                  <label for="questionBankId">Question ID</label>
                  <input id="questionBankId" data-question-field="id" value="${escapeHtml(selectedDraft.id)}" />
                </div>
                <div>
                  <label for="questionBankMarks">Marks</label>
                  <input id="questionBankMarks" type="number" min="1" max="50" data-question-field="marks" value="${escapeHtml(String(selectedDraft.marks || 4))}" />
                </div>
              </div>
              <label for="questionBankPrompt">Prompt</label>
              <textarea id="questionBankPrompt" rows="3" data-question-field="prompt">${escapeHtml(selectedDraft.prompt || "")}</textarea>
              <label for="questionBankContext">Context and why</label>
              <textarea id="questionBankContext" rows="3" data-question-field="context">${escapeHtml(selectedDraft.context || "")}</textarea>
              <label for="questionBankLearningIntent">Learning intent</label>
              <textarea id="questionBankLearningIntent" rows="2" data-question-field="learningIntent">${escapeHtml(selectedDraft.learningIntent || "")}</textarea>
              <label for="questionBankDecoder">Decoder / interpreter</label>
              <textarea id="questionBankDecoder" rows="3" data-question-field="decoder">${escapeHtml(selectedDraft.decoder || "")}</textarea>
              <label for="questionBankWhyPath">Why this path</label>
              <textarea id="questionBankWhyPath" rows="3" data-question-field="whyThisPath">${escapeHtml(selectedDraft.whyThisPath || "")}</textarea>
              <label for="questionBankExaminerFocus">Examiner focus</label>
              <textarea id="questionBankExaminerFocus" rows="2" data-question-field="examinerFocus">${escapeHtml(selectedDraft.examinerFocus || "")}</textarea>
              <label for="questionBankMethodPath">Method path (one step per line)</label>
              <textarea id="questionBankMethodPath" rows="5">${escapeHtml(listToText(selectedDraft.methodPath))}</textarea>
              <label for="questionBankSuccessChecks">Success checks (one per line)</label>
              <textarea id="questionBankSuccessChecks" rows="3">${escapeHtml(listToText(selectedDraft.successChecks))}</textarea>
              <label for="questionBankCommonTraps">Common traps (one per line)</label>
              <textarea id="questionBankCommonTraps" rows="3">${escapeHtml(listToText(selectedDraft.commonTraps))}</textarea>
              <label for="questionBankRecoveryDrills">Recovery drills (one per line)</label>
              <textarea id="questionBankRecoveryDrills" rows="3">${escapeHtml(listToText(selectedDraft.recoveryDrills))}</textarea>
              <div class="grid two">
                <div>
                  <label for="questionBankExpectedKind">Expected outcome kind</label>
                  <input id="questionBankExpectedKind" data-question-field-nested="expectedOutcome.kind" value="${escapeHtml(selectedDraft.expectedOutcome?.kind || "note")}" />
                </div>
                <div>
                  <label for="questionBankExpectedValue">Expected outcome value</label>
                  <input id="questionBankExpectedValue" data-question-field-nested="expectedOutcome.value" value="${escapeHtml(selectedDraft.expectedOutcome?.value || "")}" />
                </div>
              </div>
              <label for="questionBankToolbox">Toolbox (one per line)</label>
              <textarea id="questionBankToolbox" rows="3">${escapeHtml(listToText(selectedDraft.sourceEvidence?.toolbox))}</textarea>
              <label for="questionBankMiniDrills">Mini drills (one per line)</label>
              <textarea id="questionBankMiniDrills" rows="3">${escapeHtml(listToText(selectedDraft.sourceEvidence?.miniDrills))}</textarea>
              <label for="questionBankLessonAnchors">Lesson anchors (one per line)</label>
              <textarea id="questionBankLessonAnchors" rows="2">${escapeHtml(listToText(selectedDraft.sourceEvidence?.lessonAnchors))}</textarea>
              <label for="questionBankPatternKeys">Pattern keys (one per line)</label>
              <textarea id="questionBankPatternKeys" rows="2">${escapeHtml(listToText(selectedDraft.sourceEvidence?.patternKeys))}</textarea>
              <label for="questionBankTaskIds">Task ids (one per line)</label>
              <textarea id="questionBankTaskIds" rows="2">${escapeHtml(listToText(selectedDraft.sourceEvidence?.taskIds))}</textarea>
              <label for="questionBankCbtThought">CBT panic thought</label>
              <textarea id="questionBankCbtThought" rows="2" data-question-field-nested="cbtFrame.panicThought">${escapeHtml(selectedDraft.cbtFrame?.panicThought || "")}</textarea>
              <label for="questionBankCbtResponse">CBT coach response</label>
              <textarea id="questionBankCbtResponse" rows="2" data-question-field-nested="cbtFrame.coachResponse">${escapeHtml(selectedDraft.cbtFrame?.coachResponse || "")}</textarea>
              <label for="questionBankCbtAction">CBT first action</label>
              <textarea id="questionBankCbtAction" rows="2" data-question-field-nested="cbtFrame.firstAction">${escapeHtml(selectedDraft.cbtFrame?.firstAction || "")}</textarea>
              <label for="questionBankArchiveReason">Archive / retirement reason</label>
              <textarea id="questionBankArchiveReason" rows="2" data-question-field="archiveReason">${escapeHtml(selectedDraft.archiveReason || "")}</textarea>
              <section class="question-bank-diff-shell">
                <div class="section-head">
                  <h4>Generated vs Curated Diff</h4>
                  <span class="meta">${diffRows.length} changed field${diffRows.length === 1 ? "" : "s"}</span>
                </div>
                <div class="question-bank-diff-grid">
                  <div class="question-bank-diff-column">
                    <strong>Generated / Base</strong>
                    ${diffRows.length ? diffRows.map(([label, left]) => `<div class="question-bank-diff-row"><span>${escapeHtml(label)}</span><pre>${escapeHtml(left || "—")}</pre></div>`).join("") : '<div class="empty">No base differences captured yet.</div>'}
                  </div>
                  <div class="question-bank-diff-column">
                    <strong>Curated Draft</strong>
                    ${diffRows.length ? diffRows.map(([label, , right]) => `<div class="question-bank-diff-row"><span>${escapeHtml(label)}</span><pre>${escapeHtml(right || "—")}</pre></div>`).join("") : '<div class="empty">Current draft matches the base question or is brand new.</div>'}
                  </div>
                </div>
              </section>
              <section class="question-pack-shell">
                <div class="section-head">
                  <div>
                    <h4>Pack Assembly Rules</h4>
                    <p class="meta">${escapeHtml(packMeta.rule)}</p>
                  </div>
                  <span class="pill">${escapeHtml(`${packQuestions.length}/${state.packDraft?.questionCountTarget || packMeta.targetCount} questions`)}</span>
                </div>
                <div class="grid two">
                  <div>
                    <label for="questionBankPackTypeSelect">Pack type</label>
                    <select id="questionBankPackTypeSelect">
                      <option value="baseline"${state.packType === "baseline" ? " selected" : ""}>Baseline</option>
                      <option value="recovery"${state.packType === "recovery" ? " selected" : ""}>Recovery</option>
                      <option value="cycle_closure"${state.packType === "cycle_closure" ? " selected" : ""}>Cycle Closure</option>
                    </select>
                  </div>
                  <div>
                    <label for="questionBankPackTitle">Pack title</label>
                    <input id="questionBankPackTitle" data-pack-field="title" value="${escapeHtml(state.packDraft?.title || "")}" />
                  </div>
                </div>
                <div class="grid two">
                  <div>
                    <label for="questionBankPackCountTarget">Question target</label>
                    <input id="questionBankPackCountTarget" type="number" min="1" max="12" data-pack-field="questionCountTarget" value="${escapeHtml(String(state.packDraft?.questionCountTarget || packMeta.targetCount))}" />
                  </div>
                  <div>
                    <label for="questionBankPackMarksTarget">Marks target</label>
                    <input id="questionBankPackMarksTarget" type="number" min="1" max="150" data-pack-field="marksTarget" value="${escapeHtml(String(state.packDraft?.marksTarget || packMeta.marksTarget))}" />
                  </div>
                </div>
                <label for="questionBankPackNotes">Pack notes</label>
                <textarea id="questionBankPackNotes" rows="2" data-pack-field="notes">${escapeHtml(state.packDraft?.notes || "")}</textarea>
                <div class="question-bank-actions">
                  <button class="btn small" type="button" data-question-bank-action="toggle-pack-question" ${selectedDraft ? "" : "disabled"}>${currentInPack ? "Remove Current From Pack" : "Add Current To Pack"}</button>
                  <button class="btn small" type="button" data-question-bank-action="auto-assemble-pack">Auto Assemble</button>
                  <button class="btn primary small" type="button" data-question-bank-action="save-pack" ${state.savingPack ? "disabled" : ""}>${state.savingPack ? "Saving..." : "Save Pack"}</button>
                  <span class="meta">Current marks in pack: ${packMarks}</span>
                </div>
                <p class="meta">Eligible now: ${assembledPreview.eligibleCount} | Suggested selection: ${assembledPreview.selectedIds.length} | Target gaps: ${assembledPreview.shortfallCount} question${assembledPreview.shortfallCount === 1 ? "" : "s"}, ${assembledPreview.shortfallMarks} mark${assembledPreview.shortfallMarks === 1 ? "" : "s"}</p>
                <div class="question-pack-list">
                  ${packQuestions.length ? packQuestions.map((question) => `<div class="question-pack-item"><strong>${escapeHtml(question.id)}</strong><span>${escapeHtml(question.prompt)}</span><span class="meta">${escapeHtml(String(question.marks || 0))} marks</span></div>`).join("") : '<div class="empty">No curated questions in this pack yet.</div>'}
                </div>
              </section>
            ` : `
              <div class="empty">Load a topic and choose a question to review, or create a new question draft.</div>
            `}
          </div>
        </div>
      </section>
    `;

    for (const button of root.querySelectorAll("[data-question-bank-pick]")) {
      button.addEventListener("click", () => {
        const question = state.questions.find((item) => item.id === button.getAttribute("data-question-bank-pick"));
        selectQuestion(question || null);
      });
    }
  }

  return {
    render,
    async loadInitialTopic() {
      const options = currentTopicOptions();
      if (!state.topicId && options[0]) state.topicId = options[0].id;
      if (state.topicId && !state.questions.length && !state.loading) await loadQuestionsForTopic(state.topicId);
    },
  };
}

