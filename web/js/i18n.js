// Korean / English strings. t(key, vars) for UI text; tx(value) for data that stores {ko, en}.
const KEY = 'glassbuddy.lang';

const DICT = {
  ko: {
    'menu.new': '+새 작업', 'menu.teams': '팀', 'menu.settings': '설정', 'menu.quiet': '숨김', 'menu.show': '보이기',
    'tab.home': '요약', 'tab.bucket': '마감버킷', 'tab.folders': '팀폴더', 'tab.lanes': '세로레인', 'tab.dots': '도트맵',
    'home.status': '상태별', 'home.alerts': '확인 필요', 'home.clashes': '시간 충돌', 'home.late': '마감 지남', 'home.allClear': '문제 없음',
    'home.today': '오늘', 'home.todayCount': '오늘 마감', 'home.todayEmpty': '오늘 마감인 작업이 없습니다.', 'home.next': '다음 일정',
    'home.nextEmpty': '예정된 일정이 없습니다.', 'home.load': '팀별 남은 작업', 'home.blockers': '대기 병목',
    'home.blockerRow': '{n}건이 기다리는 중', 'home.blockersEmpty': '기다리는 작업이 없습니다.', 'home.buckets': '마감버킷',
    'home.openBucket': '마감버킷 열기', 'home.all': '전체',
    'filter.all': 'ALL', 'fold.on': '팀별 접기', 'fold.off': '전체 목록',
    'status.todo': '할 일', 'status.run': 'RUN', 'status.wait': '대기', 'status.review': '검토', 'status.done': '완료',
    'dep.wait': '{code} 대기', 'dep.handoff': '{code} 인계', 'dep.conflict': '{code} 충돌',
    'dday.today': 'D-DAY', 'progress': '{done}/{total} ({pct}%)', 'empty': '해당 작업이 없습니다.',
    'bucket.switch': '마감버킷 바꾸기', 'bucket.new': '+ 새 마감버킷', 'bucket.edit': '편집',
    'folder.open': '진행 {open} · 전체 {total}', 'folder.clash': '충돌 {n}', 'folder.next': '다음: {d}',
    'lanes.day': '날짜', 'dots.hint': '칸을 누르면 그날의 작업이 아래에 표시됩니다.', 'dots.legend': '■ 완료  □ 진행  ▲ 충돌·지연',
    'buddy.name': '버디', 'buddy.open': '캐릭터 열기', 'buddy.min': '접기', 'buddy.max': '크게 보기', 'buddy.restore': '원래 크기',
    'mood.idle': '보통', 'mood.happy': '기분 좋음', 'mood.excited': '신남', 'mood.sleepy': '졸림', 'mood.worried': '걱정',
    'mood.shy': '부끄러움', 'mood.annoyed': '삐짐', 'mood.cheer': '응원 중',
    'toast.hidden': '캐릭터를 숨겼습니다', 'toast.shown': '캐릭터를 표시합니다', 'toast.status': '{title} → {status}',
    'toast.fallback': 'Live2D 모델을 불러오지 못해 2D 캐릭터로 표시합니다',
    'form.newTask': '새 작업', 'form.editTask': '작업 편집', 'form.title': '제목', 'form.team': '팀', 'form.bucket': '마감버킷',
    'form.noBucket': '— 없음 —', 'form.due': '마감일', 'form.start': '시작', 'form.end': '종료', 'form.status': '상태',
    'form.waits': '기다리는 팀 (대기)', 'form.handoffs': '넘겨줄 팀 (인계)', 'form.save': '저장', 'form.cancel': '취소', 'form.delete': '삭제',
    'form.newBucket': '새 마감버킷', 'form.editBucket': '마감버킷 편집', 'form.bucketName': '이름', 'form.bucketCode': '코드 (영문)', 'form.deadline': '마감일',
    'form.confirmBucket': '"{name}" 마감버킷을 삭제할까요? 작업 {n}개는 버킷 없이 남습니다.',
    'teams.title': '팀 관리', 'teams.add': '팀 추가', 'teams.code': '코드', 'teams.name': '팀 이름', 'teams.mine': '내 팀',
    'teams.confirmDelete': '"{name}" 팀과 작업 {n}개를 삭제할까요? 되돌릴 수 없습니다.',
    'settings.title': '설정', 'settings.lang': '언어', 'settings.buddy': '캐릭터', 'settings.style': '스타일',
    'settings.sprite': '2D 스프라이트', 'settings.model': 'Live2D 모델 (.model3.json)', 'settings.load': '불러오기',
    'settings.show': '표시', 'settings.hide': '숨김 모드', 'settings.reset': '데모 데이터로 초기화',
    'settings.voice': '음성 피드백', 'settings.on': '켜기', 'settings.off': '끄기',
    'settings.voiceHint': '버디의 대사를 소리 내어 읽어요. 기기에 있는 음성을 써요.',
    'settings.voiceTest': '이제 제가 소리 내어 말할게요.', 'settings.noVoice': '이 브라우저는 음성 출력을 지원하지 않아요.',
    'settings.confirmReset': '모든 팀·마감버킷·작업을 데모 데이터로 바꿀까요?',
    'rs.sprite': '2D 캐릭터 사용 중', 'rs.loading': 'Live2D 모델 불러오는 중…', 'rs.live2d': 'Live2D 모델 사용 중', 'rs.fail': 'Live2D 실패: {msg}', 'rs.hidden': '숨김 모드 — 아무것도 불러오지 않음',
    'err.title': '확인 필요 {n}건', 'err.conflict': '{a} ↔ {b} 시간 충돌 · {when}', 'err.overdue': '마감 지남 · {title}', 'err.none': '문제 없음', 'err.close': '닫기',
    'greet.morning': '좋은 아침이에요', 'greet.afternoon': '좋은 오후예요', 'greet.evening': '좋은 저녁이에요', 'greet.night': '늦은 밤이에요',
    'line.pat': ['헤헤, 간지러워요.', '고마워요, 충전 완료.', '오늘도 잘하고 있어요.', '좋아요, 다시 같이 해봐요.'],
    'line.poke': ['네, 여기 있어요.', '필요한 거 있어요?', '다음 작업 확인할까요?', '준비됐어요.'],
    'line.annoyed': ['알았어요, 깨어 있어요!', '너무 많이 눌러요.', '흥. 몇 번 눌렀는지 세고 있어요.'],
    'line.shy': ['네, 네?', '조금 부끄러운데요…', '깜짝 놀랐잖아요.'],
    'line.sleepyPat': ['음… 5분만 더…', '졸리지만 여기 있어요.'],
    'react.greet': '{g}! 남은 작업이 {n}개예요.', 'react.greetClear': '{g}! 남은 작업이 없어요.',
    'react.soon': '"{title}" {m}분 후 시작이에요.', 'react.soonUrgent': '"{title}" {m}분 남았어요. 이동하세요!',
    'react.bucketDue': '"{name}" 마감 {d}일 전, 남은 작업 {n}개.', 'react.bucketToday': '"{name}" 오늘 마감! 남은 작업 {n}개.',
    'react.bucketLate': '"{name}" 마감이 {d}일 지났어요. 남은 작업 {n}개.',
    'react.conflict': '일정 충돌이 {n}건 있어요. ERR를 확인해 주세요.',
    'react.overdue': '"{title}" 마감이 지났어요.', 'react.overdueMany': '마감 지난 작업이 {n}개 있어요.',
    'react.night': '늦었어요. 이제 좀 쉬어요.',
    'react.cheer': ['하나 끝!', '좋아요, 계속 가요.', '완료 처리했어요.', '잘했어요.'],
    'react.bucketDone': '"{name}" 마감버킷 완료! 팀워크 최고.', 'react.uncheck': '완료를 취소했어요.',
    'react.added': '"{title}" 추가했어요.', 'react.removed': '삭제했어요.',
    'brief.leadToday': '{g}! "{name}"({d}), 오늘 마감 {today}건이 있어요.',
    'brief.leadBucket': '{g}! 오늘 마감은 없고, "{name}"({d}) {left}건 남았어요.',
    'brief.leadOpen': '{g}! 남은 작업이 {open}건 있어요.',
    'brief.leadClear': '{g}! 남은 작업이 없어요. 완벽해요.',
    'brief.alertsBoth': '충돌 {clashes}건·지연 {late}건부터 확인해 보세요.',
    'brief.alertsClash': '시간 충돌 {clashes}건을 먼저 확인해 보세요.',
    'brief.alertsLate': '마감 지난 작업 {late}건을 먼저 확인해 보세요.',
    'brief.next': '다음은 {when} "{title}" 일정이에요.',
    'brief.smooth': '충돌·지연 없이 순조로워요.',
  },
  en: {
    'menu.new': '+New', 'menu.teams': 'Teams', 'menu.settings': 'Settings', 'menu.quiet': 'Quiet', 'menu.show': 'Show',
    'tab.home': 'Summary', 'tab.bucket': 'Buckets', 'tab.folders': 'Folders', 'tab.lanes': 'Lanes', 'tab.dots': 'Dot map',
    'home.status': 'By status', 'home.alerts': 'Needs attention', 'home.clashes': 'Clashes', 'home.late': 'Overdue', 'home.allClear': 'All clear',
    'home.today': 'Today', 'home.todayCount': 'Due today', 'home.todayEmpty': 'Nothing due today.', 'home.next': 'Up next',
    'home.nextEmpty': 'Nothing scheduled.', 'home.load': 'Open work by team', 'home.blockers': 'Bottlenecks',
    'home.blockerRow': '{n} waiting', 'home.blockersEmpty': 'Nobody is waiting.', 'home.buckets': 'Buckets',
    'home.openBucket': 'Open bucket', 'home.all': 'All',
    'filter.all': 'ALL', 'fold.on': 'By team', 'fold.off': 'Flat list',
    'status.todo': 'To do', 'status.run': 'RUN', 'status.wait': 'Waiting', 'status.review': 'Review', 'status.done': 'Done',
    'dep.wait': 'Wait {code}', 'dep.handoff': 'To {code}', 'dep.conflict': '{code} clash',
    'dday.today': 'D-DAY', 'progress': '{done}/{total} ({pct}%)', 'empty': 'No tasks here.',
    'bucket.switch': 'Switch bucket', 'bucket.new': '+ New bucket', 'bucket.edit': 'Edit',
    'folder.open': '{open} open · {total} total', 'folder.clash': '{n} clash', 'folder.next': 'Next: {d}',
    'lanes.day': 'DAY', 'dots.hint': 'Tap a cell to list that day’s tasks below.', 'dots.legend': '■ done  □ open  ▲ clash/late',
    'buddy.name': 'Buddy', 'buddy.open': 'Open character', 'buddy.min': 'Collapse', 'buddy.max': 'Expand', 'buddy.restore': 'Restore',
    'mood.idle': 'Idle', 'mood.happy': 'Happy', 'mood.excited': 'Excited', 'mood.sleepy': 'Sleepy', 'mood.worried': 'Worried',
    'mood.shy': 'Shy', 'mood.annoyed': 'Annoyed', 'mood.cheer': 'Cheering',
    'toast.hidden': 'Character hidden', 'toast.shown': 'Character shown', 'toast.status': '{title} → {status}',
    'toast.fallback': 'Live2D model failed — showing the 2D character',
    'form.newTask': 'New task', 'form.editTask': 'Edit task', 'form.title': 'Title', 'form.team': 'Team', 'form.bucket': 'Bucket',
    'form.noBucket': '— none —', 'form.due': 'Due date', 'form.start': 'Start', 'form.end': 'End', 'form.status': 'Status',
    'form.waits': 'Waiting on', 'form.handoffs': 'Hands off to', 'form.save': 'Save', 'form.cancel': 'Cancel', 'form.delete': 'Delete',
    'form.newBucket': 'New bucket', 'form.editBucket': 'Edit bucket', 'form.bucketName': 'Name', 'form.bucketCode': 'Code', 'form.deadline': 'Deadline',
    'form.confirmBucket': 'Delete bucket "{name}"? Its {n} tasks stay, without a bucket.',
    'teams.title': 'Teams', 'teams.add': 'Add team', 'teams.code': 'Code', 'teams.name': 'Team name', 'teams.mine': 'My team',
    'teams.confirmDelete': 'Delete team "{name}" and its {n} tasks? This can’t be undone.',
    'settings.title': 'Settings', 'settings.lang': 'Language', 'settings.buddy': 'Character', 'settings.style': 'Style',
    'settings.sprite': '2D sprite', 'settings.model': 'Live2D model (.model3.json)', 'settings.load': 'Load',
    'settings.show': 'Show', 'settings.hide': 'Quiet mode', 'settings.reset': 'Reset to demo data',
    'settings.voice': 'Voice feedback', 'settings.on': 'On', 'settings.off': 'Off',
    'settings.voiceHint': 'Buddy reads its lines aloud, using a voice on this device.',
    'settings.voiceTest': "I'll talk out loud now.", 'settings.noVoice': "This browser can't speak.",
    'settings.confirmReset': 'Replace all teams, buckets and tasks with the demo data?',
    'rs.sprite': 'Using the 2D character', 'rs.loading': 'Loading Live2D model…', 'rs.live2d': 'Live2D model loaded', 'rs.fail': 'Live2D failed: {msg}', 'rs.hidden': 'Quiet mode — nothing is loaded',
    'err.title': '{n} issues', 'err.conflict': '{a} ↔ {b} time clash · {when}', 'err.overdue': 'Overdue · {title}', 'err.none': 'No issues', 'err.close': 'Close',
    'greet.morning': 'Good morning', 'greet.afternoon': 'Good afternoon', 'greet.evening': 'Good evening', 'greet.night': 'Late night',
    'line.pat': ['Hehe, that tickles.', 'Thanks, I feel recharged.', 'You’re doing great today.', 'Okay, back to work together.'],
    'line.poke': ['Hey there.', 'Need something?', 'Want to check what’s next?', 'Ready when you are.'],
    'line.annoyed': ['Okay, okay, I’m awake!', 'That’s a lot of poking.', 'Hmph. I’m counting those taps.'],
    'line.shy': ['W-what?', 'That’s a little embarrassing…', 'You surprised me.'],
    'line.sleepyPat': ['Mmh… five more minutes…', 'Still here for you, just sleepy.'],
    'react.greet': '{g}! {n} tasks still open.', 'react.greetClear': '{g}! Nothing left open.',
    'react.soon': 'Heads up: "{title}" in {m} min.', 'react.soonUrgent': '"{title}" starts in {m} min. Time to go!',
    'react.bucketDue': '"{name}" is due in {d} days, {n} tasks left.', 'react.bucketToday': '"{name}" is due today, {n} tasks left.',
    'react.bucketLate': '"{name}" is {d} days late, {n} tasks left.',
    'react.conflict': '{n} schedule clashes found. Check ERR.',
    'react.overdue': '"{title}" is past due.', 'react.overdueMany': '{n} tasks are past due.',
    'react.night': 'It’s getting late. Let’s rest soon.',
    'react.cheer': ['One down!', 'Nice, keep going.', 'Checked off.', 'Good work.'],
    'react.bucketDone': 'Bucket "{name}" complete! Great teamwork.', 'react.uncheck': 'Un-checked.',
    'react.added': 'Added "{title}".', 'react.removed': 'Removed.',
    'brief.leadToday': '{g}! {today} due today · "{name}" ({d}).',
    'brief.leadBucket': '{g}! Nothing due today · "{name}" ({d}, {left} left).',
    'brief.leadOpen': '{g}! {open} open tasks remaining.',
    'brief.leadClear': '{g}! Everything is done. Nice work.',
    'brief.alertsBoth': 'Check {clashes} clashes and {late} overdue first.',
    'brief.alertsClash': 'Check {clashes} schedule clashes first.',
    'brief.alertsLate': 'Check {late} overdue tasks first.',
    'brief.next': 'Up next at {when}: "{title}".',
    'brief.smooth': 'No clashes or overdue work.',
  },
};

function initial() {
  try { const v = localStorage.getItem(KEY); if (v === 'ko' || v === 'en') return v; } catch { /* ignore */ }
  return (navigator.language || 'ko').toLowerCase().startsWith('en') ? 'en' : 'ko';
}
let lang = initial();
document.documentElement.lang = lang;
const subs = new Set();

export const getLang = () => lang;
export function setLang(l) {
  if (l !== 'ko' && l !== 'en') return;
  lang = l;
  document.documentElement.lang = l;
  try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  subs.forEach((fn) => fn(l));
}
export const onLang = (fn) => subs.add(fn);

/** UI string; arrays (character lines) are returned as-is */
export function t(key, vars = {}) {
  const v = DICT[lang][key] ?? DICT.en[key] ?? key;
  if (Array.isArray(v)) return v;
  return v.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}
/** data value that may be {ko, en} */
export const tx = (v) => (v && typeof v === 'object' ? (v[lang] ?? v.en ?? v.ko ?? '') : (v ?? ''));
