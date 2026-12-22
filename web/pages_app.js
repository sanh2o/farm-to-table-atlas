// Public static edition: answers this page's /api/ calls without a server.
// Prepared answers come from frozen/. Anything else is worked out by the project's own Python in this tab.
(() => {
  const base = new URL(".", document.currentScript.src), real = window.fetch.bind(window);
  const index = real(new URL("frozen/index.json", base)).then((r) => r.json());
  const missed = (window.__pagesMissed = []), waiting = new Map();
  let worker = null, changed = false, n = 0, note = null;
  const say = (text) => {
    if (!text) { if (note) note.remove(); note = null; return; }
    if (!note) { note = document.createElement("div"); note.setAttribute("role", "status"); note.style.cssText = "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;background:#1F272D;color:#F6F3EC;font:500 14px/1.4 system-ui,sans-serif;padding:10px 16px;border-radius:6px;max-width:88vw;box-shadow:0 6px 24px rgba(0,0,0,.3)"; (document.body || document.documentElement).append(note); }
    note.textContent = text;
  };
  const compute = (method, path, body) => new Promise((ok, no) => {
    if (!worker) {
      say("Starting the calculator in your browser. The first time takes a few seconds.");
      worker = new Worker(new URL("pages_worker.js", base), { type: "module" });
      worker.onmessage = (e) => { say(""); const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.error) { console.error(e.data.error); w.no(new Error(e.data.error)); } else w.ok(e.data); };
      worker.onerror = (e) => { say("The calculator could not start here. The prepared results still work."); setTimeout(() => say(""), 6000); for (const w of waiting.values()) w.no(new Error(e.message || "worker failed")); waiting.clear(); worker = null; };
    }
    const id = ++n; waiting.set(id, { ok, no }); worker.postMessage({ id, method, path, body });
  });
  window.fetch = async (input, init = {}) => {
    const isReq = input instanceof Request, url = new URL(isReq ? input.url : String(input), document.baseURI), at = url.pathname.indexOf("/api/");
    if (url.origin !== location.origin || at < 0) return real(input, init);
    const method = (init.method || (isReq ? input.method : "GET")).toUpperCase(), path = url.pathname.slice(at) + url.search;
    const body = typeof init.body === "string" ? init.body : "", ix = await index, file = ix.answers[method + " " + path + (body ? " " + body : "")];
    if (file && !changed) return real(new URL("frozen/" + file, base));
    missed.push({ method, path, body });
    if (method !== "GET" && !ix.readOnly.some((p) => path.split("?")[0] === p)) changed = true;  // edits live in this tab only
    const r = await compute(method, path, body);
    return new Response(r.status === 204 ? null : r.text, { status: r.status, headers: { "content-type": r.kind } });
  };
  // Live server events do not exist here: stay quiet instead of reconnecting forever.
  const RealES = window.EventSource;
  window.EventSource = function (u, o) { const url = new URL(u, document.baseURI); if (url.origin === location.origin && url.pathname.includes("/api/")) return Object.assign(new EventTarget(), { close() {}, readyState: 0, url: url.href }); return new RealES(u, o); };
  // Server-made speech is not available here: refuse at once so the page uses the browser's own voice.
  const RealAudio = window.Audio;
  window.Audio = function (u) { return u && String(u).includes("/api/") ? { play() { return Promise.reject(new Error("no server speech")); }, pause() {}, onended: null, onerror: null } : new RealAudio(u); };
})();
