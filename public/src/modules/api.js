import { safeJSONParse } from "./core.js";

export async function fetchJSON(path){
  const res = await fetch(path, { cache: "no-store" });
  if(!res.ok){
    const body = await res.text().catch(()=> "");
    throw new Error(
      `Failed to load JSON: ${path}\n` +
      `Status: ${res.status} ${res.statusText}\n` +
      `Body (first 200 chars): ${body.slice(0,200)}`
    );
  }

  const text = await res.text();
  if(!text.trim()){
    throw new Error(`Empty JSON file (0 bytes or not saved): ${path}`);
  }

  const ct = res.headers.get("content-type") || "";
  const looksLikeHTML = text.trim().startsWith("<!doctype") || text.trim().startsWith("<html");
  if(looksLikeHTML || ct.includes("text/html")){
    throw new Error(
      `Expected JSON but got HTML for: ${path}\n` +
      `This usually means the file path is wrong or the server is returning index.html.\n` +
      `HTML (first 200 chars): ${text.slice(0,200)}`
    );
  }

  try{
    return JSON.parse(text);
  } catch(err){
    const snippet = text.slice(0, 200);
    throw new Error(`Invalid JSON in ${path}\nSnippet: ${snippet}`);
  }
}

export async function logErrorRemote(payload = {}){
  try{
    // Local static servers (for example python -m http.server) do not implement API routes.
    const loc = (typeof window !== "undefined") ? window.location : null;
    const host = loc?.hostname || "";
    const port = loc?.port || "";
    const proto = loc?.protocol || "";
    const isLocalHost = host === "localhost" || host === "127.0.0.1";

    // Default: only assume API exists on local when running `vercel dev` (typically 3000/3001).
    const apiLikelyAvailable = !isLocalHost || port === "3000" || port === "3001";
    if (proto === "file:" || !apiLikelyAvailable) return;

    await fetch("/api/error-log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
  } catch {
    // ignore
  }
}
