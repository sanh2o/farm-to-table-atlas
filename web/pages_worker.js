// Runs the project's own Python in this tab (Pyodide). Loaded only when a visitor asks for something not prepared in advance.
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";
const ready = (async () => {
  const base = new URL(".", self.location.href), py = await loadPyodide();
  const get = async (f) => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(f + " " + r.status); return r; };
  py.unpackArchive(await (await get("app.zip")).arrayBuffer(), "zip", { extractDir: "/app" });
  await py.runPythonAsync('import os, sys\nos.chdir("/app"); sys.path.insert(0, "/app")\nimport bridge, pages_init\nHANDLER, SERVER = pages_init.start()\ndef answer(m, p, b):\n    s, k, o = bridge.call(HANDLER, SERVER, m, p, b)\n    return s, k, o.decode("utf-8", "replace")\n');
  return py.globals.get("answer");
})();
let queue = Promise.resolve();
self.onmessage = (e) => {
  const { id, method, path, body } = e.data;
  queue = queue.then(async () => {
    try { const r = (await ready)(method, path, body || ""), [status, kind, text] = r.toJs(); r.destroy(); self.postMessage({ id, status, kind, text }); }
    catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
  });
};
