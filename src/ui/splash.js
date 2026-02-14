import { sleep } from "../modules/core.js";

export async function runSplash(dom){
  const splash = dom.splash;
  if(!splash) return;
  splash.style.display = "flex";
  const holdBtn = dom.splashHoldBtn;
  let hold = false;
  if(holdBtn){
    holdBtn.addEventListener("click", ()=>{
      hold = !hold;
      holdBtn.setAttribute("aria-pressed", hold ? "true" : "false");
      holdBtn.textContent = hold ? "Release" : "Hold";
    });
  }
  const seconds = 3;
  const totalMs = seconds * 1000;
  const messages = [
    "Preparing your method...",
    "Return, refine, rise. Sankofa in motion.",
    "Balance effort with method for steady marks.",
    "Let your steps scale your success.",
    "Calm work, clean method, strong results."
  ];

  const splashMessage = dom.splashMessage;
  const splashBarFill = dom.splashBarFill;
  const splashSecondsEl = dom.splashSecondsEl;
  const start = Date.now();
  let idx = 0;

  if(splashSecondsEl) splashSecondsEl.textContent = `${seconds}s`;
  if(splashMessage) splashMessage.textContent = messages[0];

  const interval = setInterval(()=>{
    idx = (idx + 1) % messages.length;
    if(splashMessage) splashMessage.textContent = messages[idx];
    const elapsed = Date.now() - start;
    const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
    if(splashBarFill) splashBarFill.style.width = `${pct}%`;
    if(splashSecondsEl){
      const remain = Math.max(0, seconds - Math.floor(elapsed / 1000));
      splashSecondsEl.textContent = `${remain}s`;
    }
  }, 900);

  await sleep(totalMs);
  while(hold){
    await sleep(200);
  }
  clearInterval(interval);
  splash.classList.add("splashFade");
  await sleep(600);
  splash.style.display = "none";
}
