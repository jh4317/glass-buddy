// Agent console — a JARVIS-style assistant that reads and edits the schedule through tools.
// The model call goes to /api/agent on the local dev server (keys stay there; Claude or Gemini).
// The loop and the tools run here, because the schedule lives in this browser.
import { store, STATUSES, ymd, hm, daysUntil } from './schedule.js';
import { getLang, onLang, tx } from './i18n.js';
import { modelTurn, keyStatus, setKey, isApp, CLAUDE_MODEL, GEMINI_DEFAULT } from './llm.js';

const PREF = 'glassbuddy.agent.v1';
const MAX_STEPS = 8;
const VIEWS = ['home', 'bucket', 'folders', 'lanes', 'dots'];
const EMOTIONS = ['happy', 'excited', 'worried', 'shy', 'cheer', 'sleepy', 'idle'];

/* ───── strings (local to the console) ───── */
const S = {
  ko: {
    title: '에이전트', open: '에이전트 열기', close: '닫기', clear: '대화 지우기', voice: '음성 응답',
    mic: '말하기', send: '보내기', placeholder: '무엇을 할까요? 예) 내일 3시 디자인 리뷰 추가',
    listening: '듣는 중…', thinking: '처리 중', ready: '대기', offline: '연결 안 됨',
    hello: '일정에 대해 무엇이든 말해 주세요. 추가, 이동, 상태 변경, 충돌 정리까지 할 수 있어요.',
    nokey: (p, k) => `${p} 키가 설정되지 않았어요. 프로젝트 폴더의 .env 파일에 ${k}=... 를 넣고 dev 서버를 다시 시작하세요.`,
    noserver: 'dev 서버(python dev-server.py)에 연결할 수 없어요.',
    keysTitle: 'API 키', keySaved: '저장됨', keyMissing: '없음', keySave: '저장', keyRemove: '모두 삭제',
    keysNote: '키는 이 기기에만 저장돼요 (PC: OS 자격 증명 저장소, 휴대폰: 앱 전용 저장소). 화면으로는 다시 읽어올 수 없어요. 바꿀 키만 입력하세요.',
    keyDone: '키를 저장했어요.', keyCleared: '저장된 키를 모두 지웠어요.',
    refusal: '이 요청은 처리할 수 없어요.',
    limit: '작업 단계가 너무 많아서 여기서 멈췄어요.',
    nomic: '이 브라우저는 음성 입력을 지원하지 않아요.',
    chips: ['오늘 남은 일 알려줘', '충돌 난 일정 정리해줘', '내일 오후 3시 디자인팀 시안 리뷰 추가해줘'],
  },
  en: {
    title: 'Agent', open: 'Open agent', close: 'Close', clear: 'Clear chat', voice: 'Spoken replies',
    mic: 'Speak', send: 'Send', placeholder: 'What should I do? e.g. add design review tomorrow 3pm',
    listening: 'Listening…', thinking: 'Working', ready: 'Ready', offline: 'Offline',
    hello: 'Ask me anything about the schedule. I can add, move, update and untangle clashes.',
    nokey: (p, k) => `No ${p} key set. Put ${k}=... in the .env file in the project folder and restart the dev server.`,
    noserver: "Can't reach the dev server (python dev-server.py).",
    keysTitle: 'API keys', keySaved: 'saved', keyMissing: 'not set', keySave: 'Save', keyRemove: 'Remove all',
    keysNote: 'Keys stay on this device (PC: the OS credential store, phone: app-private storage) and can\'t be read back into the page. Fill in only the ones to change.',
    keyDone: 'Keys saved.', keyCleared: 'All saved keys removed.',
    refusal: "I can't help with that request.",
    limit: 'Stopped here: too many steps.',
    nomic: "This browser doesn't support voice input.",
    chips: ["What's left today?", 'Sort out the clashes', 'Add a design review tomorrow at 3pm'],
  },
};
const L = () => S[getLang()] || S.en;

/* ───── tools ───── */
const str = (description) => ({ type: 'string', description });
const TOOLS = [
  {
    name: 'get_schedule',
    description: 'Read the schedule: today, teams, deadline buckets (projects), tasks, clashes and overdue tasks. Call this before changing anything so you use real ids.',
    parameters: { type: 'object', properties: { bucket: str('Optional bucket id or code to limit tasks to'), include_done: { type: 'boolean', description: 'Include finished tasks (default false)' } }, additionalProperties: false },
  },
  {
    name: 'add_task',
    description: 'Create a task.',
    parameters: {
      type: 'object',
      properties: {
        title: str('Task title, in the language the user wrote'),
        team: str('Team id or code (e.g. "dsn" or "DSN")'),
        date: str('YYYY-MM-DD'),
        start: str('Start time HH:MM, 24h (optional)'),
        end: str('End time HH:MM, 24h (optional)'),
        bucket: str('Bucket id or code (optional; defaults to the bucket open in the app)'),
        status: { type: 'string', enum: STATUSES },
      },
      required: ['title', 'team', 'date'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_task',
    description: 'Change fields of an existing task (move it, rename, reassign, set status). Only pass the fields to change. Use an empty string to clear start/end.',
    parameters: {
      type: 'object',
      properties: {
        id: str('Task id from get_schedule'),
        title: str('New title'), team: str('Team id or code'), date: str('YYYY-MM-DD'),
        start: str('HH:MM or empty'), end: str('HH:MM or empty'), bucket: str('Bucket id or code'),
        status: { type: 'string', enum: STATUSES },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'delete_task',
    description: 'Delete a task permanently. Only when the user clearly asked to delete that task.',
    parameters: { type: 'object', properties: { id: str('Task id') }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'add_bucket',
    description: 'Create a deadline bucket (a cross-team project with a due date).',
    parameters: { type: 'object', properties: { name: str('Name'), code: str('Short UPPER_SNAKE code (optional)'), deadline: str('YYYY-MM-DD') }, required: ['name', 'deadline'], additionalProperties: false },
  },
  {
    name: 'open_view',
    description: 'Show a screen in the app: home (summary), bucket (task list), folders (by team), lanes (timeline), dots (team x day map). Optionally switch the open bucket.',
    parameters: { type: 'object', properties: { view: { type: 'string', enum: VIEWS }, bucket: str('Bucket id or code (optional)') }, required: ['view'], additionalProperties: false },
  },
  {
    name: 'buddy_emote',
    description: 'Make the on-screen buddy character show an emotion, e.g. cheer after finishing something.',
    parameters: { type: 'object', properties: { emotion: { type: 'string', enum: EMOTIONS } }, required: ['emotion'], additionalProperties: false },
  },
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const low = (s) => String(s || '').trim().toLowerCase();
const findTeam = (v) => store.teams().find((t) => low(t.id) === low(v) || low(t.code) === low(v));
const findBucket = (v) => store.buckets().find((b) => low(b.id) === low(v) || low(b.code) === low(v));
const name = (v) => tx(v);

function taskView(i) {
  return { id: i.id, title: name(i.title), team: i.teamId, bucket: i.bucketId || null, date: i.date || null, start: i.start || null, end: i.end || null, status: i.status || (i.done ? 'done' : 'todo'), deps: (i.deps || []).map((d) => `${d.type}:${d.team}`) };
}

/** validate + normalise the shared fields of add_task / update_task; throws on bad input */
function fields(a, partial) {
  const out = {};
  if (a.title !== undefined) { if (!String(a.title).trim()) throw new Error('title is empty'); out.title = String(a.title).trim(); }
  if (a.team !== undefined) { const t = findTeam(a.team); if (!t) throw new Error(`unknown team "${a.team}"`); out.teamId = t.id; }
  if (a.date !== undefined) { if (!DATE.test(a.date)) throw new Error('date must be YYYY-MM-DD'); out.date = a.date; }
  for (const k of ['start', 'end']) {
    if (a[k] === undefined) continue;
    if (a[k] === '' && partial) { out[k] = ''; continue; }
    if (!TIME.test(a[k])) throw new Error(`${k} must be HH:MM`);
    out[k] = a[k];
  }
  if (out.start && out.end && out.end <= out.start) throw new Error('end must be after start');
  if (a.bucket !== undefined && a.bucket !== '') { const b = findBucket(a.bucket); if (!b) throw new Error(`unknown bucket "${a.bucket}"`); out.bucketId = b.id; }
  if (a.status !== undefined) { if (!STATUSES.includes(a.status)) throw new Error('bad status'); out.status = a.status; out.done = a.status === 'done'; }
  return out;
}

function makeExec({ ui, ch }) {
  return {
    get_schedule(a) {
      const b = a.bucket ? findBucket(a.bucket) : null;
      const items = store.all().filter((i) => (a.include_done || !i.done) && (!b || i.bucketId === b.id));
      const clashes = store.clashes().pairs.map(([x, y]) => [x.id, y.id]);
      const now = new Date();
      return {
        now: `${ymd(now)} ${hm(now)}`,
        weekday: now.toLocaleDateString('en-US', { weekday: 'long' }),
        my_team: store.teams().find((t) => t.mine)?.id || null,
        open_bucket: ui.currentBucketId() || null,
        teams: store.teams().map((t) => ({ id: t.id, code: t.code, name: name(t.name) })),
        buckets: store.buckets().map((x) => ({ id: x.id, code: x.code, name: name(x.name), deadline: x.deadline, days_left: daysUntil(x.deadline) })),
        tasks: items.sort((p, q) => `${p.date}${p.start}`.localeCompare(`${q.date}${q.start}`)).map(taskView),
        done_count: store.all().filter((i) => i.done).length,
        clashes,
        overdue: store.overdue().map((i) => i.id),
      };
    },
    add_task(a) {
      const f = fields(a, false);
      if (!f.bucketId) f.bucketId = ui.currentBucketId() || '';
      const n = store.add({ end: '', start: '', ...f });
      return { ok: true, task: taskView(n) };
    },
    update_task(a) {
      const it = store.get(a.id);
      if (!it) throw new Error(`no task with id "${a.id}"`);
      const { id, ...rest } = a;
      const f = fields(rest, true);
      const end = f.end !== undefined ? f.end : it.end;
      const start = f.start !== undefined ? f.start : it.start;
      if (start && end && end <= start) throw new Error('end must be after start');
      store.update(id, f);
      return { ok: true, task: taskView(store.get(id)) };
    },
    delete_task(a) {
      const it = store.get(a.id);
      if (!it) throw new Error(`no task with id "${a.id}"`);
      store.remove(a.id);
      return { ok: true, deleted: name(it.title) };
    },
    add_bucket(a) {
      if (!String(a.name || '').trim()) throw new Error('name is empty');
      if (!DATE.test(a.deadline)) throw new Error('deadline must be YYYY-MM-DD');
      const code = (a.code || a.name).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'PROJECT';
      const b = store.addBucket({ name: a.name.trim(), code, deadline: a.deadline });
      return { ok: true, bucket: { id: b.id, code: b.code } };
    },
    open_view(a) {
      if (!VIEWS.includes(a.view)) throw new Error('unknown view');
      const b = a.bucket ? findBucket(a.bucket) : null;
      if (a.bucket && !b) throw new Error(`unknown bucket "${a.bucket}"`);
      ui.setView(a.view, b?.id);
      return { ok: true };
    },
    buddy_emote(a) {
      if (!EMOTIONS.includes(a.emotion)) throw new Error('unknown emotion');
      if (a.emotion === 'cheer') ch.cheer(); else ch.emote(a.emotion, 3000);
      return { ok: true };
    },
  };
}

/** short human line for the console log, e.g. "add_task · Design review · 12-02 15:00" */
function actionLine(call, result) {
  const a = call.args || {};
  const bits = [a.title, a.name, a.view, a.emotion, a.status, a.date && `${a.date}${a.start ? ` ${a.start}` : ''}`]
    .filter(Boolean);
  if (call.name === 'update_task' || call.name === 'delete_task') {
    const t = result?.task?.title || result?.deleted;
    if (t) bits.unshift(t);
  }
  return `${call.name}${bits.length ? ` · ${bits.join(' · ')}` : ''}`;
}

function systemPrompt() {
  const lang = getLang() === 'ko' ? 'Korean' : 'English';
  return [
    'You are Buddy, the assistant living inside a team schedule app on the user\'s phone and PC - think of a calm, quick, slightly witty JARVIS.',
    'You manage the schedule through tools: teams, deadline buckets (cross-team projects with due dates), tasks with dates, times, status (todo, run, wait, review, done) and dependencies.',
    'A clash is two open tasks of different teams on the same day whose times overlap (a task without an end time lasts 60 minutes).',
    'Always read the schedule with get_schedule before you change anything, and use the ids it returns. Resolve relative dates ("tomorrow", "next Friday") from its "now" field.',
    'When asked to fix clashes, move the task that is easier to move (lower status, not your own team\'s critical path) to the nearest free slot and say what you moved.',
    'Delete only what the user clearly asked to delete. If a request is ambiguous (which task, which team), ask one short question instead of guessing.',
    'After changing things, use open_view to show the most relevant screen when it helps.',
    `Reply in ${lang}. Replies are shown in a small console and may be read aloud: 1-3 short sentences, no markdown, no emoji, no lists unless the user asks for a list.`,
  ].join('\n');
}

/* ───── console UI ───── */
export function initAgent({ ui, ch }) {
  const exec = makeExec({ ui, ch });
  let pref = {};
  try { pref = JSON.parse(localStorage.getItem(PREF) || '{}'); } catch { /* ignore */ }
  const st = {
    provider: pref.provider === 'gemini' ? 'gemini' : 'claude',
    voice: !!pref.voice,
    open: false,
    busy: false,
    history: [],
    server: null, // key status: { reachable, claude, gemini }
    geminiModel: pref.geminiModel || GEMINI_DEFAULT,
  };
  const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify({ provider: st.provider, voice: st.voice, geminiModel: st.geminiModel })); } catch { /* ignore */ } };

  const root = document.getElementById('agent');
  root.innerHTML = `
    <header class="ag-head">
      <span class="ag-core" aria-hidden="true"><i></i></span>
      <div class="ag-name"><b id="ag-title"></b><small id="ag-state"></small></div>
      <div class="ag-seg" role="radiogroup" id="ag-seg">
        <button type="button" role="radio" data-p="claude">Claude</button>
        <button type="button" role="radio" data-p="gemini">Gemini</button>
      </div>
      <button type="button" class="ag-ic" id="ag-voice"><svg viewBox="0 0 20 20"><path d="M3 8v4h3l4 3V5L6 8z"/><path class="w" d="M13 7.5c1 .8 1 4.2 0 5M15.5 5.5c2.2 2 2.2 7 0 9"/></svg></button>
      <button type="button" class="ag-ic" id="ag-key" hidden><svg viewBox="0 0 20 20"><circle cx="6.5" cy="13.5" r="3.5"/><path d="M9 11l7.5-7.5M13.5 6.5l2 2M15 5l2 2"/></svg></button>
      <button type="button" class="ag-ic" id="ag-clear"><svg viewBox="0 0 20 20"><path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10"/></svg></button>
      <button type="button" class="ag-ic ag-x" id="ag-close"><svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg></button>
    </header>
    <div class="ag-log" id="ag-log" aria-live="polite"></div>
    <div class="ag-chips" id="ag-chips"></div>
    <form class="ag-input" id="ag-form" autocomplete="off">
      <button type="button" class="ag-mic" id="ag-mic"><svg viewBox="0 0 20 20"><rect x="7.5" y="2.5" width="5" height="9" rx="2.5"/><path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5"/></svg></button>
      <input id="ag-text" name="q" type="text" enterkeyhint="send">
      <button type="submit" class="ag-send" id="ag-send"><svg viewBox="0 0 20 20"><path d="M3 10h12M11 5l5 5-5 5"/></svg></button>
    </form>`;
  const $ = (s) => root.querySelector(s);
  const log = $('#ag-log');
  const input = $('#ag-text');

  /* labels (re-run on language change) */
  function label() {
    const l = L();
    $('#ag-title').textContent = `BUDDY // ${l.title.toUpperCase()}`;
    $('#ag-voice').setAttribute('aria-label', l.voice);
    $('#ag-voice').setAttribute('aria-pressed', String(st.voice));
    $('#ag-clear').setAttribute('aria-label', l.clear);
    $('#ag-key').setAttribute('aria-label', l.keysTitle);
    $('#ag-key').hidden = !isApp();
    $('#ag-close').setAttribute('aria-label', l.close);
    $('#ag-mic').setAttribute('aria-label', l.mic);
    $('#ag-send').setAttribute('aria-label', l.send);
    input.placeholder = l.placeholder;
    root.querySelectorAll('#ag-seg button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.p === st.provider)));
    const ab = document.getElementById('ab-agent');
    if (ab) ab.setAttribute('aria-label', l.open);
    setState();
    chips();
  }
  function setState(mode) {
    const l = L();
    root.dataset.mode = mode || (st.busy ? 'busy' : 'idle');
    const s = mode === 'listen' ? l.listening : st.busy ? l.thinking : st.server ? l.ready : l.offline;
    $('#ag-state').textContent = `${s} · ${st.provider === 'claude' ? CLAUDE_MODEL : st.geminiModel}`;
  }
  function chips() {
    const box = $('#ag-chips');
    box.hidden = st.history.length > 0;
    box.innerHTML = L().chips.map((c) => `<button type="button">${esc(c)}</button>`).join('');
  }

  /* log lines */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function line(kind, text) {
    const el = document.createElement('div');
    el.className = `ag-line ${kind}`;
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }
  function hello() {
    log.replaceChildren();
    line('sys', L().hello);
  }

  /* key status (app: device storage, browser: dev server .env) */
  async function checkServer() {
    const k = await keyStatus();
    st.server = k.reachable ? k : null;
    setState();
    return st.server;
  }
  const niceName = (p) => (p === 'claude' ? 'Claude' : 'Gemini');
  const envName = (p) => (p === 'claude' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY');
  function providerProblem() {
    const l = L();
    if (!st.server) return l.noserver;
    // browser dev: Claude can also authenticate from an `ant auth login` profile, so only Gemini is blocked up front
    if (!st.server[st.provider] && (isApp() || st.provider === 'gemini')) return isApp() ? 'keyform' : l.nokey(niceName(st.provider), envName(st.provider));
    return null;
  }

  /* app only: enter / replace / remove API keys, stored by the backend in the device's secure storage */
  function keyForm() {
    if (!isApp()) { line('sys', L().nokey(niceName(st.provider), envName(st.provider))); return; }
    log.querySelector('.ag-keys')?.remove();
    const l = L();
    const f = document.createElement('form');
    f.className = 'ag-line ag-keys';
    f.autocomplete = 'off';
    f.innerHTML = `<b>${esc(l.keysTitle)}</b>${['claude', 'gemini'].map((p) => `
      <label>${niceName(p)} <small>${esc(st.server?.[p] ? l.keySaved : l.keyMissing)}</small>
        <input type="password" name="${p}" placeholder="${p === 'claude' ? 'sk-ant-…' : 'AIza…'}" spellcheck="false"></label>`).join('')}
      <p>${esc(l.keysNote)}</p>
      <div><button type="submit">${esc(l.keySave)}</button><button type="button" data-clear>${esc(l.keyRemove)}</button></div>`;
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        for (const p of ['claude', 'gemini']) { const v = f.elements[p].value.trim(); if (v) await setKey(p, v); }
        f.remove(); await checkServer(); line('sys', l.keyDone);
      } catch (err) { line('err', String(err?.message || err)); }
    });
    f.querySelector('[data-clear]').addEventListener('click', async () => {
      try { for (const p of ['claude', 'gemini']) await setKey(p, ''); f.remove(); await checkServer(); line('sys', l.keyCleared); } catch (err) { line('err', String(err?.message || err)); }
    });
    log.appendChild(f);
    log.scrollTop = log.scrollHeight;
    f.elements[st.provider].focus();
  }

  /* one model turn (request built in llm.js, key added by the app backend or the dev server) */
  const callModel = () => modelTurn(st.provider, { system: systemPrompt(), history: st.history, tools: TOOLS }, { geminiModel: st.geminiModel });

  /* the agent loop: model → tools → model … until it answers in text */
  async function ask(text) {
    if (st.busy || !text.trim()) return;
    if (!st.server) await checkServer();
    const problem = providerProblem();
    line('user', text);
    if (problem === 'keyform') { keyForm(); return; }
    if (problem) { line('err', problem); return; }
    st.history.push({ role: 'user', text });
    st.busy = true; setState(); chips();
    ch.emote('excited', 1600);
    const pending = line('busy', L().thinking);
    let reply = '';
    try {
      for (let step = 0; step < MAX_STEPS; step++) {
        const out = await callModel();
        if (out.stop === 'refusal') { reply = L().refusal; break; }
        st.history.push({ role: 'assistant', provider: st.provider, raw: out.raw, text: out.text || '', calls: out.calls || [] });
        if (!out.calls?.length) { reply = out.text || ''; break; }
        if (out.text) log.insertBefore(Object.assign(document.createElement('div'), { className: 'ag-line bot', textContent: out.text }), pending);
        const results = [];
        for (const c of out.calls) {
          let res; let err = false;
          try {
            const fn = exec[c.name];
            if (!fn) throw new Error(`unknown tool ${c.name}`);
            res = fn(c.args && typeof c.args === 'object' ? c.args : {});
          } catch (e) { res = { error: e.message }; err = true; }
          if (c.name !== 'get_schedule') {
            const el = document.createElement('div');
            el.className = `ag-line act${err ? ' bad' : ''}`;
            el.textContent = `${err ? 'FAIL' : 'OK'}  ${actionLine(c, res)}${err ? ` — ${res.error}` : ''}`;
            log.insertBefore(el, pending);
          }
          results.push({ id: c.id, name: c.name, content: JSON.stringify(res), error: err });
        }
        st.history.push({ role: 'tool', results });
        if (step === MAX_STEPS - 1) reply = L().limit;
      }
      pending.remove();
      if (reply) {
        line('bot', reply);
        ch.say(reply.length > 90 ? `${reply.slice(0, 88)}…` : reply, 4200);
        speak(reply);
      }
    } catch (e) {
      pending.remove();
      // a missing / rejected key gets the setup hint instead of the raw SDK error
      const msg = String(e?.message || e);
      const auth = /authentication|api[_ ]?key|401|PERMISSION_DENIED|UNAUTHENTICATED|not set/i.test(msg);
      if (auth && isApp()) { line('err', msg); keyForm(); }
      else line('err', auth ? L().nokey(niceName(st.provider), envName(st.provider)) : msg);
      // the failed user turn is dropped so the conversation stays valid for the next try
      while (st.history.length && st.history[st.history.length - 1].role !== 'user') st.history.pop();
      st.history.pop();
      ch.emote('worried', 2400);
    } finally {
      st.busy = false; setState();
    }
  }

  /* voice out */
  function speak(text) {
    if (!st.voice || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = getLang() === 'ko' ? 'ko-KR' : 'en-US';
    u.rate = 1.05;
    speechSynthesis.speak(u);
  }

  /* voice in */
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  function listen() {
    if (!Rec) { line('err', L().nomic); return; }
    if (rec) { rec.stop(); return; }
    rec = new Rec();
    rec.lang = getLang() === 'ko' ? 'ko-KR' : 'en-US';
    rec.interimResults = true;
    let finalText = '';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
      }
      input.value = finalText + interim;
    };
    rec.onerror = () => {};
    rec.onend = () => {
      rec = null;
      root.classList.remove('listening');
      setState();
      if (finalText.trim()) { input.value = ''; if (!st.voice) { st.voice = true; savePref(); label(); } ask(finalText.trim()); }
    };
    root.classList.add('listening');
    setState('listen');
    speechSynthesis?.cancel?.();
    rec.start();
  }

  /* open / close (mobile sheet; on wide screens the console is always docked) */
  function setOpen(v) {
    st.open = v;
    document.body.classList.toggle('agent-open', v);
    if (v) { checkServer(); setTimeout(() => input.focus(), 50); }
  }

  /* events */
  $('#ag-form').addEventListener('submit', (e) => { e.preventDefault(); const q = input.value; input.value = ''; ask(q); });
  $('#ag-chips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) ask(b.textContent); });
  $('#ag-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]');
    if (!b || st.busy) return;
    st.provider = b.dataset.p; savePref(); label();
    const problem = providerProblem();
    if (problem) line('err', problem);
  });
  $('#ag-voice').addEventListener('click', () => { st.voice = !st.voice; if (!st.voice) speechSynthesis?.cancel?.(); savePref(); label(); });
  $('#ag-key').addEventListener('click', async () => { await checkServer(); keyForm(); });
  $('#ag-clear').addEventListener('click', () => { if (st.busy) return; st.history = []; hello(); chips(); });
  $('#ag-close').addEventListener('click', () => setOpen(false));
  $('#ag-mic').addEventListener('click', listen);
  document.getElementById('ab-agent')?.addEventListener('click', () => setOpen(!st.open));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && st.open) setOpen(false);
    // Ctrl/Cmd+K focuses the console from anywhere
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(true); input.focus(); }
  });
  onLang(() => { label(); if (!st.history.length) hello(); });

  hello();
  label();
  checkServer();
  return { ask, open: () => setOpen(true), close: () => setOpen(false), state: st };
}
