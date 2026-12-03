// Retro window UI: title/menu bars, ERR panel, 4 views (buckets, team folders, lanes, dot map),
// forms (task, bucket, teams, settings) and the BUDDY.EXE window. All text goes through i18n.
import { store, ymd, toDate, daysUntil, addDays, STATUSES } from './schedule.js';
import { t, tx, getLang, setLang, onLang } from './i18n.js';
import { speak, stopSpeaking, ttsSupported } from './speech.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PREFS = 'glassbuddy.ui.v2';
const pad2 = (n) => String(n).padStart(2, '0');

const ICON = {
  wait: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2h8M4 14h8M5 2.5c0 3 6 3.5 6 5.5s-6 2.5-6 5.5M11 2.5c0 3-6 3.5-6 5.5s6 2.5 6 5.5"/></svg>',
  handoff: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2v6a2 2 0 0 0 2 2h7M10 7l3 3-3 3"/></svg>',
  warn: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2l6.5 12h-13z"/><path d="M8 6.5v3.5M8 12v.4"/></svg>',
  check: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7"/></svg>',
  chev: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>',
  close: '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  tab: {
    home: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="6" height="6"/><rect x="11" y="3" width="6" height="9"/><rect x="3" y="11" width="6" height="6"/><rect x="11" y="14" width="6" height="3"/></svg>',
    bucket: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14l-2 12H5z"/><path d="M7 9h6M8 12h4"/></svg>',
    folders: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 5h6l2 2h8v9H2z"/></svg>',
    lanes: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3v14M10 3v14M15 3v14"/><path d="M3.5 6h3M8.5 11h3M13.5 8h3"/></svg>',
    dots: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="5" cy="5" r="1.6"/><circle cx="10" cy="5" r="1.6"/><circle cx="15" cy="5" r="1.6"/><circle cx="5" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="15" cy="10" r="1.6"/><circle cx="5" cy="15" r="1.6"/><circle cx="10" cy="15" r="1.6"/><circle cx="15" cy="15" r="1.6"/></svg>',
  },
};
const STGLYPH = { todo: '○ ', run: '', wait: '■ ', review: '? ', done: '✓ ' };
const VIEWS = ['home', 'bucket', 'folders', 'lanes', 'dots'];

/** D-day label: D-6, D-DAY, D+1 */
export function dlabel(date, padded = false) {
  if (!date) return '—';
  const d = daysUntil(date);
  if (d === 0) return t('dday.today');
  const n = padded ? pad2(Math.abs(d)) : Math.abs(d);
  return d > 0 ? `D-${n}` : `D+${n}`;
}
export function greetingFor(h) {
  if (h >= 5 && h < 11) return t('greet.morning');
  if (h >= 11 && h < 17) return t('greet.afternoon');
  if (h >= 17 && h < 23) return t('greet.evening');
  return t('greet.night');
}

function loadPrefs() { try { return JSON.parse(localStorage.getItem(PREFS) || '{}'); } catch { return {}; } }

export function initUI({ phone, settings, onSettings, onContextChange }) {
  const p = loadPrefs();
  const state = {
    view: 'home', // the summary is always the launch screen
    bucketId: p.bucketId,
    team: p.team || 'all',
    fold: !!p.fold,
    openFolders: new Set(p.openFolders || []),
    dotCell: null,
    buddy: ['normal', 'min', 'max'].includes(p.buddy) ? p.buddy : 'normal',
    pos: p.pos || null,
  };
  const save = () => {
    try {
      localStorage.setItem(PREFS, JSON.stringify({
        view: state.view, bucketId: state.bucketId, team: state.team, fold: state.fold,
        openFolders: [...state.openFolders], buddy: state.buddy, pos: state.pos,
      }));
    } catch { /* ignore */ }
  };
  let rendererStatus = '';
  const api = {};

  /* ───── helpers ───── */
  const curBucket = () => {
    let b = store.bucket(state.bucketId);
    if (!b) {
      const list = store.buckets();
      b = list.find((x) => daysUntil(x.deadline) >= 0) || list[0];
      state.bucketId = b?.id;
    }
    return b;
  };
  const teamIndex = (id) => store.teams().findIndex((x) => x.id === id);
  const sq = (id) => `<i class="sq p${Math.max(0, teamIndex(id)) % 6}"></i>`;
  const byDue = (a, b) => Number(!!a.done) - Number(!!b.done)
    || (a.date || '9').localeCompare(b.date || '9') || (a.start || '99').localeCompare(b.start || '99');

  function card(it, clashMap, { compact = false } = {}) {
    const team = store.team(it.teamId);
    const clash = [...new Set(clashMap.get(it.id) || [])];
    const late = !it.done && it.date && daysUntil(it.date) < 0;
    const urgent = !it.done && (clash.length > 0 || late);
    const st = it.status || 'todo';
    const chips = [
      ...clash.map((tid) => `<span class="dep dep-clash">${ICON.warn}${esc(t('dep.conflict', { code: store.team(tid)?.code || '?' }))}</span>`),
      ...(it.deps || []).map((d) => {
        const code = store.team(d.team)?.code;
        if (!code) return '';
        return d.type === 'wait'
          ? `<span class="dep">${ICON.wait}${esc(t('dep.wait', { code }))}</span>`
          : `<span class="dep">${ICON.handoff}${esc(t('dep.handoff', { code }))}</span>`;
      }),
    ].join('');
    return `<article class="card${urgent ? ' urgent' : ''}${it.done ? ' done' : ''}${late ? ' late' : ''}${compact ? ' compact' : ''}" data-id="${it.id}">
      <button class="cbox" type="button" data-act="toggle" aria-pressed="${!!it.done}" aria-label="${esc(t('status.done'))}">${ICON.check}</button>
      <div class="card-main" data-act="edit" role="button" tabindex="0">
        <div class="card-top"><span class="code">${esc(team?.code || '?')}</span><span class="when">${dlabel(it.date)}${it.start ? `·${it.start}` : ''}</span></div>
        <p class="card-title">${esc(tx(it.title))}</p>
        ${chips ? `<div class="deps">${chips}</div>` : ''}
      </div>
      <button class="st st-${st}" type="button" data-act="status" aria-label="${esc(t('form.status'))}: ${esc(t(`status.${st}`))}">${STGLYPH[st]}${esc(t(`status.${st}`))}</button>
    </article>`;
  }

  /* ───── chrome: top app bar, tabs ───── */
  function renderChrome() {
    const b = curBucket();
    $('#ab-d').textContent = b ? dlabel(b.deadline) : '+';
    $('#ab-name').textContent = b ? tx(b.name) : t('bucket.new');
    $('#ab-code').textContent = b ? b.code : '';
    $('#ab-title').setAttribute('aria-label', t('bucket.switch'));
    $('#fab').setAttribute('aria-label', t('menu.new'));
    $('#ab-teams').setAttribute('aria-label', t('menu.teams'));
    $('#ab-settings').setAttribute('aria-label', t('menu.settings'));
    const err = store.clashes().pairs.length + store.overdue().length;
    $('#ab-err').setAttribute('aria-label', t('err.title', { n: err }));
    $('#ab-err').classList.toggle('hot', err > 0);
    $('#ab-err-n').textContent = err;
    $('#ab-err-n').hidden = err === 0;
    $('#tabs').innerHTML = VIEWS.map((v) => `
      <button type="button" data-act="view" data-view="${v}" class="${state.view === v ? 'active' : ''}" aria-current="${state.view === v ? 'page' : 'false'}">
        ${ICON.tab[v]}<span>${esc(t(`tab.${v}`))}</span></button>`).join('');
    phone.dataset.view = state.view;
    $('#bwin-min').setAttribute('aria-label', t('buddy.min'));
    $('#bwin-max').setAttribute('aria-label', state.buddy === 'max' ? t('buddy.restore') : t('buddy.max'));
    $('#btask').setAttribute('aria-label', t('buddy.open'));
    renderBuddyTitle();
  }
  let buddyMood = 'idle';
  let buddyName = '';
  function renderBuddyTitle() {
    $('#bwin-title').textContent = `${buddyName || t('buddy.name')} · ${t(`mood.${buddyMood}`)}`;
  }

  /* ───── view: deadline bucket ───── */
  function bucketHead(b, items) {
    const done = items.filter((i) => i.done).length;
    const pct = items.length ? Math.round((done / items.length) * 100) : 0;
    const counts = Object.fromEntries(store.teams().map((x) => [x.id, items.filter((i) => i.teamId === x.id).length]));
    const chips = [`<button type="button" class="chip${state.team === 'all' ? ' active' : ''}" data-act="team" data-team="all">${t('filter.all')}(${items.length})</button>`,
      ...store.teams().map((x) => `<button type="button" class="chip${state.team === x.id ? ' active' : ''}" data-act="team" data-team="${x.id}">
        ${sq(x.id)}${esc(tx(x.name))}${x.mine ? '★' : ''}<small>${counts[x.id]}</small></button>`)].join('');
    return `<div class="bk-head">
      <button type="button" class="bk-card" data-act="buckets" aria-label="${esc(t('bucket.switch'))}">
        <span class="dbox">${dlabel(b.deadline, true)}</span>
        <span class="bk-name">${esc(tx(b.name))}</span>
        <span class="bk-prog">${t('progress', { done, total: items.length, pct })}</span>
        <span class="bar"><i style="width:${pct}%"></i></span>
      </button>
      <div class="chips">${chips}</div>
      <div class="tools">
        <button type="button" class="tool" data-act="fold">${esc(state.fold ? t('fold.off') : t('fold.on'))}</button>
        <button type="button" class="tool" data-act="edit-bucket">${esc(t('bucket.edit'))}</button>
      </div>
    </div>`;
  }

  function viewBucket() {
    const b = curBucket();
    if (!b) return `<div class="empty-state"><button type="button" class="btn primary" data-act="new-bucket">${esc(t('bucket.new'))}</button></div>`;
    const items = store.inBucket(b.id);
    const clashMap = store.clashes().byItem;
    const shown = items.filter((i) => state.team === 'all' || i.teamId === state.team).sort(byDue);
    let list;
    if (!shown.length) list = `<p class="empty">${esc(t('empty'))}</p>`;
    else if (state.fold) {
      list = store.teams().map((x) => {
        const g = shown.filter((i) => i.teamId === x.id);
        return g.length ? `<h3 class="group">${sq(x.id)}${esc(x.code)} · ${esc(tx(x.name))}<small>${g.length}</small></h3>${g.map((i) => card(i, clashMap)).join('')}` : '';
      }).join('');
    } else list = shown.map((i) => card(i, clashMap)).join('');
    return bucketHead(b, items) + `<div class="cards">${list}</div>`;
  }

  /* ───── view: team folders ───── */
  function viewFolders() {
    const b = curBucket();
    const items = store.inBucket(b?.id);
    const clashMap = store.clashes().byItem;
    return `<div class="folders">${store.teams().map((x) => {
      const g = items.filter((i) => i.teamId === x.id).sort(byDue);
      const open = g.filter((i) => !i.done);
      const clash = g.filter((i) => clashMap.has(i.id)).length;
      const next = open.find((i) => i.date);
      const isOpen = state.openFolders.has(x.id);
      return `<section class="folder${isOpen ? ' open' : ''}">
        <button type="button" class="folder-head" data-act="folder" data-team="${x.id}" aria-expanded="${isOpen}">
          <span class="code">${esc(x.code)}</span>
          <span class="folder-name">${esc(tx(x.name))}${x.mine ? ' ★' : ''}</span>
          <span class="folder-meta">${esc(t('folder.open', { open: open.length, total: g.length }))}${next ? ` · ${esc(t('folder.next', { d: dlabel(next.date) }))}` : ''}</span>
          ${clash ? `<span class="dep dep-clash">${ICON.warn}${esc(t('folder.clash', { n: clash }))}</span>` : ''}
          <span class="chev">${ICON.chev}</span>
        </button>
        ${isOpen ? `<div class="folder-body">${g.length ? g.map((i) => card(i, clashMap, { compact: true })).join('') : `<p class="empty">${esc(t('empty'))}</p>`}</div>` : ''}
      </section>`;
    }).join('')}</div>`;
  }

  /* ───── day range for lanes / dot map ───── */
  function dayRange(items, b) {
    const today = ymd(new Date());
    const dates = items.map((i) => i.date).filter(Boolean).sort();
    const start = [today, dates[0]].filter(Boolean).sort()[0];
    const end = [b?.deadline, dates[dates.length - 1], ymd(addDays(new Date(), 6))].filter(Boolean).sort().pop();
    const out = [];
    for (let d = toDate(start); ymd(d) <= end && out.length < 21; d = addDays(d, 1)) out.push(ymd(d));
    return out;
  }
  const shortDay = (date) => { const d = toDate(date); return `${d.getMonth() + 1}/${d.getDate()}`; };

  /* ───── view: vertical lanes (team columns × days) ───── */
  function viewLanes() {
    const b = curBucket();
    const items = store.inBucket(b?.id);
    const teams = store.teams();
    const clashMap = store.clashes().byItem;
    const days = dayRange(items, b);
    const head = `<div class="ln-cell ln-corner">${esc(t('lanes.day'))}</div>${teams.map((x) => `<div class="ln-cell ln-team">${sq(x.id)}${esc(x.code)}</div>`).join('')}`;
    const rows = days.map((date) => {
      const cells = teams.map((x) => {
        const g = items.filter((i) => i.teamId === x.id && i.date === date).sort(byDue);
        return `<div class="ln-cell">${g.map((i) => {
          const alert = !i.done && (clashMap.has(i.id) || daysUntil(i.date) < 0);
          return `<button type="button" class="mini${alert ? ' alert' : ''}${i.done ? ' done' : ''}" data-act="edit-id" data-id="${i.id}">
            <span>${i.start || '--:--'}</span><b>${esc(tx(i.title))}</b></button>`;
        }).join('')}</div>`;
      }).join('');
      const isDeadline = b && date === b.deadline;
      return `<div class="ln-cell ln-day${date === ymd(new Date()) ? ' today' : ''}${isDeadline ? ' deadline' : ''}"><b>${dlabel(date)}</b><small>${shortDay(date)}</small></div>${cells}`;
    }).join('');
    return `<div class="lanes" style="--cols:${teams.length}">${head}${rows}</div>`;
  }

  /* ───── view: dot map (teams × days) ───── */
  function viewDots() {
    const b = curBucket();
    const items = store.inBucket(b?.id);
    const teams = store.teams();
    const clashMap = store.clashes().byItem;
    const days = dayRange(items, b);
    const head = `<div class="dm-cell dm-corner"></div>${days.map((d) => `<div class="dm-cell dm-day${b && d === b.deadline ? ' deadline' : ''}">${dlabel(d)}</div>`).join('')}`;
    const rows = teams.map((x) => `<div class="dm-cell dm-team">${esc(x.code)}</div>${days.map((d) => {
      const g = items.filter((i) => i.teamId === x.id && i.date === d);
      const key = `${x.id}|${d}`;
      const dots = g.map((i) => {
        const cls = i.done ? 'done' : (clashMap.has(i.id) || daysUntil(d) < 0) ? 'alert' : 'open';
        return `<i class="dot ${cls}"></i>`;
      }).join('');
      return `<button type="button" class="dm-cell dm-slot${state.dotCell === key ? ' sel' : ''}" data-act="cell" data-cell="${key}" aria-label="${esc(x.code)} ${dlabel(d)}: ${g.length}">${dots}</button>`;
    }).join('')}`).join('');
    let detail = `<p class="hint">${esc(t('dots.hint'))}</p>`;
    if (state.dotCell) {
      const [tid, d] = state.dotCell.split('|');
      const g = items.filter((i) => i.teamId === tid && i.date === d).sort(byDue);
      detail = g.length ? g.map((i) => card(i, clashMap, { compact: true })).join('') : `<p class="empty">${esc(t('empty'))}</p>`;
    }
    return `<div class="dotmap-wrap"><div class="dotmap" style="--days:${days.length}">${head}${rows}</div></div>
      <p class="legend">${esc(t('dots.legend'))}</p><div class="cards">${detail}</div>`;
  }

  /* ───── view: summary (launch screen) ───── */
  function viewHome() {
    const now = new Date();
    const today = ymd(now);
    const all = store.all();
    const { pairs, byItem } = store.clashes();
    const late = store.overdue();
    const isAlert = (i) => !i.done && (byItem.has(i.id) || (i.date && daysUntil(i.date) < 0));
    const row = (i) => `<button type="button" class="srow${i.done ? ' done' : ''}${isAlert(i) ? ' alert' : ''}" data-act="edit-id" data-id="${i.id}">
      <span class="srow-t">${i.date === today ? (i.start || '--:--') : `${dlabel(i.date)}${i.start ? ` ${i.start}` : ''}`}</span>
      <span class="code">${esc(store.team(i.teamId)?.code || '?')}</span>
      <span class="srow-title">${esc(tx(i.title))}</span>${isAlert(i) ? ICON.warn : ''}</button>`;
    const panel = (title, body, extra = '') => `<section class="spanel"><h3>${esc(title)}${extra}</h3>${body}</section>`;

    // hero: the current deadline bucket
    const b = curBucket();
    let hero = `<button type="button" class="btn primary" data-act="new-bucket">${esc(t('bucket.new'))}</button>`;
    if (b) {
      const items = store.inBucket(b.id);
      const done = items.filter((i) => i.done).length;
      const pct = items.length ? Math.round((done / items.length) * 100) : 0;
      const counts = Object.fromEntries(STATUSES.map((s) => [s, items.filter((i) => (i.status || 'todo') === s).length]));
      hero = `<button type="button" class="hero" data-act="open-bucket" data-bucket="${b.id}" aria-label="${esc(t('home.openBucket'))}">
          <span class="hero-d">${dlabel(b.deadline, true)}</span>
          <span class="hero-name"><b>${esc(tx(b.name))}</b><small>${esc(b.code)} · ${shortDay(b.deadline)}</small></span>
          <span class="hero-prog">${t('progress', { done, total: items.length, pct })}</span>
          <span class="bar"><i style="width:${pct}%"></i></span>
        </button>
        <div class="sbar" role="img" aria-label="${esc(t('home.status'))}">${STATUSES.map((s) => (counts[s] ? `<i class="sb-${s}" style="flex:${counts[s]}"></i>` : '')).join('')}</div>
        <div class="slegend">${STATUSES.map((s) => `<span><i class="sb-${s}"></i>${esc(t(`status.${s}`))} <b>${counts[s]}</b></span>`).join('')}</div>`;
    }

    // tiles: issues + due today
    const dueToday = all.filter((i) => i.date === today).sort(byDue);
    const alertN = pairs.length + late.length;
    const tiles = `<div class="tiles">
      <button type="button" class="tile${alertN ? ' hot' : ''}" data-act="err">
        <small>${esc(t('home.alerts'))}</small><b>${alertN}</b>
        <span>${alertN ? `${esc(t('home.clashes'))} ${pairs.length} · ${esc(t('home.late'))} ${late.length}` : esc(t('home.allClear'))}</span>
      </button>
      <div class="tile">
        <small>${esc(t('home.todayCount'))}</small><b>${dueToday.filter((i) => !i.done).length}</b>
        <span>${t('progress', { done: dueToday.filter((i) => i.done).length, total: dueToday.length, pct: dueToday.length ? Math.round((dueToday.filter((i) => i.done).length / dueToday.length) * 100) : 0 })}</span>
      </div>
    </div>`;

    // today + up next
    const todayHtml = dueToday.length ? `<div class="slist">${dueToday.map(row).join('')}</div>` : `<p class="empty">${esc(t('home.todayEmpty'))}</p>`;
    const next = all.filter((i) => !i.done && i.date && i.start && i.date > today).sort(byDue).slice(0, 4);
    const nextHtml = next.length ? `<div class="slist">${next.map(row).join('')}</div>` : `<p class="empty">${esc(t('home.nextEmpty'))}</p>`;

    // open work by team (all buckets)
    const loads = store.teams().map((x) => ({
      x,
      open: all.filter((i) => i.teamId === x.id && !i.done).length,
      clash: all.filter((i) => i.teamId === x.id && byItem.has(i.id)).length,
    }));
    const max = Math.max(1, ...loads.map((l) => l.open));
    const loadHtml = `<div class="loads">${loads.map(({ x, open, clash }) => `<div class="lrow">
      <span class="code">${esc(x.code)}</span>
      <span class="lbar"><i style="width:${(open / max) * 100}%"></i></span>
      <b>${open}</b>${clash ? `<span class="lclash" title="${esc(t('home.clashes'))}">${ICON.warn}${clash}</span>` : '<span class="lclash"></span>'}
    </div>`).join('')}</div>`;

    // bottlenecks: which teams others are waiting on
    const waits = new Map();
    all.filter((i) => !i.done).forEach((i) => (i.deps || []).filter((d) => d.type === 'wait').forEach((d) => {
      const e = waits.get(d.team) || { n: 0, from: new Set() };
      e.n += 1; e.from.add(store.team(i.teamId)?.code);
      waits.set(d.team, e);
    }));
    const blockers = [...waits.entries()].filter(([id]) => store.team(id)).sort((a, b2) => b2[1].n - a[1].n).slice(0, 3);
    const blockHtml = blockers.length ? `<div class="slist">${blockers.map(([id, e]) => `<div class="block-row">
      <span class="code">${esc(store.team(id).code)}</span>
      <span>${esc(t('home.blockerRow', { n: e.n }))}</span>
      <span class="from">${ICON.wait}${[...e.from].filter(Boolean).map(esc).join(' ')}</span></div>`).join('')}</div>`
      : `<p class="empty">${esc(t('home.blockersEmpty'))}</p>`;

    // all buckets
    const bucketHtml = `<div class="slist">${store.buckets().map((x) => {
      const n = store.inBucket(x.id); const d = n.filter((i) => i.done).length;
      return `<button type="button" class="bkrow${x.id === b?.id ? ' active' : ''}" data-act="open-bucket" data-bucket="${x.id}">
        <span class="dbox">${dlabel(x.deadline, true)}</span><span class="bkrow-name">${esc(tx(x.name))}</span>
        <span class="minibar"><i style="width:${n.length ? (d / n.length) * 100 : 0}%"></i></span><small>${d}/${n.length}</small></button>`;
    }).join('')}</div>`;

    return `<div class="home">${hero}${tiles}
      ${panel(t('home.today'), todayHtml, `<small>${shortDay(today)}</small>`)}
      ${panel(t('home.next'), nextHtml)}
      ${panel(t('home.load'), loadHtml)}
      ${panel(t('home.blockers'), blockHtml)}
      ${panel(t('home.buckets'), bucketHtml)}
    </div>`;
  }

  function renderContent() {
    const html = { home: viewHome, bucket: viewBucket, folders: viewFolders, lanes: viewLanes, dots: viewDots }[state.view]();
    $('#content').innerHTML = html;
  }

  function renderAll() { renderChrome(); renderContent(); applyBuddy(); onContextChange?.(); }

  /* ───── buddy dock ───── */
  // 'normal' = top hero briefing on home / docked strip above tabs on other views,
  // 'max' = large overlay window, 'min' = round button.
  // The old dragged position (state.pos) stays untouched in storage for backwards compatibility.
  const bwin = $('#bwin');
  const contentEl = $('#content');
  const tabsEl = $('#tabs');
  function applyBuddy() {
    // Move the existing #bwin node so DOM/focus order matches the visual layout (WCAG 2.4.3)
    // without recreating the canvas/WebGL context. Only move when the slot actually changes.
    const anchor = state.view === 'home' ? contentEl : tabsEl;
    if (bwin.nextElementSibling !== anchor) phone.insertBefore(bwin, anchor);
    phone.classList.toggle('buddy-min', state.buddy === 'min');
    phone.classList.toggle('buddy-max', state.buddy === 'max');
    phone.classList.toggle('buddy-hidden', !!settings.hidden);
    $('#btask').hidden = !(state.buddy === 'min' && !settings.hidden);
  }
  function setBuddy(mode) { state.buddy = mode; save(); applyBuddy(); renderChrome(); onContextChange?.(); }
  $('#bwin-min').addEventListener('click', () => setBuddy('min'));
  $('#bwin-max').addEventListener('click', () => setBuddy(state.buddy === 'max' ? 'normal' : 'max'));
  $('#btask').addEventListener('click', () => setBuddy('normal'));

  /* ───── modal ───── */
  const modal = $('#modal');
  const mcard = $('#modal-card');
  function openModal(title, body) {
    mcard.innerHTML = `<div class="mc-bar"><span>${esc(title)}</span><button type="button" data-close aria-label="${esc(t('err.close'))}">${ICON.close}</button></div><div class="mc-body">${body}</div>`;
    modal.hidden = false;
    setTimeout(() => mcard.querySelector('input:not([type=checkbox]):not([type=radio]), select, button.primary')?.focus(), 50);
  }
  const closeModal = () => { modal.hidden = true; mcard.innerHTML = ''; };
  modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  const teamOptions = (sel) => store.teams().map((x) => `<option value="${x.id}"${x.id === sel ? ' selected' : ''}>${esc(x.code)} · ${esc(tx(x.name))}</option>`).join('');
  const teamToggles = (name, selected) => store.teams().map((x) => `<label class="tog"><input type="checkbox" name="${name}" value="${x.id}"${selected.includes(x.id) ? ' checked' : ''}><span>${esc(x.code)}</span></label>`).join('');
  /** keep {ko,en} titles when the user didn't change the visible text */
  const keepI18n = (orig, typed) => (orig && typeof orig === 'object' && typed === tx(orig) ? orig : typed);

  function taskForm(item, defaults = {}) {
    const d = { teamId: store.teams().find((x) => x.mine)?.id || store.teams()[0]?.id, bucketId: curBucket()?.id || '', date: ymd(new Date()), status: 'todo', ...defaults };
    const it = item || {};
    const waits = (it.deps || []).filter((x) => x.type === 'wait').map((x) => x.team);
    const hands = (it.deps || []).filter((x) => x.type === 'handoff').map((x) => x.team);
    openModal(item ? t('form.editTask') : t('form.newTask'), `
      <form id="f-task" class="form">
        <label class="field"><span>${esc(t('form.title'))}</span><input class="input" name="title" required maxlength="80" value="${esc(tx(it.title))}"></label>
        <div class="row2">
          <label class="field"><span>${esc(t('form.team'))}</span><select class="input" name="teamId">${teamOptions(it.teamId || d.teamId)}</select></label>
          <label class="field"><span>${esc(t('form.status'))}</span><select class="input" name="status">${STATUSES.map((s) => `<option value="${s}"${(it.status || d.status) === s ? ' selected' : ''}>${esc(t(`status.${s}`))}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>${esc(t('form.bucket'))}</span><select class="input" name="bucketId"><option value="">${esc(t('form.noBucket'))}</option>${store.buckets().map((b) => `<option value="${b.id}"${(it.bucketId ?? d.bucketId) === b.id ? ' selected' : ''}>${esc(tx(b.name))} · ${dlabel(b.deadline)}</option>`).join('')}</select></label>
        <div class="row3">
          <label class="field"><span>${esc(t('form.due'))}</span><input class="input" type="date" name="date" value="${esc(it.date ?? d.date)}"></label>
          <label class="field"><span>${esc(t('form.start'))}</span><input class="input" type="time" name="start" value="${esc(it.start || '')}"></label>
          <label class="field"><span>${esc(t('form.end'))}</span><input class="input" type="time" name="end" value="${esc(it.end || '')}"></label>
        </div>
        <div class="field"><span>${esc(t('form.waits'))}</span><div class="togs">${teamToggles('wait', waits)}</div></div>
        <div class="field"><span>${esc(t('form.handoffs'))}</span><div class="togs">${teamToggles('handoff', hands)}</div></div>
        <div class="actions">
          ${item ? `<button type="button" class="btn danger" data-act="delete-task">${esc(t('form.delete'))}</button>` : ''}
          <span class="spacer"></span>
          <button type="button" class="btn" data-close>${esc(t('form.cancel'))}</button>
          <button type="submit" class="btn primary">${esc(t('form.save'))}</button>
        </div>
      </form>`);
    const f = $('#f-task');
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      const title = String(fd.get('title') || '').trim();
      if (!title) return;
      const teamId = fd.get('teamId');
      const deps = [
        ...fd.getAll('wait').filter((x) => x !== teamId).map((team) => ({ type: 'wait', team })),
        ...fd.getAll('handoff').filter((x) => x !== teamId).map((team) => ({ type: 'handoff', team })),
      ];
      let start = fd.get('start'); let end = fd.get('end');
      if (end && start && end <= start) end = '';
      const status = fd.get('status');
      const data = { title: keepI18n(it.title, title), teamId, bucketId: fd.get('bucketId'), date: fd.get('date'), start, end, status, done: status === 'done', deps };
      if (item) store.update(item.id, data); else store.add(data);
      closeModal();
    });
    f.querySelector('[data-act="delete-task"]')?.addEventListener('click', () => { store.remove(item.id); closeModal(); });
  }

  function bucketForm(bucket) {
    const b = bucket || {};
    openModal(bucket ? t('form.editBucket') : t('form.newBucket'), `
      <form id="f-bucket" class="form">
        <label class="field"><span>${esc(t('form.bucketName'))}</span><input class="input" name="name" required maxlength="40" value="${esc(tx(b.name))}"></label>
        <div class="row2">
          <label class="field"><span>${esc(t('form.bucketCode'))}</span><input class="input mono" name="code" required maxlength="24" value="${esc(b.code || '')}" placeholder="PROJECT_X"></label>
          <label class="field"><span>${esc(t('form.deadline'))}</span><input class="input" type="date" name="deadline" required value="${esc(b.deadline || ymd(addDays(new Date(), 7)))}"></label>
        </div>
        <div class="actions">
          ${bucket ? `<button type="button" class="btn danger" data-act="delete-bucket">${esc(t('form.delete'))}</button>` : ''}
          <span class="spacer"></span>
          <button type="button" class="btn" data-close>${esc(t('form.cancel'))}</button>
          <button type="submit" class="btn primary">${esc(t('form.save'))}</button>
        </div>
      </form>`);
    const f = $('#f-bucket');
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      const data = {
        name: keepI18n(b.name, String(fd.get('name')).trim()),
        code: String(fd.get('code')).trim().toUpperCase().replace(/\s+/g, '_'),
        deadline: fd.get('deadline'),
      };
      if (bucket) store.updateBucket(bucket.id, data);
      else { const n = store.addBucket(data); state.bucketId = n.id; save(); }
      closeModal();
      renderAll();
    });
    f.querySelector('[data-act="delete-bucket"]')?.addEventListener('click', () => {
      const n = store.inBucket(bucket.id).length;
      if (confirm(t('form.confirmBucket', { name: tx(bucket.name), n }))) { store.removeBucket(bucket.id); state.bucketId = null; closeModal(); renderAll(); }
    });
  }

  function bucketPicker() {
    openModal(t('bucket.switch'), `<div class="picker">${store.buckets().map((b) => {
      const n = store.inBucket(b.id);
      return `<button type="button" class="pick${b.id === state.bucketId ? ' active' : ''}" data-act="pick-bucket" data-bucket="${b.id}">
        <span class="dbox">${dlabel(b.deadline, true)}</span><span><b>${esc(tx(b.name))}</b><small>${esc(b.code)} · ${n.filter((i) => i.done).length}/${n.length}</small></span></button>`;
    }).join('')}<button type="button" class="btn" data-act="new-bucket">${esc(t('bucket.new'))}</button></div>`);
  }

  function teamsModal() {
    const rows = store.teams().map((x) => `<div class="team-row" data-team="${x.id}">
      ${sq(x.id)}
      <input class="input mono code-in" name="code" maxlength="5" value="${esc(x.code)}" aria-label="${esc(t('teams.code'))}">
      <input class="input" name="name" maxlength="20" value="${esc(tx(x.name))}" aria-label="${esc(t('teams.name'))}">
      <label class="star" title="${esc(t('teams.mine'))}"><input type="radio" name="mine" ${x.mine ? 'checked' : ''}><span>★</span></label>
      <button type="button" class="icon-btn" data-act="del-team" aria-label="${esc(t('form.delete'))}">${ICON.close}</button>
    </div>`).join('');
    openModal(t('teams.title'), `<div class="teams">${rows}</div>
      <form id="f-team" class="team-row add">
        <input class="input mono code-in" name="code" maxlength="5" placeholder="QA" required aria-label="${esc(t('teams.code'))}">
        <input class="input" name="name" maxlength="20" placeholder="${esc(t('teams.name'))}" required aria-label="${esc(t('teams.name'))}">
        <button type="submit" class="btn primary">${esc(t('teams.add'))}</button>
      </form>`);
    mcard.querySelectorAll('.teams .team-row').forEach((row) => {
      const id = row.dataset.team;
      row.addEventListener('change', (e) => {
        const team = store.team(id);
        if (e.target.name === 'code') store.updateTeam(id, { code: e.target.value.trim().toUpperCase() || team.code });
        if (e.target.name === 'name') store.updateTeam(id, { name: keepI18n(team.name, e.target.value.trim()) || team.name });
        if (e.target.name === 'mine') store.updateTeam(id, { mine: true });
      });
      row.querySelector('[data-act="del-team"]').addEventListener('click', () => {
        const team = store.team(id);
        const n = store.all().filter((i) => i.teamId === id).length;
        if (confirm(t('teams.confirmDelete', { name: tx(team.name), n }))) { store.removeTeam(id); teamsModal(); }
      });
    });
    $('#f-team').addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      store.addTeam({ code: String(fd.get('code')).trim().toUpperCase(), name: String(fd.get('name')).trim() });
      teamsModal();
    });
  }

  function settingsModal() {
    const seg = (name, value, opts) => `<div class="seg">${opts.map(([v, label]) => `<label><input type="radio" name="${name}" value="${v}"${v === value ? ' checked' : ''}><span>${esc(label)}</span></label>`).join('')}</div>`;
    openModal(t('settings.title'), `<form id="f-settings" class="form">
      <div class="field"><span>${esc(t('settings.lang'))}</span>${seg('lang', getLang(), [['ko', '한국어'], ['en', 'English']])}</div>
      <div class="field"><span>${esc(t('settings.buddy'))}</span>${seg('hidden', settings.hidden ? 'hide' : 'show', [['show', t('settings.show')], ['hide', t('settings.hide')]])}</div>
      <div class="field"><span>${esc(t('settings.style'))}</span>${seg('renderer', settings.renderer, [['sprite', t('settings.sprite')], ['live2d', 'Live2D']])}</div>
      <div class="field"><span>${esc(t('settings.voice'))}</span>${ttsSupported
        ? `${seg('tts', settings.tts ? 'on' : 'off', [['on', t('settings.on')], ['off', t('settings.off')]])}<small class="hint">${esc(t('settings.voiceHint'))}</small>`
        : `<small class="hint">${esc(t('settings.noVoice'))}</small>`}</div>
      <div class="field"><span>${esc(t('settings.model'))}</span><div class="row-in"><input class="input mono" name="modelUrl" value="${esc(settings.modelUrl || '')}"><button type="button" class="btn" data-act="load-model">${esc(t('settings.load'))}</button></div>
        <small class="hint" id="rs-line">${esc(rendererStatus)}</small></div>
      <div class="actions"><button type="button" class="btn danger" data-act="reset">${esc(t('settings.reset'))}</button></div>
    </form>`);
    const f = $('#f-settings');
    f.addEventListener('change', (e) => {
      if (e.target.name === 'lang') { setLang(e.target.value); settingsModal(); }
      if (e.target.name === 'hidden') { onSettings({ hidden: e.target.value === 'hide' }); toast(e.target.value === 'hide' ? t('toast.hidden') : t('toast.shown')); renderAll(); }
      if (e.target.name === 'renderer') onSettings({ renderer: e.target.value });
      if (e.target.name === 'tts') {
        const on = e.target.value === 'on';
        onSettings({ tts: on });
        // speaking right away, inside this tap, also unlocks speech in browsers that need a gesture
        if (on) speak(t('settings.voiceTest'), { pitch: 1.2, recheck: true }); else stopSpeaking();
      }
    });
    f.querySelector('[data-act="load-model"]').addEventListener('click', () => onSettings({ renderer: 'live2d', modelUrl: f.modelUrl.value.trim() }));
    f.querySelector('[data-act="reset"]').addEventListener('click', () => { if (confirm(t('settings.confirmReset'))) { store.reset(); state.bucketId = null; closeModal(); } });
  }

  function errModal() {
    const { pairs } = store.clashes();
    const late = store.overdue();
    const fmt = (i) => `${dlabel(i.date)}${i.start ? `·${i.start}` : ''}`;
    const rows = [
      ...pairs.map(([a, b]) => `<button type="button" class="err-row" data-act="edit-id" data-id="${a.id}">${ICON.warn}<span>${esc(t('err.conflict', { a: store.team(a.teamId)?.code, b: store.team(b.teamId)?.code, when: fmt(a) }))}<small>${esc(tx(a.title))} / ${esc(tx(b.title))}</small></span></button>`),
      ...late.map((i) => `<button type="button" class="err-row" data-act="edit-id" data-id="${i.id}">${ICON.warn}<span>${esc(t('err.overdue', { title: tx(i.title) }))}<small>${esc(store.team(i.teamId)?.code)} · ${fmt(i)}</small></span></button>`),
    ];
    openModal(t('err.title', { n: rows.length }), rows.length ? `<div class="errs">${rows.join('')}</div>` : `<p class="empty">${esc(t('err.none'))}</p>`);
  }

  /* ───── one delegated click handler ───── */
  phone.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const id = el.closest('[data-id]')?.dataset.id;
    switch (act) {
      case 'toggle': store.toggle(id); break;
      case 'status': store.cycleStatus(id); { const it = store.get(id); toast(t('toast.status', { title: tx(it.title), status: t(`status.${it.status}`) }), 1400); } break;
      case 'edit': case 'edit-id': closeModal(); taskForm(store.get(id || el.dataset.id)); break;
      case 'view': state.view = el.dataset.view; save(); renderAll(); $('#content').scrollTop = 0; break;
      case 'team': state.team = el.dataset.team; save(); renderContent(); break;
      case 'fold': state.fold = !state.fold; save(); renderContent(); break;
      case 'folder': { const tid = el.dataset.team; state.openFolders.has(tid) ? state.openFolders.delete(tid) : state.openFolders.add(tid); save(); renderContent(); break; }
      case 'cell': state.dotCell = state.dotCell === el.dataset.cell ? null : el.dataset.cell; renderContent(); break;
      case 'buckets': bucketPicker(); break;
      case 'open-bucket': state.bucketId = el.dataset.bucket; state.view = 'bucket'; state.dotCell = null; save(); renderAll(); $('#content').scrollTop = 0; break;
      case 'pick-bucket': state.bucketId = el.dataset.bucket; state.dotCell = null; save(); closeModal(); renderAll(); break;
      case 'new-bucket': closeModal(); bucketForm(null); break;
      case 'edit-bucket': bucketForm(curBucket()); break;
      case 'new': taskForm(null, state.team !== 'all' ? { teamId: state.team } : {}); break;
      case 'teams': teamsModal(); break;
      case 'settings': settingsModal(); break;
      case 'quiet': onSettings({ hidden: !settings.hidden }); toast(settings.hidden ? t('toast.hidden') : t('toast.shown'), 1600); renderAll(); break;
      case 'err': errModal(); break;
      default: break;
    }
  });
  phone.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-act="edit"]')) { e.preventDefault(); e.target.click(); }
  });

  /* ───── toast ───── */
  const toastEl = $('#toast');
  let toastTimer;
  function toast(msg, ms = 2600) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  store.subscribe(() => renderAll());
  onLang(() => renderAll());
  setInterval(renderChrome, 60_000);
  renderAll();

  return Object.assign(api, {
    toast,
    renderAll,
    // used by the agent: switch tab / bucket like a user tap would
    setView(view, bucketId) {
      if (VIEWS.includes(view)) state.view = view;
      if (bucketId && store.bucket(bucketId)) state.bucketId = bucketId;
      state.dotCell = null; save(); renderAll(); $('#content').scrollTop = 0;
    },
    currentBucketId: () => curBucket()?.id,
    setRendererStatus(text) { rendererStatus = text; const l = $('#rs-line'); if (l) l.textContent = text; },
    setBuddyTitle(emotion) { buddyMood = emotion; renderBuddyTitle(); },
    setBuddyName(name) { buddyName = name; renderBuddyTitle(); },
  });
}
