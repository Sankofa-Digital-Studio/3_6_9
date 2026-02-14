export function openMenu(dom){
  if(!dom.menuOverlay) return;
  dom.menuOverlay.classList.remove("hidden");
  dom.menuOverlay.classList.add("open");
  dom.menuOverlay.setAttribute("aria-hidden","false");
  dom.menuBtn?.setAttribute("aria-expanded", "true");
}

export function closeMenu(dom){
  if(!dom.menuOverlay) return;
  dom.menuOverlay.classList.remove("open");
  dom.menuOverlay.classList.add("hidden");
  dom.menuOverlay.setAttribute("aria-hidden","true");
  dom.menuBtn?.setAttribute("aria-expanded", "false");
}

export function updateMenuActive(view){
  const items = document.querySelectorAll('.menuItem[data-view]');
  items.forEach(i=> i.classList.toggle('active', i.dataset.view === view));
}

export function animateClose(btn, onDone){
  const icon = btn?.querySelector?.(".icon");
  if(!icon){
    onDone();
    return;
  }
  icon.classList.add("animate-bee-fly-away");
  setTimeout(()=>{
    icon.classList.remove("animate-bee-fly-away");
    onDone();
  }, 240);
}
