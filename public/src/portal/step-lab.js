function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function buildDecoderBrief(topic, question) {
  if (!topic || !question) return 'Select a question to load the reading strategy.';
  return question.decoder || `Read the command first, identify the target answer, then choose the ${topic.title} method before calculating.`;
}

function buildTrapBrief(topic, question) {
  if (!topic || !question) return 'Select a question to load the common examiner traps.';
  const traps = Array.isArray(question.common_traps) ? question.common_traps : Array.isArray(question.commonTraps) ? question.commonTraps : [];
  if (!traps.length) return `Common traps in ${topic.title || 'this topic'} are skipping a method step, losing sign control, and jumping to the answer without checking.`;
  return `Common traps: ${traps.slice(0, 3).join(', ')}.`;
}

function buildMarkBrief(question) {
  if (!question) return 'Select a question to load the expected step language.';
  const order = Array.isArray(question.correct_order) ? question.correct_order : [];
  if (!order.length) return 'Expected step language will appear here once the question structure is loaded.';
  return `Expect ${order.length} mark-bearing step${order.length === 1 ? '' : 's'}: ${order.join(', ')}.`;
}

function renderPrintPack($, state, topic, question) {
  const pack = $('stepLabPrintPack');
  if (!pack) return;
  if (!topic || !question) {
    pack.innerHTML = '';
    return;
  }
  const steps = Array.isArray(question.correct_order) ? question.correct_order : [];
  const traps = Array.isArray(question.common_traps) ? question.common_traps : Array.isArray(question.commonTraps) ? question.commonTraps : [];
  pack.innerHTML = `
    <article class="step-print-pack-sheet">
      <header class="step-print-pack-head">
        <p class="eyebrow">Step Lab Print Pack</p>
        <h1>${question.prompt || 'Question prompt unavailable.'}</h1>
        <div class="step-print-pack-meta">
          <span><strong>Paper:</strong> ${topic.paper_id || topic.paperId || state.stepConfig.paperId || '--'}</span>
          <span><strong>Topic:</strong> ${topic.title || topic.label || state.stepConfig.topicId || '--'}</span>
          <span><strong>Pack:</strong> ${(state.stepConfig.taskType || 'baseline_pack').replaceAll('_', ' ')}</span>
          <span><strong>Level:</strong> ${state.stepConfig.testLevel || '--'}</span>
        </div>
      </header>
      <section class="step-print-pack-section">
        <h2>Question Paper</h2>
        <p>${question.prompt || 'Question prompt unavailable.'}</p>
      </section>
      <section class="step-print-pack-section">
        <h2>Decoder / Interpreter</h2>
        <p>${buildDecoderBrief(topic, question)}</p>
      </section>
      <section class="step-print-pack-section">
        <h2>Common Traps</h2>
        <ul>${(traps.length ? traps : ['Do not skip the method step just because the answer looks obvious.', 'Keep sign control and check the final statement against the question.']).map((item) => `<li>${item}</li>`).join('')}</ul>
      </section>
      <section class="step-print-pack-section">
        <h2>Mark-Bearing Steps</h2>
        <ol>${(steps.length ? steps : ['Expected steps will appear here once the question structure is loaded.']).map((item) => `<li>${item}</li>`).join('')}</ol>
      </section>
      <section class="step-print-pack-section">
        <h2>Print Note</h2>
        <p>Work the solution on paper. This print pack is only the brief, not the answer space.</p>
      </section>
    </article>
  `;
}

export function ensureStepDefaults(ctx) {
  const {
    state,
    getStepLabPapers,
    getStepLabTopics,
    getStepLabTopicById,
    getStepLabQuestionByIds,
    getStepLabPackQuestions,
  } = ctx;

  const papers = getStepLabPapers();
  if (!state.stepConfig.paperId && papers[0]) state.stepConfig.paperId = papers[0].id;
  if (!state.stepConfig.taskType) state.stepConfig.taskType = 'baseline_pack';

  const paperTopics = getStepLabTopics(state.stepConfig.paperId);
  if (!paperTopics.some((topic) => topic.id === state.stepConfig.topicId)) {
    state.stepConfig.topicId = paperTopics[0]?.id || '';
  }

  const topic = getStepLabTopicById(state.stepConfig.topicId);
  const topicQuestions = topic ? getStepLabPackQuestions(state.stepConfig.topicId, state.stepConfig.taskType) : [];
  if (!topicQuestions.some((question) => question.id === state.stepConfig.questionId)) {
    state.stepConfig.questionId = topicQuestions[0]?.id || '';
  }

  const question = getStepLabQuestionByIds(state.stepConfig.topicId, state.stepConfig.questionId);
  const slotCount = Array.isArray(question?.correct_order) ? question.correct_order.length : 0;
  if (slotCount !== state.stepConfig.selections.length) {
    state.stepConfig.selections = Array.from({ length: slotCount }, (_, index) => state.stepConfig.selections[index] || '');
  }
}

export function renderStepLabSelectors(ctx) {
  const {
    $,
    state,
    getStepLabPapers,
    getStepLabTopics,
    getStepLabPackQuestions,
    escapeHtml,
    ensureStepDefaults,
  } = ctx;

  ensureStepDefaults();
  const papers = getStepLabPapers();
  const paperSelect = $('paperSelect');
  const topicSelect = $('topicSelect');
  const questionSelect = $('questionSelect');
  if (!paperSelect || !topicSelect || !questionSelect) return;

  paperSelect.innerHTML = papers
    .map((paper) => `<option value="${escapeHtml(paper.id)}">${escapeHtml(paper.title)}</option>`)
    .join('');
  paperSelect.value = state.stepConfig.paperId || papers[0]?.id || '';

  const paperTopics = getStepLabTopics(state.stepConfig.paperId);
  topicSelect.innerHTML = paperTopics
    .map((topic) => `<option value="${escapeHtml(topic.id)}">${escapeHtml(topic.label || topic.title)}</option>`)
    .join('');
  topicSelect.value = state.stepConfig.topicId || paperTopics[0]?.id || '';

  const questions = getStepLabPackQuestions(state.stepConfig.topicId, state.stepConfig.taskType);
  questionSelect.innerHTML = questions
    .map((question) => `<option value="${escapeHtml(question.id)}">${escapeHtml(question.prompt)}</option>`)
    .join('');
  questionSelect.value = state.stepConfig.questionId || questions[0]?.id || '';

  const studentPaperButtons = $('studentPaperButtons');
  if (studentPaperButtons) {
    studentPaperButtons.innerHTML = papers
      .map((paper) => `<button class="btn small" type="button" data-student-paper="${escapeHtml(paper.id)}" aria-pressed="${paper.id === state.stepConfig.paperId}">${escapeHtml(paper.title)}</button>`)
      .join('');
  }
  const studentTopicSelect = $('studentTopicSelect');
  if (studentTopicSelect) {
    studentTopicSelect.innerHTML = paperTopics
      .map((topic) => `<option value="${escapeHtml(topic.id)}">${escapeHtml(topic.title || topic.label)}</option>`)
      .join('');
    studentTopicSelect.value = state.stepConfig.topicId || paperTopics[0]?.id || '';
  }
  const activeQuestionIndex = questions.findIndex((question) => question.id === state.stepConfig.questionId);
  setText('studentQuestionPosition', questions.length
    ? `Question ${Math.max(activeQuestionIndex, 0) + 1} of ${questions.length} in ${paperTopics.find((topic) => topic.id === state.stepConfig.topicId)?.title || 'this topic'}`
    : 'No student question is available for this topic yet.');
  const nextQuestionButton = $('studentNextQuestionBtn');
  if (nextQuestionButton) nextQuestionButton.disabled = questions.length < 2;

  $('attemptMode').value = state.stepConfig.mode;
  $('testLevel').value = state.stepConfig.testLevel;
  if ($('taskTypeSelect')) $('taskTypeSelect').value = state.stepConfig.taskType || 'baseline_pack';
}

export function getStepLabSelectionSummary(ctx) {
  const { state } = ctx;
  const selections = Array.isArray(state.stepConfig.selections) ? state.stepConfig.selections : [];
  const normalized = selections.map((step) => String(step || '').trim()).filter(Boolean);
  const counts = new Map();
  for (const step of normalized) counts.set(step, (counts.get(step) || 0) + 1);
  return {
    total: selections.length,
    filled: normalized.length,
    duplicates: Array.from(counts.entries()).filter(([, count]) => count > 1).map(([step]) => step),
  };
}

export function updateStepLabActionState(ctx) {
  const { $, getStepLabSelectionSummary, renderStepLabShell } = ctx;
  const completion = $('stepCompletionLabel');
  const duplicate = $('stepDuplicateLabel');
  const submitBtn = $('submitStepBtn');
  const summary = getStepLabSelectionSummary();
  const done = summary.total > 0 && summary.filled === summary.total;
  const hasDupes = summary.duplicates.length > 0;

  if (completion) {
    completion.textContent = `${summary.filled}/${summary.total} slots filled`;
    completion.className = done ? 'pill ok' : 'pill warn';
  }
  if (duplicate) {
    duplicate.textContent = hasDupes ? `Duplicate: ${summary.duplicates[0]}${summary.duplicates.length > 1 ? ' +' : ''}` : 'No duplicate steps';
    duplicate.className = hasDupes ? 'pill err' : 'pill ok';
  }
  if (submitBtn) submitBtn.disabled = !(done && !hasDupes);
  renderStepLabShell?.();
}

export function resetStepSelections(ctx, { silent = false } = {}) {
  const { state, renderStepLabQuestion, setStatus, renderStepLabShell } = ctx;
  state.stepConfig.selections = state.stepConfig.selections.map(() => '');
  renderStepLabQuestion();
  renderStepLabShell?.();
  if (!silent) setStatus('Step slots reset. Rebuild the method order and submit again.', 'info');
}

export function renderStepLabQuestion(ctx) {
  const {
    $,
    state,
    getStepLabTopicById,
    getStepLabQuestionByIds,
    getStepLabPackRecord,
    escapeHtml,
    ensureStepDefaults,
    updateStepLabActionState,
    renderStepLabShell,
  } = ctx;

  ensureStepDefaults();
  const topic = getStepLabTopicById(state.stepConfig.topicId);
  const question = getStepLabQuestionByIds(state.stepConfig.topicId, state.stepConfig.questionId);
  const packRecord = getStepLabPackRecord(state.stepConfig.topicId, state.stepConfig.taskType);
  const prompt = $('questionPrompt');
  const slots = $('stepSlots');
  if (!prompt || !slots) return;

  if (!question || !topic) {
    prompt.textContent = 'Select topic/question.';
    slots.innerHTML = '<div class="empty">No question loaded.</div>';
    setText('questionPackSummary', 'Library-first selection. Choose a pack-supported anchor question.');
    setText('decoderBrief', buildDecoderBrief(null, null));
    setText('trapBrief', buildTrapBrief(null, null));
    setText('markBrief', buildMarkBrief(null));
    renderPrintPack($, state, null, null);
    state.stepConfig.selections = [];
    updateStepLabActionState();
    renderStepLabShell?.();
    return;
  }

  prompt.textContent = question.prompt || 'Question prompt unavailable.';
  const packPrefix = packRecord
    ? `${packRecord.title || 'Pack'} | ${packRecord.questions?.length || packRecord.questionIds?.length || 0} question${(packRecord.questions?.length || packRecord.questionIds?.length || 0) === 1 ? '' : 's'} | ${packRecord.source === 'saved' ? 'saved pack' : 'suggested pack'}`
    : `${topic.label || topic.title}`;
  const assignmentReason = packRecord?.assignmentReason ? ` ${packRecord.assignmentReason}` : '';
  setText('questionPackSummary', `${packPrefix}: ${question.prompt || question.id || 'Question'}.${assignmentReason}`);
  setText('decoderBrief', buildDecoderBrief(topic, question));
  setText('trapBrief', buildTrapBrief(topic, question));
  setText('markBrief', buildMarkBrief(question));
  renderPrintPack($, state, topic, question);

  const pool = Array.isArray(question.step_pool) ? question.step_pool : [];
  const slotCount = Array.isArray(question.correct_order) ? question.correct_order.length : 0;
  const rows = [];
  for (let index = 0; index < slotCount; index += 1) {
    const selected = state.stepConfig.selections[index] || '';
    const options = ['<option value="">Select step...</option>']
      .concat(pool.map((step) => `<option value="${escapeHtml(step)}"${selected === step ? ' selected' : ''}>${escapeHtml(step)}</option>`))
      .join('');
    rows.push(`
      <div class="step-slot">
        <div class="slot-title">Step Slot ${index + 1}</div>
        <select data-step-slot="${index}">${options}</select>
      </div>
    `);
  }

  slots.innerHTML = rows.join('');
  updateStepLabActionState();
  renderStepLabShell?.();
}

export function selectedStepsFromUi() {
  const out = [];
  for (const select of document.querySelectorAll('[data-step-slot]')) {
    const index = Number(select.getAttribute('data-step-slot'));
    out[index] = select.value || '';
  }
  return out;
}

export function bindStepLabEvents(ctx) {
  const { $, state, ensureStepDefaults, renderStepLabSelectors, renderStepLabQuestion, updateStepLabActionState, renderStepLabShell } = ctx;

  const selectPaper = (paperId) => {
    if (!paperId || paperId === state.stepConfig.paperId) return;
    state.stepConfig.paperId = paperId;
    state.stepConfig.topicId = '';
    state.stepConfig.questionId = '';
    state.stepConfig.selections = [];
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
    renderStepLabShell?.();
    ctx.onPaperChange?.(state.stepConfig.paperId);
  };

  $('studentPaperButtons')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-student-paper]');
    if (!button) return;
    selectPaper(button.getAttribute('data-student-paper') || '');
  });

  $('studentTopicSelect')?.addEventListener('change', (event) => {
    state.stepConfig.topicId = event.target.value || '';
    state.stepConfig.questionId = '';
    state.stepConfig.selections = [];
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
    renderStepLabShell?.();
    ctx.onTopicChange?.(state.stepConfig.topicId);
  });

  $('studentNextQuestionBtn')?.addEventListener('click', () => {
    const questions = ctx.getStepLabPackQuestions(state.stepConfig.topicId, state.stepConfig.taskType);
    if (questions.length < 2) return;
    const currentIndex = questions.findIndex((question) => question.id === state.stepConfig.questionId);
    state.stepConfig.questionId = questions[(currentIndex + 1) % questions.length].id;
    state.stepConfig.selections = [];
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
    renderStepLabShell?.();
  });

  $('paperSelect')?.addEventListener('change', (event) => {
    state.stepConfig.paperId = event.target.value || '';
    state.stepConfig.topicId = '';
    state.stepConfig.questionId = '';
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
    renderStepLabShell?.();
    ctx.onPaperChange?.(state.stepConfig.paperId);
  });

  $('topicSelect')?.addEventListener('change', (event) => {
    state.stepConfig.topicId = event.target.value || '';
    state.stepConfig.questionId = '';
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
    renderStepLabShell?.();
    ctx.onTopicChange?.(state.stepConfig.topicId);
  });

  $('questionSelect')?.addEventListener('change', (event) => {
    state.stepConfig.questionId = event.target.value || '';
    ensureStepDefaults();
    renderStepLabQuestion();
    renderStepLabShell?.();
  });

  $('taskTypeSelect')?.addEventListener('change', (event) => {
    state.stepConfig.taskType = event.target.value || 'baseline_pack';
    ensureStepDefaults();
    renderStepLabSelectors();
    renderStepLabQuestion();
    renderStepLabShell?.();
  });

  $('attemptMode')?.addEventListener('change', (event) => {
    state.stepConfig.mode = event.target.value || 'practice';
    renderStepLabShell?.();
  });

  $('testLevel')?.addEventListener('change', (event) => {
    state.stepConfig.testLevel = event.target.value || 'level4';
    renderStepLabShell?.();
  });

  $('stepSlots')?.addEventListener('change', (event) => {
    const target = event.target.closest('[data-step-slot]');
    if (!target) return;
    const index = Number(target.getAttribute('data-step-slot'));
    state.stepConfig.selections[index] = target.value || '';
    updateStepLabActionState();
  });
}



