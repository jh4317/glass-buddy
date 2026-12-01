// Store: teams, cross-team deadline buckets (projects), tasks with status + dependencies.
// Clashes are computed, never stored. Everything lives on this device (localStorage).
const KEY = 'glassbuddy.data.v3';
export const STATUSES = ['todo', 'run', 'wait', 'review', 'done'];
const DEFAULT_MIN = 60; // a task with a start but no end blocks 60 minutes

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export function toDate(date, time = '00:00') {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = (time || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, h, mi);
}
export function addDays(date, n) {
  const d = typeof date === 'string' ? toDate(date) : new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}
/** whole days from today to `date` (negative = past) */
export function daysUntil(date) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((toDate(date) - t) / 86400000);
}
const mins = (time) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const uid = () => Math.random().toString(36).slice(2, 10);

/* ───── demo data (titles carry both languages until edited) ───── */
function seed() {
  const now = new Date();
  const day = (o) => ymd(addDays(now, o));
  const teams = [
    { id: 'pln', code: 'PLN', name: { ko: '기획', en: 'Planning' }, mine: true },
    { id: 'dsn', code: 'DSN', name: { ko: '디자인', en: 'Design' } },
    { id: 'dev', code: 'DEV', name: { ko: '개발', en: 'Dev' } },
    { id: 'mkt', code: 'MKT', name: { ko: '마케팅', en: 'Marketing' } },
    { id: 'ops', code: 'OPS', name: { ko: '운영', en: 'Operations' } },
    { id: 'av', code: 'AV', name: { ko: '음향·영상', en: 'AV' } },
  ];
  const summit = { id: uid(), code: '2026_TECH_SUMMIT', name: { ko: '코리아 테크 서밋', en: 'Korea Tech Summit' }, deadline: day(6) };
  const film = { id: uid(), code: 'LAUNCH_FILM', name: { ko: '신제품 런칭 영상', en: 'Launch film' }, deadline: day(13) };
  const T = (ko, en, teamId, bucket, d, start, extra = {}) => ({
    title: { ko, en }, teamId, bucketId: bucket.id, date: day(d), start, end: '', status: 'todo', deps: [], ...extra,
  });
  const w = (team) => ({ type: 'wait', team });
  const h = (team) => ({ type: 'handoff', team });
  const items = [
    T('연사 계약서 회수', 'Collect speaker contracts', 'pln', summit, -1, '12:00'),
    T('세션 타임테이블 최종 확정', 'Finalize session timetable', 'pln', summit, 0, '17:00', { status: 'run', deps: [h('dsn')] }),
    T('연사 소개 슬라이드 템플릿', 'Speaker intro slide template', 'dsn', summit, 1, '18:00', { status: 'run', deps: [w('pln'), h('av')] }),
    T('등록 데스크 스캐너 12대 네트워크 점검', 'Network check: 12 registration scanners', 'ops', summit, 1, '16:00', { status: 'review', deps: [w('dev')] }),
    T('공식 웹사이트 메인 배너·연사 페이지 배포', 'Ship site banner & speaker pages', 'dev', summit, 2, '13:00', { status: 'wait', deps: [w('dsn'), h('mkt')] }),
    T('현수막·포토월·네임택 인쇄소 최종 발주', 'Final print order: banners, photo wall, name tags', 'ops', summit, 2, '15:00', { status: 'wait', deps: [w('dsn')] }),
    T('사전등록자 리마인드 메일 발송', 'Reminder email to pre-registrants', 'mkt', summit, 3, '10:00', { deps: [w('dev')] }),
    T('무대 LED 콘텐츠 송출 테스트', 'Stage LED playback test', 'av', summit, 3, '10:00', { deps: [w('dsn')] }),
    T('행사장 사인물 최종 시안', 'Venue signage final draft', 'dsn', summit, 4, '11:00', { status: 'done', done: true }),
    T('등록 QR 체크인 앱 부하 테스트', 'Check-in QR app load test', 'dev', summit, 4, '20:00', { deps: [h('ops')] }),
    T('등록 부스·케이터링 세팅 및 동선 리허설', 'Booth & catering setup, flow rehearsal', 'ops', summit, 5, '14:00', { status: 'run', deps: [w('av')] }),
    T('메인 홀 음향 하울링 테스트 (정숙 필요)', 'Main hall feedback test (quiet needed)', 'av', summit, 5, '14:00', { status: 'review' }),
    T('SNS 라이브 송출', 'SNS live stream', 'mkt', summit, 6, '09:00', { deps: [w('av')] }),
    T('런칭 영상 스토리보드', 'Launch film storyboard', 'dsn', film, 3, '15:00', { deps: [w('pln')] }),
    T('촬영 장소 섭외', 'Book filming location', 'pln', film, 5, '11:00'),
    T('촬영 장비 체크리스트', 'Camera gear checklist', 'av', film, 8, '10:00', { deps: [w('pln')] }),
    T('티저 카피 작성', 'Teaser copywriting', 'mkt', film, 10, '14:00', { deps: [w('dsn'), h('dev')] }),
  ];
  // one task a few minutes out so the reminder can be seen right away
  const soon = new Date(now.getTime() + 12 * 60000);
  if (ymd(soon) === ymd(now)) items.push(T('운영팀 스탠드업', 'Ops stand-up', 'ops', summit, 0, hm(soon), { status: 'todo' }));
  return {
    teams,
    buckets: [summit, film],
    items: items.map((i) => ({ id: uid(), done: false, ...i })),
  };
}

/* ───── persistence ───── */
function persist() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage unavailable */ } }
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && Array.isArray(d.items) && Array.isArray(d.teams) && Array.isArray(d.buckets)) return d;
  } catch { /* fall through */ }
  return seed();
}
let data = load();
persist();
const subs = new Set();
function commit(kind, item) { persist(); subs.forEach((fn) => fn(kind, item)); }

export const store = {
  /* teams */
  teams: () => data.teams.slice(),
  team: (id) => data.teams.find((t) => t.id === id),
  addTeam(t) { const n = { id: uid(), ...t }; data.teams.push(n); commit('team', n); return n; },
  updateTeam(id, patch) {
    const t = this.team(id); if (!t) return;
    if (patch.mine) data.teams.forEach((x) => { x.mine = false; });
    Object.assign(t, patch); commit('team', t);
  },
  removeTeam(id) {
    data.teams = data.teams.filter((t) => t.id !== id);
    data.items = data.items.filter((i) => i.teamId !== id);
    data.items.forEach((i) => { i.deps = (i.deps || []).filter((d) => d.team !== id); });
    commit('team');
  },

  /* buckets (cross-team deadlines) */
  buckets: () => data.buckets.slice().sort((a, b) => a.deadline.localeCompare(b.deadline)),
  bucket: (id) => data.buckets.find((b) => b.id === id),
  addBucket(b) { const n = { id: uid(), ...b }; data.buckets.push(n); commit('bucket', n); return n; },
  updateBucket(id, patch) { const b = this.bucket(id); if (!b) return; Object.assign(b, patch); commit('bucket', b); },
  removeBucket(id) {
    data.buckets = data.buckets.filter((b) => b.id !== id);
    data.items.forEach((i) => { if (i.bucketId === id) i.bucketId = ''; });
    commit('bucket');
  },

  /* items */
  all: () => data.items.slice(),
  get: (id) => data.items.find((i) => i.id === id),
  inBucket: (bucketId) => data.items.filter((i) => (bucketId ? i.bucketId === bucketId : true)),
  add(it) { const n = { id: uid(), done: false, status: 'todo', deps: [], end: '', ...it }; data.items.push(n); commit('add', n); return n; },
  update(id, patch) { const it = this.get(id); if (!it) return; Object.assign(it, patch); commit('update', it); },
  remove(id) { const it = this.get(id); data.items = data.items.filter((i) => i.id !== id); commit('remove', it); },
  toggle(id) {
    const it = this.get(id); if (!it) return;
    it.done = !it.done;
    it.status = it.done ? 'done' : (it.status === 'done' ? 'todo' : it.status);
    commit('toggle', it);
  },
  /** cycle todo → run → wait → review → done → todo */
  cycleStatus(id) {
    const it = this.get(id); if (!it) return;
    it.status = STATUSES[(STATUSES.indexOf(it.status || 'todo') + 1) % STATUSES.length];
    it.done = it.status === 'done';
    commit(it.done ? 'toggle' : 'status', it);
  },

  /* derived */
  /** clashes: open tasks of different teams whose time windows overlap on the same day */
  clashes() {
    const timed = data.items.filter((i) => !i.done && i.date && i.start);
    const byItem = new Map();
    const pairs = [];
    for (let a = 0; a < timed.length; a++) {
      for (let b = a + 1; b < timed.length; b++) {
        const x = timed[a]; const y = timed[b];
        if (x.date !== y.date || x.teamId === y.teamId) continue;
        const xs = mins(x.start); const xe = x.end ? mins(x.end) : xs + DEFAULT_MIN;
        const ys = mins(y.start); const ye = y.end ? mins(y.end) : ys + DEFAULT_MIN;
        if (xs < ye && ys < xe) {
          pairs.push([x, y]);
          byItem.set(x.id, [...(byItem.get(x.id) || []), y.teamId]);
          byItem.set(y.id, [...(byItem.get(y.id) || []), x.teamId]);
        }
      }
    }
    return { pairs, byItem };
  },
  overdue() { return data.items.filter((i) => !i.done && i.date && daysUntil(i.date) < 0); },
  nextUpcoming(now = new Date()) {
    return data.items.filter((i) => !i.done && i.date && i.start && toDate(i.date, i.start) >= now)
      .sort((a, b) => toDate(a.date, a.start) - toDate(b.date, b.start))[0];
  },

  reset() { data = seed(); commit('reset'); },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
};
