export function renderStepbar(ctx, topic){
  const { stepbar, getCurrentQuestionIndex, setCurrentQuestionIndex, loadQuestion } = ctx;
  if(!stepbar || !topic?.questions) return;
  stepbar.innerHTML = "";
  topic.questions.forEach((q, idx)=>{
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pill" + (idx === getCurrentQuestionIndex() ? " active" : "");
    b.textContent = q.id;
    b.onclick = ()=>{
      setCurrentQuestionIndex(idx);
      loadQuestion();
    };
    stepbar.appendChild(b);
  });
}

export function loadConfidence(ctx, topicId, qid){
  const { getStats, loadConfDraft, confBefore, confAfter, confBeforeVal, confAfterVal } = ctx;
  const stats = getStats();
  const t = stats.topics[topicId];
  const item = t?.conf?.[qid];
  const arrB = item?.before || [];
  const arrA = item?.after || [];

  const draft = loadConfDraft(topicId, qid);
  const lastB = (draft?.before ?? (arrB.length ? arrB[arrB.length-1] : 5));
  const lastA = (draft?.after ?? (arrA.length ? arrA[arrA.length-1] : 5));

  confBefore.value = lastB;
  confAfter.value = lastA;
  confBeforeVal.textContent = String(lastB);
  confAfterVal.textContent = String(lastA);
}

export function loadCbtToUI(ctx, topicId, qid){
  const { loadCbt, cbtThought, cbtEvidence, cbtReframe, cbtNext } = ctx;
  const note = loadCbt(topicId, qid);
  cbtThought.value = note.thought || "";
  cbtEvidence.value = note.evidence || "";
  cbtReframe.value = note.reframe || "";
  cbtNext.value = note.next || "";
}

export function renderPackBadges(ctx){
  const { packBadges, packPattern, getCurrentPackId, computeBadgesForTopic, renderBadge, mostCommonPattern } = ctx;
  packBadges.innerHTML = "";
  if(!getCurrentPackId()){
    packBadges.innerHTML = `<span class="mono">--</span>`;
    return;
  }

  const b = computeBadgesForTopic(getCurrentPackId());
  packBadges.appendChild(renderBadge(b.accuracy.label, b.accuracy.level));
  packBadges.appendChild(renderBadge(b.stability.label, b.stability.level));
  packBadges.appendChild(renderBadge(b.confidence.label, b.confidence.level));

  packPattern.textContent = mostCommonPattern(getCurrentPackId());
}

export function renderStreak(ctx){
  const { getStats, streakLabel } = ctx;
  const stats = getStats();
  streakLabel.textContent = (stats.streak === null || typeof stats.streak === "undefined") ? "--" : String(stats.streak);
}

export function loadQuestion(ctx){
  const {
    getTopicById,
    getCurrentPackId,
    getCurrentQuestionIndex,
    updateInputUI,
    setupDropZonesOnce,
    bankEl,
    pathEl,
    problemEl,
    domainHintEl,
    seededShuffle,
    makeCard,
    renderErrorMap,
    statusBox,
    renderStepbar
  } = ctx;
  const topic = getTopicById(getCurrentPackId());
  if(!topic) {
    statusBox.className = "status";
    statusBox.textContent = "Pick a pack from Dashboard or Cycle first.";
    return;
  }

  updateInputUI();
  setupDropZonesOnce();

  bankEl.innerHTML = "";
  pathEl.innerHTML = "";

  const q = topic.questions[getCurrentQuestionIndex()];

  problemEl.innerHTML = q.problem;
  domainHintEl.innerHTML = `<span class="mono">Domain hint:</span> ${q.domain}`;

  seededShuffle([...q.steps], `${topic.topicId}_${q.id}`).forEach(s => bankEl.appendChild(makeCard(s)));

  loadConfidence(ctx, topic.topicId, q.id);
  loadCbtToUI(ctx, topic.topicId, q.id);
  renderErrorMap(q.patternKey);

  statusBox.className = "status";
  statusBox.textContent = `Question ${q.id} loaded. Build your order. ✅`;

  renderStepbar(topic);
  ctx.refreshIndices();
}

export function openPack(ctx, topicId){
  const { setCurrentPackId, setCurrentQuestionIndex, getTopicById, packLabel, globalHint } = ctx;
  setCurrentPackId(topicId);
  setCurrentQuestionIndex(0);

  const topic = getTopicById(topicId);
  if(!topic) return;

  packLabel.textContent = topic.topicTitle;
  renderPackBadges(ctx);
  renderStreak(ctx);
  ctx.renderDashboard();
  renderStepbar(ctx, topic);
  loadQuestion(ctx);

  globalHint.innerHTML =
    `<span class="kbd">Algebra is the spine</span> - this pack is one branch. Master it and other branches get easier.`;
}

export function autoCbtNudge(ctx){
  const { cbtThought, cbtEvidence, cbtReframe, cbtNext } = ctx;
  if(!cbtThought.value.trim()) cbtThought.value = "I feel pressure and want to rush.";
  if(!cbtEvidence.value.trim()) cbtEvidence.value = "FOR: I’ve made mistakes under stress. AGAINST: I improve with steps.";
  if(!cbtReframe.value.trim()) cbtReframe.value = "This is method-order, not intelligence. Follow the path.";
  if(!cbtNext.value.trim()) cbtNext.value = "Domain → One rule → Solve → Check.";
}

export function explainOrder(q, order){
  const map = {}; q.steps.forEach(s => map[s.k] = s.t);
  return order.map((k,i)=>`${i+1}. ${map[k] || `[${k}]`}`).join("\n");
}

export function checkOrder(ctx){
  const {
    getTopicById,
    getCurrentPackId,
    getCurrentQuestionIndex,
    currentPathKeys,
    getCorrectOrder,
    confBefore,
    confAfter,
    statusBox,
    recordAttempt,
    renderErrorMap
  } = ctx;
  const topic = getTopicById(getCurrentPackId());
  if(!topic) return;

  const q = topic.questions[getCurrentQuestionIndex()];
  const user = currentPathKeys();
  const correct = getCorrectOrder(topic.topicId, q);

  const confB = parseInt(confBefore.value,10);
  const confA = parseInt(confAfter.value,10);

  if(user.length === 0){
    statusBox.className = "status bad";
    statusBox.textContent = "Put at least one step in Answer Path 🙂";
    return;
  }

  const exact = (user.length === correct.length) && user.every((k,i)=>k===correct[i]);

  if(exact){
    statusBox.className = "status good";
    statusBox.innerHTML = `<strong style="color:var(--leaf)">Perfect ✅</strong> Answer: <span class="mono">${q.answer}</span>`;
    recordAttempt(topic.topicId, q.id, true, confB, confA, null);
    renderPackBadges(ctx);
    renderStreak(ctx);
    ctx.renderDashboard();
    ctx.renderTree();
    ctx.renderCycle();
    return;
  }

  const pat = q.patternKey || "method_rush";
  statusBox.className = "status bad";
  statusBox.innerHTML = `<strong style="color:var(--gold)">Not exact yet.</strong> CBT reset + rebuild.`;
  autoCbtNudge(ctx);
  recordAttempt(topic.topicId, q.id, false, confB, confA, pat);
  renderErrorMap(pat);

  renderPackBadges(ctx);
  renderStreak(ctx);
  ctx.renderDashboard();
  ctx.renderTree();
  ctx.renderCycle();
}

export function reveal(ctx){
  const { getTopicById, getCurrentPackId, getCurrentQuestionIndex, getCorrectOrder, statusBox } = ctx;
  const topic = getTopicById(getCurrentPackId());
  if(!topic) return;

  const q = topic.questions[getCurrentQuestionIndex()];
  const correct = getCorrectOrder(topic.topicId, q);
  const text = explainOrder(q, correct);

  statusBox.className = "status";
  statusBox.innerHTML =
    `<strong>Correct order:</strong>` +
    `<pre class="problem" style="margin-top:10px;">${text.replace(/</g,"&lt;")}</pre>` +
    `<div class="mono" style="margin-top:8px;">Final answer: ${q.answer}</div>`;
}

export function saveLecturerOrder(ctx){
  const {
    getTopicById,
    getCurrentPackId,
    getCurrentQuestionIndex,
    currentPathKeys,
    statusBox,
    saveCorrectOrder
  } = ctx;
  const topic = getTopicById(getCurrentPackId());
  if(!topic) return;

  const q = topic.questions[getCurrentQuestionIndex()];
  const keys = currentPathKeys();
  const allKeys = q.steps.map(s=>s.k);
  const set = new Set(keys);

  const ok = (keys.length===allKeys.length) && (set.size===keys.length) && allKeys.every(k=>set.has(k));
  if(!ok){
    statusBox.className = "status bad";
    statusBox.innerHTML = "Save failed. Path must contain <strong>all</strong> steps exactly once.";
    return;
  }

  saveCorrectOrder(topic.topicId, q, keys);
  statusBox.className = "status good";
  statusBox.innerHTML = `<strong style="color:var(--leaf)">Saved ✅</strong> Lecturer order stored.`;
}

export function cbtReset(ctx){
  const { statusBox } = ctx;
  statusBox.className = "status";
  statusBox.innerHTML = `<strong>CBT reset ✅</strong> Next step only: <span class="kbd">DOMAIN</span>.`;
  autoCbtNudge(ctx);
}

export function saveCbtNow(ctx){
  const { getTopicById, getCurrentPackId, getCurrentQuestionIndex, saveCbt, cbtThought, cbtEvidence, cbtReframe, cbtNext, statusBox } = ctx;
  const topic = getTopicById(getCurrentPackId());
  if(!topic) return;

  const q = topic.questions[getCurrentQuestionIndex()];
  saveCbt(topic.topicId, q.id, {
    thought: cbtThought.value.trim(),
    evidence: cbtEvidence.value.trim(),
    reframe: cbtReframe.value.trim(),
    next: cbtNext.value.trim(),
    ts: new Date().toISOString()
  });

  statusBox.className = "status good";
  statusBox.innerHTML = `<strong style="color:var(--leaf)">CBT saved ✅</strong>`;
}

export function clearCbt(ctx){
  const { cbtThought, cbtEvidence, cbtReframe, cbtNext } = ctx;
  cbtThought.value = ""; 
  cbtEvidence.value = ""; 
  cbtReframe.value = ""; 
  cbtNext.value = "";
}
