const fs = require("fs");
const path = require("path");

const DEFAULT_TAXONOMY_PATH = path.join(
  __dirname,
  "..",
  "data",
  "cognitive_error_taxonomy.json"
);

const REQUIRED_HIERARCHY_LEVELS = [
  "domain",
  "topic",
  "subskill",
  "observed_action",
  "mathematical_error",
  "cognitive_failure",
  "likely_mental_model",
];

const VALID_PAPERS = new Set(["P1", "P2"]);
const VALID_RULE_TYPES = new Set(["tag_match", "keyword_any", "keyword_all", "signal"]);
const CATEGORY_ID_PATTERN = /^ERR-(XT|P1|P2)-[A-Z0-9]+(-[A-Z0-9]+)*$/;

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function loadTaxonomy(taxonomyPath = DEFAULT_TAXONOMY_PATH) {
  const raw = fs.readFileSync(taxonomyPath, "utf8");
  return JSON.parse(raw);
}

function validateTaxonomy(taxonomy) {
  const errors = [];

  if (!taxonomy || typeof taxonomy !== "object" || Array.isArray(taxonomy)) {
    return { ok: false, errors: ["Taxonomy root must be an object"] };
  }

  if (!isNonEmptyString(taxonomy.schema)) {
    errors.push("schema must be a non-empty string");
  }
  if (!isNonEmptyString(taxonomy.version)) {
    errors.push("version must be a non-empty string");
  }

  const kinds = new Set(Array.isArray(taxonomy.diagnostic_kinds) ? taxonomy.diagnostic_kinds : []);
  const severities = new Set(Array.isArray(taxonomy.severity_levels) ? taxonomy.severity_levels : []);
  const confidenceBands =
    taxonomy.confidence_bands && typeof taxonomy.confidence_bands === "object"
      ? new Set(Object.keys(taxonomy.confidence_bands))
      : new Set();

  if (kinds.size === 0) errors.push("diagnostic_kinds must be a non-empty array");
  if (severities.size === 0) errors.push("severity_levels must be a non-empty array");
  if (confidenceBands.size === 0) errors.push("confidence_bands must be a non-empty object");

  const domains = new Set();
  if (!Array.isArray(taxonomy.domains) || taxonomy.domains.length === 0) {
    errors.push("domains must be a non-empty array");
  } else {
    for (let i = 0; i < taxonomy.domains.length; i++) {
      const dom = taxonomy.domains[i];
      if (!dom || !isNonEmptyString(dom.id)) {
        errors.push(`domains[${i}].id must be a non-empty string`);
        continue;
      }
      if (domains.has(dom.id)) {
        errors.push(`Duplicate domain id: ${dom.id}`);
      }
      domains.add(dom.id);
    }
  }

  const categoryMap = new Map();
  if (!Array.isArray(taxonomy.categories) || taxonomy.categories.length === 0) {
    errors.push("categories must be a non-empty array");
  } else {
    for (let i = 0; i < taxonomy.categories.length; i++) {
      const cat = taxonomy.categories[i];
      const prefix = `categories[${i}]`;

      if (!cat || typeof cat !== "object") {
        errors.push(`${prefix} must be an object`);
        continue;
      }

      if (!isNonEmptyString(cat.id)) {
        errors.push(`${prefix}.id must be a non-empty string`);
      } else if (!CATEGORY_ID_PATTERN.test(cat.id)) {
        errors.push(`${prefix}.id "${cat.id}" does not match ${CATEGORY_ID_PATTERN}`);
      } else if (categoryMap.has(cat.id)) {
        errors.push(`Duplicate category id: ${cat.id}`);
      } else {
        categoryMap.set(cat.id, cat);
      }

      if (!isNonEmptyString(cat.label)) errors.push(`${prefix}.label required`);
      if (!isNonEmptyString(cat.description)) errors.push(`${prefix}.description required`);
      if (!kinds.has(cat.kind)) errors.push(`${prefix}.kind "${cat.kind}" is invalid`);
      if (!domains.has(cat.domain)) errors.push(`${prefix}.domain "${cat.domain}" is unknown`);
      if (!isNonEmptyString(cat.topic)) errors.push(`${prefix}.topic required`);
      if (!isNonEmptyString(cat.subskill)) errors.push(`${prefix}.subskill required`);
      if (!severities.has(cat.default_severity)) {
        errors.push(`${prefix}.default_severity "${cat.default_severity}" is invalid`);
      }
      if (!confidenceBands.has(cat.default_confidence_band)) {
        errors.push(`${prefix}.default_confidence_band "${cat.default_confidence_band}" is invalid`);
      }
      if (!isNonEmptyString(cat.intervention_class)) {
        errors.push(`${prefix}.intervention_class required`);
      }
      if (!isNonEmptyString(cat.transfer_check_class)) {
        errors.push(`${prefix}.transfer_check_class required`);
      }

      if (!Array.isArray(cat.papers) || cat.papers.length === 0) {
        errors.push(`${prefix}.papers must be a non-empty array`);
      } else {
        for (const paper of cat.papers) {
          if (!VALID_PAPERS.has(paper)) {
            errors.push(`${prefix}.papers contains invalid paper "${paper}"`);
          }
        }
      }

      if (!cat.hierarchy || typeof cat.hierarchy !== "object") {
        errors.push(`${prefix}.hierarchy must be an object`);
      } else {
        for (const level of REQUIRED_HIERARCHY_LEVELS) {
          if (!isNonEmptyString(cat.hierarchy[level])) {
            errors.push(`${prefix}.hierarchy.${level} required`);
          }
        }
      }

      if (!Array.isArray(cat.evidence_rules) || cat.evidence_rules.length === 0) {
        errors.push(`${prefix}.evidence_rules must be a non-empty array`);
      } else {
        for (let r = 0; r < cat.evidence_rules.length; r++) {
          const rule = cat.evidence_rules[r];
          if (!rule || !VALID_RULE_TYPES.has(rule.type)) {
            errors.push(`${prefix}.evidence_rules[${r}].type is invalid`);
          }
          if (!Array.isArray(rule?.values) || rule.values.length === 0 || !rule.values.every(isNonEmptyString)) {
            errors.push(`${prefix}.evidence_rules[${r}].values must be a non-empty string array`);
          }
        }
      }

      if (!Array.isArray(cat.exclusions) || cat.exclusions.length === 0 || !cat.exclusions.every(isNonEmptyString)) {
        errors.push(`${prefix}.exclusions must be a non-empty string array`);
      }
    }
  }

  if (taxonomy.legacy_tag_aliases && typeof taxonomy.legacy_tag_aliases === "object") {
    for (const [alias, targetId] of Object.entries(taxonomy.legacy_tag_aliases)) {
      if (!isNonEmptyString(alias)) {
        errors.push("legacy_tag_aliases contains an empty key");
      }
      if (!categoryMap.has(targetId)) {
        errors.push(`legacy_tag_aliases["${alias}"] targets unknown category "${targetId}"`);
      }
    }
  } else {
    errors.push("legacy_tag_aliases must be an object");
  }

  const exampleIds = new Set();
  if (!Array.isArray(taxonomy.examples) || taxonomy.examples.length < 30) {
    errors.push("examples must be an array with at least 30 representative entries");
  } else {
    for (let i = 0; i < taxonomy.examples.length; i++) {
      const ex = taxonomy.examples[i];
      const prefix = `examples[${i}]`;
      if (!ex || !isNonEmptyString(ex.id)) {
        errors.push(`${prefix}.id required`);
      } else if (exampleIds.has(ex.id)) {
        errors.push(`Duplicate example id: ${ex.id}`);
      } else {
        exampleIds.add(ex.id);
      }

      if (!VALID_PAPERS.has(ex?.paper)) {
        errors.push(`${prefix}.paper "${ex?.paper}" is invalid`);
      }
      if (!isNonEmptyString(ex?.observed_action)) {
        errors.push(`${prefix}.observed_action required`);
      }
      if (!categoryMap.has(ex?.expected_category_id)) {
        errors.push(`${prefix}.expected_category_id "${ex?.expected_category_id}" is unknown`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function normalizeTagKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function normalizeLegacyTags(tags, taxonomy = loadTaxonomy()) {
  const input = Array.isArray(tags) ? tags : tags ? [String(tags)] : [];
  const aliases = taxonomy.legacy_tag_aliases || {};
  const validIds = new Set((taxonomy.categories || []).map((c) => c.id));
  const categoryIds = [];
  const unmappedTags = [];
  const seenIds = new Set();

  for (const raw of input) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) continue;

    let resolved = null;
    if (validIds.has(trimmed)) {
      resolved = trimmed;
    } else {
      const normalized = normalizeTagKey(trimmed);
      if (Object.prototype.hasOwnProperty.call(aliases, normalized)) {
        resolved = aliases[normalized];
      }
    }

    if (resolved) {
      if (!seenIds.has(resolved)) {
        seenIds.add(resolved);
        categoryIds.push(resolved);
      }
    } else {
      unmappedTags.push(trimmed);
    }
  }

  return { category_ids: categoryIds, unmapped_tags: unmappedTags };
}

function scoreCategory(category, normalizedTags, normalizedSignals, text) {
  let score = 0;
  const matchedRules = [];

  for (const rule of category.evidence_rules || []) {
    if (rule.type === "tag_match") {
      const hits = rule.values.filter((v) => normalizedTags.has(normalizeTagKey(v)));
      if (hits.length > 0) {
        score += 10 * hits.length;
        matchedRules.push({ type: "tag_match", hits });
      }
    } else if (rule.type === "signal") {
      const hits = rule.values.filter((v) => normalizedSignals.has(normalizeTagKey(v)));
      if (hits.length > 0) {
        score += 8 * hits.length;
        matchedRules.push({ type: "signal", hits });
      }
    } else if (rule.type === "keyword_any") {
      const hits = rule.values.filter((v) => text.includes(String(v).toLowerCase()));
      if (hits.length > 0) {
        score += 4 * hits.length;
        matchedRules.push({ type: "keyword_any", hits });
      }
    } else if (rule.type === "keyword_all") {
      const allHit = rule.values.every((v) => text.includes(String(v).toLowerCase()));
      if (allHit) {
        score += 6;
        matchedRules.push({ type: "keyword_all", hits: [...rule.values] });
      }
    }
  }

  return { score, matchedRules };
}

function confidenceBandFromScore(rawScore, fallbackBand = "medium") {
  if (rawScore >= 12) return { band: "high", score: 0.92 };
  if (rawScore >= 8) return { band: "high", score: 0.84 };
  if (rawScore >= 4) return { band: "medium", score: 0.65 };
  return { band: fallbackBand, score: fallbackBand === "high" ? 0.8 : fallbackBand === "medium" ? 0.6 : 0.35 };
}

function classifyErrorEvidence(input = {}, taxonomy = loadTaxonomy()) {
  const normalizedTagResult = normalizeLegacyTags(input.tags, taxonomy);
  const rawTags = Array.isArray(input.tags) ? input.tags : input.tags ? [String(input.tags)] : [];
  const normalizedTags = new Set(rawTags.map(normalizeTagKey).filter(Boolean));
  const rawSignals = Array.isArray(input.signals) ? input.signals : [];
  const normalizedSignals = new Set(rawSignals.map(normalizeTagKey).filter(Boolean));
  const text = `${input.observed_action || ""} ${input.analysis || ""} ${input.prompt_context || ""}`.toLowerCase();

  let best = null;
  for (const cat of taxonomy.categories || []) {
    const directIdHit = normalizedTagResult.category_ids.includes(cat.id);
    const { score, matchedRules } = scoreCategory(cat, normalizedTags, normalizedSignals, text);
    const paperBonus = input.paper && Array.isArray(cat.papers) && cat.papers.includes(input.paper) ? 0.5 : 0;
    const topicBonus = input.topic && cat.topic === input.topic ? 0.5 : 0;
    const totalScore = score + (directIdHit ? 5 : 0) + (score > 0 || directIdHit ? paperBonus + topicBonus : 0);

    if (totalScore <= 0) continue;

    if (
      !best ||
      totalScore > best.totalScore ||
      (totalScore === best.totalScore && cat.id < best.category.id)
    ) {
      best = { category: cat, rawScore: score + (directIdHit ? 5 : 0), totalScore, matchedRules };
    }
  }

  if (!best) return null;

  const confidence = confidenceBandFromScore(best.rawScore, best.category.default_confidence_band);
  return {
    category_id: best.category.id,
    kind: best.category.kind,
    severity: best.category.default_severity,
    confidence_band: confidence.band,
    confidence_score: confidence.score,
    hierarchy: best.category.hierarchy,
    intervention_class: best.category.intervention_class,
    transfer_check_class: best.category.transfer_check_class,
    matched_rules: best.matchedRules,
    unmapped_tags: normalizedTagResult.unmapped_tags,
  };
}

module.exports = {
  DEFAULT_TAXONOMY_PATH,
  REQUIRED_HIERARCHY_LEVELS,
  loadTaxonomy,
  validateTaxonomy,
  normalizeLegacyTags,
  classifyErrorEvidence,
};
