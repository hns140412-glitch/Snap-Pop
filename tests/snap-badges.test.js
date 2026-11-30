// Snap badge producers: only a finished exploration, only explicit child actions, exact server tuples.
// Run: node tests/snap-badges.test.js   (set TAKY_MOBILE=<TAKY-MOBILE checkout> to also check the server catalog)
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
globalThis.sessionStorage = { m: {}, getItem(k) { return this.m[k] || null; }, setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } };
const B = require('../snap-badges-v1.js');

const fresh = (land = 'beach') => B.onStart({ landmark: land, step: 0, answers: ['', '', ''] });
const done = s => { s.answers = ['바다가 떠올랐어', '파도 소리가 시원했기 때문이야', '그래서 바다에 가면 마음이 시원해져']; return s; };

// a plain finished exploration earns nothing; an unfinished one never reports
let s = done(fresh()); assert.deepEqual(B.slotsFor(s), []);
s = fresh(); B.noteHelp(s, 0); s.answers = ['바다', '', '']; assert.deepEqual(B.slotsFor(s), []);
assert.match(s.id, /^snap-/);

// 물어보기 once -> 25 + 59; in two steps -> 25 + 24 (not 59)
s = fresh(); const line = B.noteHelp(s, 1); assert.equal(line, B.HELP[1][0]); done(s); assert.deepEqual(B.slotsFor(s), [25, 59]);
s = fresh(); B.noteHelp(s, 0); B.noteHelp(s, 2); done(s); assert.deepEqual(B.slotsFor(s), [24, 25]);
s = fresh(); B.noteHelp(s, 0); assert.equal(B.noteHelp(s, 0), B.HELP[0][1]); done(s); assert.deepEqual(B.slotsFor(s), [25]); // twice in one step: asked, not minimal, not two steps

// 앞 단계 고치기: going back and rewriting -> 26; going back and leaving it the same -> nothing
s = fresh(); s.answers[0] = '바다'; B.noteBack(s, 0); B.noteStepDone(s, 0, '바다와 모래'); done(s); assert.deepEqual(B.slotsFor(s), [26]);
s = fresh(); s.answers[0] = '바다'; B.noteBack(s, 0); B.noteStepDone(s, 0, ' 바다 '); done(s); assert.deepEqual(B.slotsFor(s), []);

// asked "조금 더 써 볼까?" then rewrote and passed -> 29; rejected but never passed (unfinished) -> nothing
s = fresh(); B.noteRejected(s, 1); B.noteStepDone(s, 1, '파도 소리가 시원했어'); done(s); assert.deepEqual(B.slotsFor(s), [29]);
s = fresh(); B.noteRejected(s, 1); done(s); assert.deepEqual(B.slotsFor(s), []);

// 생각 메모 with something of its own -> 38; a memo that is just a copy of an answer -> nothing
s = done(fresh()); B.noteNote(s, 1, '모래가 따뜻한 이유?'); assert.deepEqual(B.slotsFor(s), [38]);
s = done(fresh()); B.noteNote(s, 1, '바다가 떠올랐어'); assert.deepEqual(B.slotsFor(s), []);

// 탐험 마무리 lines (already through the app's gate) -> 37 / 55 / 60
s = done(fresh()); assert.deepEqual(B.slotsFor(s, { reflect: '왜 시원한지 오래 생각했어', bonus: '바다는 큰 거울 같아', special: '처음으로 세 문장을 썼어' }), [37, 55, 60]);
assert.deepEqual(B.slotsFor(s, { reflect: '  ' }), []);

// 다른 탐험지 바로 가기: the next exploration, another place, within an hour -> 42
sessionStorage.setItem('snap:flowNext:v1', JSON.stringify({ at: Date.now() - 5 * 60000, landmark: 'beach' }));
s = done(fresh('forest')); assert.deepEqual(B.slotsFor(s), [42]);
assert.equal(sessionStorage.getItem('snap:flowNext:v1'), null, 'flow flag is used once');
s.flowFrom.at = Date.now() - 61 * 60000; assert.deepEqual(B.slotsFor(s), []);
s.flowFrom = { at: Date.now(), landmark: 'forest' }; assert.deepEqual(B.slotsFor(s), []); // same place again is not "flow to the next"

assert.deepEqual(Object.keys(B.M).map(Number).sort((a, b) => a - b), [24, 25, 26, 29, 37, 38, 42, 55, 59, 60]);

(async () => {
  if (process.env.TAKY_MOBILE) {
    const { matchObservation } = await import(pathToFileURL(path.join(process.env.TAKY_MOBILE, 'netlify/functions/_family_badges.mjs')).href);
    for (const [slot, t] of Object.entries(B.M)) {
      const m = matchObservation({ app_id: 'SNAP_POP', event_family: t[0], behavior_code: t[1], source_contract_id: t[2] });
      assert.deepEqual(m.map(b => b.slot), [Number(slot)], 'server catalog tuple for slot ' + slot);
    }
    console.log('server catalog: 10/10 Snap tuples match exactly one badge');
  }
  console.log('PASS snap badges: 24/25/26/29/37/38/42/55/59/60 from explicit actions of a finished exploration');
})().catch(e => { console.error(e); process.exit(1); });
