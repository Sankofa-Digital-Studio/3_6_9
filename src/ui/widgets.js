export function setupScrollToTop(scrollTopBtn){
  if(!scrollTopBtn) return;
  const onScroll = ()=>{
    scrollTopBtn.classList.toggle("hidden", window.scrollY < 500);
  };
  window.addEventListener("scroll", onScroll);
  onScroll();
  scrollTopBtn.addEventListener("click", ()=>{
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

export function setupWhatsApp(whatsappBtn, number){
  if(!whatsappBtn) return;
  const digits = (number || "").replace(/\D/g, "");
  if(digits && digits !== "REPLACE_ME"){
    whatsappBtn.href = `https://wa.me/${digits}`;
  } else {
    whatsappBtn.href = "#";
    whatsappBtn.title = "Set WHATSAPP_NUMBER in the active portal runtime";
  }
}
