const { loadTaxonomy } = require("./cognitive-error-taxonomy");

const SCHEMA_VERSION = "nsc-diagnostic-inference/v1";

const NON_CORRECT_EVENT_STATES = new Set(["incorrect", "partial", "unknown"]);
const NON_AWARDED_MARK_STATUSES = new Set([
  "failed",
  "partial",
  "missing",
  "denied_no_follow_through",
  "denied_fatal_error",
]);

function normalizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function roundConfidence(value) {
  const clamped = Math.max(0, Math.min(1, Number(value) || 0));
  return Math.round(clamped * 100) / 100;
}

function confidenceBandFor(score, taxonomy) {
  const bands = (taxonomy && taxonomy.confidence_bands) || {
    low: { min: 0, max: 0.49 },
    medium: { min: 0.5, max: 0.79 },
    high: { min: 0.8, max: 1 },
  };
  if (score >= (bands.high ? bands.high.min : 0.8)) return "high";
  if (score >= (bands.medium ? bands.medium.min : 0.5)) return "medium";
  return "low";
}

function coalesce(obj, keys) {
  if (!obj || typeof obj !== "object") return undefined;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  }
  return undefined;
}

function extractEventTags(event) {
  const out = new Set();
  const sources = [
    event && event.tags,
    event && event.error_tags,
    event && event.raw_evidence && event.raw_evidence.tags,
    event && event.raw_evidence && event.raw_evidence.error_tags,
  ];
  for (const src of sources) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      const trimmed = String(item || "").trim();
      if (trimmed) out.add(trimmed);
    }
  }
  return Array.from(out);
}

function extractEventSignals(event) {
  const out = new Set();
  const sources = [
    event && event.signals,
    event && event.raw_evidence && event.raw_evidence.signals,
  ];
  for (const src of sources) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      const key = normalizeKey(item);
      if (key) out.add(key);
    }
  }
  return out;
}

function extractEventText(event) {
  const parts = [
    event && event.observed_action,
    event && event.normalized_action,
    event && event.raw_evidence && event.raw_evidence.observed_action,
    event && event.raw_evidence && event.raw_evidence.expression,
    event && event.raw_evidence && event.raw_evidence.note,
    event && event.raw_evidence && event.raw_evidence.analysis,
  ];
  return parts
    .filter((v) => typeof v === "string" && v.trim().length > 0)
    .join(" ")
    .toLowerCase();
}

function extractObservedAction(event, fallback = "") {
  const val = coalesce(event, ["observed_action", "observedAction"]);
  if (typeof val === "string" && val.trim().length > 0) return val.trim();
  const rawVal = event && event.raw_evidence && event.raw_evidence.observed_action;
  if (typeof rawVal === "string" && rawVal.trim().length > 0) return rawVal.trim();
  const normVal = coalesce(event, ["normalized_action", "normalizedAction"]);
  if (typeof normVal === "string" && normVal.trim().length > 0) return normVal.trim();
  return fallback;
}

function extractEventId(event, idx) {
  const id = coalesce(event, ["event_id", "eventId", "id"]);
  if (id !== undefined && String(id).trim().length > 0) return String(id).trim();
  return `event-${idx}`;
}

function extractStepIndex(event) {
  const step = coalesce(event, ["step_index", "stepIndex"]);
  if (Number.isInteger(step) && step >= 0) return step;
  return null;
}

function buildRuleRegistry(taxonomy) {
  const categories = (taxonomy && taxonomy.categories) || [];
  const metaById = new Map(categories.map((c) => [c.id, c]));

  const specs = {
    "ERR-XT-OPERATOR-NEGLECT": {
      exact_patterns: [
        /\b(dropped|omitted|ignored)\s+(the\s+)?(operator|minus|negative|square\s*root|sqrt|radical|log|bracket|power|exponent|d\/dx)\b/i,
        /\bmissing\s+operator\b/i,
      ],
      heuristic_keywords: ["dropped operator", "ignored minus", "missing operator", "dropped square root", "omitted operator", "dropped sign before"],
      competing_with: ["ERR-XT-SIGN-PROPAGATION", "ERR-XT-PARTIAL-DISTRIBUTION"],
      explanation: {
        inference: "A required mathematical operator was dropped, ignored, or silently changed between solution lines.",
        why: "Structural operator parsing broke down during symbolic manipulation, producing a non-equivalent transformation.",
        falsification: "Check whether the operator was retained and only a leading sign flipped (reclassify to ERR-XT-SIGN-PROPAGATION) or only inner bracket terms were skipped (ERR-XT-PARTIAL-DISTRIBUTION).",
      },
    },
    "ERR-XT-SIGN-PROPAGATION": {
      exact_patterns: [
        /\b(lost|dropped|forgot|missed)\s+(the\s+)?(negative|minus)\s+sign\b/i,
        /\bsign\s+(flip|propagation|error|slip)\b/i,
      ],
      heuristic_keywords: ["sign flip", "lost negative", "minus sign error", "sign propagation", "forgot negative", "wrong sign", "dropped minus", "did not change sign"],
      competing_with: ["ERR-XT-OPERATOR-NEGLECT", "ERR-P2-TRIG-QUADRANT-SIGN", "ERR-XT-PARTIAL-DISTRIBUTION"],
      explanation: {
        inference: "A negative sign was lost, double-applied, or inconsistently inverted across consecutive solution steps.",
        why: "Working-memory tracking slipped while carrying a negative coefficient or transposing across the equals sign.",
        falsification: "Rule out if the sign error arose from trig CAST/quadrant reduction (ERR-P2-TRIG-QUADRANT-SIGN) or bracket non-distribution (ERR-XT-PARTIAL-DISTRIBUTION).",
      },
    },
    "ERR-XT-PREMATURE-CLOSURE": {
      exact_patterns: [
        /\bstopped\s+(at|after)\s+[a-z]\s*=/i,
        /\bforgot\s+to\s+substitute\s+back\b/i,
        /\bdid\s+not\s+(finish|complete|answer\s+the\s+question|solve\s+for\s+x)\b/i,
      ],
      heuristic_keywords: ["stopped at k", "forgot to substitute back", "did not answer question", "premature closure", "incomplete final step", "stopped early", "only gave x", "missing y-coordinate", "missing second root"],
      competing_with: ["ERR-XT-DOMAIN-RESTRICTION-OMISSION", "ERR-P1-ALG-KMETHOD-SPLIT"],
      explanation: {
        inference: "The solution halted at an intermediate value without completing the requested final target or second required output.",
        why: "Goal-state monitoring terminated once a tidy intermediate numeric result appeared.",
        falsification: "Check whether the prompt was fully answered and only a domain restriction or extraneous-root rejection was omitted (ERR-XT-DOMAIN-RESTRICTION-OMISSION).",
      },
    },
    "ERR-XT-PARTIAL-DISTRIBUTION": {
      exact_patterns: [
        /\bonly\s+(distributed|multiplied)\s+(to|into)\s+(the\s+)?first\s+term\b/i,
        /\bbracket\s+expansion\s+missed\s+(a\s+)?term\b/i,
      ],
      heuristic_keywords: ["partial distribution", "only distributed to first term", "only multiplied first term", "bracket expansion missed term", "incomplete expansion", "forgot to multiply second term"],
      competing_with: ["ERR-XT-SIGN-PROPAGATION", "ERR-P1-ALG-FRACTION-LCM"],
      explanation: {
        inference: "An outside multiplier or negative sign was distributed to only part of a bracketed sum or equation.",
        why: "Left-to-right anchoring halted distribution after modifying the leading term.",
        falsification: "Check whether the omitted scaling happened while clearing algebraic denominators by an LCM (ERR-P1-ALG-FRACTION-LCM).",
      },
    },
    "ERR-XT-THEOREM-CONDITION-NEGLECT": {
      exact_patterns: [
        /\bdid\s+not\s+check\s+\|r\|\s*<\s*1\b/i,
        /\b(precondition|theorem\s+condition|convergence\s+condition)\s+(not\s+(met|checked|verified)|ignored|omitted)\b/i,
        /\bapplied\s+sum\s+to\s+infinity\b.*\b(\|r\|\s*(>=|>|not)|divergent|without\s+checking)\b/i,
      ],
      heuristic_keywords: ["theorem condition", "did not check |r|<1", "condition not met", "unverified precondition", "invalid theorem assumption", "sum to infinity", "divergent series", "lines not proven parallel"],
      competing_with: ["ERR-P1-SEQ-FORMULA-CONFUSION", "ERR-P1-LOG-DOMAIN-INVALID", "ERR-P2-GEO-REASON-MISSING"],
      explanation: {
        inference: "A theorem, formula, or convergence rule was applied without verifying its required preconditions.",
        why: "Surface cue matching retrieved the formula before checking whether the problem satisfies its domain of validity.",
        falsification: "If the defect is specifically accepting a non-positive logarithm argument, reclassify to ERR-P1-LOG-DOMAIN-INVALID; if the wrong formula family was picked entirely, consider ERR-P1-SEQ-FORMULA-CONFUSION.",
      },
    },
    "ERR-XT-CALCULATOR-DEPENDENCE": {
      exact_patterns: [
        /\bpremature(ly)?\s+round(ed|ing)\b/i,
        /\b(degree|radian)\s+(mode|setting)\b/i,
        /\bblind\s+decimal\b/i,
      ],
      heuristic_keywords: ["premature rounding", "calculator error", "degree radian mode", "blind decimal", "calculator dependence", "unrounded exact form", "rounded too early", "rounding error", "decimal approximation"],
      competing_with: ["ERR-XT-TIME-PRESSURE-SLIP"],
      explanation: {
        inference: "Intermediate rounding, unverified calculator mode, or blind decimal reliance compromised accuracy or exact form.",
        why: "Magnitude and reasonableness verification was offloaded to the calculator instead of preserving exact symbolic form.",
        falsification: "Confirm whether exact symbolic manipulation was complete and only a rushed copying slip occurred on the final line (ERR-XT-TIME-PRESSURE-SLIP).",
      },
    },
    "ERR-XT-CONFIDENCE-MISMATCH": {
      allow_on_correct_event: true,
      exact_patterns: [
        /\bhigh\s+confidence\s+wrong\b/i,
        /\blow\s+confidence\s+correct\b/i,
        /\billusion\s+of\s+competence\b/i,
      ],
      heuristic_keywords: ["confidence mismatch", "overconfident", "underconfident", "rated 5/5 confidence", "rated 1/5 confidence"],
      derived_signal_check(event) {
        const conf = Number(event && event.confidence);
        if (!Number.isFinite(conf)) return null;
        const correctness = String((event && event.correctness) || "").toLowerCase();
        if (correctness === "incorrect" && conf >= 75) {
          return {
            rule: "derived_confidence_gap_overconfident",
            detail: `confidence=${conf} on incorrect step`,
          };
        }
        if (correctness === "correct" && conf <= 25) {
          return {
            rule: "derived_confidence_gap_underconfident",
            detail: `confidence=${conf} on correct step`,
          };
        }
        return null;
      },
      competing_with: [],
      explanation: {
        inference: "Self-reported confidence diverges sharply from the rubric-verified correctness of the step.",
        why: "Calibration relied on familiarity or fluency rather than independent checking of mathematical validity.",
        falsification: "Verify whether the confidence rating was mis-entered or whether a valid mathematical diagnosis also explains the underlying error (keep both alongside each other).",
      },
    },
    "ERR-XT-TIME-PRESSURE-SLIP": {
      exact_patterns: [
        /\bcopied\s+wrong\s+(number|value|digit)\b/i,
        /\btranscription\s+(slip|error)\b/i,
      ],
      heuristic_keywords: ["time pressure", "transcription slip", "copied wrong number", "rushed arithmetic", "careless slip", "last line slip", "arithmetic slip"],
      derived_signal_check(event, context) {
        const correctness = String((event && event.correctness) || "").toLowerCase();
        if (correctness === "correct") return null;
        const raw = (event && event.raw_evidence) || {};
        const remaining = Number(coalesce(raw, ["remaining_seconds", "remainingSeconds"]));
        const flagged = raw.time_pressure === true || (Number.isFinite(remaining) && remaining >= 0 && remaining <= 120);
        if (flagged && context && context.hasPriorCorrectStep) {
          return {
            rule: "derived_time_pressure_low_time",
            detail: Number.isFinite(remaining) ? `remaining_seconds=${remaining}` : "time_pressure=true",
          };
        }
        return null;
      },
      competing_with: ["ERR-XT-SIGN-PROPAGATION", "ERR-XT-CALCULATOR-DEPENDENCE"],
      explanation: {
        inference: "An isolated arithmetic or transcription slip occurred despite a valid underlying method under time stress.",
        why: "Attentional narrowing during low remaining time prioritized speed of writing over line-to-line verification.",
        falsification: "If the same error repeats across multiple untimed attempts or questions, reject time-pressure slip and treat as a systematic misconception.",
      },
    },
    "ERR-XT-DOMAIN-RESTRICTION-OMISSION": {
      exact_patterns: [
        /\bdivision\s+by\s+zero\b/i,
        /\bdid\s+not\s+reject\s+extraneous\b/i,
        /\bmissing\s+domain\s+restriction\b/i,
      ],
      heuristic_keywords: ["missing domain", "division by zero", "did not reject extraneous", "forgot restriction", "extraneous root", "denominator cannot be zero", "omitted restriction"],
      competing_with: ["ERR-P1-LOG-DOMAIN-INVALID", "ERR-XT-PREMATURE-CLOSURE"],
      explanation: {
        inference: "Required domain validity restrictions or extraneous-root rejections were omitted from the solution.",
        why: "Algebraic transformations were treated as universally valid without re-checking original equation constraints.",
        falsification: "If the omitted restriction specifically concerns a logarithm argument (<= 0) or invalid log base, reclassify to ERR-P1-LOG-DOMAIN-INVALID.",
      },
    },
    "ERR-XT-NOTATION-MISMATCH": {
      exact_patterns: [
        /\bmissing\s+derivative\s+prime\b/i,
        /\bfalse\s+equality\s+chain\b/i,
        /\bambiguous\s+brackets\b/i,
      ],
      heuristic_keywords: ["notation error", "wrong notation", "ambiguous brackets", "false equality chain", "missing derivative prime", "wrote f(x) instead of f'(x)", "missing units"],
      competing_with: ["ERR-P1-CALC-RULE-OMISSION"],
      explanation: {
        inference: "Mathematical notation was ambiguous or invalid, misrepresenting the intended expression or object.",
        why: "Informal shorthand blurred the formal grammar separating related objects such as f(x) and f'(x).",
        falsification: "Confirm whether the mathematical rule itself was executed incorrectly (use the rule-specific error category instead of notation mismatch).",
      },
    },
    "ERR-P1-ALG-CANCEL-TERMS": {
      exact_patterns: [
        /\bcancell?ed\s+(additive\s+)?terms\b/i,
        /\bcrossed\s+out\s+[a-z0-9]+\s+in\s+(a\s+)?sum\b/i,
        /\bdid\s+not\s+factor\s+before\s+cancell?ing\b/i,
      ],
      heuristic_keywords: ["cancelled terms", "cancel terms", "canceled terms", "did not factor before cancelling", "crossed out x in sum", "cancelled across plus"],
      competing_with: ["ERR-XT-DOMAIN-RESTRICTION-OMISSION", "ERR-P1-ALG-FRACTION-LCM"],
      explanation: {
        inference: "Matching additive terms were cancelled across a fraction bar without factorising into multiplicative factors first.",
        why: "Visual symmetry between numerator and denominator symbols overrode multiplicative fraction structure.",
        falsification: "If the numerator and denominator were properly factorised and cancelled and only x != a was omitted, reclassify to ERR-XT-DOMAIN-RESTRICTION-OMISSION.",
      },
    },
    "ERR-P1-ALG-FRACTION-LCM": {
      exact_patterns: [
        /\bdropped\s+denominator\b.*\bwithout\s+(multiplying|scaling)\b/i,
        /\b(wrong|incomplete)\s+lcm\b/i,
        /\bclearing\s+fractions?\s+error\b/i,
      ],
      heuristic_keywords: ["wrong lcm", "dropped denominator", "did not multiply by lcm", "clearing fractions error", "incomplete lcm", "lcd error"],
      competing_with: ["ERR-XT-PARTIAL-DISTRIBUTION", "ERR-P1-ALG-CANCEL-TERMS"],
      explanation: {
        inference: "Denominators were cleared using an incomplete LCM or without multiplying every term on both sides.",
        why: "Attention focused on removing visible denominators rather than scaling the entire equation equivalently.",
        falsification: "Rule out if no algebraic fractions were involved and the miss occurred inside plain bracket expansion (ERR-XT-PARTIAL-DISTRIBUTION).",
      },
    },
    "ERR-P1-ALG-KMETHOD-SPLIT": {
      exact_patterns: [
        /\bwrong\s+ac\s+pair\b/i,
        /\b(invalid|wrong)\s+factor\s+pair\b/i,
        /\bk[-\s]?method\b.*\b(error|wrong|failed|invalid|mis)\b/i,
      ],
      heuristic_keywords: ["k-method", "middle term split", "wrong ac pair", "factoring quadratic error", "factorisation error", "factorization error", "bad factor pair", "quadratic factor"],
      competing_with: ["ERR-XT-PREMATURE-CLOSURE", "ERR-XT-SIGN-PROPAGATION"],
      explanation: {
        inference: "The quadratic factorisation, middle-term split pair, or k-method substitution was structurally incorrect.",
        why: "Factor-pair selection or disguised-quadratic substitution did not satisfy both product and sum constraints.",
        falsification: "If k was solved accurately and the learner merely stopped before back-substituting for x, reclassify to ERR-XT-PREMATURE-CLOSURE.",
      },
    },
    "ERR-P1-EXP-BASE-MISMATCH": {
      exact_patterns: [
        /\bequated\s+exponents\b.*\bdifferent\s+bases\b/i,
        /\bsame[-\s]?base\s+error\b/i,
        /\b[0-9]+\^[^\s=]+\s*=\s*[0-9]+\^[^\s=]+.*\bequated\s+exponents\b/i,
      ],
      heuristic_keywords: ["different bases", "equated exponents", "same base error", "take log both sides", "base mismatch", "exponent base", "unmatched base"],
      competing_with: ["ERR-XT-SIGN-PROPAGATION", "ERR-P1-LOG-LAW-MISAPPLIED"],
      explanation: {
        inference: "Exponents were equated before rewriting terms to a common base, or logs were taken without isolating the exponential term.",
        why: "Surface visual similarity triggered the equate-exponents shortcut without verifying base equivalence.",
        falsification: "If bases were accurately matched and the mistake happened only when flipping a sign solving the linear exponent equation, reclassify to ERR-XT-SIGN-PROPAGATION.",
      },
    },
    "ERR-P1-LOG-DOMAIN-INVALID": {
      exact_patterns: [
        /\b(negative|zero|non-positive)\s+log(arithm)?\s+argument\b/i,
        /\blog\s+of\s+(zero|negative)\b/i,
        /\binvalid\s+log\s+base\b/i,
      ],
      heuristic_keywords: ["negative log argument", "log of zero", "log domain", "invalid log base", "argument <= 0", "kept negative root in log", "did not reject log"],
      competing_with: ["ERR-P1-LOG-LAW-MISAPPLIED", "ERR-XT-DOMAIN-RESTRICTION-OMISSION"],
      explanation: {
        inference: "A solution producing a non-positive logarithm argument or invalid base was accepted without rejection.",
        why: "Initial domain framing (argument > 0, base > 0, base != 1) was skipped before accepting algebraic roots.",
        falsification: "If the restriction missed was for a rational denominator or square root rather than a logarithm, reclassify to ERR-XT-DOMAIN-RESTRICTION-OMISSION.",
      },
    },
    "ERR-P1-LOG-LAW-MISAPPLIED": {
      exact_patterns: [
        /log\s*\(\s*[a-z0-9]+\s*\+\s*[a-z0-9]+\s*\).*(log\s*\([a-z0-9]+\)\s*\+\s*log\s*\([a-z0-9]+\))/i,
        /\b(different|mismatched)\s+log\s+bases\b/i,
        /\bwrong\s+exponential\s+swap\b/i,
      ],
      heuristic_keywords: ["log(a+b)", "log law error", "different log bases", "wrong exponential swap", "log quotient error", "log product error", "combined log terms", "log(x+1+x-2)", "added inside log"],
      competing_with: ["ERR-P1-LOG-DOMAIN-INVALID", "ERR-P1-EXP-BASE-MISMATCH"],
      explanation: {
        inference: "An invalid logarithmic law, mismatched-base combination, or incorrect log-to-exponential conversion was applied.",
        why: "Linear distributive intuition was over-generalized onto logarithmic operations instead of using inverse exponential rules.",
        falsification: "If all log laws were applied correctly and only positivity checking failed at the end, reclassify to ERR-P1-LOG-DOMAIN-INVALID.",
      },
    },
    "ERR-P1-FUNC-COMPOSITION-ORDER": {
      exact_patterns: [
        /\breversed\s+composition(\s+order)?\b/i,
        /\bevaluated\s+g\(f\([^)]+\)\)\s+instead\s+of\s+f\(g\([^)]+\)\)/i,
        /\bmultiplied\s+functions\s+instead\s+of\s+composing\b/i,
      ],
      heuristic_keywords: ["reversed composition", "f(g(x)) order", "outside first", "multiplied functions instead of composing", "g(f(x)) instead of f(g(x))", "wrong composition order", "inner outer swap"],
      competing_with: ["ERR-XT-OPERATOR-NEGLECT"],
      explanation: {
        inference: "Composite function evaluation applied the outer function before the inner function or multiplied instead of substituting.",
        why: "Left-to-right reading order overrode nested inside-first function semantics.",
        falsification: "Check whether the question involved inverse reflection/domain swapping rather than composite substitution order.",
      },
    },
    "ERR-P1-SEQ-FORMULA-CONFUSION": {
      exact_patterns: [
        /\bused\s+t_?n\s+instead\s+of\s+s_?n\b/i,
        /\bwrong\s+sequence\s+formula\b/i,
        /\bconfused\s+d\s+and\s+r\b/i,
      ],
      heuristic_keywords: ["used tn instead of sn", "arithmetic vs geometric", "wrong sequence formula", "confused d and r", "geometric formula on arithmetic", "arithmetic formula on geometric", "wrong series formula", "common difference vs ratio"],
      competing_with: ["ERR-XT-THEOREM-CONDITION-NEGLECT", "ERR-XT-PREMATURE-CLOSURE"],
      explanation: {
        inference: "The chosen sequence or series formula did not match the pattern type (arithmetic/geometric) or requested quantity (T_n vs S_n).",
        why: "Formula selection bypassed explicit constant-difference versus constant-ratio classification.",
        falsification: "If the geometric sum-to-infinity formula was correctly chosen and only |r| < 1 was left unchecked, reclassify to ERR-XT-THEOREM-CONDITION-NEGLECT.",
      },
    },
    "ERR-P1-CALC-RULE-OMISSION": {
      exact_patterns: [
        /\bpower\s+rule\s+error\b/i,
        /\bdid\s+not\s+rewrite\s+(in\s+)?index\s+form\b/i,
        /\bforgot\s+constant\s+derivative\s+zero\b/i,
      ],
      heuristic_keywords: ["power rule error", "derivative error", "did not rewrite index form", "forgot constant derivative zero", "differentiation error", "stationary point error", "turning point derivative"],
      competing_with: ["ERR-XT-PREMATURE-CLOSURE", "ERR-XT-NOTATION-MISMATCH"],
      explanation: {
        inference: "Differentiation applied an incorrect power/constant rule or failed to convert surds/fractions to ax^n form first.",
        why: "Differentiation was attempted before completing index-form preparation.",
        falsification: "If the derivative itself is mathematically correct and only f'(x) notation or the y-coordinate substitution is missing, reclassify to ERR-XT-NOTATION-MISMATCH or ERR-XT-PREMATURE-CLOSURE.",
      },
    },
    "ERR-P2-TRIG-QUADRANT-SIGN": {
      exact_patterns: [
        /\bwrong\s+quadrant\s+sign\b/i,
        /\breduction\s+formula\s+sign\b/i,
        /\bmissing\s+second\s+quadrant\b/i,
      ],
      heuristic_keywords: ["cast diagram", "wrong quadrant sign", "reduction formula sign", "missing second quadrant", "quadrant error", "astc sign"],
      competing_with: ["ERR-XT-SIGN-PROPAGATION", "ERR-P2-TRIG-IDENTITY-MISUSE"],
      explanation: {
        inference: "A trigonometric reduction or general solution assigned the wrong quadrant sign or dropped a valid quadrant family.",
        why: "Reduction rules were recalled without anchoring the terminal angle on the CAST plane.",
        falsification: "Confirm whether the sign slip happened purely during algebraic rearrangement outside trigonometric reduction (ERR-XT-SIGN-PROPAGATION).",
      },
    },
    "ERR-P2-TRIG-IDENTITY-MISUSE": {
      exact_patterns: [
        /sin\s*\(\s*a\s*\+\s*b\s*\)\s*=\s*sin\s*a\s*\+\s*sin\s*b/i,
        /\bdivided\s+by\s+(sin|cos)\s*\(?x\)?\b/i,
        /\bproof\s+crossed\s+equals\b/i,
      ],
      heuristic_keywords: ["sin(a+b)=sina+sinb", "trig identity error", "divided by sinx", "divided by cosx", "proof crossed equals", "invalid trig identity"],
      competing_with: ["ERR-P2-TRIG-QUADRANT-SIGN", "ERR-XT-DOMAIN-RESTRICTION-OMISSION"],
      explanation: {
        inference: "An invalid trigonometric identity was applied, both sides of an identity proof were mixed, or dividing by sin/cos lost roots.",
        why: "Linear/algebraic cancellation intuition was over-applied to transcendental trigonometric functions.",
        falsification: "If the identity itself was valid and only the quadrant sign differed, reclassify to ERR-P2-TRIG-QUADRANT-SIGN.",
      },
    },
    "ERR-P2-GEO-REASON-MISSING": {
      exact_patterns: [
        /\bno\s+reason\s+given\b/i,
        /\bmissing\s+geometry\s+reason\b/i,
        /\bstatement\s+without\s+reason\b/i,
      ],
      heuristic_keywords: ["missing geometry reason", "no reason given", "wrong theorem reason", "statement without reason", "omitted theorem reason"],
      competing_with: ["ERR-XT-THEOREM-CONDITION-NEGLECT"],
      explanation: {
        inference: "A geometric equality or statement was written without a valid corresponding Euclidean theorem reason.",
        why: "Visual plausibility substituted for the formal deductive warrant required in statement-reason proofs.",
        falsification: "Check whether the theorem's own preconditions (such as parallel lines or cyclic vertices) were violated (ERR-XT-THEOREM-CONDITION-NEGLECT).",
      },
    },
    "ERR-P2-ANAL-GRADIENT-SWAP": {
      exact_patterns: [
        /\brun\s+over\s+rise\b/i,
        /\bswapped\s+gradient\b/i,
        /\bperpendicular\s+gradient\s+(sign|error)\b/i,
      ],
      heuristic_keywords: ["run over rise", "swapped gradient", "perpendicular gradient sign", "m1*m2", "delta x over delta y", "inverted slope"],
      competing_with: ["ERR-XT-SIGN-PROPAGATION"],
      explanation: {
        inference: "Coordinate differences were inverted (run/rise) or the perpendicular gradient condition m1*m2 = -1 was misapplied.",
        why: "Horizontal and vertical delta roles or negative-reciprocal rules were swapped during substitution.",
        falsification: "If the gradient itself was accurate and only rearranging y = mx + c flipped a sign, reclassify to ERR-XT-SIGN-PROPAGATION.",
      },
    },
    "ERR-P2-STAT-MEASURE-CONFUSION": {
      exact_patterns: [
        /\bconfused\s+mean\s+and\s+median\b/i,
        /\bstandard\s+deviation\s+vs\s+variance\b/i,
        /\bcorrelation\s+vs\s+causation\b/i,
      ],
      heuristic_keywords: ["confused mean and median", "standard deviation vs variance", "iqr vs range", "correlation vs causation", "extrapolation error", "wrong summary measure"],
      competing_with: ["ERR-XT-CALCULATOR-DEPENDENCE"],
      explanation: {
        inference: "Statistical summary measures or regression interpretations were confused or extrapolated beyond the data domain.",
        why: "Verbal similarity between statistical terms blurred their distinct formal definitions.",
        falsification: "If the correct measure was chosen and only a miskeyed calculator entry caused the error, reclassify to ERR-XT-CALCULATOR-DEPENDENCE.",
      },
    },
  };

  const registry = {};
  for (const cat of categories) {
    const spec = specs[cat.id];
    if (!spec) {
      throw new Error(`Missing diagnostic rule specification for taxonomy category ${cat.id}`);
    }
    const tagValues = new Set([normalizeKey(cat.id)]);
    const signalValues = new Set();
    const keywordValues = new Set(spec.heuristic_keywords || []);

    for (const rule of cat.evidence_rules || []) {
      if (rule.type === "tag_match") {
        for (const v of rule.values || []) tagValues.add(normalizeKey(v));
      } else if (rule.type === "signal") {
        for (const v of rule.values || []) signalValues.add(normalizeKey(v));
      } else if (rule.type === "keyword_any") {
        for (const v of rule.values || []) keywordValues.add(String(v).toLowerCase());
      }
    }

    registry[cat.id] = {
      category_id: cat.id,
      meta: cat,
      allow_on_correct_event: Boolean(spec.allow_on_correct_event),
      deterministic: {
        exact_category_id: cat.id,
        tag_keys: Array.from(tagValues),
        signal_keys: Array.from(signalValues),
        exact_patterns: spec.exact_patterns || [],
        derived_signal_check: spec.derived_signal_check || null,
      },
      heuristic: {
        keywords: Array.from(keywordValues),
      },
      competing_with: spec.competing_with || [],
      explanation: spec.explanation,
    };
  }

  // Verify exact 1:1 coverage with all taxonomy categories
  if (Object.keys(registry).length !== metaById.size) {
    throw new Error("Rule registry must cover every M2.1 taxonomy category exactly once");
  }

  return registry;
}

const DEFAULT_TAXONOMY = loadTaxonomy();
const RULE_REGISTRY = buildRuleRegistry(DEFAULT_TAXONOMY);

function isNonAwardedMark(mark) {
  if (!mark || typeof mark !== "object") return false;
  const status = String(mark.status || "").trim().toLowerCase();
  if (status === "awarded" || status === "awarded_ca") return false;
  if (NON_AWARDED_MARK_STATUSES.has(status)) return true;
  if (Number.isFinite(mark.awarded_marks) && Number.isFinite(mark.max_marks)) {
    return mark.awarded_marks < mark.max_marks;
  }
  return false;
}

function makeReasoningEvidence(event, idx, matchKind, signalType, matchedRule, detail) {
  const observedAction = extractObservedAction(event);
  if (!observedAction) return null;
  const ev = {
    source: "reasoning_event",
    event_id: extractEventId(event, idx),
    step_index: extractStepIndex(event),
    observed_action: observedAction,
    correctness: String((event && event.correctness) || "unknown").toLowerCase(),
    match_kind: matchKind,
    signal_type: signalType,
    matched_rule: matchedRule,
  };
  if (detail) ev.detail = detail;
  return ev;
}

function makeMarkEvidence(mark, idx, matchKind, signalType, matchedRule, detail) {
  const markId = String(coalesce(mark, ["mark_id", "markId"]) || `mark-${idx}`).trim();
  const observedAction = String(
    coalesce(mark, ["reason", "criterion", "note", "observed_action"]) ||
      `Mark ${markId} (${mark.status || "failed"})`
  ).trim();
  if (!markId || !observedAction) return null;
  const ev = {
    source: "mark_event",
    mark_id: markId,
    mark_type: mark.mark_type || null,
    status: String(mark.status || "").toLowerCase() || "failed",
    awarded_marks: Number.isFinite(mark.awarded_marks) ? mark.awarded_marks : null,
    max_marks: Number.isFinite(mark.max_marks) ? mark.max_marks : null,
    observed_action: observedAction,
    match_kind: matchKind,
    signal_type: signalType,
    matched_rule: matchedRule,
  };
  if (detail) ev.detail = detail;
  return ev;
}

function hasTraceableAnchor(ev) {
  if (!ev || typeof ev.observed_action !== "string" || !ev.observed_action.trim()) return false;
  return Boolean(ev.event_id || Number.isInteger(ev.step_index) || ev.mark_id);
}

function resolveAliases(rawTags, taxonomy) {
  const aliases = (taxonomy && taxonomy.legacy_tag_aliases) || {};
  const validIds = new Set(((taxonomy && taxonomy.categories) || []).map((c) => c.id));
  const resolved = new Set();
  for (const tag of rawTags) {
    if (validIds.has(tag)) {
      resolved.add(tag);
      continue;
    }
    const key = normalizeKey(tag);
    if (Object.prototype.hasOwnProperty.call(aliases, key)) {
      resolved.add(aliases[key]);
    }
  }
  return resolved;
}

function inferDiagnoses({
  reasoningEvents = [],
  markEvents = [],
  topicId = null,
  questionId = null,
  studentCode = null,
  taxonomy = DEFAULT_TAXONOMY,
  ruleRegistry = RULE_REGISTRY,
} = {}) {
  const safeReasoning = Array.isArray(reasoningEvents) ? reasoningEvents : [];
  const safeMarks = Array.isArray(markEvents) ? markEvents : [];

  const hasPriorCorrectStep = safeReasoning.some(
    (e) => String((e && e.correctness) || "").toLowerCase() === "correct"
  );
  const evalContext = { hasPriorCorrectStep, topicId, questionId, studentCode };

  // Accumulate candidate matches keyed by category_id.
  const candidates = new Map();
  function recordEvidence(categoryId, ev, weightInfo) {
    if (!hasTraceableAnchor(ev)) return;
    if (!candidates.has(categoryId)) {
      candidates.set(categoryId, {
        category_id: categoryId,
        evidence: [],
        deterministic_hits: 0,
        heuristic_hits: 0,
        corroborated_by_mark: false,
        corroborated_by_reasoning: false,
        has_root_failed_mark: false,
        mark_ambiguity_only: true,
        event_anchors: new Set(),
      });
    }
    const entry = candidates.get(categoryId);
    const dedupeKey = `${ev.source}|${ev.event_id || ""}|${ev.mark_id || ""}|${ev.signal_type}|${ev.matched_rule}`;
    if (!entry.evidence.some((x) => `${x.source}|${x.event_id || ""}|${x.mark_id || ""}|${x.signal_type}|${x.matched_rule}` === dedupeKey)) {
      entry.evidence.push(ev);
    }
    if (ev.match_kind === "deterministic") {
      entry.deterministic_hits += 1;
      if (ev.source === "reasoning_event" || !weightInfo?.isAmbiguousMark) {
        entry.mark_ambiguity_only = false;
      }
    } else {
      entry.heuristic_hits += 1;
    }
    if (ev.source === "reasoning_event") {
      entry.corroborated_by_reasoning = true;
      entry.event_anchors.add(ev.event_id || `step:${ev.step_index}`);
    }
    if (ev.source === "mark_event") {
      entry.corroborated_by_mark = true;
      if (ev.status === "failed" || ev.status === "partial") {
        entry.has_root_failed_mark = true;
      }
    }
  }

  let incorrectOrPartialEvents = 0;

  // 1) Evaluate M2.2 reasoning events (strictly read-only).
  for (let idx = 0; idx < safeReasoning.length; idx++) {
    const event = safeReasoning[idx];
    if (!event || typeof event !== "object") continue;

    const correctness = String(event.correctness || "unknown").toLowerCase();
    const isNonCorrect = NON_CORRECT_EVENT_STATES.has(correctness);
    if (correctness === "incorrect" || correctness === "partial") {
      incorrectOrPartialEvents += 1;
    }

    const rawTags = extractEventTags(event);
    const normalizedTagKeys = new Set(rawTags.map(normalizeKey).filter(Boolean));
    const aliasCategoryIds = resolveAliases(rawTags, taxonomy);
    const signals = extractEventSignals(event);
    const text = extractEventText(event);

    for (const ruleEntry of Object.values(ruleRegistry)) {
      const catId = ruleEntry.category_id;
      if (!isNonCorrect && !ruleEntry.allow_on_correct_event) continue;

      let matchedDet = false;

      // 1a) Explicit canonical ID or mapped legacy alias tag
      if (aliasCategoryIds.has(catId)) {
        // Only match explicit tag on correct event if it's confidence mismatch
        if (isNonCorrect || ruleEntry.allow_on_correct_event) {
          const ev = makeReasoningEvidence(
            event,
            idx,
            "deterministic",
            "explicit_tag",
            `tag:${catId}`,
            rawTags.join(", ")
          );
          recordEvidence(catId, ev);
          matchedDet = true;
        }
      } else {
        const tagHits = ruleEntry.deterministic.tag_keys.filter((k) => normalizedTagKeys.has(k));
        if (tagHits.length > 0 && (isNonCorrect || ruleEntry.allow_on_correct_event)) {
          const ev = makeReasoningEvidence(
            event,
            idx,
            "deterministic",
            "explicit_tag",
            `tag_match:${tagHits[0]}`,
            tagHits.join(", ")
          );
          recordEvidence(catId, ev);
          matchedDet = true;
        }
      }

      // 1b) Explicit signal match
      const signalHits = ruleEntry.deterministic.signal_keys.filter((s) => signals.has(s));
      if (signalHits.length > 0) {
        const ev = makeReasoningEvidence(
          event,
          idx,
          "deterministic",
          "signal",
          `signal:${signalHits[0]}`,
          signalHits.join(", ")
        );
        recordEvidence(catId, ev);
        matchedDet = true;
      }

      // 1c) Derived structural telemetry signal (e.g. confidence gap or low remaining time)
      if (typeof ruleEntry.deterministic.derived_signal_check === "function") {
        const derived = ruleEntry.deterministic.derived_signal_check(event, evalContext);
        if (derived) {
          const ev = makeReasoningEvidence(
            event,
            idx,
            "deterministic",
            "derived_signal",
            derived.rule,
            derived.detail
          );
          recordEvidence(catId, ev);
          matchedDet = true;
        }
      }

      // 1d) High-precision exact text/algebraic pattern (only on non-correct events)
      if (isNonCorrect) {
        for (const regex of ruleEntry.deterministic.exact_patterns) {
          if (regex.test(text)) {
            const ev = makeReasoningEvidence(
              event,
              idx,
              "deterministic",
              "exact_pattern",
              regex.source,
              null
            );
            recordEvidence(catId, ev);
            matchedDet = true;
            break;
          }
        }
      }

      // 1e) Heuristic keyword matching (only on non-correct events, or when no deterministic hit yet)
      if (isNonCorrect && !matchedDet) {
        const kwHits = ruleEntry.heuristic.keywords.filter((kw) => kw && text.includes(kw));
        if (kwHits.length > 0) {
          const ev = makeReasoningEvidence(
            event,
            idx,
            "heuristic",
            "keyword_match",
            `keyword:${kwHits[0]}`,
            kwHits.join(", ")
          );
          recordEvidence(catId, ev);
        }
      }
    }
  }

  // 2) Evaluate M2.3 mark-bearing events (strictly read-only).
  let failedOrDeniedMarks = 0;
  for (let idx = 0; idx < safeMarks.length; idx++) {
    const mark = safeMarks[idx];
    if (!isNonAwardedMark(mark)) continue;
    failedOrDeniedMarks += 1;

    const status = String(mark.status || "").toLowerCase();
    const isDownstreamDenied = status === "denied_fatal_error";
    const tags = Array.isArray(mark.misconception_tags)
      ? mark.misconception_tags.filter((t) => typeof t === "string" && ruleRegistry[t])
      : [];
    if (tags.length === 0) continue;

    // Downstream marks denied due to an upstream fatal error should not create spurious
    // competing root diagnoses if a root failed mark already exists.
    if (isDownstreamDenied && safeMarks.some((m) => String(m.status || "").toLowerCase() === "failed")) {
      continue;
    }

    const isUniqueMarkTag = tags.length === 1 && !isDownstreamDenied;
    for (const catId of tags) {
      const matchKind = isUniqueMarkTag ? "deterministic" : "heuristic";
      const ev = makeMarkEvidence(
        mark,
        idx,
        matchKind,
        isUniqueMarkTag ? "mark_tag_unique" : "mark_tag_ambiguous",
        `mark_tag:${catId}`,
        `status=${status}; tags_on_step=${tags.length}`
      );
      recordEvidence(catId, ev, { isAmbiguousMark: !isUniqueMarkTag });
    }
  }

  // 3) Score candidates and build structured diagnoses.
  const scored = [];
  for (const entry of candidates.values()) {
    // Hard invariant: never emit a diagnosis without traceable supporting evidence.
    const validEvidence = entry.evidence.filter(hasTraceableAnchor);
    if (validEvidence.length === 0) continue;

    const ruleEntry = ruleRegistry[entry.category_id];
    const meta = ruleEntry.meta;

    const hasDet = entry.deterministic_hits > 0;
    const matchKind = hasDet ? "deterministic" : "heuristic";

    let confidence;
    if (hasDet) {
      confidence = 0.82 + Math.min(0.10, (entry.deterministic_hits - 1) * 0.05);
      if (entry.corroborated_by_mark && entry.corroborated_by_reasoning) {
        confidence += 0.05;
      } else if (entry.corroborated_by_mark && !entry.corroborated_by_reasoning) {
        confidence = 0.80;
      }
      if (entry.has_root_failed_mark) {
        confidence += 0.02;
      }
    } else {
      confidence = entry.corroborated_by_reasoning ? 0.58 : 0.50;
      confidence += Math.min(0.14, Math.max(0, entry.heuristic_hits - 1) * 0.05);
      if (entry.corroborated_by_mark && entry.corroborated_by_reasoning) {
        confidence += 0.06;
      }
      if (entry.has_root_failed_mark && !entry.corroborated_by_reasoning) {
        confidence += 0.04;
      }
      confidence = Math.min(0.76, confidence);
    }

    scored.push({
      entry,
      ruleEntry,
      meta,
      matchKind,
      evidence: validEvidence,
      confidence: roundConfidence(confidence),
    });
  }

  // Sort deterministically: confidence desc, deterministic before heuristic,
  // root failed mark tie-break, evidence count desc, category_id asc.
  scored.sort((a, b) => {
    if (b.confidence !== a.confidence) return b.confidence - a.confidence;
    if (a.matchKind !== b.matchKind) return a.matchKind === "deterministic" ? -1 : 1;
    if (a.entry.has_root_failed_mark !== b.entry.has_root_failed_mark) {
      return a.entry.has_root_failed_mark ? -1 : 1;
    }
    if (b.evidence.length !== a.evidence.length) return b.evidence.length - a.evidence.length;
    return a.entry.category_id.localeCompare(b.entry.category_id);
  });

  // Calibrate false certainty when two plausible hypotheses share the same step/evidence.
  const isAmbiguous = scored.length >= 2;
  if (isAmbiguous) {
    const top = scored[0];
    const second = scored[1];
    const topAnchors = top.entry.event_anchors;
    const sharedAnchor =
      topAnchors.size > 0 &&
      Array.from(second.entry.event_anchors).some((a) => topAnchors.has(a));
    const closeScores = Math.abs(top.confidence - second.confidence) <= 0.16;
    if (sharedAnchor && closeScores && top.confidence > 0.84) {
      for (const item of scored) {
        if (item.confidence > 0.82) item.confidence = 0.82;
      }
    }
    if (
      top.matchKind === "heuristic" &&
      second.matchKind === "heuristic" &&
      Math.abs(top.confidence - second.confidence) <= 0.08 &&
      top.confidence > 0.68
    ) {
      for (const item of scored) {
        if (item.matchKind === "heuristic" && item.confidence > 0.66) {
          item.confidence = 0.66;
        }
      }
    }
    // Preserve strict deterministic descending order after calibration.
    scored.sort((a, b) => {
      if (b.confidence !== a.confidence) return b.confidence - a.confidence;
      if (a.matchKind !== b.matchKind) return a.matchKind === "deterministic" ? -1 : 1;
      if (a.entry.has_root_failed_mark !== b.entry.has_root_failed_mark) {
        return a.entry.has_root_failed_mark ? -1 : 1;
      }
      if (b.evidence.length !== a.evidence.length) return b.evidence.length - a.evidence.length;
      return a.entry.category_id.localeCompare(b.entry.category_id);
    });
  }

  const emittedIds = new Set(scored.map((s) => s.entry.category_id));
  const hypotheses = scored.map((item, idx) => {
    const competingReasons = [];

    // Include taxonomy-level exclusion rules for lecturer clarity
    for (const exc of item.meta.exclusions || []) {
      competingReasons.push(exc);
    }

    // Explicitly explain how competing hypotheses emitted on this attempt relate
    for (const other of scored) {
      if (other.entry.category_id === item.entry.category_id) continue;
      if (other.confidence < item.confidence) {
        competingReasons.push(
          `Ranked above ${other.entry.category_id} (${other.matchKind}, confidence ${other.confidence}) based on stronger supporting evidence (${item.matchKind}, ${item.evidence.length} citation(s)).`
        );
      } else if (other.confidence === item.confidence) {
        competingReasons.push(
          `Tied in evidence strength with ${other.entry.category_id} (${other.matchKind}, confidence ${other.confidence}); manual lecturer confirmation recommended.`
        );
      } else {
        competingReasons.push(
          `Lower-ranked alternative to ${other.entry.category_id} (${other.matchKind}, confidence ${other.confidence}); retained due to ambiguous or overlapping evidence.`
        );
      }
    }

    // Mention notable ruled-out rule competitors that had zero supporting evidence
    for (const compId of item.ruleEntry.competing_with || []) {
      if (!emittedIds.has(compId) && ruleRegistry[compId]) {
        competingReasons.push(
          `Ruled out ${compId}: no traceable supporting evidence observed for that error class.`
        );
      }
    }

    const primaryEv = item.evidence[0];
    const confBand = confidenceBandFor(item.confidence, taxonomy);

    return {
      rank: idx + 1,
      category_id: item.entry.category_id,
      label: item.meta.label,
      kind: item.meta.kind,
      match_kind: item.matchKind,
      severity: item.meta.default_severity,
      confidence: item.confidence,
      confidence_band: confBand,
      supporting_evidence: item.evidence,
      exclusions: competingReasons,
      explanation: {
        observed_action: primaryEv.observed_action,
        inference: item.ruleEntry.explanation.inference,
        why: item.ruleEntry.explanation.why,
        falsification: item.ruleEntry.explanation.falsification,
      },
      intervention_class: item.meta.intervention_class,
      transfer_check_class: item.meta.transfer_check_class,
    };
  });

  return {
    schema: SCHEMA_VERSION,
    generated_at: new Date().toISOString(),
    scope: {
      student_code: studentCode || null,
      topic_id: topicId || null,
      question_id: questionId || null,
    },
    evidence_summary: {
      reasoning_event_count: safeReasoning.length,
      mark_event_count: safeMarks.length,
      incorrect_or_partial_events: incorrectOrPartialEvents,
      failed_or_denied_marks: failedOrDeniedMarks,
      ambiguous: isAmbiguous,
    },
    ambiguous: isAmbiguous,
    primary_diagnosis: hypotheses[0] || null,
    hypotheses,
  };
}

function detectCrossTopicRecurrence(diagnosisRecords = []) {
  const safeRecords = Array.isArray(diagnosisRecords) ? diagnosisRecords : [];
  const groups = new Map();

  for (const record of safeRecords) {
    if (!record || typeof record !== "object") continue;

    // Accept either direct diagnosis record objects OR full inferDiagnoses outputs.
    const topicId = String(
      coalesce(record, ["topic_id", "topicId"]) ||
        (record.scope && record.scope.topic_id) ||
        "unknown"
    ).trim();
    const questionId = String(
      coalesce(record, ["question_id", "questionId"]) ||
        (record.scope && record.scope.question_id) ||
        "unknown"
    ).trim();
    const studentCode =
      coalesce(record, ["student_code", "studentCode"]) ||
      (record.scope && record.scope.student_code) ||
      null;
    const occurredAt =
      coalesce(record, ["occurred_at", "occurredAt", "timestamp", "generated_at"]) || null;

    const entries = Array.isArray(record.hypotheses)
      ? record.hypotheses.map((h) => ({
          category_id: h.category_id,
          label: h.label,
          match_kind: h.match_kind,
          confidence: h.confidence,
          topic_id: h.topic_id || topicId,
          question_id: h.question_id || questionId,
          student_code: h.student_code || studentCode,
          occurred_at: h.occurred_at || occurredAt,
        }))
      : record.category_id
        ? [
            {
              category_id: record.category_id,
              label: record.label,
              match_kind: record.match_kind || "heuristic",
              confidence: record.confidence,
              topic_id: topicId,
              question_id: questionId,
              student_code: studentCode,
              occurred_at: occurredAt,
            },
          ]
        : [];

    for (const item of entries) {
      const catId = String(item.category_id || "").trim();
      if (!catId) continue;

      if (!groups.has(catId)) {
        const meta = RULE_REGISTRY[catId] ? RULE_REGISTRY[catId].meta : null;
        groups.set(catId, {
          category_id: catId,
          label: item.label || (meta && meta.label) || catId,
          occurrence_count: 0,
          topics: new Set(),
          questions: new Set(),
          students: new Set(),
          match_kinds: new Set(),
          latest_ts: null,
          records: [],
        });
      }

      const g = groups.get(catId);
      g.occurrence_count += 1;
      if (item.topic_id) g.topics.add(item.topic_id);
      if (item.question_id) g.questions.add(item.question_id);
      if (item.student_code) g.students.add(String(item.student_code));
      if (item.match_kind) g.match_kinds.add(item.match_kind);

      if (item.occurred_at) {
        const parsed = new Date(item.occurred_at);
        if (!Number.isNaN(parsed.getTime())) {
          const iso = parsed.toISOString();
          if (!g.latest_ts || iso > g.latest_ts) g.latest_ts = iso;
        }
      }

      g.records.push({
        topic_id: item.topic_id,
        question_id: item.question_id,
        student_code: item.student_code || null,
        match_kind: item.match_kind || null,
        confidence: Number.isFinite(item.confidence) ? item.confidence : null,
        occurred_at: item.occurred_at || null,
      });
    }
  }

  const patterns = Array.from(groups.values())
    .map((g) => {
      const topics_affected = Array.from(g.topics).sort();
      const question_ids = Array.from(g.questions).sort();
      const student_codes = Array.from(g.students).sort();
      const match_kinds = Array.from(g.match_kinds).sort();
      return {
        category_id: g.category_id,
        label: g.label,
        occurrence_count: g.occurrence_count,
        distinct_topic_count: topics_affected.length,
        distinct_question_count: question_ids.length,
        topics_affected,
        question_ids,
        student_codes,
        match_kinds,
        is_cross_topic: topics_affected.length >= 2,
        is_recurring: g.occurrence_count >= 2,
        latest_timestamp: g.latest_ts,
        records: g.records,
      };
    })
    .sort((a, b) => {
      if (a.is_cross_topic !== b.is_cross_topic) return a.is_cross_topic ? -1 : 1;
      if (b.occurrence_count !== a.occurrence_count) return b.occurrence_count - a.occurrence_count;
      return a.category_id.localeCompare(b.category_id);
    });

  return {
    schema: SCHEMA_VERSION,
    total_records: safeRecords.length,
    distinct_category_count: patterns.length,
    patterns,
    cross_topic_patterns: patterns.filter((p) => p.is_cross_topic),
  };
}

module.exports = {
  SCHEMA_VERSION,
  RULE_REGISTRY,
  buildRuleRegistry,
  inferDiagnoses,
  detectCrossTopicRecurrence,
};
