#!/usr/bin/env node
/*
  Contract test: M2.1 cognitive error taxonomy
  - Validates data/cognitive_error_taxonomy.json schema & invariants
  - Verifies duplicate IDs and malformed nodes are rejected
  - Verifies all >=30 representative learner-error examples map deterministically
  - Verifies legacy analysis.tags / data/error_map.json keys normalize without breaking unknown tags
*/

const assert = require("assert");
const errorMap = require("../data/error_map.json");
const {
  loadTaxonomy,
  validateTaxonomy,
  normalizeLegacyTags,
  classifyErrorEvidence,
} = require("../server/cognitive-error-taxonomy");

function run() {
  const taxonomy = loadTaxonomy();

  // 1) Canonical taxonomy passes validation.
  const valid = validateTaxonomy(taxonomy);
  assert.equal(valid.ok, true, `Expected taxonomy to be valid, got: ${valid.errors.join("; ")}`);
  assert.ok(taxonomy.examples.length >= 30, "Expected at least 30 representative examples");

  // 2) Reject duplicate category IDs.
  {
    const broken = JSON.parse(JSON.stringify(taxonomy));
    broken.categories.push(JSON.parse(JSON.stringify(broken.categories[0])));
    const res = validateTaxonomy(broken);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("Duplicate category id")));
  }

  // 3) Reject duplicate example IDs.
  {
    const broken = JSON.parse(JSON.stringify(taxonomy));
    broken.examples.push(JSON.parse(JSON.stringify(broken.examples[0])));
    const res = validateTaxonomy(broken);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("Duplicate example id")));
  }

  // 4) Reject malformed category nodes (missing evidence_rules, exclusions, hierarchy, intervention_class).
  {
    const broken = JSON.parse(JSON.stringify(taxonomy));
    broken.categories[0].evidence_rules = [];
    broken.categories[0].exclusions = [];
    broken.categories[0].intervention_class = "";
    broken.categories[0].transfer_check_class = "";
    delete broken.categories[0].hierarchy.likely_mental_model;
    broken.categories[0].default_severity = "extreme";
    const res = validateTaxonomy(broken);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("evidence_rules")));
    assert.ok(res.errors.some((e) => e.includes("exclusions")));
    assert.ok(res.errors.some((e) => e.includes("intervention_class")));
    assert.ok(res.errors.some((e) => e.includes("transfer_check_class")));
    assert.ok(res.errors.some((e) => e.includes("likely_mental_model")));
    assert.ok(res.errors.some((e) => e.includes("default_severity")));
  }

  // 5) Reject unknown legacy_tag_aliases target.
  {
    const broken = JSON.parse(JSON.stringify(taxonomy));
    broken.legacy_tag_aliases.bogus_alias = "ERR-XT-DOES-NOT-EXIST";
    const res = validateTaxonomy(broken);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("bogus_alias")));
  }

  // 6) All representative examples map deterministically to their expected category ID.
  for (const example of taxonomy.examples) {
    const first = classifyErrorEvidence(example, taxonomy);
    const second = classifyErrorEvidence(example, taxonomy);
    assert.ok(first, `Expected classification for ${example.id}`);
    assert.equal(
      first.category_id,
      example.expected_category_id,
      `${example.id}: expected ${example.expected_category_id}, got ${first.category_id}`
    );
    assert.deepStrictEqual(first, second, `${example.id}: classification must be deterministic`);
  }

  // 7) All legacy data/error_map.json keys normalize cleanly to canonical taxonomy IDs.
  const legacyKeys = errorMap.map((entry) => entry.key);
  const normalizedLegacy = normalizeLegacyTags(legacyKeys, taxonomy);
  assert.equal(
    normalizedLegacy.unmapped_tags.length,
    0,
    `Expected all error_map keys to map, unmapped: ${normalizedLegacy.unmapped_tags.join(", ")}`
  );
  assert.ok(normalizedLegacy.category_ids.length > 0);

  // 8) Unknown custom tags are preserved without breaking normalization.
  const mixed = normalizeLegacyTags(
    ["log_domain", "ERR-XT-SIGN-PROPAGATION", "custom_school_tag"],
    taxonomy
  );
  assert.deepStrictEqual(mixed.category_ids, [
    "ERR-P1-LOG-DOMAIN-INVALID",
    "ERR-XT-SIGN-PROPAGATION",
  ]);
  assert.deepStrictEqual(mixed.unmapped_tags, ["custom_school_tag"]);

  console.log(
    `OK: cognitive-error-taxonomy contract (${taxonomy.categories.length} categories, ${taxonomy.examples.length} examples)`
  );
}

run();
