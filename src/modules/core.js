export const $ = (id) => document.getElementById(id);

export function qparam(name){
  const u = new URL(window.location.href);
  return u.searchParams.get(name);
}

export function isTouchDevice(){
  return (("ontouchstart" in window) || navigator.maxTouchPoints > 0);
}

export function sleep(ms){
  return new Promise(r=>setTimeout(r, ms));
}

export function safeJSONParse(str, fallback){
  try{ return JSON.parse(str); } catch { return fallback; }
}
