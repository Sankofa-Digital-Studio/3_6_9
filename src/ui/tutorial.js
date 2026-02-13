import { openModal, closeModal } from "./modal.js";

export function openTutorial(dom, getPrefs, setPrefs){
  const steps = [
    { title: "Welcome", body: "This wizard trains method, not panic. Your job is to follow the steps every time." },
    { title: "Dashboard: Cycle & Readiness", body: "Choose your cycle, then read the readiness, patterns, and feedback summary. This sets the direction for practice." },
    { title: "Dashboard: Feedback Cards", body: "Read what you did right, where you hesitated, and why the method matters. This is your correction map." },
    { title: "Dashboard: Tasks & Knowledge Bank", body: "Use suggested tasks first, then open lessons to build foundation and exam readiness." },
    { title: "Practice", body: "Build the step order, check, reflect, and repeat. The order is the marks." },
    { title: "Review", body: "See readiness, imported analysis, and cycle closure questions. This is exam-style consolidation." }
  ];
  let idx = 0;

  function renderStep(){
    const s = steps[idx];
    openModal(dom, "Tutorial", `
      <div class="panel rounded-xl p-3">
        <div class="text-sm font-semibold">${s.title}</div>
        <div class="text-xs text-amber-100/70 mt-2">${s.body}</div>
      </div>
      <div class="flex gap-2 mt-3">
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="tutorialPrev" type="button">Back</button>
        <button class="px-3 py-2 rounded-full border border-amber-200/30 text-xs" id="tutorialNext" type="button">Next</button>
      </div>
      <label class="text-xs text-amber-100/60 mt-3 flex items-center gap-2">
        <input id="tutorialDisable" type="checkbox"> Don't show on next visit
      </label>
    `);

    setTimeout(()=>{
      document.getElementById('tutorialPrev')?.addEventListener('click', ()=>{ idx = Math.max(0, idx-1); renderStep(); });
      document.getElementById('tutorialNext')?.addEventListener('click', ()=>{ idx = Math.min(steps.length-1, idx+1); renderStep(); });
      document.getElementById('tutorialDisable')?.addEventListener('change', (e)=>{
        const prefs = getPrefs();
        prefs.showTutorial = !e.target.checked;
        setPrefs(prefs);
      });
    }, 0);
  }

  renderStep();
}
