function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

const GENERIC_DISTRACTORS = [
  'Guess the answer before choosing a method.',
  'Skip the restriction or condition check.',
  'Write the final answer before verifying the structure.',
  'Substitute values before identifying the required formula.',
  'Ignore the interval or domain and solve blindly.',
];

function buildDistractors(question) {
  const traps = Array.isArray(question?.commonTraps) ? question.commonTraps : [];
  return traps
    .map((trap) => `Trap step: ${trap}`)
    .concat(GENERIC_DISTRACTORS)
    .filter(Boolean)
    .slice(0, 4);
}

function normalizeGeneratedQuestion(question) {
  const correctOrder = Array.isArray(question?.methodPath) ? question.methodPath.slice() : [];
  const distractors = buildDistractors(question);
  const seen = new Set(correctOrder);
  const pool = correctOrder.concat(distractors.filter((step) => {
    if (seen.has(step)) return false;
    seen.add(step);
    return true;
  }));
  return {
    id: question.id,
    prompt: question.prompt,
    step_pool: pool,
    correct_order: correctOrder,
    marks: question.marks,
    sourceKind: question.sourceKind || question.source_kind || 'generated_bank',
    source_kind: question.sourceKind || question.source_kind || 'generated_bank',
    expected_outcome: question.expectedOutcome,
    decoder: question.decoder,
    why_this_path: question.whyThisPath,
    learning_intent: question.learningIntent,
    context: question.context,
    examiner_focus: question.examinerFocus,
    common_traps: question.commonTraps || [],
    recovery_drills: question.recoveryDrills || [],
    cbt_frame: question.cbtFrame || null,
    source_evidence: question.sourceEvidence || {},
    reviewState: question.reviewState || '',
    variantOf: question.variantOf || '',
    updatedAt: question.updatedAt || '',
    archiveReason: question.archiveReason || '',
    archivedAt: question.archivedAt || '',
  };
}

export function createQuestionBankProvider({ fetchJson }) {
  const state = {
    catalog: [],
    payloads: new Map(),
    payloadPromises: new Map(),
    curatedItems: [],
    ready: false,
  };

  async function load({ force = false } = {}) {
    if (force) {
      state.payloads.clear();
      state.payloadPromises.clear();
    }
    const catalog = await fetchJson('./data/question_bank_catalog.json');
    state.catalog = Array.isArray(catalog?.topics) ? catalog.topics : [];
    try {
      const curated = await fetchJson('./data/question_bank_curated.json');
      state.curatedItems = Array.isArray(curated?.items) ? curated.items : [];
    } catch {
      state.curatedItems = [];
    }
    state.ready = true;
    return true;
  }

  async function ensureTopicLoaded(topicId) {
    if (state.payloads.has(topicId)) return state.payloads.get(topicId);
    if (state.payloadPromises.has(topicId)) return state.payloadPromises.get(topicId);
    const meta = getGeneratedTopicMeta(topicId);
    if (!meta) return null;
    const pending = fetchJson(meta.dataPath)
      .then((payload) => {
        state.payloads.set(topicId, payload);
        state.payloadPromises.delete(topicId);
        return payload;
      })
      .catch((error) => {
        state.payloadPromises.delete(topicId);
        throw error;
      });
    state.payloadPromises.set(topicId, pending);
    return pending;
  }

  function getGeneratedTopicMeta(topicId) {
    return state.catalog.find((topic) => topic.topicId === topicId) || null;
  }

  function getCuratedQuestionsByTopic(topicId) {
    return state.curatedItems
      .filter((question) => String(question?.topicId) === String(topicId))
      .map((question) => normalizeGeneratedQuestion({ ...question, sourceKind: 'curated_bank' }));
  }

  function getGeneratedQuestionsByTopic(blueprintTopics, topicId) {
    const topic = getTopicById(Array.isArray(blueprintTopics) ? blueprintTopics : [], topicId);
    if (!topic) return [];
    if (topic.sourceKind === 'blueprint') {
      return Array.isArray(topic.payload?.questions) ? topic.payload.questions : [];
    }
    return Array.isArray(topic.payload?.questions)
      ? topic.payload.questions.map((question) => normalizeGeneratedQuestion({ ...question, sourceKind: topic.sourceKind }))
      : [];
  }

  function getTopicsForPaper(blueprintTopics, paperId) {
    const generated = state.catalog
      .filter((topic) => String(topic.paperId) === String(paperId))
      .map((topic) => ({
        id: topic.topicId,
        title: topic.title,
        paperId: topic.paperId,
        sourceKind: topic.sourceKind,
        label: topic.label || topic.title,
      }));

    const generatedIds = new Set(generated.map((topic) => topic.id));
    const blueprint = (Array.isArray(blueprintTopics) ? blueprintTopics : [])
      .filter((topic) => String(topic.paper_id) === String(paperId) && !generatedIds.has(topic.topic_id))
      .map((topic) => ({
        id: topic.topic_id,
        title: topic.title,
        paperId: topic.paper_id,
        sourceKind: 'blueprint',
        label: `${topic.title} [Blueprint]`,
      }));

    return generated.concat(blueprint);
  }

  function getTopicById(blueprintTopics, topicId) {
    const generatedMeta = getGeneratedTopicMeta(topicId);
    const generatedPayload = state.payloads.get(topicId) || null;
    if (generatedMeta) {
      return {
        id: generatedMeta.topicId,
        title: generatedMeta.title,
        paper_id: generatedMeta.paperId,
        sourceKind: generatedMeta.sourceKind,
        payload: generatedPayload,
      };
    }
    const blueprintTopic = (Array.isArray(blueprintTopics) ? blueprintTopics : []).find((topic) => topic.topic_id === topicId);
    if (!blueprintTopic) return null;
    return {
      id: blueprintTopic.topic_id,
      title: blueprintTopic.title,
      paper_id: blueprintTopic.paper_id,
      sourceKind: 'blueprint',
      payload: blueprintTopic,
    };
  }

  function getQuestionsByTopic(blueprintTopics, topicId) {
    const curated = getCuratedQuestionsByTopic(topicId);
    const generated = getGeneratedQuestionsByTopic(blueprintTopics, topicId);
    if (!generated.length) return curated.filter((question) => question.reviewState !== 'archived');
    const curatedIds = new Set(curated.map((question) => question.id));
    const merged = [...curated];
    for (const question of generated) {
      if (!curatedIds.has(question.id)) merged.push(question);
    }
    return merged.filter((question) => question.reviewState !== 'archived');
  }

  function getQuestionByIds(blueprintTopics, topicId, questionId) {
    const questions = getQuestionsByTopic(blueprintTopics, topicId);
    const generatedMatch = questions.find((question) => question.id === questionId) || null;
    if (generatedMatch) return generatedMatch;
    const blueprintTopic = (Array.isArray(blueprintTopics) ? blueprintTopics : []).find((topic) => topic.topic_id === topicId);
    const blueprintQuestions = Array.isArray(blueprintTopic?.questions) ? blueprintTopic.questions : [];
    return blueprintQuestions.find((question) => question.id === questionId) || null;
  }

  function getTopicLabel(blueprintTopics, topicId) {
    return getTopicById(blueprintTopics, topicId)?.title || '';
  }

  function getTopicSourceLabel(topicId) {
    const meta = getGeneratedTopicMeta(topicId);
    return meta ? meta.label : 'Blueprint';
  }

  return {
    load,
    ensureTopicLoaded,
    isReady: () => state.ready,
    getCuratedItems: () => state.curatedItems.slice(),
    getCuratedQuestionsByTopic,
    getGeneratedQuestionsByTopic,
    getTopicsForPaper,
    getTopicById,
    getQuestionsByTopic,
    getQuestionByIds,
    getTopicLabel,
    getTopicSourceLabel,
  };
}

