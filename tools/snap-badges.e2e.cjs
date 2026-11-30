'use strict';
// Snap badges end to end at 390x844 with the REAL TAKY badge handler (TAKY-MOBILE PR #16) on loopback.
// Exploration 1 (before joining the family): 물어보기 once, a rewrite after "앞의 답과 같아", a 생각 메모,
// 앞 단계 고치기, then 탐험 마무리 with all three lines and "다른 탐험지 바로 가기" -> the reports wait ->
// join -> 8 new-badge cards. Exploration 2 at another place: 물어보기 in two steps -> 24, 25 star, 42.
// 기록 > 배지 도감 shows 10/60. Exact server tuples only; typed text never leaves in a badge report.
// Run: TAKY_MOBILE=<TAKY-MOBILE checkout on tweb/family-badges-20261130> node tools/snap-badges.e2e.cjs [shotsDir]
const { chromium } = require(process.env.PW_CORE || 'D:/Git PWA/Play Camp/node_modules/playwright-core');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const host = process.env.STATIC_HOST || 'D:/Git PWA/TAKY/ENFORCEMENT/family_qa_local_static_host.cjs';
const badgeServer = process.env.BADGE_SERVER || 'D:/Git PWA/TAKY_AI_WORKBENCH/40_AI_COLLAB/CLAUDE/tools/badge_local_server.mjs';
const mobile = process.env.TAKY_MOBILE;
const shots = process.argv[2] || '';
if (!mobile) { console.error('set TAKY_MOBILE'); process.exit(2); }
const P = 45000 + Math.floor(Math.random() * 1500), Q = P + 1600;
const failures = []; const check = (ok, msg) => { if (!ok) failures.push(msg); };
const ready = (proc, word) => new Promise((res, rej) => { proc.stdout.on('data', d => String(d).includes(word) && res()); proc.on('exit', c => rej(new Error('exited ' + c))); setTimeout(() => rej(new Error('timeout')), 10000); });

(async () => {
  const srv = spawn(process.execPath, [host, root, String(P)], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  const api = spawn(process.execPath, [badgeServer, mobile, String(Q), `http://127.0.0.1:${P}`], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let browser;
  try {
    await Promise.all([ready(srv, 'READY'), ready(api, 'READY')]);
    if (shots) fs.mkdirSync(shots, { recursive: true });
    browser = await chromium.launch({ headless: true, channel: 'chrome', timeout: 15000 });
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message));
    const sent = [];
    page.on('request', r => { if (r.url().endsWith('/api/family/badges') && r.method() === 'POST') { const b = JSON.parse(r.postData() || '{}'); if (b.action === 'OBSERVE') sent.push(...b.observations); } });
    const shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, n + '.png') }); };
    const step = () => page.evaluate(async () => (await get('active'))?.step ?? null);
    const next = async (want) => { await page.locator('#nextBtn').tap(); await page.waitForTimeout(250); if (want != null) check(await step() === want, 'step ' + want + ' got ' + await step()); };
    const write = (t) => page.locator('#answer').fill(t);
    const fitsPhone = async sel => { const b = await page.locator(sel).boundingBox(); return !!b && b.y >= 0 && b.y + b.height <= 844 + 1 && b.x >= 0 && b.x + b.width <= 390 + 1; };
    const cards = async () => { const t = []; for (let i = 0; i < 14 && await page.locator('.tkb-card').count(); i++) { t.push((await page.locator('.tkb-card small').innerText()) + ':' + await page.locator('.tkb-card h3').innerText()); await page.locator('.tkb-btn').tap(); await page.waitForTimeout(150); } return t; };

    await page.goto(`http://127.0.0.1:${P}/index.html`, { waitUntil: 'load' });
    await page.waitForSelector('.landmark');
    const lands = await page.locator('.landmark').count(); check(lands >= 2, 'landmarks ' + lands);

    // ---- exploration 1 ----
    await page.locator('.landmark').nth(0).tap(); await page.locator('#startBtn').tap(); await page.waitForSelector('#explore.active');
    check(await page.locator('#backStepBtn').isHidden(), 'no back on step 1');
    const hintBefore = await page.locator('#guideLine').innerText();
    await page.locator('#helpBtn').tap(); await page.waitForTimeout(150);
    check((await page.locator('#guideLine').innerText()) !== hintBefore, '물어보기 shows a crew line');
    await shot('01-help'); await write('바다가 떠올랐어'); await next(1);
    await write('바다가 떠올랐어'); await next(1);                       // the gate asks for something new
    await write('파도 소리가 시원했기 때문이야');
    await page.locator('#noteBtn').tap(); await page.locator('#thinkNote').fill('모래는 왜 따뜻할까?'); await shot('02-note'); await next(2);
    check(await page.locator('#backStepBtn').isVisible(), 'back visible on step 3');
    await page.locator('#backStepBtn').tap(); await page.waitForTimeout(200); check(await step() === 1, 'went back');
    check((await page.locator('#answer').inputValue()) === '파도 소리가 시원했기 때문이야', 'earlier answer shown to fix');
    await write('파도 소리가 시원하고 물빛이 반짝였기 때문이야'); await next(2);
    await write('그래서 바다에 가면 마음이 시원해져'); await page.locator('#nextBtn').tap();
    await page.waitForSelector('#snapEnd:not([hidden])');
    check(await fitsPhone('.snapEndCard'), 'end sheet fits 390x844');
    await page.locator('#endReflect').fill('왜 바다가 시원하게 느껴지는지 오래 생각했어');
    await page.locator('#endBonus').fill('바다는 하늘을 비추는 큰 거울 같아');
    await page.locator('#endSpecial').fill('처음으로 앞 문장을 다시 고쳐 썼어');
    await shot('03-end-sheet');
    check(await page.evaluate(() => SnapBadgesV1.pending()) === 5, 'exploration-only reports queued on 완료: ' + await page.evaluate(() => SnapBadgesV1.pending()));
    await page.locator('#endNext').tap(); await page.waitForSelector('#map.active');
    check(await page.evaluate(() => SnapBadgesV1.pending()) === 8, 'all 8 wait until joined: ' + await page.evaluate(() => SnapBadgesV1.pending()));
    check(sent.length === 0, 'nothing sent before joining');
    const rec = await page.evaluate(async () => (await get('records'))[0]);
    check(rec?.extras?.bonus === '바다는 하늘을 비추는 큰 거울 같아' && rec.answers[1].includes('반짝'), 'record keeps the fixed answer and extras');

    // join the family
    await page.evaluate(api => {
      window.TAKY_FAMILY_RUNTIME = { apiBaseUrl: api, getToken: async () => 'tok-kid1-' + 'x'.repeat(24), getFamilyId: async () => 'fam1',
        currentSession: async () => ({ family_id: 'fam1', self_member_id: 'kid1', authorized_member_ids: ['kid1'] }) };
      window.dispatchEvent(new CustomEvent('taky-central-auth-ready'));
    }, `http://127.0.0.1:${Q}/`);
    await page.waitForSelector('.tkb-card.new', { timeout: 8000 }); await page.waitForTimeout(800); await shot('04-new-badge');
    check(await fitsPhone('.tkb-card'), 'card fits');
    check(await page.evaluate(() => { const i = document.querySelector('.tkb-card img'); return i.complete && i.naturalWidth > 0; }), 'art loaded');
    const c1 = await cards();
    const t1 = c1.map(x => x.split(':')[1]).sort();
    check(JSON.stringify(t1) === JSON.stringify(['SOS도 기술이다', '우리끼리 미니 원정대', '이상한 건 못 지나쳐', '다시 누르는 용기', '동굴에 답이 살고 있다', '장고 끝에 지도 한 장', '지도에 없던 보너스 스테이지', '오늘의 별자리, 나만 알아'].sort()), 'first cards ' + c1.join('|'));

    // ---- exploration 2: another place right away, 물어보기 in two steps ----
    await page.locator('.landmark').nth(1).tap(); await page.locator('#startBtn').tap(); await page.waitForSelector('#explore.active');
    await page.locator('#helpBtn').tap(); await write('숲속 오두막이 떠올랐어'); await next(1);
    await page.locator('#helpBtn').tap(); await write('굴뚝 연기가 따뜻해 보였기 때문이야'); await next(2);
    await write('그래서 숲에 가면 포근한 기분이 들어'); await page.locator('#nextBtn').tap();
    await page.waitForSelector('#snapEnd:not([hidden])'); await page.locator('#endDone').tap();
    await page.waitForSelector('#growth.active');
    await page.waitForSelector('.tkb-card.new', { timeout: 8000 });
    const c2 = await cards();
    check(JSON.stringify(c2.slice().sort()) === JSON.stringify(['새 배지를 받았어요!:오늘 한 조각 구조 완료', '새 배지를 받았어요!:시계 실종 사건', '별이 하나 더 빛나요!:SOS도 기술이다'].sort()), 'second cards ' + c2.join('|'));

    // ---- 기록 > 배지 도감 ----
    await page.locator('#nav [data-view="records"]').tap(); await page.waitForSelector('#records.active'); await shot('05-records-entry');
    await page.locator('#badgeBtn').tap(); await page.waitForSelector('.tkb-grid .tkb-b');
    check(await page.locator('.tkb-b').count() === 60, 'codex 60');
    check(await page.locator('.tkb-b.on').count() === 10, 'earned 10: ' + await page.locator('.tkb-b.on').count());
    await page.locator('.tkb-seg [data-only="EARNED"]').tap(); await page.waitForTimeout(400); await shot('06-codex-earned');
    check(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), 'no sideways overflow');
    await page.locator('.tkb-x').tap(); check(await page.locator('.tkb-codex').count() === 0, 'codex closes');

    const slots = [...new Set(sent.map(o => +o.event_id.split(':b').pop()))].sort((a, b) => a - b);
    check(JSON.stringify(slots) === '[24,25,26,29,37,38,42,55,59,60]', 'sent slots ' + slots);
    const typed = ['바다', '파도', '모래', '거울', '오두막'];
    check(sent.every(o => o.app_id === 'SNAP_POP' && o.explicit_child_action === true && o.disposition === 'OBSERVATION_ONLY' && o.badge_award_authorized === false
      && !typed.some(t => JSON.stringify(o).includes(t))), 'observation contract, no typed text');
    const keys = (await (await fetch(`http://127.0.0.1:${Q}/__badges`)).json()).sort();
    const bySlot = {}; for (const k of keys) { const s = k.split('/')[3]; bySlot[s] = (bySlot[s] || 0) + 1; }
    check(JSON.stringify(bySlot) === JSON.stringify({ '024': 1, '025': 2, '026': 1, '029': 1, '037': 1, '038': 1, '042': 1, '055': 1, '059': 1, '060': 1 }), 'server awards ' + JSON.stringify(bySlot));
    check(errors.length === 0, 'page errors: ' + errors.join(' | '));
    if (shots) fs.writeFileSync(path.join(shots, 'snap-badges-report.json'), JSON.stringify({ viewport: '390x844', sent: sent.map(o => o.event_id), awards: bySlot, failures }, null, 1));
    await ctx.close();
  } catch (e) { failures.push('harness error: ' + e.stack); }
  finally { await browser?.close().catch(() => {}); srv.kill(); api.kill(); }
  if (failures.length) { console.error('SNAP_BADGES_E2E FAIL\n - ' + failures.join('\n - ')); process.exit(1); }
  console.log('SNAP_BADGES_E2E PASS 390x844: real badge handler awarded all 10 Snap badges (25 twice), cards, codex 10/60, queue waited for join');
})();
