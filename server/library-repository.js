const { readProjectJson, writeProjectJson } = require("./_utils");

const LESSON_PATH = "data/lesson_bank.json";
const MANIFEST_PATH = "data/library_manifest.json";

function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function cleanArray(values) {
  return Array.from(new Set((Array.isArray(values) ? values : [])
    .map((value) => cleanText(value))
    .filter(Boolean)));
}

function sortByTitle(a, b) {
  return cleanText(a?.title).localeCompare(cleanText(b?.title));
}

function normalizeLesson(record) {
  const title = cleanText(record?.title || record?.id || "Lesson");
  return {
    id: cleanText(record?.id || title.toLowerCase().replace(/[^a-z0-9]+/g, "_")).slice(0, 80),
    category: cleanText(record?.category || "General Lesson"),
    title,
    summary: cleanText(record?.summary || ""),
    steps: cleanArray(record?.steps),
    practice: cleanArray(record?.practice),
    paper_id: cleanText(record?.paper_id || "paper_1"),
    decoder: cleanArray(record?.decoder),
    common_traps: cleanArray(record?.common_traps),
    mark_allocation_steps: cleanArray(record?.mark_allocation_steps),
    source_name: cleanText(record?.source_name || "manual_extract"),
    extraction_notes: cleanArray(record?.extraction_notes),
  };
}

function normalizeManifest(record) {
  const title = cleanText(record?.title || record?.id || "Lesson Record");
  return {
    id: cleanText(record?.id || title.toLowerCase().replace(/[^a-z0-9]+/g, "_")).slice(0, 80),
    title,
    kind: cleanText(record?.kind || "lesson_record"),
    tags: cleanArray(record?.tags),
    path: cleanText(record?.path || ""),
    source_name: cleanText(record?.source_name || "manual_extract"),
    paper_id: cleanText(record?.paper_id || "paper_1"),
    status: cleanText(record?.status || "extracted"),
    updated_at: cleanText(record?.updated_at || new Date().toISOString()),
  };
}

function mergeById(existing, incoming, normalizer) {
  const map = new Map();
  for (const item of Array.isArray(existing) ? existing : []) {
    const normalized = normalizer(item);
    if (!normalized.id) continue;
    map.set(normalized.id, normalized);
  }
  for (const item of Array.isArray(incoming) ? incoming : []) {
    const normalized = normalizer(item);
    if (!normalized.id) continue;
    map.set(normalized.id, normalized);
  }
  return Array.from(map.values()).sort(sortByTitle);
}

function loadLessonBank() {
  const parsed = readProjectJson(LESSON_PATH, { useCache: false });
  return Array.isArray(parsed) ? parsed : [];
}

function loadManifest() {
  const parsed = readProjectJson(MANIFEST_PATH, { useCache: false });
  const items = Array.isArray(parsed?.items) ? parsed.items : [];
  return {
    version: Number(parsed?.version || 1),
    generated_at: cleanText(parsed?.generated_at || new Date().toISOString()),
    count: items.length,
    items,
  };
}

function publishLibraryRecords({ lessons, manifestItems }) {
  const mergedLessons = mergeById(loadLessonBank(), lessons, normalizeLesson);
  const currentManifest = loadManifest();
  const mergedManifestItems = mergeById(currentManifest.items, manifestItems, normalizeManifest);
  const nextManifest = {
    version: currentManifest.version || 1,
    generated_at: new Date().toISOString(),
    count: mergedManifestItems.length,
    items: mergedManifestItems,
  };

  writeProjectJson(LESSON_PATH, mergedLessons);
  writeProjectJson(MANIFEST_PATH, nextManifest);

  return {
    lessons: mergedLessons,
    manifest: nextManifest,
    lessonCount: mergedLessons.length,
    manifestCount: mergedManifestItems.length,
    publishedIds: mergedLessons.map((item) => item.id),
  };
}

module.exports = {
  normalizeLesson,
  normalizeManifest,
  publishLibraryRecords,
};
