function cleanText(value) {
  return String(value || "").trim();
}

function lowerText(value) {
  return cleanText(value).toLowerCase();
}

function listLength(value) {
  return Array.isArray(value) ? value.length : 0;
}

function reviewStateFor(question) {
  return cleanText(
    question?.reviewState
    || question?.review_state
    || (String(question?.sourceKind || question?.source_kind || "").includes("curated") ? "draft" : "generated")
  ) || "generated";
}

function sourcePriority(question) {
  const state = reviewStateFor(question);
  if (state === "published") return 4;
  if (state === "approved") return 3;
  if (state === "reviewed") return 2;
  if (state === "draft") return 1;
  return 0;
}

function stepCountFor(question) {
  return listLength(question?.methodPath) || listLength(question?.correct_order);
}

function trapCountFor(question) {
  return listLength(question?.commonTraps) || listLength(question?.common_traps);
}

function drillCountFor(question) {
  return listLength(question?.recoveryDrills) || listLength(question?.recovery_drills);
}

function successCheckCountFor(question) {
  return listLength(question?.successChecks) || listLength(question?.success_checks);
}

function marksFor(question) {
  const marks = Number(question?.marks || question?.mark || 0);
  return Number.isFinite(marks) ? marks : 0;
}

function difficultyFor(question) {
  return lowerText(question?.difficulty || "core") || "core";
}

function topicAttemptsFor(topicId, attempts) {
  return (Array.isArray(attempts) ? attempts : [])
    .filter((attempt) => cleanText(attempt?.topic_id) === cleanText(topicId))
    .sort((left, right) => (Date.parse(right?.created_at || 0) || 0) - (Date.parse(left?.created_at || 0) || 0));
}

function flattenFeedbackTerms(attempts, key) {
  const values = [];
  for (const attempt of attempts) {
    const source = attempt?.feedback?.[key];
    if (Array.isArray(source)) values.push(...source);
  }
  return values.map((value) => lowerText(value)).filter(Boolean);
}

function overlapCount(values, targets) {
  const pool = (Array.isArray(values) ? values : []).map((value) => lowerText(value)).filter(Boolean);
  const comparisons = (Array.isArray(targets) ? targets : []).map((value) => lowerText(value)).filter(Boolean);
  let count = 0;
  for (const comparison of comparisons) {
    if (pool.some((value) => value === comparison || value.includes(comparison) || comparison.includes(value))) {
      count += 1;
    }
  }
  return count;
}

function buildAdaptiveEvidence({ topicId, attempts, comfortRecord }) {
  const topicAttempts = topicAttemptsFor(topicId, attempts);
  const recentAttempts = topicAttempts.slice(0, 6);
  const recentFailed = recentAttempts.filter((attempt) => !attempt?.passed);
  const recentPassed = recentAttempts.filter((attempt) => !!attempt?.passed);
  const attemptedQuestionIds = new Set(topicAttempts.map((attempt) => cleanText(attempt?.question_id)).filter(Boolean));
  const recentFailedQuestionIds = new Set(recentFailed.map((attempt) => cleanText(attempt?.question_id)).filter(Boolean));

  let failureStreak = 0;
  for (const attempt of recentAttempts) {
    if (attempt?.passed) break;
    failureStreak += 1;
  }

  const scoredAttempts = recentAttempts
    .map((attempt) => Number(attempt?.score))
    .filter((score) => Number.isFinite(score));
  const averageRecentScore = scoredAttempts.length
    ? Math.round(scoredAttempts.reduce((sum, score) => sum + score, 0) / scoredAttempts.length)
    : null;
  const confidence = Number(comfortRecord?.confidence);
  const comfortable = comfortRecord?.comfortable === true;
  const missingSteps = flattenFeedbackTerms(recentFailed, "missing_steps");
  const leakageTerms = flattenFeedbackTerms(recentFailed, "leakage_impact");

  const needsSupport = failureStreak >= 2
    || (averageRecentScore !== null && averageRecentScore < 65)
    || (!comfortable && Number.isFinite(confidence) && confidence <= 60);
  const readyToStretch = recentPassed.length >= 2
    && averageRecentScore !== null
    && averageRecentScore >= 82
    && (comfortable || (Number.isFinite(confidence) && confidence >= 70));

  return {
    topicAttempts,
    recentAttempts,
    recentFailed,
    recentPassed,
    attemptedQuestionIds,
    recentFailedQuestionIds,
    failureStreak,
    averageRecentScore,
    missingSteps,
    leakageTerms,
    confidence: Number.isFinite(confidence) ? confidence : null,
    comfortable,
    needsSupport,
    readyToStretch,
  };
}

function buildAssignmentReason(packType, evidence) {
  if (!evidence?.topicAttempts?.length) {
    return "No prior attempts in this topic. Start with core approved questions to set method discipline.";
  }
  if (packType === "recovery") {
    const confidenceText = evidence.confidence === null ? "" : ` Confidence is ${evidence.confidence}%.`;
    return `Recent misses triggered recovery mode. This pack favors decoder-rich questions with traps and drills to close repeated leaks.${confidenceText}`;
  }
  if (packType === "cycle_closure") {
    return evidence.readyToStretch
      ? "Recent scores are stable enough to raise synthesis and depth across a longer closure pack."
      : "Cycle closure needs broader multi-step coverage before final sign-off, so the pack balances depth and method checks.";
  }
  if (evidence.needsSupport) {
    return "Recent evidence shows unstable execution, so the baseline pack leans toward clearer core questions before timed pressure.";
  }
  return "The learner has some usable topic evidence, so the baseline pack balances method clarity with fresh question exposure.";
}

export function getPackTypeMeta(packType) {
  const meta = {
    baseline: {
      label: "Baseline",
      targetCount: 4,
      marksTarget: 24,
      rule: "Use approved or published questions with a clear decoder and at least three method steps.",
    },
    recovery: {
      label: "Recovery",
      targetCount: 3,
      marksTarget: 18,
      rule: "Use approved or published questions with explicit traps, drills, and CBT framing.",
    },
    cycle_closure: {
      label: "Cycle Closure",
      targetCount: 6,
      marksTarget: 40,
      rule: "Use approved or published questions with deeper method structure and fuller success checks.",
    },
  };
  return meta[packType] || meta.baseline;
}

export function mapTaskTypeToPackType(taskType) {
  const normalized = cleanText(taskType || "baseline_pack");
  if (normalized === "guided_recovery" || normalized === "drill_pack") return "recovery";
  if (normalized === "cycle_closure" || normalized === "paper_segment") return "cycle_closure";
  return "baseline";
}

export function questionEligibleForPack(question, packType) {
  const reviewState = reviewStateFor(question);
  if (!(reviewState === "approved" || reviewState === "published")) return false;
  const stepCount = stepCountFor(question);
  const trapCount = trapCountFor(question);
  const drillCount = drillCountFor(question);
  const successChecks = successCheckCountFor(question);

  if (packType === "baseline") {
    return stepCount >= 3 && cleanText(question?.decoder) && cleanText(question?.whyThisPath || question?.why_this_path);
  }
  if (packType === "recovery") {
    return trapCount >= 2 && drillCount >= 1 && cleanText(question?.cbtFrame?.coachResponse || question?.cbt_frame?.coachResponse);
  }
  if (packType === "cycle_closure") {
    return marksFor(question) >= 5 && stepCount >= 4 && successChecks >= 2;
  }
  return false;
}

export function computePackQuestionScore(question, packType, evidence = null) {
  let score =
    sourcePriority(question) * 100
    + stepCountFor(question) * (packType === "cycle_closure" ? 8 : 5)
    + trapCountFor(question) * (packType === "recovery" ? 10 : 2)
    + drillCountFor(question) * (packType === "recovery" ? 12 : 3)
    + successCheckCountFor(question) * (packType === "cycle_closure" ? 10 : 3)
    + marksFor(question);

  if (!evidence) return score;

  const questionId = cleanText(question?.id);
  const unattempted = questionId && !evidence.attemptedQuestionIds.has(questionId);
  const recentlyFailed = questionId && evidence.recentFailedQuestionIds.has(questionId);
  const stepOverlap = overlapCount(question?.correct_order || question?.methodPath, evidence.missingSteps);
  const trapOverlap = overlapCount(question?.commonTraps || question?.common_traps, evidence.leakageTerms);
  const difficulty = difficultyFor(question);

  if (unattempted) score += 18;
  if (recentlyFailed) score -= packType === "recovery" ? 12 : 24;
  score += stepOverlap * (packType === "recovery" ? 10 : 4);
  score += trapOverlap * (packType === "recovery" ? 12 : 5);

  if (packType === "baseline") {
    if (evidence.needsSupport && marksFor(question) <= 5) score += 10;
    if (evidence.needsSupport && (difficulty === "foundation" || difficulty === "core")) score += 8;
    if (evidence.readyToStretch && (difficulty === "stretch" || difficulty === "advanced")) score += 8;
  }
  if (packType === "recovery") {
    if (evidence.failureStreak >= 2 && marksFor(question) <= 6) score += 8;
    if (difficulty === "foundation" || difficulty === "core") score += 6;
  }
  if (packType === "cycle_closure") {
    if (evidence.readyToStretch && marksFor(question) >= 6) score += 10;
    if (difficulty === "stretch" || difficulty === "advanced") score += 8;
    if (stepCountFor(question) >= 5) score += 6;
  }

  return score;
}

export function assemblePackQuestions(questions, packType, options = {}) {
  const meta = getPackTypeMeta(packType);
  const targetCount = Number.isFinite(Number(options.targetCount)) ? Number(options.targetCount) : meta.targetCount;
  const marksTarget = Number.isFinite(Number(options.marksTarget)) ? Number(options.marksTarget) : meta.marksTarget;
  const preferredIds = new Set(Array.isArray(options.preferredIds) ? options.preferredIds.map((value) => cleanText(value)) : []);
  const evidence = options.evidence || null;

  const eligible = (Array.isArray(questions) ? questions : [])
    .filter((question) => questionEligibleForPack(question, packType))
    .sort((left, right) => {
      const preferredDelta = Number(preferredIds.has(right.id)) - Number(preferredIds.has(left.id));
      if (preferredDelta !== 0) return preferredDelta;
      const scoreDelta = computePackQuestionScore(right, packType, evidence) - computePackQuestionScore(left, packType, evidence);
      if (scoreDelta !== 0) return scoreDelta;
      return cleanText(left.id).localeCompare(cleanText(right.id));
    });

  const selected = [];
  let marks = 0;
  const usedSubskills = new Set();
  for (const question of eligible) {
    if (selected.length >= targetCount && marks >= marksTarget) break;
    const subskill = cleanText(question?.subskill);
    const shouldDelayForCoverage = selected.length < targetCount && subskill && usedSubskills.has(subskill)
      && eligible.some((candidate) => {
        const candidateId = cleanText(candidate?.id);
        return !selected.some((item) => cleanText(item?.id) === candidateId)
          && cleanText(candidate?.subskill)
          && !usedSubskills.has(cleanText(candidate?.subskill));
      });
    if (shouldDelayForCoverage) continue;
    selected.push(question);
    marks += marksFor(question);
    if (subskill) usedSubskills.add(subskill);
  }

  for (const question of eligible) {
    if (selected.length >= targetCount && marks >= marksTarget) break;
    if (selected.some((item) => cleanText(item?.id) === cleanText(question?.id))) continue;
    selected.push(question);
    marks += marksFor(question);
  }

  return {
    selectedQuestions: selected,
    selectedIds: selected.map((question) => question.id),
    totalMarks: marks,
    eligibleCount: eligible.length,
    meetsTargetCount: selected.length >= targetCount,
    meetsMarksTarget: marks >= marksTarget,
    shortfallCount: Math.max(0, targetCount - selected.length),
    shortfallMarks: Math.max(0, marksTarget - marks),
    meta,
  };
}

export function resolvePackRecord({ topicId, taskType, savedPacks, questions, attempts, comfortRecord }) {
  const packType = mapTaskTypeToPackType(taskType);
  const evidence = buildAdaptiveEvidence({ topicId, attempts, comfortRecord });
  const candidates = (Array.isArray(savedPacks) ? savedPacks : [])
    .filter((pack) => cleanText(pack?.topicId) === cleanText(topicId) && cleanText(pack?.packType) === cleanText(packType))
    .sort((left, right) => (Date.parse(right?.updatedAt || 0) || 0) - (Date.parse(left?.updatedAt || 0) || 0));

  const byId = new Map((Array.isArray(questions) ? questions : []).map((question) => [cleanText(question.id), question]));
  for (const pack of candidates) {
    const questionIds = Array.isArray(pack?.questionIds) ? pack.questionIds.map((value) => cleanText(value)).filter(Boolean) : [];
    const packQuestions = questionIds.map((id) => byId.get(id)).filter(Boolean);
    if (packQuestions.length) {
      return {
        id: cleanText(pack.id || `${topicId}_${packType}`),
        title: cleanText(pack.title || `${topicId} ${packType}`),
        topicId: cleanText(pack.topicId || topicId),
        packType,
        source: "saved",
        questionIds,
        questions: packQuestions,
        ruleSummary: cleanText(pack.ruleSummary || getPackTypeMeta(packType).rule),
        questionCountTarget: Number(pack.questionCountTarget || getPackTypeMeta(packType).targetCount),
        marksTarget: Number(pack.marksTarget || getPackTypeMeta(packType).marksTarget),
        totalMarks: packQuestions.reduce((sum, question) => sum + marksFor(question), 0),
        assignmentReason: cleanText(pack.assignmentReason || buildAssignmentReason(packType, evidence)),
      };
    }
  }

  const assembled = assemblePackQuestions(questions, packType, { evidence });
  return {
    id: cleanText(`${topicId}_${packType}_suggested`),
    title: `${cleanText(topicId || "topic")} ${getPackTypeMeta(packType).label}`,
    topicId: cleanText(topicId),
    packType,
    source: "suggested",
    questionIds: assembled.selectedIds,
    questions: assembled.selectedQuestions,
    ruleSummary: assembled.meta.rule,
    questionCountTarget: assembled.meta.targetCount,
    marksTarget: assembled.meta.marksTarget,
    totalMarks: assembled.totalMarks,
    eligibleCount: assembled.eligibleCount,
    meetsTargetCount: assembled.meetsTargetCount,
    meetsMarksTarget: assembled.meetsMarksTarget,
    assignmentReason: buildAssignmentReason(packType, evidence),
    adaptiveEvidence: {
      attemptsSeen: evidence.topicAttempts.length,
      failureStreak: evidence.failureStreak,
      averageRecentScore: evidence.averageRecentScore,
      confidence: evidence.confidence,
      comfortable: evidence.comfortable,
      missingStepCount: evidence.missingSteps.length,
      leakageCount: evidence.leakageTerms.length,
      needsSupport: evidence.needsSupport,
      readyToStretch: evidence.readyToStretch,
    },
  };
}
