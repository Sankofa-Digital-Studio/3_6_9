const fs = require("fs");
const path = require("path");
const { loadTaxonomy } = require("./cognitive-error-taxonomy");

const DEFAULT_RUBRICS_PATH = path.join(
  __dirname,
  "..",
  "data",
  "marking_rubrics.json"
);

const VALID_MARK_TYPES = new Set(["M", "A", "CA"]);

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isPositiveInt(value) {
  return Number.isInteger(value) && value > 0;
}

function buildTaxonomyIdSet(validTaxonomyIds) {
  if (validTaxonomyIds instanceof Set) return validTaxonomyIds;
  if (Array.isArray(validTaxonomyIds)) return new Set(validTaxonomyIds);
  const taxonomy = loadTaxonomy();
  return new Set((taxonomy.categories || []).map((c) => c.id));
}

function loadRubrics(rubricsPath = DEFAULT_RUBRICS_PATH) {
  const raw = fs.readFileSync(rubricsPath, "utf8");
  return JSON.parse(raw);
}

function getRubricForQuestion(questionId, rubricsDoc = loadRubrics()) {
  const target = String(questionId || "").trim();
  if (!target || !rubricsDoc || !Array.isArray(rubricsDoc.rubrics)) return null;
  return rubricsDoc.rubrics.find((r) => r && r.question_id === target) || null;
}

function detectDependencyCycles(steps) {
  const adj = new Map();
  for (const step of steps) {
    if (step && isNonEmptyString(step.mark_id)) {
      adj.set(step.mark_id, Array.isArray(step.depends_on) ? step.depends_on : []);
    }
  }

  // 0 = unvisited, 1 = visiting, 2 = visited
  const state = new Map();
  const cycles = [];

  function dfs(nodeId, stack) {
    state.set(nodeId, 1);
    stack.push(nodeId);
    const deps = adj.get(nodeId) || [];
    for (const dep of deps) {
      if (!adj.has(dep)) continue;
      const depState = state.get(dep) || 0;
      if (depState === 1) {
        const startIdx = stack.indexOf(dep);
        const cyclePath = stack.slice(startIdx).concat(dep).join(" -> ");
        cycles.push(cyclePath);
      } else if (depState === 0) {
        dfs(dep, stack);
      }
    }
    stack.pop();
    state.set(nodeId, 2);
  }

  for (const nodeId of adj.keys()) {
    if ((state.get(nodeId) || 0) === 0) {
      dfs(nodeId, []);
    }
  }

  return cycles;
}

function validateRubrics(rubricsDoc, validTaxonomyIds) {
  const errors = [];

  if (!rubricsDoc || typeof rubricsDoc !== "object" || Array.isArray(rubricsDoc)) {
    return { ok: false, errors: ["Rubrics root must be an object"] };
  }

  if (!isNonEmptyString(rubricsDoc.version)) {
    errors.push("version must be a non-empty string");
  }
  if (!isNonEmptyString(rubricsDoc.description)) {
    errors.push("description must be a non-empty string");
  }
  if (!Array.isArray(rubricsDoc.rubrics) || rubricsDoc.rubrics.length === 0) {
    errors.push("rubrics must be a non-empty array");
    return { ok: false, errors };
  }

  const taxonomySet = buildTaxonomyIdSet(validTaxonomyIds);
  const seenQuestionIds = new Set();

  for (let i = 0; i < rubricsDoc.rubrics.length; i++) {
    const rubric = rubricsDoc.rubrics[i];
    const rPrefix = `rubrics[${i}]`;

    if (!rubric || typeof rubric !== "object" || Array.isArray(rubric)) {
      errors.push(`${rPrefix} must be an object`);
      continue;
    }

    if (!isNonEmptyString(rubric.question_id)) {
      errors.push(`${rPrefix}.question_id must be a non-empty string`);
    } else if (seenQuestionIds.has(rubric.question_id)) {
      errors.push(`Duplicate question_id: ${rubric.question_id}`);
    } else {
      seenQuestionIds.add(rubric.question_id);
    }

    if (!isNonEmptyString(rubric.paper_id)) {
      errors.push(`${rPrefix}.paper_id must be a non-empty string`);
    }
    if (!isNonEmptyString(rubric.topic_id)) {
      errors.push(`${rPrefix}.topic_id must be a non-empty string`);
    }
    if (!isPositiveInt(rubric.total_marks)) {
      errors.push(`${rPrefix}.total_marks must be a positive integer`);
    }

    if (!Array.isArray(rubric.methods) || rubric.methods.length === 0) {
      errors.push(`${rPrefix}.methods must be a non-empty array`);
      continue;
    }

    const seenMethodIds = new Set();
    const rubricMarkIds = new Set();

    for (let m = 0; m < rubric.methods.length; m++) {
      const method = rubric.methods[m];
      const mPrefix = `${rPrefix}.methods[${m}]`;

      if (!method || typeof method !== "object" || Array.isArray(method)) {
        errors.push(`${mPrefix} must be an object`);
        continue;
      }

      if (!isNonEmptyString(method.method_id)) {
        errors.push(`${mPrefix}.method_id must be a non-empty string`);
      } else if (seenMethodIds.has(method.method_id)) {
        errors.push(`${mPrefix}: duplicate method_id "${method.method_id}" in ${rubric.question_id}`);
      } else {
        seenMethodIds.add(method.method_id);
      }

      if (!isNonEmptyString(method.label)) {
        errors.push(`${mPrefix}.label must be a non-empty string`);
      }

      if (!Array.isArray(method.steps) || method.steps.length === 0) {
        errors.push(`${mPrefix}.steps must be a non-empty array`);
        continue;
      }

      const methodStepIds = new Set();
      let methodTotal = 0;

      for (let s = 0; s < method.steps.length; s++) {
        const step = method.steps[s];
        const sPrefix = `${mPrefix}.steps[${s}]`;

        if (!step || typeof step !== "object" || Array.isArray(step)) {
          errors.push(`${sPrefix} must be an object`);
          continue;
        }

        if (!isNonEmptyString(step.mark_id)) {
          errors.push(`${sPrefix}.mark_id must be a non-empty string`);
        } else if (rubricMarkIds.has(step.mark_id)) {
          errors.push(`${sPrefix}: duplicate mark_id "${step.mark_id}" in ${rubric.question_id}`);
        } else {
          rubricMarkIds.add(step.mark_id);
          methodStepIds.add(step.mark_id);
        }

        if (!isNonEmptyString(step.criterion)) {
          errors.push(`${sPrefix}.criterion must be a non-empty string`);
        }
        if (!VALID_MARK_TYPES.has(step.mark_type)) {
          errors.push(
            `${sPrefix}.mark_type "${step.mark_type}" is invalid (expected M, A, or CA)`
          );
        }
        if (!isPositiveInt(step.mark_value)) {
          errors.push(`${sPrefix}.mark_value must be a positive integer`);
        } else {
          methodTotal += step.mark_value;
        }

        if (!Array.isArray(step.depends_on)) {
          errors.push(`${sPrefix}.depends_on must be an array`);
        } else {
          for (const dep of step.depends_on) {
            if (!isNonEmptyString(dep)) {
              errors.push(`${sPrefix}.depends_on contains an empty or non-string id`);
            }
          }
        }

        if (
          !Array.isArray(step.acceptable_forms) ||
          step.acceptable_forms.length === 0 ||
          !step.acceptable_forms.every(isNonEmptyString)
        ) {
          errors.push(`${sPrefix}.acceptable_forms must be a non-empty string array`);
        }

        if (typeof step.follow_through_allowed !== "boolean") {
          errors.push(`${sPrefix}.follow_through_allowed must be a boolean`);
        }
        if (typeof step.fatal_conceptual_error !== "boolean") {
          errors.push(`${sPrefix}.fatal_conceptual_error must be a boolean`);
        }

        if (!Array.isArray(step.misconception_tags)) {
          errors.push(`${sPrefix}.misconception_tags must be an array`);
        } else {
          for (const tag of step.misconception_tags) {
            if (!isNonEmptyString(tag)) {
              errors.push(`${sPrefix}.misconception_tags contains an empty or non-string id`);
            } else if (!taxonomySet.has(tag)) {
              errors.push(
                `${sPrefix}.misconception_tags contains invalid taxonomy id "${tag}"`
              );
            }
          }
        }

        if (!isNonEmptyString(step.explanation)) {
          errors.push(`${sPrefix}.explanation must be a non-empty string`);
        }
      }

      if (isPositiveInt(rubric.total_marks) && methodTotal !== rubric.total_marks) {
        errors.push(
          `${mPrefix} total-mark mismatch for ${rubric.question_id} (${method.method_id}): sum=${methodTotal}, expected=${rubric.total_marks}`
        );
      }

      for (let s = 0; s < method.steps.length; s++) {
        const step = method.steps[s];
        const sPrefix = `${mPrefix}.steps[${s}]`;
        if (!step || !Array.isArray(step.depends_on)) continue;

        for (const dep of step.depends_on) {
          if (!isNonEmptyString(dep)) continue;
          if (dep === step.mark_id) {
            errors.push(`${sPrefix}.depends_on cannot reference itself ("${dep}")`);
          } else if (!methodStepIds.has(dep)) {
            errors.push(
              `${sPrefix}.depends_on references unknown mark_id "${dep}" in method "${method.method_id}"`
            );
          }
        }
      }

      const cycles = detectDependencyCycles(method.steps);
      for (const cycle of cycles) {
        errors.push(
          `${mPrefix} contains cyclic depends_on chain in ${rubric.question_id} (${method.method_id}): ${cycle}`
        );
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function normalizeObservedSteps(observedSteps) {
  const map = new Map();
  if (!observedSteps) return map;

  if (Array.isArray(observedSteps)) {
    for (const entry of observedSteps) {
      if (!entry || !isNonEmptyString(entry.mark_id)) continue;
      map.set(entry.mark_id, entry);
    }
    return map;
  }

  if (typeof observedSteps === "object") {
    for (const [markId, value] of Object.entries(observedSteps)) {
      if (typeof value === "boolean") {
        map.set(markId, { mark_id: markId, correct: value });
      } else if (value && typeof value === "object") {
        map.set(markId, { mark_id: markId, ...value });
      }
    }
  }

  return map;
}

function topologicalSortSteps(steps) {
  const byId = new Map();
  const orderIndex = new Map();
  steps.forEach((step, idx) => {
    byId.set(step.mark_id, step);
    orderIndex.set(step.mark_id, idx);
  });

  const visited = new Set();
  const result = [];

  function visit(step) {
    if (!step || visited.has(step.mark_id)) return;
    visited.add(step.mark_id);
    const deps = Array.isArray(step.depends_on) ? step.depends_on : [];
    for (const depId of deps) {
      if (byId.has(depId)) visit(byId.get(depId));
    }
    result.push(step);
  }

  for (const step of steps) {
    visit(step);
  }

  return result;
}

function isPositiveStatus(status) {
  return (
    status === "correct" ||
    status === "met" ||
    status === "passed" ||
    status === "awarded" ||
    status === "valid"
  );
}

function isConsistentStatus(status) {
  return status === "consistent" || status === "ca" || status === "follow_through";
}

function evaluateSingleMethod(method, observedMap, options = {}) {
  const allowPartialCredit = options.allowPartialCredit !== false;
  const orderedSteps = topologicalSortSteps(method.steps || []);
  const resolved = new Map();
  const eventsById = new Map();
  const fatalMarkIds = [];
  let earnedMarks = 0;

  for (const step of orderedSteps) {
    const obs = observedMap.get(step.mark_id) || null;
    const deps = Array.isArray(step.depends_on) ? step.depends_on : [];
    const upstreamResults = deps.map((d) => resolved.get(d)).filter(Boolean);

    const fatalUpstream = upstreamResults.filter((r) => r.fatalFailed || r.blockedByFatal);
    const failedUpstream = upstreamResults.filter((r) => r.awardedMarks < r.maxMarks);
    const caUpstream = upstreamResults.filter((r) => r.status === "awarded_ca");

    let awardedMarks = 0;
    let status = "missing";
    let reason = "No learner evidence observed for this marking step.";
    let fatalFailed = false;
    let blockedByFatal = false;

    const obsStatus = obs && typeof obs.status === "string" ? obs.status.trim().toLowerCase() : "";
    const isCorrect = Boolean(
      obs && (obs.correct === true || isPositiveStatus(obsStatus))
    );
    const isConsistent = Boolean(
      obs &&
        (obs.consistent_with_prior === true ||
          obs.consistent === true ||
          isConsistentStatus(obsStatus))
    );
    const isPartial = Boolean(obs && obsStatus === "partial");

    if (fatalUpstream.length > 0) {
      blockedByFatal = true;
      status = "denied_fatal_error";
      const blockers = fatalUpstream.map((u) => u.mark_id).join(", ");
      reason = `Downstream mark denied after fatal conceptual error in prerequisite step(s): ${blockers}.`;
    } else if (!obs) {
      status = "missing";
      reason = "No learner evidence observed for this marking step.";
    } else if (failedUpstream.length > 0 || (caUpstream.length > 0 && isConsistent)) {
      if (step.follow_through_allowed && (isConsistent || isCorrect)) {
        awardedMarks = step.mark_value;
        status = "awarded_ca";
        reason =
          obs.note ||
          "Consistent-accuracy follow-through mark awarded from carried upstream error.";
      } else if (!step.follow_through_allowed) {
        status = "denied_no_follow_through";
        const blockers = failedUpstream.length > 0 ? failedUpstream : caUpstream;
        const blockerIds = blockers.map((u) => u.mark_id).join(", ");
        reason = `Follow-through is not allowed for ${step.mark_id}; prerequisite step(s) incomplete or incorrect: ${blockerIds}.`;
      } else {
        status = "failed";
        reason =
          obs.note ||
          "Step is neither exact nor consistently followed through from the prior result.";
      }
    } else if (isCorrect) {
      awardedMarks = step.mark_value;
      status = "awarded";
      reason = obs.note || "Marking criterion satisfied.";
    } else if (isPartial && allowPartialCredit && step.mark_value > 1) {
      if (
        Number.isInteger(obs.awarded_marks) &&
        obs.awarded_marks > 0 &&
        obs.awarded_marks < step.mark_value
      ) {
        awardedMarks = obs.awarded_marks;
      } else {
        awardedMarks = Math.floor(step.mark_value / 2) || 1;
      }
      status = "partial";
      reason = obs.note || "Partial credit awarded for partially satisfied criterion.";
    } else {
      status = "failed";
      reason = obs.note || "Marking criterion not satisfied.";
      if (step.fatal_conceptual_error) {
        fatalFailed = true;
        fatalMarkIds.push(step.mark_id);
        reason =
          obs.note ||
          "Fatal conceptual error triggered; dependent downstream marks will be denied.";
      }
    }

    earnedMarks += awardedMarks;
    resolved.set(step.mark_id, {
      mark_id: step.mark_id,
      awardedMarks,
      maxMarks: step.mark_value,
      status,
      fatalFailed,
      blockedByFatal,
    });

    eventsById.set(step.mark_id, {
      mark_id: step.mark_id,
      mark_type: step.mark_type,
      max_marks: step.mark_value,
      awarded_marks: awardedMarks,
      status,
      reason,
      misconception_tags:
        awardedMarks < step.mark_value ? [...(step.misconception_tags || [])] : [],
      depends_on: [...deps],
    });
  }

  // Emit mark_events in canonical rubric step order for stable output.
  const markEvents = (method.steps || []).map((s) => eventsById.get(s.mark_id));

  return {
    method,
    earned_marks: earnedMarks,
    fatal_error_triggered: fatalMarkIds.length > 0,
    fatal_mark_ids: fatalMarkIds,
    mark_events: markEvents,
  };
}

function evaluateMarkEvents(rubric, observedSteps, options = {}) {
  if (!rubric || !Array.isArray(rubric.methods) || rubric.methods.length === 0) {
    throw new Error("evaluateMarkEvents requires a rubric with at least one method");
  }

  const observedMap = normalizeObservedSteps(observedSteps);
  const results = rubric.methods.map((method) =>
    evaluateSingleMethod(method, observedMap, options)
  );

  // Select the highest-scoring valid method.
  // Tie-break: prefer primary method, then fewer fatal errors, then declaration order.
  let best = results[0];
  let bestIdx = 0;

  for (let i = 1; i < results.length; i++) {
    const candidate = results[i];
    const isBetterScore = candidate.earned_marks > best.earned_marks;
    const isSameScore = candidate.earned_marks === best.earned_marks;
    const preferCandidatePrimary =
      isSameScore &&
      Boolean(candidate.method.is_primary) &&
      !Boolean(best.method.is_primary);
    const preferCandidateNonFatal =
      isSameScore &&
      Boolean(candidate.method.is_primary) === Boolean(best.method.is_primary) &&
      !candidate.fatal_error_triggered &&
      best.fatal_error_triggered;

    if (isBetterScore || preferCandidatePrimary || preferCandidateNonFatal) {
      best = candidate;
      bestIdx = i;
    }
  }

  return {
    question_id: rubric.question_id,
    paper_id: rubric.paper_id,
    topic_id: rubric.topic_id,
    method_used: best.method.method_id,
    method_label: best.method.label,
    is_alternate_method: best.method.is_primary === false,
    earned_marks: best.earned_marks,
    total_marks: rubric.total_marks,
    fatal_error_triggered: best.fatal_error_triggered,
    fatal_mark_ids: best.fatal_mark_ids,
    mark_events: best.mark_events,
    method_scores: results.map((r) => ({
      method_id: r.method.method_id,
      label: r.method.label,
      is_primary: Boolean(r.method.is_primary),
      earned_marks: r.earned_marks,
      fatal_error_triggered: r.fatal_error_triggered,
    })),
  };
}

module.exports = {
  DEFAULT_RUBRICS_PATH,
  VALID_MARK_TYPES,
  loadRubrics,
  getRubricForQuestion,
  validateRubrics,
  evaluateSingleMethod,
  evaluateMarkEvents,
};
