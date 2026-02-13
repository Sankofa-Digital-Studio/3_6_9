export function getTopPatternsForCycle(ctx, cycle, limit=3){
  const { getStats } = ctx;
  const stats = getStats();
  const counts = {};
  (cycle?.packs || []).forEach(p=>{
    const t = stats.topics[p.topicId];
    if(!t?.errors) return;
    for(const [k,v] of Object.entries(t.errors)){
      counts[k] = (counts[k] || 0) + v;
    }
  });
  return Object.entries(counts)
    .sort((a,b)=>b[1]-a[1])
    .slice(0, limit);
}

export function generateNextCyclePreview(ctx){
  const { getCycleById, cycleId, nextCycleBox, computeCycleReadiness } = ctx;
  const c = getCycleById(cycleId);
  if(!c){
    nextCycleBox.innerHTML = "<strong>Next cycle draft:</strong><br>Pick a cycle first.";
    return;
  }

  const readiness = computeCycleReadiness();
  const top = getTopPatternsForCycle(ctx, c, 3);
  const focus = top.length ? top.map(([k,v])=>`${k} (${v})`).join(", ") : "No pattern data yet";

  let difficulty = "Hold level and repeat clean method.";
  if(readiness.score !== null){
    if(readiness.score >= 80) difficulty = "Increase difficulty: add combos + time pressure.";
    else if(readiness.score >= 65) difficulty = "Slight increase: add 1 mixed-step question per pack.";
  }

  nextCycleBox.innerHTML =
    `<strong>Next cycle draft</strong><br>` +
    `Focus patterns: <span class="mono">${focus}</span><br>` +
    `Difficulty: ${difficulty}<br>` +
    `Packs: ${(c.packs || []).map(p=>p.topicId).join(", ") || "â€”"}`;
}

export function renderCycleClosure(ctx){
  const { cycleClosureBox, getTopicById } = ctx;
  if(!cycleClosureBox) return;
  const closure = getTopicById("cycle_closure_100");
  if(!closure){
    cycleClosureBox.innerHTML = "Cycle closure pack not found.";
    return;
  }
  cycleClosureBox.innerHTML = "";
  (closure.questions || []).forEach((q, idx)=>{
    const div = document.createElement("div");
    div.className = "qCard";
    const order = (q.defaultOrder || []).join(" -> ");
    div.innerHTML = `<div class="qTitle">Q${idx+1} (${q.marks} marks): ${q.problem}</div>` +
      `<div class="mono">Order: ${order}</div>`;
    cycleClosureBox.appendChild(div);
  });
}

export function renderCycle(ctx){
  const {
    cycleGrid,
    nextCycleBox,
    getCycleById,
    getTopicById,
    cycleId,
    computeBadgesForTopic,
    renderBadge,
    openPack,
    setView,
    computeCycleReadiness,
    readinessLabel,
    patternLabel,
    readinessBig,
    cycleAdvice,
    renderDashboard
  } = ctx;

  cycleGrid.innerHTML = "";
  if(nextCycleBox) nextCycleBox.innerHTML = "";
  const c = getCycleById(cycleId);
  if(!c){
    cycleGrid.innerHTML = `<div class="mono">No cycle loaded.</div>`;
    return;
  }

  (c.packs || []).forEach(p=>{
    const t = getTopicById(p.topicId);
    if(!t) return;

    const b = computeBadgesForTopic(p.topicId);

    const card = document.createElement("div");
    card.className = "cycleCard";

    const h = document.createElement("h4");
    h.textContent = `${t.topicTitle}`;

    const desc = document.createElement("div");
    desc.className = "mono";
    desc.textContent = p.goal || "Goal: accuracy + stability + confidence lift";

    const badgeRow = document.createElement("div");
    badgeRow.className = "badgeRow";
    badgeRow.appendChild(renderBadge(b.accuracy.label, b.accuracy.level));
    badgeRow.appendChild(renderBadge(b.stability.label, b.stability.level));
    badgeRow.appendChild(renderBadge(b.confidence.label, b.confidence.level));

    const open = document.createElement("button");
    open.type = "button";
    open.className = "btn";
    open.textContent = "Open pack";
    open.onclick = ()=>{
      openPack(p.topicId);
      setView("pack");
    };

    card.appendChild(h);
    card.appendChild(desc);
    card.appendChild(badgeRow);
    card.appendChild(open);

    cycleGrid.appendChild(card);
  });

  const r = computeCycleReadiness();
  readinessLabel.textContent = r.label;
  patternLabel.textContent = r.patterns;
  if(readinessBig) readinessBig.textContent = r.label;
  cycleAdvice.innerHTML = `<strong>Cycle advice:</strong><br>${r.advice}`;
  renderDashboard();
  renderCycleClosure(ctx);
}
