import { init, handle } from './core.js';

self.onmessage = async (ev) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    try { await init(msg); self.postMessage({ type: 'ready' }); } catch (e) { self.postMessage({ type: 'fail', error: String((e && e.message) || e) }); }
    return;
  }
  self.postMessage(await handle(msg));
};
