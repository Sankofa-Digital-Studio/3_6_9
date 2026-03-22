const { readProjectJson, writeProjectJson } = require("./_utils");

const PACK_PATH = "data/question_packs_curated.json";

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

function normalizePack(record) {
  const topicId = cleanText(record?.topicId || record?.topic_id || "");
  const packType = cleanText(record?.packType || record?.pack_type || "baseline");
  const id = cleanText(record?.id || `${topicId}_${packType}`);
  return {
    id: id.slice(0, 96),
    title: cleanText(record?.title || `${topicId} ${packType}`),
    paperId: cleanText(record?.paperId || record?.paper_id || "paper1"),
    topicId,
    packType,
    questionIds: cleanArray(record?.questionIds || record?.question_ids),
    notes: cleanText(record?.notes || ""),
    ruleSummary: cleanText(record?.ruleSummary || record?.rule_summary || ""),
    questionCountTarget: Number.isFinite(Number(record?.questionCountTarget)) ? Number(record.questionCountTarget) : 0,
    marksTarget: Number.isFinite(Number(record?.marksTarget)) ? Number(record.marksTarget) : 0,
    status: cleanText(record?.status || "active"),
    updatedAt: cleanText(record?.updatedAt || new Date().toISOString()),
  };
}

function loadCuratedPacks() {
  try {
    const parsed = readProjectJson(PACK_PATH, { useCache: false });
    return {
      version: Number(parsed?.version || 1),
      updated_at: cleanText(parsed?.updated_at || new Date().toISOString()),
      packs: Array.isArray(parsed?.packs) ? parsed.packs.map(normalizePack) : [],
    };
  } catch {
    return {
      version: 1,
      updated_at: new Date().toISOString(),
      packs: [],
    };
  }
}

function saveCuratedPack(pack) {
  const current = loadCuratedPacks();
  const normalized = normalizePack(pack);
  const map = new Map(current.packs.map((item) => [item.id, item]));
  map.set(normalized.id, normalized);
  const packs = Array.from(map.values()).sort((a, b) => {
    const topicCompare = cleanText(a.topicId).localeCompare(cleanText(b.topicId));
    if (topicCompare !== 0) return topicCompare;
    return cleanText(a.packType).localeCompare(cleanText(b.packType));
  });
  const next = {
    version: current.version || 1,
    updated_at: new Date().toISOString(),
    packs,
  };
  writeProjectJson(PACK_PATH, next);
  return {
    count: packs.length,
    packs,
    savedId: normalized.id,
  };
}

module.exports = {
  normalizePack,
  loadCuratedPacks,
  saveCuratedPack,
};
