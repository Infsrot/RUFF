// Browser tests for the DOG page: loads, builds a dog, edits a rung, raises a practice alarm,
// opens part cards, keeps parts on the floor, fits a phone screen.
// Run: node tests/page.test.js [name filter]
// Needs Playwright + Chrome, and three r128 at /tmp/wt/three.min.js (npm pack three@0.128.0, untar, copy build/three.min.js).
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const path = require('path');
const PAGE = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?test';
const THREE_JS = '/tmp/wt/three.min.js';
const filter = process.argv[2] || '';

const OPEN = [];
async function open(browser, vp, init) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  OPEN.push(ctx);
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', e => p.errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') p.errs.push('console: ' + m.text()); });
  if (init) await p.addInitScript(init);
  await p.route('**/three.min.js', r => r.fulfill({ path: THREE_JS, contentType: 'text/javascript' }));
  await p.goto(PAGE);
  await p.waitForFunction(() => window.__dog && window.DOG && DOG.Scene, null, { timeout: 30000 });
  p.frames2 = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  return p;
}
function eq(a, b, msg) { if (a !== b) throw new Error(`${msg}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }
function ok(v, msg) { if (!v) throw new Error(msg); }

const tests = {
  async 'music starts on click without errors'(b) {
    const p = await open(b);
    eq(await p.$eval('#musicBtn', e => e.getAttribute('aria-pressed')), 'false', 'music should start off');
    eq(await p.evaluate(() => !!DOG.Music.ctx), false, 'no audio before a click');
    await p.click('#musicBtn');
    await p.waitForTimeout(1500);
    eq(await p.$eval('#musicBtn', e => e.getAttribute('aria-pressed')), 'true', 'button not pressed after click');
    const st = await p.evaluate(() => ({ on: DOG.Music.on, state: DOG.Music.ctx && DOG.Music.ctx.state, n: DOG.Music.notes }));
    ok(st.on, 'DOG.Music.on is false after click');
    ok(st.state === 'running' || st.state === 'suspended', 'audio state ' + st.state);
    ok(st.n > 4, 'no notes scheduled: ' + st.n);
    await p.$eval('#musicVol', e => { e.value = 20; e.dispatchEvent(new Event('input', { bubbles: true })); });
    eq(await p.evaluate(() => Math.round(DOG.Music.vol * 100)), 20, 'volume slider did not set the volume');
    await p.click('#musicBtn');
    await p.waitForTimeout(300);
    eq(await p.$eval('#musicBtn', e => e.getAttribute('aria-pressed')), 'false', 'second click did not turn it off');
    eq(await p.evaluate(() => DOG.Music.on), false, 'DOG.Music.on still true');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
    await p.context().close(); // three 3D pages at once are too slow for the software renderer
    // a frame that blocks audio: no errors, button stays off
    const q = await open(b, null, () => { window.AudioContext = function () { throw new Error('blocked'); }; window.webkitAudioContext = undefined; });
    await q.click('#musicBtn');
    await q.waitForTimeout(300);
    eq(await q.$eval('#musicBtn', e => e.getAttribute('aria-pressed')), 'false', 'blocked audio should leave the button off');
    ok(/blocked|can't|cannot/i.test(await q.$eval('#musicBtn', e => e.title)), 'button title should say audio is blocked');
    eq(q.errs.length, 0, 'errors with audio blocked: ' + q.errs.join(' | '));
    await q.context().close();
    // a phone or frame that holds sound back without saying no: the button must not claim music is on
    const h = await open(b, null, () => { const A = window.AudioContext; window.AudioContext = class extends A { get state() { return 'suspended'; } resume() { return new Promise(() => {}); } }; });
    await h.click('#musicBtn');
    await h.waitForTimeout(300);
    eq(await h.$eval('#musicBtn', e => e.getAttribute('aria-pressed')), 'false', 'held-back sound should not show as on');
    await h.waitForTimeout(1600);
    eq(await h.evaluate(() => DOG.Music.on), false, 'music should give up when sound never starts');
    ok(/didn't start|try again/i.test(await h.$eval('#musicBtn', e => e.title)), 'button should say sound did not start');
    eq(h.errs.length, 0, 'errors with sound held back: ' + h.errs.join(' | '));
  },
  async 'music rotates through slower and faster songs, Next skips ahead'(b) {
    const p = await open(b);
    const info = await p.evaluate(() => {
      const S = DOG.Music.songs, seen = [];
      for (let n = 0; n < 2000 && seen.length < S.length + 1; n++) { const i = DOG.Music.plan(n); if (seen[seen.length - 1] !== i) seen.push(i); }
      return { n: S.length, bpm: S.map(s => s.bpm), names: S.map(s => s.name), seen };
    });
    ok(info.n >= 4, 'want at least 4 songs, got ' + info.n);
    ok(info.bpm.some(x => x <= 64) && info.bpm.some(x => x >= 96), 'want slow and fast songs: ' + info.bpm.join(','));
    eq(info.seen.join(','), [...Array(info.n).keys(), 0].join(','), 'songs should play in order and loop');
    await p.click('#musicBtn');
    await p.waitForTimeout(500);
    ok((await p.$eval('#musicBtn', e => e.textContent)).includes(info.names[0]), 'button should name the song playing');
    await p.click('#musicNext');
    await p.waitForTimeout(1300);
    eq(await p.evaluate(() => DOG.Music.song), info.names[1], 'Next did not move to the next song');
    ok((await p.$eval('#musicBtn', e => e.textContent)).includes(info.names[1]), 'button should show the new song');
    eq(await p.evaluate(() => DOG.Music.layers), 1, 'old song still playing under the new one');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'fast songs, and a fault song that takes over during an alarm and hands the old song back'(b) {
    const p = await open(b);
    const S = await p.evaluate(() => ({ songs: DOG.Music.songs, fault: DOG.Music.faultSong }));
    ok(S.songs.filter(s => s.bpm >= 140).length >= 2, 'want at least 2 fast songs: ' + S.songs.map(s => s.bpm).join(','));
    ok(S.fault && S.fault.name, 'no fault song');
    ok(!S.songs.some(s => s.name === S.fault.name), 'the fault song should not be in the normal rotation');
    await p.click('#musicBtn');
    await p.waitForTimeout(400);
    await p.click('#musicNext');
    await p.waitForTimeout(1300);
    const before = await p.evaluate(() => DOG.Music.song);
    // a practice fault raises an alarm
    await p.click('[data-tab="shift"]');
    await p.selectOption('#sFault', 'spatter');
    await p.click('#sPractice');
    const alm = await p.evaluate(() => { for (let i = 0; i < 160; i++) { __dog.step(50); if (__dog.plc.v.Any_Alarm) return true; } return false; });
    ok(alm, 'practice fault never raised an alarm');
    await p.waitForTimeout(1800);
    eq(await p.evaluate(() => DOG.Music.song), S.fault.name, 'the fault song did not take over');
    ok((await p.$eval('#musicBtn', e => e.textContent)).includes(S.fault.name), 'button should name the fault song');
    eq(await p.evaluate(() => DOG.Music.layers), 1, 'the normal song is still playing under the fault song');
    eq(await p.$eval('#musicNext', e => e.disabled), true, 'Next should wait until the fault is cleared');
    // clearing it (here a fresh free run with no alarms) brings the old song back
    await p.click('[data-tab="shift"]');
    await p.click('#sFree');
    await p.waitForTimeout(3500);
    eq(await p.evaluate(() => !!__dog.plc.v.Any_Alarm), false, 'alarm still on after a free run start');
    eq(await p.evaluate(() => DOG.Music.song), before, 'the old song did not come back after the fault');
    eq(await p.evaluate(() => DOG.Music.layers), 1, 'fault song still playing under the old one');
    eq(await p.$eval('#musicNext', e => e.disabled), false, 'Next should work again');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'round 4 soundtrack: new songs, Shark Tank kept exactly, a classical fault song that builds'(b) {
    // Shark Tank's song sheet is the same text it was before round 4
    const src = require('fs').readFileSync(path.resolve(__dirname, '..', 'js', 'music.js'), 'utf8');
    const a = src.indexOf('    {\n      // half-time dubstep'), z = src.indexOf('    {', a + 10);
    ok(a > 0 && z > a, 'Shark Tank block not found');
    eq(require('crypto').createHash('sha256').update(src.slice(a, z)).digest('hex'), '01915a0dd53f332f4e6088b729a17b2c6cf583be9af1e69707a8724e6c35fc8a', 'Shark Tank changed');
    const p = await open(b);
    const S = await p.evaluate(() => DOG.Music.songs);
    eq(S.map(s => s.name).join(','), 'Glass Lobby,Atrium Rain,Shark Tank,Koi Floor,Water Cooler,Static Reef,Deep Tank,Riptide', 'song list');
    eq(S.find(s => s.name === 'Shark Tank').bpm, 140, 'Shark Tank tempo');
    // every song and the fault song actually schedule notes without errors
    await p.click('#musicBtn');
    await p.waitForTimeout(400);
    for (let i = 1; i < S.length; i++) {
      const n0 = await p.evaluate(() => DOG.Music.notes);
      await p.click('#musicNext');
      await p.waitForTimeout(1400);
      eq(await p.evaluate(() => DOG.Music.song), S[(i) % S.length].name, 'Next did not reach ' + S[i].name);
      ok(await p.evaluate(() => DOG.Music.notes) > n0, S[i].name + ' scheduled no notes');
    }
    const n1 = await p.evaluate(() => DOG.Music.notes);
    await p.evaluate(() => DOG.Music.alarm(true));
    await p.waitForTimeout(1500);
    eq(await p.evaluate(() => DOG.Music.song), 'The Deep End', 'fault song');
    ok(await p.evaluate(() => DOG.Music.notes) > n1, 'fault song scheduled no notes');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'Shift difficulty tab starts a 15 minute shift'(b) {
    const p = await open(b);
    eq((await p.$eval('[data-tab="shift"]', e => e.textContent)).trim(), 'Shift difficulty', 'tab label');
    await p.click('[data-tab="shift"]');
    eq(await p.$('#sLen'), null, 'the length option should be gone');
    eq(await p.$('#sMode'), null, 'the old mode dropdown should be gone');
    const names = await p.$$eval('[data-diff]', bs => bs.map(x => x.querySelector('b').textContent.trim()));
    eq(names.join(','), 'Easy,Hard,Legendary', 'difficulty buttons');
    await p.click('[data-diff="legendary"]');
    const g = await p.evaluate(() => ({ mode: __dog.game.mode, diff: __dog.game.diff, len: __dog.game.lengthS }));
    eq(g.mode, 'shift', 'mode'); eq(g.diff, 'legendary', 'difficulty'); eq(g.len, 900, 'shift length in seconds');
    await p.click('[data-tab="shift"]');
    await p.waitForTimeout(500);
    const now = await p.$eval('#sNow', e => e.textContent);
    ok(/Legendary/.test(now) && /1[45]:\d\d left/.test(now), 'Now should say Legendary and about 15 minutes left: ' + now);
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'a quick guide pops up on load, then fades away'(b) {
    const p = await open(b);
    const g = await p.$eval('#guide', e => ({ up: !e.hidden && getComputedStyle(e).display !== 'none', txt: e.textContent, pe: getComputedStyle(e).pointerEvents }));
    ok(g.up, 'guide not showing on load');
    ok(/Shift difficulty/.test(g.txt) && /troubleshoot/i.test(g.txt), 'guide text: ' + g.txt);
    eq(g.pe, 'none', 'the guide should never block a click');
    await p.waitForTimeout(6500);
    ok(await p.$eval('#guide', e => e.hidden || getComputedStyle(e).display === 'none'), 'guide still up after 6.5 s');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'RUFF Manufacturing title, about text, and Follow Nic'(b) {
    const p = await open(b);
    eq((await p.$eval('h1', e => e.textContent)).replace(/\s+/g, ' ').trim(), 'RUFF Manufacturing (Industrial Maintenance Training Simulation)', 'title');
    eq(await p.title(), 'RUFF Manufacturing (Industrial Maintenance Training Simulation)', 'tab title');
    const about = (await p.$eval('.lede', e => e.textContent)).replace(/\s+/g, ' ');
    ['Thank you for checking out my simulator!', 'Turn on your ringer to hear the music!', 'easy to read and troubleshoot', 'new faults, a new interface or even new music', 'so I hope you enjoy it.', 'infsproject7@yahoo.com']
      .forEach(x => ok(about.includes(x), 'about text is missing: ' + x));
    eq(await p.$eval('.lede a[href^="mailto:"]', e => e.getAttribute('href')), 'mailto:infsproject7@yahoo.com', 'email link');
    eq((await p.$eval('[data-cam="tech"]', e => e.textContent)).trim(), 'Follow Nic', 'follow button');
    const cams = await p.$$eval('.cams [data-cam]', bs => bs.map(x => x.dataset.cam));
    eq(cams.indexOf('lead'), cams.indexOf('tech') + 1, 'Watch out for team lead should come right after Follow Nic');
    eq((await p.$eval('[data-cam="lead"]', e => e.textContent)).trim(), 'Watch out for team lead', 'lead button');
    eq((await p.$$eval('[data-spd]', bs => bs.map(x => x.textContent.trim()))).join(' '), '1x 2x 5x 10x', 'speed buttons');
    ok(!/\bDOG\b/.test(await p.$eval('header', e => e.textContent)), 'the old DOG name is still in the header');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'music toggle spam plays one layer and skips missed bars'(b) {
    // the clock can be pushed forward to act like a stalled tab
    const p = await open(b, null, () => { window.__skew = 0; const A = window.AudioContext; window.AudioContext = class extends A { get currentTime() { return super.currentTime + window.__skew; } }; });
    await p.click('#musicBtn');
    await p.waitForTimeout(600);
    for (let i = 0; i < 4; i++) { await p.click('#musicBtn'); await p.waitForTimeout(60); }
    await p.waitForTimeout(1200);
    eq(await p.evaluate(() => DOG.Music.on), true, 'music should be on after an even number of extra clicks');
    eq(await p.evaluate(() => DOG.Music.layers), 1, 'old music still playing under the new');
    const n0 = await p.evaluate(() => DOG.Music.notes);
    await p.evaluate(() => { window.__skew += 40; });
    await p.waitForTimeout(500);
    const n1 = await p.evaluate(() => DOG.Music.notes);
    ok(n1 - n0 < 60, `a stalled clock queued ${n1 - n0} notes at once`);
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'a reused dog model starts clean, with no leftover trick'(b) {
    const p = await open(b);
    await p.click('#pauseBtn');
    const r = await p.evaluate(() => {
      const w = __dog.w, plc = __dog.plc, { POOL } = DOG.Scene.debug(), H = __dog.Line.L.HIRE;
      const mk = (id, st, y) => ({ id, x: H.x, z: H.z, y, ry: 0, v: 0, phase: 0, st, t: 0, slot: 0, crouch: 0, eyes: 1, bolts: [2, 2, 2, 2, 2, 2, 2, 2] });
      w.pdogs.push(mk(950, 'line', 0.52)); DOG.Scene.pose(0.05, w, plc);
      const m = POOL.pdogs.get(950); m.tr = { k: 'flop', t: 1, n: 1 };
      w.pdogs = w.pdogs.filter(d => d.id !== 950); DOG.Scene.pose(0.05, w, plc);
      w.pdogs.push(mk(951, 'hop', 1.0)); DOG.Scene.pose(0.05, w, plc);
      const m2 = POOL.pdogs.get(951);
      return { same: m2 === m, tr: m2.tr ? m2.tr.k : null };
    });
    ok(r.same, 'test setup: the new dog did not reuse the freed model');
    eq(r.tr, null, 'reused model still playing a trick');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'strip runs the line and the tech'(b) {
    const p = await open(b);
    await p.evaluate(() => __dog.step(200));
    ok(await p.evaluate(() => !!__dog.plc.v.Line_Auto), 'line not in auto before the test');
    await p.click('#xStop');
    await p.evaluate(() => __dog.step(10));
    eq(await p.evaluate(() => !!__dog.plc.v.Line_Auto), false, 'STOP in the strip did not drop auto');
    await p.selectOption('#xGo', 'PE');
    const arrived = await p.evaluate(() => { for (let i = 0; i < 60; i++) { __dog.step(10); if (__dog.w.tech.spot === 'PE' && !__dog.w.tech.path.length) return true; } return false; });
    ok(arrived, 'Go to in the strip did not walk Nic to PE-351');
    await p.waitForTimeout(500);
    ok(await p.$$eval('#xActs [data-act]', bs => bs.length) > 0, 'no action buttons in the strip at PE-351');
    eq(await p.evaluate(() => document.querySelector('[data-tab="tech"]').getAttribute('aria-selected')), 'false', 'strip should not switch tabs');
    await p.click('[data-tab="shift"]');
    await p.selectOption('#sFault', 'spatter');
    await p.click('#sPractice');
    await p.click('#xStart');
    const alm = await p.evaluate(() => { for (let i = 0; i < 160; i++) { __dog.step(50); if (__dog.plc.v.Any_Alarm) return true; } return false; });
    ok(alm, 'practice fault never raised an alarm');
    await p.waitForTimeout(500);
    const txt = await p.$eval('#xAlm', e => e.textContent);
    ok(/ST|alarm|fault|PX|PE|time/i.test(txt) && !/No alarms/.test(txt), 'strip does not show the alarm: ' + txt);
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'tricks play and stay in their slot'(b) {
    const p = await open(b);
    await p.click('#pauseBtn');
    const r = await p.evaluate(() => {
      const w = __dog.w, H = __dog.Line.L.HIRE, { POOL } = DOG.Scene.debug(), V = new THREE.Vector3();
      // three dogs already standing in the first three slots
      for (let i = 0; i < 3; i++) w.pdogs.push({ id: 900 + i, x: H.x + i * H.dx, z: H.z, y: 0.52, ry: 0, v: 0, phase: 0, st: 'line', t: 0, slot: -10 + i, crouch: 0, eyes: 1, bolts: [2, 2, 2, 2, 2, 2, 2, 2] });
      const seen = {}, worst = { dx: 0, y: 9, who: '' };
      for (let s = 0; s < 600; s++) {
        __dog.step(1); DOG.Scene.pose(0.05, w, __dog.plc);
        if (s % 3) continue;
        w.pdogs.forEach(d => {
          const m = POOL.pdogs.get(d.id); if (!m || d.id < 900) return;
          if (m.tr) seen[m.tr.k] = (seen[m.tr.k] || 0) + 1;
          m.g.traverse(o => { if (!o.isMesh || !o.visible || o.geometry.type === 'PlaneGeometry') return; const a = o.geometry.attributes.position;
            for (let k = 0; k < a.count; k += 2) { V.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld); const dx = Math.abs(V.x - d.x);
              if (dx > worst.dx) { worst.dx = dx; worst.dxWho = (m.tr ? m.tr.k : 'stand') + ' ' + d.id; } if (V.y < worst.y) { worst.y = V.y; worst.who = (m.tr ? m.tr.k : 'stand') + ' ' + d.id; } } });
        });
      }
      return { seen, worst };
    });
    ['wag', 'sit', 'paw', 'flop'].forEach(k => ok(r.seen[k], `never saw a ${k}: ${JSON.stringify(r.seen)}`));
    ok(r.worst.dx <= 0.48, `a dog left its slot by ${r.worst.dx.toFixed(3)} m (${r.worst.dxWho})`);
    ok(r.worst.y >= -0.01, `a dog went into the floor to ${r.worst.y.toFixed(3)} (${r.worst.who})`);
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'Follow Nic makes Nic wave'(b) {
    const p = await open(b);
    await p.click('#lblBtn');
    await p.click('[data-cam="tech"]');
    await p.waitForTimeout(900);
    const up = await p.evaluate(() => Math.abs(DOG.Scene.debug().MISC.tech.arms[0].sh.rotation.z));
    ok(up > 1.5, `right arm is not up waving: shoulder z ${up.toFixed(2)}`);
    await p.waitForTimeout(3600);
    const down = await p.evaluate(() => Math.abs(DOG.Scene.debug().MISC.tech.arms[0].sh.rotation.z));
    ok(down < 0.3, `arm did not come back down: shoulder z ${down.toFixed(2)}`);
    const names = await p.$$eval('.lbl', ds => ds.filter(d => d.style.display !== 'none').map(d => d.textContent));
    ok(names.includes('Nic'), 'no Nic label in the tech view: ' + names.join(', '));
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'Nic goofs off when he has nothing to do, and stops when sent somewhere'(b) {
    const p = await open(b);
    eq((await p.$eval('[data-tab="tech"]', e => e.textContent)).trim(), 'Nic', 'the Tech tab should be called Nic');
    await p.click('[data-spd="5"]');
    const r = await p.evaluate(() => new Promise(res => {
      const got = new Set(), t0 = performance.now(), H = DOG.Scene.debug().MISC.tech; let moved = 0;
      const f = () => {
        const I = DOG.Scene.debug().MISC.idle;
        if (I && I.bit && I.k > 0.5) {
          got.add(I.bit);
          // how far the pose is from just standing there
          moved = Math.max(moved, Math.abs(H.arms[0].sh.rotation.x) + Math.abs(H.arms[0].sh.rotation.z + 0.07) + Math.abs(H.arms[1].sh.rotation.x) + Math.abs(H.up.rotation.x) + Math.abs(H.up.rotation.y) + Math.abs(H.head.rotation.x) + Math.abs(H.root.rotation.y) + Math.abs(H.legs[0].knee.rotation.x - 0.04));
        }
        if (got.size >= 2 || performance.now() - t0 > 45000) res({ bits: [...got], moved }); else requestAnimationFrame(f);
      };
      f();
    }));
    ok(r.bits.length >= 2, 'Nic did not get up to at least two idle bits: ' + r.bits);
    ok(r.moved > 0.5, 'idle bits barely moved him: ' + r.moved.toFixed(2));
    await p.evaluate(() => __dog.techGo('ST1', true));
    await p.waitForTimeout(1500);
    const s = await p.evaluate(() => ({ bit: DOG.Scene.debug().MISC.idle.bit, walking: __dog.w.tech.path.length > 0 || __dog.w.tech.spot === 'ST1' }));
    ok(s.walking, 'Nic did not head to ST1');
    eq(s.bit, null, 'Nic is still goofing off after being sent somewhere');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'every fix and LOTO job has its own moves and tool, and Nic goes back to standing after'(b) {
    const p = await open(b);
    const r = await p.evaluate(() => {
      const w = __dog.w, plc = __dog.plc, D = DOG.Scene.debug(), H = D.MISC.tech, out = [];
      const snap = () => [H.arms[0].sh.rotation.x, H.arms[0].sh.rotation.z, H.arms[0].el.rotation.x, H.arms[1].sh.rotation.x, H.arms[1].sh.rotation.z, H.arms[1].el.rotation.x, H.up.rotation.x, H.up.rotation.y, H.head.rotation.x, H.legs[0].knee.rotation.x];
      const diff = (a, b2) => a.reduce((s2, v, i) => s2 + Math.abs(v - b2[i]), 0);
      w.tech.path = []; w.tech.v = 0;
      for (let i = 0; i < 30; i++) DOG.Scene.pose(0.05, w, plc);
      const rest = snap();
      const jobs = [['look'], ['meter'], ['clean'], ['tighten'], ['reseat'], ['cable'], ['sensor'], ['loto', 'disc_off'], ['loto', 'lock_on'], ['loto', 'tag_on'], ['loto', 'air_dump'], ['loto', 'try'], ['gate', 'open'], ['press']];
      jobs.forEach(([anim, arg]) => {
        const dur = 3;
        w.tech.act = { label: anim, dur, el: 0, fn: null, anim, arg }; w.tech.busy = dur;
        let moved = 0, props = new Set(), poses = [];
        for (let i = 0; i < 60; i++) { w.tech.act.el = dur * i / 60; DOG.Scene.pose(0.05, w, plc); const sn = snap(); moved = Math.max(moved, diff(sn, rest)); poses.push(sn); Object.keys(D.MISC.props).forEach(k => { if (D.MISC.props[k].visible) props.add(k); }); }
        // the pose keeps changing through the job (not one frozen reach)
        let change = 0; for (let i = 1; i < poses.length; i++) change += diff(poses[i], poses[i - 1]);
        w.tech.act = null; w.tech.busy = 0;
        for (let i = 0; i < 30; i++) DOG.Scene.pose(0.05, w, plc);
        const left = Object.keys(D.MISC.props).filter(k => D.MISC.props[k].visible && !/^(belt)/.test(k));
        out.push({ job: anim + (arg ? ':' + arg : ''), moved, change, props: [...props], back: diff(snap(), rest), left });
      });
      return out;
    });
    const bad = r.filter(j => j.moved < 0.6 || j.change < 0.8 || !j.props.length || j.back > 0.15 || j.left.length);
    ok(!bad.length, 'jobs that do not animate right: ' + JSON.stringify(bad));
    ok(new Set(r.map(j => j.props.sort().join())).size >= 8, 'jobs share too few different tools: ' + JSON.stringify(r.map(j => j.props)));
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'idle bits: at least 15, and Nic does them all before repeating one'(b) {
    const p = await open(b);
    const r = await p.evaluate(() => {
      const D = DOG.Scene.debug(), keys = Object.keys(D.BITS), seq = [];
      for (let i = 0; i < keys.length * 2; i++) seq.push(D.nextBit());
      return { n: keys.length, first: seq.slice(0, keys.length), second: seq.slice(keys.length) };
    });
    ok(r.n >= 15, 'only ' + r.n + ' idle bits');
    eq(new Set(r.first).size, r.n, 'a bit repeated before all were used: ' + r.first);
    eq(new Set(r.second).size, r.n, 'second round repeated early: ' + r.second);
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'Follow Nic has a clear view of him at every spot, nothing faded in the way'(b) {
    const p = await open(b);
    await p.evaluate(() => __dog.step(400));
    const spots = await p.evaluate(() => Object.keys(__dog.Line.SPOTS));
    const bad = [];
    for (const sp of spots) {
      await p.evaluate(sp => { const w = __dog.w, S = __dog.Line.SPOTS[sp]; w.tech.x = S[0]; w.tech.z = S[1]; w.tech.ry = S[2]; w.tech.spot = sp; w.tech.path = []; w.tech.v = 0; DOG.Scene.view('tech', true); }, sp);
      await p.waitForTimeout(1200);
      const r = await p.evaluate(() => {
        const D = DOG.Scene.debug(), { ROB, POOL, MISC, K } = D, cam = K.camera, w = __dog.w;
        const moving = new Set(); Object.values(ROB).forEach(R => [R.g, R.tool, R.wr].forEach(x => moving.add(x)));
        [POOL.legs, POOL.carriers, POOL.pdogs, POOL.pallets].forEach(M => M.forEach(m => moving.add(m.g)));
        ['rd', 'tech', 'insp', 'agv'].forEach(k => MISC[k] && moving.add(MISC[k].g));
        const under = o => { for (let x = o; x; x = x.parent) { if (moving.has(x)) return true; if (!x.visible) return true; } return false; };
        const out = [];
        [0.75, 1.1, 1.5].forEach(y => {
          const tgt = new THREE.Vector3(w.tech.x, y, w.tech.z), dir = tgt.clone().sub(cam.position), L = dir.length(); dir.normalize();
          const rc = new THREE.Raycaster(cam.position.clone(), dir, 0.05, L - 0.35); rc.camera = cam;
          // solid things block, and so do solid things the fade made see-through; glass that is see-through anyway does not
          const blocks = m => { const f0 = m.userData.f0; if (f0) return f0.op >= 0.5; return !(m.transparent && m.opacity < 0.5); };
          // small fixtures (a stack light, a sensor) can pass in front of him for a moment; big things (a bench, a cabinet, a fence frame) may not
          const big = o => { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const sc = o.getWorldScale(new THREE.Vector3()); return o.geometry.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z) > 0.25; };
          rc.intersectObjects(K.scene.children, true).filter(h => h.object.isMesh && !under(h.object) && blocks(h.object.material) && big(h.object))
            .forEach(h => out.push(JSON.stringify((h.object.parent && h.object.parent.userData.lbl && h.object.parent.userData.lbl.t) || h.object.geometry.type)));
        });
        return { hit: [...new Set(out)], faded: [] };
      });
      if (r.hit.length || r.faded.length) bad.push(sp + ': ' + r.hit.concat(r.faded.map(f => 'faded ' + f)).join(', '));
    }
    ok(!bad.length, 'Follow Nic view blocked: ' + bad.join(' | '));
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'floor words never sit on a painted line or marking'(b) {
    const p = await open(b);
    await p.waitForFunction(() => DOG.Scene.ok, null, { timeout: 30000 });
    const r = await p.evaluate(() => {
      const M = DOG.Scene.debug().MISC, bad = [];
      const hit = (a, c) => a[0] < c[1] && c[0] < a[1] && a[2] < c[3] && c[2] < a[3];
      M.floorText.forEach(t => M.floorMarks.forEach(m => { if (hit(t.b, m)) bad.push(t.txt + ' on ' + m.map(v => v.toFixed(2)).join(',')); }));
      return { n: M.floorText.length, bad };
    });
    ok(r.n >= 2, 'floor words not recorded: ' + r.n); // round 5 dropped the NEW HIRES floor word for the floating sign
    ok(!r.bad.length, 'floor words on lines: ' + r.bad.join(' | '));
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'views have a clear line of sight'(b) {
    const p = await open(b);
    await p.evaluate(() => __dog.step(1200));
    const bad = [];
    for (const v of ['line', 'map', 'st10', 'za', 'cv', 'zb', 'st50', 'tech', 'lead']) {
      await p.evaluate(v => DOG.Scene.view(v, true), v);
      await p.waitForTimeout(900);
      const r = await p.evaluate(() => {
        const { ROB, POOL, MISC, K } = DOG.Scene.debug(), cam = K.camera, tgt = K.cam.cur.t.clone();
        const moving = new Set(); Object.values(ROB).forEach(R => [R.g, R.tool, R.wr].forEach(x => moving.add(x)));
        [POOL.legs, POOL.carriers, POOL.pdogs, POOL.pallets].forEach(M => M.forEach(m => moving.add(m.g)));
        ['rd', 'tech', 'insp', 'agv'].forEach(k => MISC[k] && moving.add(MISC[k].g));
        const under = o => { for (let x = o; x; x = x.parent) { if (moving.has(x)) return true; if (!x.visible) return true; } return false; };
        const dir = tgt.clone().sub(cam.position), D = dir.length(); dir.normalize();
        const rc = new THREE.Raycaster(cam.position.clone(), dir, 0.05, D - 0.9); rc.camera = cam;
        return rc.intersectObjects(K.scene.children, true).filter(h => h.object.isMesh && !under(h.object) && !(h.object.material.transparent && h.object.material.opacity < 0.5))
          .map(h => (h.object.parent && h.object.parent.userData.lbl) || h.object.geometry.type);
      });
      if (r.length) bad.push(v + ': ' + [...new Set(r)].join(', '));
    }
    ok(!bad.length, 'blocked views: ' + bad.join(' | '));
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'labels never overlap'(b) {
    const p = await open(b);
    await p.evaluate(() => __dog.step(1200));
    await p.click('#lblBtn');
    const bad = [];
    for (const v of ['line', 'map', 'st10', 'za', 'cv', 'zb', 'st50', 'tech']) { // 'lead' is a face close-up with no labels in it
      await p.evaluate(v => DOG.Scene.view(v, true), v);
      await p.waitForTimeout(500);
      const r = await p.evaluate(() => {
        const st = document.getElementById('stage').getBoundingClientRect(), strip = document.getElementById('strip');
        const sr = strip && !strip.hidden ? strip.getBoundingClientRect() : null;
        const R = [...document.querySelectorAll('.lbl')].filter(d => d.style.display !== 'none').map(d => { const b = d.getBoundingClientRect(); return { t: d.textContent, x: b.left, y: b.top, r: b.right, b: b.bottom }; });
        const hit = (a, c) => a.x < c.r - 0.5 && c.x < a.r - 0.5 && a.y < c.b - 0.5 && c.y < a.b - 0.5, out = [];
        R.forEach((a, i) => { R.slice(i + 1).forEach(c => { if (hit(a, c)) out.push(a.t + ' on ' + c.t); });
          if (a.x < st.left || a.r > st.right || a.y < st.top || a.b > st.bottom) out.push(a.t + ' off the view');
          if (sr && hit(a, { x: sr.left, y: sr.top, r: sr.right, b: sr.bottom })) out.push(a.t + ' under the strip'); });
        // how many labels have their spot on screen (each should get shown, with a leader line if it had to move)
        const { K } = DOG.Scene.debug(); let inView = 0;
        K.LBL.forEach(l => { const q = l.f(); if (!q) return; const v = q.clone().project(K.camera); if (v.z < 1 && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.92 && q.distanceTo(K.camera.position) < Math.max(30, K.cam.cur.r * 1.5)) inView++; });
        return { n: R.length, inView, out };
      });
      if (r.n < 3 || r.n < 0.8 * r.inView) bad.push(`${v}: ${r.n} of ${r.inView} labels shown`);
      if (r.out.length) bad.push(v + ': ' + r.out.join(', '));
    }
    ok(!bad.length, bad.join(' | '));
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'robots are green and dogs yellow'(b) {
    const p = await open(b);
    await p.evaluate(() => { for (let i = 0; i < 80; i++) { __dog.step(50); if (__dog.w.pdogs.some(d => d.st === 'line')) break; } });
    await p.frames2();
    const r = await p.evaluate(() => {
      const { ROB, POOL, MISC } = DOG.Scene.debug(), box = new THREE.Box3(), v = new THREE.Vector3(), hsl = {};
      // the color of the biggest painted mesh under a group, sized in its own frame so the arm's pose
      // can't make a hose look bigger than the arm it hangs on
      const sc = new THREE.Vector3();
      const main = g => { let best = null, bv = 0; g.traverse(o => { if (!o.isMesh || !o.material.color) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); o.geometry.boundingBox.getSize(v); o.getWorldScale(sc); const vol = Math.abs(v.x * sc.x * v.y * sc.y * v.z * sc.z); if (vol > bv) { bv = vol; best = o; } });
        const c = best.material.color.clone().convertLinearToSRGB(); c.getHSL(hsl); return { h: Math.round(hsl.h * 360), s: +hsl.s.toFixed(2) }; };
      const out = { rob: {}, dogs: [], rd: main(MISC.rd.body) };
      Object.keys(ROB).forEach(id => { out.rob[id] = main(ROB[id].sh); });
      POOL.pdogs.forEach(m => { if (m.g.visible) out.dogs.push(main(m.body)); });
      return out;
    });
    Object.entries(r.rob).forEach(([id, c]) => ok(c.h >= 100 && c.h <= 160 && c.s > 0.4, `${id} arm is not green: hue ${c.h} sat ${c.s}`));
    ok(r.dogs.length >= 1, 'no finished dog to check');
    r.dogs.concat([r.rd]).forEach(c => ok(c.h >= 40 && c.h <= 60 && c.s > 0.5, `a dog is not yellow: hue ${c.h} sat ${c.s}`));
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'loads with no errors and the 3D scene up'(b) {
    const p = await open(b);
    await p.waitForTimeout(1500);
    eq(await p.evaluate(() => DOG.Scene.ok), true, 'Scene.ok');
    ok(await p.evaluate(() => DOG.Scene.debug().HOV.length > 500), 'hover parts registered');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'a finished dog walks to the new hire line and the count goes up'(b) {
    const p = await open(b);
    const r = await p.evaluate(() => {
      for (let i = 0; i < 80; i++) { __dog.step(50); if (__dog.w.pdogs.some(d => d.st === 'line')) break; }
      return { line: __dog.w.pdogs.filter(d => d.st === 'line').length, built: __dog.w.counters.built, t: __dog.w.t, alarm: !!__dog.plc.v.Any_Alarm };
    });
    ok(r.line >= 1, `no dog reached the line by t=${r.t.toFixed(0)}s`);
    // round 5: one taped square, a floating welcome sign over it, and the dogs wait inside the square
    const sq = await p.evaluate(() => { const q = __dog.Line.L.HIRE.sq, { MISC } = DOG.Scene.debug(), s = MISC.hireSign;
      return { q, inside: __dog.w.pdogs.filter(d => d.st === 'line').every(d => d.x - 0.4 > q[0] && d.x + 0.4 < q[2] && d.z - 0.5 > q[1] && d.z + 0.5 < q[3]),
        sign: !!s && s.visible && s.position.y > 2 && s.position.x > q[0] && s.position.x < q[2] && s.position.z > q[1] && s.position.z < q[3], max: __dog.Line.L.HIRE.max,
        square: Math.abs((q[2] - q[0]) - (q[3] - q[1])) < 0.01 }; });
    ok(sq.inside, 'a dog in the line is outside the taped square');
    ok(sq.sign, 'no New hires welcome! sign floating over the square');
    eq(sq.max, 3, 'the line holds 3 dogs'); ok(sq.square, 'the new hire tape is not square: ' + JSON.stringify(sq.q));
    ok(r.built >= 1, 'built count did not go up');
    eq(r.alarm, false, 'alarm during a clean run');
    await p.waitForTimeout(300);
    eq(await p.$eval('#cBuilt', e => e.textContent), String(r.built), 'built chip');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'parts sit on the floor, nothing floats or sinks'(b) {
    const p = await open(b);
    await p.evaluate(() => { for (let i = 0; i < 80; i++) { __dog.step(50); if (__dog.w.pdogs.some(d => d.st === 'line')) break; } });
    await p.frames2(); await p.frames2();
    const r = await p.evaluate(() => {
      const { POOL } = DOG.Scene.debug(), box = new THREE.Box3(), out = { dogs: [], legs: [] };
      POOL.pdogs.forEach((m, id) => { const d = __dog.w.pdogs.find(x => x.id === id); if (d && d.st === 'line') { box.setFromObject(m.g); out.dogs.push(+box.min.y.toFixed(3)); } });
      POOL.legs.forEach(m => { if (m.g.visible) { box.setFromObject(m.g); out.legs.push(+box.min.y.toFixed(3)); } });
      return out;
    });
    ok(r.dogs.length >= 1, 'no dog on the line to check');
    r.dogs.forEach(y => ok(y > -0.03 && y < 0.05, `dog on the line has its lowest point at y=${y}`));
    r.legs.forEach(y => ok(y > -0.02, `a leg sinks into the floor, y=${y}`));
  },
  async 'rung editor: a bad rung fails verify, a good one is accepted'(b) {
    const p = await open(b);
    await p.click('[data-tab="plc"]');
    await p.locator('#lad .rung .rn').first().click();
    const orig = await p.$eval('#edT', e => e.value);
    await p.fill('#edT', 'XIC(No_Such_Tag)OTE(Line_Auto);');
    await p.click('#edV');
    const msg = await p.$eval('#edM', e => e.textContent);
    ok(/No_Such_Tag/.test(msg), 'verify message should name the bad tag, got: ' + msg);
    await p.fill('#edT', orig);
    await p.fill('#edC', 'Edited in the page test');
    await p.click('#edA');
    await p.waitForSelector('#toast:not([hidden])');
    ok(/accepted/.test(await p.$eval('#toast', e => e.textContent)), 'accept toast');
    ok(await p.evaluate(() => Object.values(__dog.plc.prog.programs).some(pr => pr.routines.some(r => r.rungs.some(g => g.comment === 'Edited in the page test')))), 'comment not in the program');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'practice fault raises an alarm the alarm tab counts'(b) {
    const p = await open(b);
    await p.click('[data-tab="shift"]');
    await p.selectOption('#sFault', 'spatter');
    await p.click('#sPractice');
    const r = await p.evaluate(() => {
      for (let i = 0; i < 120; i++) { __dog.step(50); if (__dog.plc.v.Any_Alarm) break; }
      return { alarm: !!__dog.plc.v.Any_Alarm, mode: __dog.game.mode, causes: __dog.game.causes.length, t: __dog.w.t };
    });
    eq(r.mode, 'practice', 'mode');
    eq(r.causes, 1, 'one practice fault in');
    ok(r.alarm, `no alarm by t=${r.t.toFixed(0)}s`);
    await p.waitForTimeout(400);
    ok((await p.$eval('#almCnt', e => e.textContent)).trim() !== '', 'alarm tab count is empty');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'part cards and focus work for a sensor'(b) {
    const p = await open(b);
    const dev = await p.evaluate(() => DOG.IO.byTag.ST2_Nest_PX.dev);
    eq(await p.evaluate(d => DOG.Scene.focusDev(d), dev), true, 'focusDev ' + dev);
    await p.evaluate(d => __dog.card(d), dev);
    ok(await p.$eval('#pinfo', e => !e.hidden), 'card did not open');
    ok((await p.$eval('#piT', e => e.textContent)).includes(dev), 'card title should name ' + dev);
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'sequence shows what a station waits on'(b) {
    const p = await open(b);
    await p.evaluate(() => { __dog.step(200); __dog.showTab('seq'); __dog.refresh(); });
    const r = await p.evaluate(() => {
      const D = __dog.DOG.Diag, plc = __dog.plc, out = [];
      D.stations(plc).forEach(st => {
        const card = document.querySelector(`[data-st="${st.prog}"]`); if (!card) { out.push(st.prog + ': no card'); return; }
        const now = card.querySelector('.track .now');
        if (!now || now.textContent.trim() !== String(plc.get(st.tag))) out.push(st.prog + ': step track does not mark step ' + plc.get(st.tag));
        if (card.querySelectorAll('.track span').length < 2) out.push(st.prog + ': step track has fewer than 2 steps');
        const wf = D.waitingFor(plc, st), open = [];
        wf.rungs.forEach(g => g.conds.forEach(c => { if (!c.ok && !c.any) open.push(c.args[0]); }));
        const wt = (card.querySelector('.wait') || {}).textContent || '';
        if (!wt) out.push(st.prog + ': no waiting on line');
        open.forEach(tag => { const io = __dog.DOG.IO.byTag[tag]; if (!wt.includes(tag) || (io && !wt.includes(io.dev))) out.push(st.prog + ': waiting on line should name ' + tag + (io ? ' and ' + io.dev : '') + ', got: ' + wt); });
        if (!card.querySelector('details')) out.push(st.prog + ': no fold-out with the full rung list');
      });
      return out;
    });
    eq(r.length, 0, r.join(' | '));
    // the fold-out stays open when the page refreshes
    await p.evaluate(() => document.querySelector('[data-st] details summary').click());
    await p.evaluate(() => { __dog.step(20); __dog.refresh(); __dog.refresh(); });
    ok(await p.$eval('[data-st] details', e => e.open), 'fold-out closed itself on refresh');
    ok(await p.$$eval('[data-st] details [data-jump]', l => l.length > 0), 'fold-out has no rung buttons');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'io drawings light live and stay small'(b) {
    const p = await open(b);
    await p.evaluate(() => { __dog.showTab('io'); __dog.refresh(); });
    const n = await p.evaluate(() => ({ cards: document.querySelectorAll('#ioArt svg [data-mod]').length, mods: __dog.DOG.IO.modules.length, drops: document.querySelectorAll('#ioArt svg').length, h: Math.max(...[...document.querySelectorAll('#ioArt svg')].map(s => s.getBoundingClientRect().height)) }));
    eq(n.cards, n.mods, 'one drawn card per I/O module');
    eq(n.drops, 2, 'one drawing per drop');
    ok(n.h > 40 && n.h <= 140, 'drawing height ' + n.h + ' should be small (40..140 px)');
    // an output LED follows the output: stop the line, the conveyor run LED goes dark; start, it can light
    const led = async () => p.evaluate(() => { __dog.refresh(); const e = document.querySelector('#ioArt [data-led="ZA_Stack_Green"]'); return e && e.classList.contains('on'); });
    await p.evaluate(() => { __dog.Line.press(__dog.w, __dog.plc, 'HMI_Stop'); __dog.step(10); });
    eq(await led(), false, 'green stack LED with the line stopped');
    await p.evaluate(() => { __dog.Line.press(__dog.w, __dog.plc, 'HMI_Start'); __dog.step(40); });
    eq(await led(), true, 'green stack LED with the line running');
    // tapping a drawn card jumps to its list
    await p.click('#ioArt [data-mod="1"]');
    ok(await p.evaluate(() => { const m = document.querySelectorAll('#ioM .mod')[1]; return m.classList.contains('sel'); }), 'list card 1 not picked after tapping its drawing');
    // the PLC tab has a small rack drawing
    await p.evaluate(() => __dog.showTab('plc'));
    const rh = await p.evaluate(() => { const s = document.querySelector('#plcRack svg'); return s ? s.getBoundingClientRect().height : 0; });
    ok(rh > 40 && rh <= 130, 'rack drawing height ' + rh);
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'hint glow follows the fix and can be turned off'(b) {
    const p = await open(b);
    await p.evaluate(() => localStorage.removeItem('dog.glow'));
    await p.click('[data-tab="shift"]');
    ok(await p.$eval('#glowT', e => e.checked), 'hint glow should be on by default');
    await p.selectOption('#sFault', 'spatter');
    await p.click('#sPractice');
    await p.evaluate(() => { for (let i = 0; i < 160 && !__dog.plc.v.Any_Alarm; i++) __dog.step(50); __dog.showTab('tech'); __dog.refresh(); });
    ok(await p.evaluate(() => __dog.plc.v.Any_Alarm), 'no alarm from the practice fault');
    const lit = () => p.evaluate(() => { __dog.refresh(); return [...document.querySelectorAll('.glow')].filter(e => e.offsetParent).length; });
    ok(await lit() > 0, 'nothing glows with a fault down');
    // off: nothing glows, and it is saved
    await p.evaluate(() => { __dog.showTab('shift'); });
    await p.click('#glowT');
    eq(await p.evaluate(() => localStorage.getItem('dog.glow')), '0', 'glow setting saved');
    await p.evaluate(() => __dog.showTab('tech'));
    eq(await lit(), 0, 'glow is off but something still glows');
    await p.evaluate(() => { __dog.showTab('shift'); });
    await p.click('#glowT');
    await p.evaluate(() => __dog.showTab('tech'));
    // follow the glow, button by button, until the line is back up
    let clicks = 0, done = false;
    for (let i = 0; i < 120 && !done; i++) {
      const id = await p.evaluate(() => { __dog.refresh(); const g = [...document.querySelectorAll('.glow')].find(e => e.offsetParent && e.tagName === 'BUTTON' && !e.disabled); if (!g) return null; g.click(); return g.id || g.dataset.act || g.dataset.go || g.textContent; });
      if (id) clicks++;
      done = await p.evaluate(() => { __dog.step(30); return !__dog.game.openCauses().length && !!__dog.plc.v.Line_Auto && !__dog.plc.v.Any_Alarm; });
    }
    ok(done, 'following the glow did not get the line back up');
    ok(clicks >= 3, 'only ' + clicks + ' glowing buttons were clicked');
    eq(await lit(), 0, 'something still glows with the line back up');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'Watch out for team lead: face to face, jokes that change, thumbs up and down'(b) {
    const p = await open(b);
    await p.click('[data-cam="lead"]');
    await p.waitForSelector('.quip:not([hidden])', { timeout: 10000 });
    const q1 = await p.$eval('.quip span', e => e.textContent);
    ok(await p.evaluate(t => DOG.QUIPS.includes(t), q1), 'bubble text is not one of the jokes: ' + q1);
    eq(await p.$eval('.quip b', e => e.textContent), 'Maintenance team lead', 'bubble header');
    eq(await p.$eval('[data-cam="lead"]', e => e.classList.contains('on')), true, 'lead button not lit');
    await p.waitForTimeout(1500);
    const cam = await p.evaluate(() => { const { MISC, K } = DOG.Scene.debug(), h = MISC.insp.head.getWorldPosition(new THREE.Vector3()), v = h.clone().project(K.camera);
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(MISC.insp.head.getWorldQuaternion(new THREE.Quaternion())), toCam = K.camera.position.clone().sub(h).normalize();
      return { d: K.camera.position.distanceTo(h), x: v.x, y: v.y, facing: f.dot(toCam) }; });
    ok(cam.d < 2 && Math.abs(cam.x) < 0.6 && Math.abs(cam.y) < 0.6 && cam.facing > 0.7, 'not face to face: ' + JSON.stringify(cam));
    ok(await p.evaluate(() => { const s = document.getElementById('stage').getBoundingClientRect(), q = document.querySelector('.quip').getBoundingClientRect(); return q.left >= s.left - 1 && q.right <= s.right + 1 && q.top >= s.top - 1 && q.bottom <= s.bottom + 1; }), 'bubble spills out of the 3D view');
    // a new joke every 9 s while you stay
    await p.evaluate(() => { DOG.Scene.debug().Q.since = 8.9; });
    await p.waitForFunction(t => document.querySelector('.quip span').textContent !== t, q1, { timeout: 6000 });
    // thumbs up: thumb shows and points up. Thumbs down: points down. Both go away after.
    const thumb = () => p.evaluate(() => { const th = DOG.Scene.debug().MISC.insp.arms[0].th; th.updateMatrixWorld(true); return { vis: th.visible, y: new THREE.Vector3(0, 0, 1).transformDirection(th.matrixWorld).y }; });
    const mid = () => p.waitForFunction(() => { const R = DOG.Scene.debug().MISC.leadI.react; return R && R.t > 1.1 && R.t < 1.9; }, null, { timeout: 8000, polling: 'raf' });
    await p.evaluate(() => DOG.Scene.leadReact(true)); await mid();
    let t = await thumb(); ok(t.vis && t.y > 0.6, 'thumbs up is off: ' + JSON.stringify(t));
    await p.waitForFunction(() => !DOG.Scene.debug().MISC.leadI.react, null, { timeout: 10000 });
    t = await thumb(); ok(!t.vis, 'thumb still out after the thumbs up');
    await p.evaluate(() => DOG.Scene.leadReact(false)); await mid();
    t = await thumb(); ok(t.vis && t.y < -0.6, 'thumbs down is off: ' + JSON.stringify(t));
    // leaving the view puts the bubble away
    await p.click('[data-cam="line"]');
    await p.waitForTimeout(400);
    ok(await p.$eval('.quip', e => e.hidden), 'bubble stayed up after leaving the view');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'team lead stands with arms crossed and does idle bits'(b) {
    const p = await open(b);
    const r = await p.evaluate(() => new Promise(res => {
      const { MISC } = DOG.Scene.debug(), I = MISC.leadI, H = MISC.insp, got = new Set(), t0 = performance.now();
      const f = () => { I.rest = Math.min(I.rest, 0.2); if (I.bit) got.add(I.bit); if (got.size >= 2 || performance.now() - t0 > 45000) res({ bits: [...got] }); else requestAnimationFrame(f); };
      f();
    }));
    ok(r.bits.length >= 2, 'team lead did not do his idle bits: ' + r.bits.join(','));
    // at rest: both hands in front of the body, each past the middle toward the other side (crossed)
    const c = await p.evaluate(() => { const { MISC } = DOG.Scene.debug(), I = MISC.leadI, H = MISC.insp; I.bit = null; I.react = null; I.rest = 1e9; return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => {
      H.g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(H.g.matrixWorld).invert();
      const hand = a => new THREE.Vector3(0, -0.3, 0).applyMatrix4(a.el.matrixWorld).applyMatrix4(inv);
      const R = hand(H.arms[0]), L = hand(H.arms[1]); res({ R: [R.x, R.y, R.z], L: [L.x, L.y, L.z] }); }))); });
    ok(c.R[0] > 0.02 && c.L[0] < -0.02 && c.R[2] > 0.08 && c.L[2] > 0.08, 'arms are not crossed: ' + JSON.stringify(c));
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async '10x speed runs the line ten times as fast with no errors'(b) {
    const p = await open(b);
    await p.click('[data-spd="10"]');
    const t0 = await p.evaluate(() => __dog.w.t);
    await p.waitForTimeout(4000);
    const t1 = await p.evaluate(() => __dog.w.t);
    ok(t1 - t0 > 12, `sim only moved ${(t1 - t0).toFixed(1)} s in 4 s at 10x`);
    eq(await p.$eval('[data-spd="10"]', e => e.classList.contains('on')), true, '10x button not lit');
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  },
  async 'phone width has no sideways scroll'(b) {
    const p = await open(b, { width: 390, height: 844 });
    await p.waitForTimeout(1000);
    for (const t of ['hmi', 'alm', 'seq', 'plc', 'io', 'tech', 'shift']) {
      await p.evaluate(t => __dog.showTab(t), t);
      await p.waitForTimeout(150);
      const sw = await p.evaluate(() => document.documentElement.scrollWidth);
      ok(sw <= 392, `tab ${t}: page is ${sw}px wide on a 390px screen`);
    }
    eq(p.errs.length, 0, 'errors: ' + p.errs.join(' | '));
  }
};

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let pass = 0, fail = 0;
  for (const [name, fn] of Object.entries(tests)) {
    if (filter && !name.includes(filter)) continue;
    try { await fn(b); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message); }
    while (OPEN.length) await OPEN.pop().close().catch(() => {});
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
