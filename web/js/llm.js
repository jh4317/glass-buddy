// Model calls for the agent: builds the provider request here (shared by every platform),
// then hands it to a transport that adds the API key:
//   - desktop / mobile app (Tauri): the Rust backend, keys in the OS keychain / app storage
//   - browser dev mode: dev-server.py, keys in .env
// The browser never holds an API key.

export const CLAUDE_MODEL = 'claude-opus-5-5';
export const GEMINI_DEFAULT = 'gemini-flash-latest';
const CLAUDE_BETAS = ['server-side-fallback-2026-07-01'];

const tauri = () => window.__TAURI__?.core;
export const isApp = () => !!tauri();

/* ───── Claude (Messages API) ───── */
function claudeMessages(history) {
  const out = [];
  for (const h of history) {
    if (h.role === 'user') out.push({ role: 'user', content: h.text });
    else if (h.role === 'assistant') {
      if (h.provider === 'claude' && h.raw) { out.push({ role: 'assistant', content: h.raw }); continue; }
      const blocks = [];
      if (h.text) blocks.push({ type: 'text', text: h.text });
      for (const c of h.calls || []) blocks.push({ type: 'tool_use', id: c.id, name: c.name, input: c.args || {} });
      if (blocks.length) out.push({ role: 'assistant', content: blocks });
    } else if (h.role === 'tool') {
      out.push({ role: 'user', content: h.results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.content, is_error: !!r.error })) });
    }
  }
  return out;
}

/** content to replay next turn: after a mid-output fallback, model-internal blocks that came
 *  before the last `fallback` block are dropped; the fallback block itself stays in place */
function claudeEcho(blocks) {
  let last = -1;
  blocks.forEach((b, i) => { if (b.type === 'fallback') last = i; });
  const drop = new Set(['thinking', 'redacted_thinking', 'tool_use']);
  return blocks.filter((b, i) => !(i < last && drop.has(b.type)));
}

function claudeRequest({ system, history, tools }) {
  return {
    betas: CLAUDE_BETAS,
    body: {
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      system,
      tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
      messages: claudeMessages(history),
      output_config: { effort: 'low' }, // snappy assistant replies; thinking stays adaptive
      fallbacks: 'default', // a declined request is retried on a fallback model by the API
    },
  };
}

function claudeParse(r) {
  if (r.stop_reason === 'refusal') return { text: '', calls: [], raw: null, stop: 'refusal' };
  const content = r.content || [];
  return {
    text: content.filter((b) => b.type === 'text').map((b) => b.text).join(''),
    calls: content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input || {} })),
    raw: claudeEcho(content),
    stop: r.stop_reason,
    model: r.model,
  };
}

/* ───── Gemini (generateContent REST) ───── */
let gid = 0;
function geminiContents(history) {
  const out = [];
  for (const h of history) {
    if (h.role === 'user') out.push({ role: 'user', parts: [{ text: h.text }] });
    else if (h.role === 'assistant') {
      if (h.provider === 'gemini' && h.raw) { out.push(h.raw); continue; }
      const parts = [];
      if (h.text) parts.push({ text: h.text });
      for (const c of h.calls || []) parts.push({ functionCall: { name: c.name, args: c.args || {} } });
      if (parts.length) out.push({ role: 'model', parts });
    } else if (h.role === 'tool') {
      out.push({
        role: 'user',
        parts: h.results.map((r) => ({
          functionResponse: {
            name: r.name,
            response: { [r.error ? 'error' : 'result']: r.content },
            ...(r.id && !r.id.startsWith('g_') ? { id: r.id } : {}),
          },
        })),
      });
    }
  }
  return out;
}

function geminiRequest({ system, history, tools }, model) {
  return {
    model,
    body: {
      systemInstruction: { parts: [{ text: system }] },
      contents: geminiContents(history),
      tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters })) }],
    },
  };
}

function geminiParse(r, model) {
  const cand = r.candidates?.[0];
  if (!cand?.content) {
    const blocked = r.promptFeedback?.blockReason || cand?.finishReason === 'SAFETY';
    return { text: '', calls: [], raw: null, stop: blocked ? 'refusal' : 'empty' };
  }
  const parts = cand.content.parts || [];
  return {
    text: parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(''),
    calls: parts.filter((p) => p.functionCall).map((p) => ({ id: p.functionCall.id || `g_${++gid}`, name: p.functionCall.name, args: p.functionCall.args || {} })),
    raw: { role: 'model', ...cand.content },
    stop: cand.finishReason,
    model,
  };
}

/* ───── transports ───── */
async function send(provider, req) {
  if (tauri()) {
    const text = await tauri().invoke('model_call', { provider, request: req });
    return JSON.parse(text);
  }
  const r = await fetch(`/api/model/${provider}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) });
  const data = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok) throw new Error(data.error?.message || data.error || `HTTP ${r.status}`);
  return data;
}

/** one model turn: { text, calls:[{id,name,args}], raw, stop, model } */
export async function modelTurn(provider, conv, { geminiModel = GEMINI_DEFAULT } = {}) {
  if (provider === 'claude') return claudeParse(await send('claude', claudeRequest(conv)));
  if (provider === 'gemini') return geminiParse(await send('gemini', geminiRequest(conv, geminiModel)), geminiModel);
  throw new Error(`unknown provider ${provider}`);
}

/** which providers have a key: { reachable, claude, gemini } */
export async function keyStatus() {
  try {
    if (tauri()) return { reachable: true, ...(await tauri().invoke('key_status')) };
    const r = await fetch('/api/status');
    return r.ok ? { reachable: true, ...(await r.json()) } : { reachable: false };
  } catch { return { reachable: false }; }
}

/** app only: store (or with '' remove) a key in the device's secure storage */
export async function setKey(provider, key) {
  if (!tauri()) throw new Error('keys are set in .env in browser dev mode');
  await tauri().invoke('set_api_key', { provider, key });
}
