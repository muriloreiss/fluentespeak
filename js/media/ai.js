// Parceiro IA opcional: conversa com um modelo local do Ollama (http://localhost:11434). Grátis e offline.
const BASE = 'http://localhost:11434';
const PREF = ['gemma3:4b', 'gemma3', 'qwen2.5', 'llama3.2', 'llama3.1', 'mistral', 'phi3'];
let status = null;

// O parceiro só faz sentido no computador onde o Ollama roda.
export const aiPossible = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || !!(status && status.ok);

export async function aiCheck(force = false) {
  if (status && !force) return status;
  try {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 2000);
    const r = await fetch(BASE + '/api/tags', { signal: c.signal });
    clearTimeout(t);
    const names = ((await r.json()).models || []).map(m => m.name);
    let model = null;
    for (const p of PREF) { model = names.find(n => n.startsWith(p)); if (model) break; }
    status = { ok: true, model: model || names[0] || null };
  } catch { status = { ok: false, model: null }; }
  return status;
}

export async function aiChat(messages, { onText, signal } = {}) {
  const st = await aiCheck();
  if (!st.ok || !st.model) throw new Error('ia-off');
  const r = await fetch(BASE + '/api/chat', {
    method: 'POST', signal,
    body: JSON.stringify({ model: st.model, messages, stream: true, options: { temperature: 0.7, num_predict: 300 } })
  });
  if (!r.ok || !r.body) throw new Error('ia-erro');
  const rd = r.body.getReader(), dec = new TextDecoder();
  let buf = '', out = '';
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try { const j = JSON.parse(line); if (j.message && j.message.content) { out += j.message.content; if (onText) onText(out); } } catch { /* linha incompleta */ }
    }
  }
  return out.trim();
}
