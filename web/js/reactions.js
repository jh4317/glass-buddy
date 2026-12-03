// Schedule-aware reactions: clashes, bucket deadlines, upcoming starts, overdue work.
import { ymd, toDate, daysUntil } from './schedule.js';
import { t, tx, onLang } from './i18n.js';
import { dlabel, greetingFor } from './ui.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const COOLDOWN = 40_000;
export const isNight = (d = new Date()) => d.getHours() >= 23 || d.getHours() < 5;

/** Build a concise spoken schedule briefing for the home buddy hero. */
export function buildBriefing(store, bucket, now = new Date()) {
  const today = ymd(now);
  const g = greetingFor(now.getHours());
  const open = store.all().filter((i) => !i.done);
  if (!open.length) return t('brief.leadClear', { g });

  const dueTodayOpen = open.filter((i) => i.date === today).length;
  let lead;
  if (bucket) {
    const left = store.inBucket(bucket.id).filter((i) => !i.done).length;
    const vars = { g, name: tx(bucket.name), d: dlabel(bucket.deadline), today: dueTodayOpen, left };
    lead = dueTodayOpen ? t('brief.leadToday', vars) : t('brief.leadBucket', vars);
  } else {
    lead = t('brief.leadOpen', { g, open: open.length });
  }

  const clashes = store.clashes().pairs.length;
  const late = store.overdue().length;
  let detail;
  if (clashes && late) detail = t('brief.alertsBoth', { clashes, late });
  else if (clashes) detail = t('brief.alertsClash', { clashes });
  else if (late) detail = t('brief.alertsLate', { late });
  else {
    const next = store.nextUpcoming(now);
    if (next) {
      const when = next.date === today ? next.start : `${dlabel(next.date)} ${next.start}`;
      detail = t('brief.next', { when, title: tx(next.title) });
    } else {
      detail = t('brief.smooth');
    }
  }
  return `${lead} ${detail}`;
}

export function startReactions(ch, store, { getBucket } = {}) {
  const told = new Set();
  let lastSpeak = 0;
  let lastClash = -1;

  function refreshBriefing(now = new Date()) {
    const text = buildBriefing(store, getBucket?.(), now);
    ch.setBriefing(text);
    return text;
  }

  function speak(emotion, text, { force = false, ms = 4200, motion, isBriefing = false } = {}) {
    if (!force && Date.now() - lastSpeak < COOLDOWN) return false;
    lastSpeak = Date.now();
    ch.emote(emotion, ms);
    if (motion) ch.motion(motion);
    ch.say(text, ms, { isBriefing });
    return true;
  }

  function tick() {
    const now = new Date();
    const today = ymd(now);
    ch.setBaseline(isNight(now) ? 'sleepy' : 'idle');
    refreshBriefing(now);
    const open = store.all().filter((i) => !i.done);

    // 1) something starts within 15 minutes
    for (const it of open) {
      if (it.date !== today || !it.start) continue;
      const m = Math.ceil((toDate(it.date, it.start) - now) / 60000);
      const key = `soon:${it.id}:${it.start}`;
      if (m > 0 && m <= 15 && !told.has(key)) {
        const said = m <= 5
          ? speak('worried', t('react.soonUrgent', { title: tx(it.title), m }), { motion: 'shake' })
          : speak('excited', t('react.soon', { title: tx(it.title), m }), { motion: 'bounce' });
        if (said) told.add(key);
        return;
      }
    }

    // 2) new clashes between teams
    const clashes = store.clashes().pairs.length;
    if (clashes > 0 && clashes !== lastClash && !told.has(`clash:${clashes}`)) {
      if (speak('worried', t('react.conflict', { n: clashes }), { motion: 'shake' })) { told.add(`clash:${clashes}`); lastClash = clashes; }
      return;
    }
    lastClash = clashes;

    // 3) bucket deadlines within 2 days (or late) with open work — once per bucket per day
    for (const b of store.buckets()) {
      const left = store.inBucket(b.id).filter((i) => !i.done).length;
      const d = daysUntil(b.deadline);
      const key = `bucket:${b.id}:${today}`;
      if (!left || d > 2 || told.has(key)) continue;
      const name = tx(b.name);
      const text = d < 0 ? t('react.bucketLate', { name, d: -d, n: left })
        : d === 0 ? t('react.bucketToday', { name, n: left }) : t('react.bucketDue', { name, d, n: left });
      if (speak(d <= 0 ? 'worried' : 'excited', text, { motion: d <= 0 ? 'shake' : 'bounce', ms: 5000 })) told.add(key);
      return;
    }

    // 4) overdue tasks
    const late = store.overdue();
    const okey = `late:${late.map((i) => i.id).join(',')}`;
    if (late.length && !told.has(okey)) {
      const text = late.length === 1 ? t('react.overdue', { title: tx(late[0].title) }) : t('react.overdueMany', { n: late.length });
      if (speak('worried', text)) told.add(okey);
      return;
    }

    // 5) late night, once per hour
    const nkey = `night:${today}:${now.getHours()}`;
    if (isNight(now) && !told.has(nkey) && speak('sleepy', t('react.night'), { ms: 5000 })) told.add(nkey);
  }

  // populate briefing right away so the home speech card is never blank before the greeting fires
  refreshBriefing();

  // greeting: deliver the live schedule briefing with an entrance bounce
  setTimeout(() => {
    const now = new Date();
    const text = refreshBriefing(now);
    const alertN = store.clashes().pairs.length + store.overdue().length;
    const emo = isNight(now) ? 'sleepy' : (alertN ? 'worried' : 'happy');
    speak(emo, text, { force: true, motion: 'bounce', ms: 4600, isBriefing: true });
  }, 900);

  store.subscribe((kind, item) => {
    refreshBriefing();
    if (kind === 'toggle' && item?.done) {
      ch.cheer();
      const b = item.bucketId && store.bucket(item.bucketId);
      if (b && store.inBucket(b.id).every((i) => i.done)) speak('cheer', t('react.bucketDone', { name: tx(b.name) }), { force: true, ms: 4600 });
      else speak('cheer', pick(t('react.cheer')), { force: true, ms: 2800 });
    } else if (kind === 'toggle') {
      speak('worried', t('react.uncheck'), { force: true, ms: 2200 });
    } else if (kind === 'add' && item) {
      speak('excited', t('react.added', { title: tx(item.title) }), { force: true, motion: 'bounce', ms: 3000 });
    } else if (kind === 'remove') {
      speak('idle', t('react.removed'), { force: true, ms: 2200 });
    }
    setTimeout(tick, 4000);
  });
  onLang(() => refreshBriefing());

  setTimeout(tick, 7000);
  setInterval(tick, 30_000);
  return { tick, refreshBriefing };
}
