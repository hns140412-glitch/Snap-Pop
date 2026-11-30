// Snap & Pop -> TAKY central badges (Taky 2026-11-30 "2": 실제 획득까지). TAKY_WEB_QUEUE B13.
// Snap reports only what the child explicitly did in a 3-step exploration (생각 꺼내기 / 넓히기 / 완성) plus the
// optional 탐험 마무리 lines, and only for an exploration it finished. The TAKY central server decides the award.
// Ten Snap badges (TAKY BADGE matcher matrix V2, SNAP_POP rows):
//   25 SOS도 기술이다            tapped 물어보기 (asked the crew for help) and finished the exploration
//   59 우리끼리 미니 원정대        exactly one 물어보기 in the whole exploration, rest in its own words
//   24 오늘 한 조각 구조 완료      물어보기 in two or more steps and still finished all three
//   26 이상한 건 못 지나쳐         went back with "앞 단계 고치기" and rewrote an earlier answer
//   29 다시 누르는 용기           a step asked "조금 더 써 볼까?", the child rewrote it and went on
//   38 동굴에 답이 살고 있다       wrote a 생각 메모 while exploring, then finished
//   42 시계 실종 사건             chose "다른 탐험지 바로 가기" and finished the next one within an hour
//   37 장고 끝에 지도 한 장        탐험 마무리: one line on what it thought about carefully
//   55 지도에 없던 보너스 스테이지  탐험 마무리: one bonus sentence more
//   60 오늘의 별자리, 나만 알아     탐험 마무리: its own special thing today
// Typed text never leaves the device in a badge report: only the tuple, an event id and a local evidence ref.
(function (root) {
  'use strict';
  const M = {
    24: ['HELP_USE', 'HELP_USED_AND_RESUMED', 'SNAP_POP_HINT_TO_COMPLETION_V1'],
    25: ['HELP_REQUEST', 'SELF_HELP_REQUEST', 'SNAP_POP_HINT_REQUEST_V1'],
    26: ['ERROR_DISCOVERY', 'SELF_ERROR_DISCOVERY', 'SNAP_POP_CHILD_SELF_CORRECTION_V1'],
    29: ['RETRY', 'SELF_RETRY', 'SNAP_POP_CHILD_REVISION_V1'],
    37: ['DEEP_THINKING', 'DEEP_THINKING', 'SNAP_POP_CHILD_REFLECTION_ARTIFACT_V1'],
    38: ['DEEP_THINKING', 'DEEP_THINKING_PERSISTENCE', 'SNAP_POP_REFLECTION_TO_COMPLETION_V1'],
    42: ['FOCUS', 'FLOW_IMMERSION', 'SNAP_POP_CHILD_FLOW_IMMERSION_V1'],
    55: ['EXTRA_TASK', 'VOLUNTARY_EXTRA', 'SNAP_POP_BONUS_EXERCISE_V1'],
    59: ['HELP_USE', 'MINIMAL_HINT_SOLVE', 'SNAP_POP_HINT_TO_COMPLETION_V1'],
    60: ['SPECIAL_BEHAVIOR', 'SPECIAL_EXPLORATION_COMPLETED', 'SNAP_POP_DECLARED_SPECIAL_ACTION_V1'],
  };
  const FLOW_KEY = 'snap:flowNext:v1', FLOW_MS = 60 * 60000;
  const HELP = [
    ['눈에 보인 것, 들린 것, 떠오른 기억 중 하나만 골라 "나는 ~가 떠올랐어"로 시작해 봐.', '한 단어여도 괜찮아. 제일 먼저 떠오른 걸 적어 봐.'],
    ['"왜냐하면", "그때 느낌은", "옆에 있던 것은" 중 하나로 이어 써 봐.', '앞에 쓴 생각에 이유나 장면을 하나만 더 붙여 봐.'],
    ['앞의 두 생각을 "그래서"나 "그리고"로 이어서 한 문장으로 묶어 봐.', '첫 생각과 넓힌 생각을 차례로 이어 읽어 보면 문장이 보일 거야.'],
  ];
  const norm = v => String(v || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  const b = s => (s.badge = s.badge || { help: [0, 0, 0], retried: [false, false, false], retryPassed: false, backFrom: {}, selfFix: false, note: ['', '', ''] });

  // ---- what the child does during the exploration (kept on the active exploration) ----
  function onStart(s) {
    if (!s.id) s.id = 'snap-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    b(s);
    try { const f = JSON.parse(root.sessionStorage.getItem(FLOW_KEY) || 'null'); if (f && !s.flowFrom) s.flowFrom = f; root.sessionStorage.removeItem(FLOW_KEY); } catch { /* storage blocked */ }
    return s;
  }
  function noteHelp(s, i) { b(s).help[i] = (s.badge.help[i] || 0) + 1; return HELP[i][Math.min(1, s.badge.help[i] - 1)]; }
  function noteRejected(s, i) { b(s).retried[i] = true; }
  function noteBack(s, to) { b(s).backFrom[to] = s.answers[to] || ''; }
  function noteNote(s, i, text) { b(s).note[i] = String(text || '').slice(0, 300); }
  // a step passed the gate with this answer
  function noteStepDone(s, i, answer) {
    const x = b(s);
    if (x.retried[i]) x.retryPassed = true;
    if (Object.prototype.hasOwnProperty.call(x.backFrom, i)) { if (norm(answer) !== norm(x.backFrom[i])) x.selfFix = true; delete x.backFrom[i]; }
  }

  // Pure: which badges did this finished exploration earn evidence for?
  //   s      finished exploration ({ answers[3], badge, flowFrom, landmark })
  //   extra  { reflect, bonus, special } lines from 탐험 마무리 that already passed the app's own expression gate
  //   now    ms
  function slotsFor(s, extra = {}, now = Date.now()) {
    const out = new Set(), x = s.badge || {};
    const answers = (s.answers || []).map(norm);
    if (answers.length < 3 || answers.some(a => !a)) return [];
    const helps = (x.help || []).reduce((a, n) => a + (n || 0), 0), helpedSteps = (x.help || []).filter(n => n > 0).length;
    if (helps >= 1) out.add(25);
    if (helps === 1) out.add(59);
    if (helpedSteps >= 2) out.add(24);
    if (x.selfFix) out.add(26);
    if (x.retryPassed) out.add(29);
    if ((x.note || []).some(n => norm(n).length >= 4 && !answers.includes(norm(n)))) out.add(38);
    const f = s.flowFrom;
    if (f && f.landmark !== s.landmark && now - Number(f.at || 0) >= 0 && now - Number(f.at || 0) <= FLOW_MS) out.add(42);
    if (norm(extra.reflect)) out.add(37);
    if (norm(extra.bonus)) out.add(55);
    if (norm(extra.special)) out.add(60);
    return [...out].sort((a, c) => a - c);
  }

  let client = null;
  function C() {
    if (!client && root.TakyBadgesClientV1) client = root.TakyBadgesClientV1.create({ appId: 'SNAP_POP', queueKey: 'snap:badgeq:v1' });
    return client;
  }
  function observationsFor(s, extra, at) {
    const c = C(); if (!c) return [];
    const t = at || new Date().toISOString();
    return slotsFor(s, extra, Date.parse(t)).map(n => c.observation(M[n], `${s.id}:b${n}`, `snap:exploration:${s.id}`, t));
  }

  // ---- 탐험 마무리 sheet: optional lines, then 기록 마치기 or 다른 탐험지 바로 가기 ----
  function openEnd({ session, record, check, saveRecord, done }) {
    const el = document.getElementById('snapEnd');
    if (!el) { void report(session, {}); return done('growth'); }
    const at = new Date().toISOString();
    const c = C(); if (c) c.enqueue(observationsFor(session, {}, at)); // what the exploration itself earned is safe now
    ['endReflect', 'endBonus', 'endSpecial'].forEach(id => { const t = document.getElementById(id); if (t) t.value = ''; });
    el.hidden = false; el.querySelector('.snapEndCard').scrollTop = 0;
    const finish = async to => {
      const extra = {}, earlier = session.answers.slice();
      for (const [k, id] of [['reflect', 'endReflect'], ['bonus', 'endBonus'], ['special', 'endSpecial']]) {
        const v = (document.getElementById(id) || {}).value || '';
        if (!v.trim()) continue;
        const ev = check(v, earlier.concat(Object.values(extra)));
        if (!ev.ok) { (root.toast || (() => {}))(ev.prompt); document.getElementById(id).focus(); return; }
        extra[k] = v.trim();
      }
      el.hidden = true;
      if (record && Object.keys(extra).length) { record.extras = extra; try { await saveRecord(record); } catch { /* record stays as it was */ } }
      if (to === 'map') { try { root.sessionStorage.setItem(FLOW_KEY, JSON.stringify({ at: Date.now(), landmark: session.landmark })); } catch { /* storage blocked */ } }
      done(to);
      await report(session, extra, at);
    };
    document.getElementById('endDone').onclick = () => finish('growth');
    document.getElementById('endNext').onclick = () => finish('map');
  }
  async function report(s, extra, at) { const c = C(); return c ? c.report(observationsFor(s, extra, at)).catch(() => []) : []; }
  function openCodex() { const c = C(); return c && c.openCodex(); }
  function pending() { const c = C(); return c ? c.pending() : 0; }

  const api = Object.freeze({ M, HELP, slotsFor, onStart, noteHelp, noteRejected, noteBack, noteNote, noteStepDone, openEnd, report, openCodex, pending });
  root.SnapBadgesV1 = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
