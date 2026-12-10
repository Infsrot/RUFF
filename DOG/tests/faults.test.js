// Every fault must be findable and fixable by a tech who only uses the tools:
// alarms, the sequence "waiting for" view, I/O LEDs, look, meter. No peeking at the fault.
const assert = require('assert');
const harness = require('./harness');
const T = []; const test = (n, f) => T.push([n, f]);

function rig(type, code) {
  const h = harness(['faults.js']);
  const { DOG, w, plc } = h;
  h.start();
  h.run(70); // let the line fill up first
  const g = new DOG.Game(w, plc, { mode: 'practice', fault: type, code: code || 'seed1' });
  h.g = g;
  h.tick = (sec, stopIf) => { const n = Math.round(sec / 0.05); for (let i = 0; i < n; i++) { DOG.Line.step(w, plc, 0.05); g.step(0.05); if (stopIf && stopIf()) return true; } return false; };
  h.go = spot => { const r = DOG.Line.techGo(w, spot); if (!r.ok) throw new Error('go ' + spot + ': ' + r.why); h.tick(60, () => w.tech.spot === spot); if (w.tech.spot !== spot) throw new Error('never got to ' + spot + ' at ' + w.tech.x.toFixed(2) + ',' + w.tech.z.toFixed(2) + ' path ' + w.tech.path.map(p => p.k).join('>') + ' act ' + (w.tech.act && w.tech.act.label)); };
  h.act = id => { const r = DOG.Tech.do(w, plc, id); if (!r.ok) throw new Error(id + ': ' + r.msg); h.tick(60, () => !w.tech.act); return (w.notes[w.notes.length - 1] || {}).text || ''; };
  h.lockout = z => {
    h.press('HMI_Stop'); h.tick(0.5);
    h.go('LOTO_' + z); ['disc_off', 'lock_on', 'tag_on', 'air_dump'].forEach(s => h.act(`loto:${z}:${s}`));
    h.tick(4); h.act(`loto:${z}:try`);
    h.go('GATE_' + z); h.act(`gate:${z}:open`);
  };
  h.restore = z => {
    h.go('GATE_' + z); h.act(`gate:${z}:close`);
    h.go('LOTO_' + z); ['tag_off', 'lock_off', 'air_on', 'disc_on'].forEach(s => h.act(`loto:${z}:${s}`));
    h.tick(3);
  };
  h.resetStart = () => { h.press('HMI_Reset'); h.tick(0.5); h.press('HMI_Start'); h.tick(0.5); };
  return h;
}

// candidates: inputs the stuck sequences are waiting on, plus devices named in alarm text
function candidates(h) {
  const { DOG, plc, g } = h, IO = DOG.IO, out = [];
  const addTag = (tag, want, depth) => {
    if (IO.byTag[tag]) { if (!out.find(c => c.tag === tag)) out.push({ tag, want }); return; }
    if (depth > 1 || /^ALM_|_Run$|Power_OK$/.test(tag)) return;
    plc.prog.programs.forEach(p => p.routines.forEach(r => r.rungs.forEach(rg => {
      let writes = false; DOG.PLC.eachIns(rg.ast, i => { if (i.op === 'OTE' && i.args[0] === tag) writes = true; });
      if (writes) DOG.PLC.eachIns(rg.ast, i => { if ((i.op === 'XIC' || i.op === 'XIO') && !i.hi) addTag(i.args[0], i.op === 'XIC' ? 1 : 0, depth + 1); });
    })));
  };
  DOG.Diag.stations(plc).forEach(st => {
    DOG.Diag.waitingFor(plc, st).rungs.forEach(r => r.conds.forEach(c => {
      const list = (c.sub || []).concat(c.any ? [] : [c]);
      list.forEach(x => { if (!x.ok && (x.op === 'XIC' || x.op === 'XIO')) addTag(x.args[0].replace(/\.DN$/, ''), x.op === 'XIC' ? 1 : 0, 0); });
    }));
  });
  g.alarmLog.filter(a => !a.cleared).forEach(a => (a.text.match(/[A-Z]{2}-\d{3}/g) || []).forEach(dev => { const p = IO.byDev[dev]; if (p) addTag(p.tag, p.kind === 'pe' ? 0 : 1, 0); }));
  return out;
}

function solve(h) {
  const { DOG, w, plc } = h, IO = DOG.IO;
  const cands = candidates(h);
  const fixes = [];
  for (const c of cands) {
    const p = IO.byTag[c.tag];
    if (p.kind !== 'px' && p.kind !== 'pe') continue;
    const z = p.zone;
    if (z && !w.zones[z].lock) h.lockout(z);
    h.go(p.loc === 'ST2' || p.loc === 'ST3' || p.loc === 'ST4' ? p.loc : p.loc);
    const look = h.act('look:' + p.dev);
    let fixed = false;
    if (c.want === 0) {
      if (/spatter|dust/.test(look)) { h.act('clean:' + p.dev); fixed = true; }
    } else if (/Amber output LED ON/.test(look)) {
      // sensor is on, PLC sees off: check the terminal
      const box = p.drop + '_IO';
      if (z && w.zones[z].lock && w.tech.spot && DOG.Line.INSIDE[w.tech.spot]) { /* walk out through the gate */ }
      h.go(box);
      const m = h.act('metertb:' + p.tag);
      if (/pulls out/.test(m)) { h.act('tighten:' + p.tag); fixed = true; }
    } else if (/No LEDs lit at all|No power LED/.test(look)) {
      const m = h.act('meter:' + p.dev);
      const brown = +(/supply\): ([\d.]+) V/.exec(m)[1]);
      if (brown < 5) h.act('cable:' + p.dev); else h.act('sensor:' + p.dev);
      fixed = true;
    } else if (/sitting high|slid off/.test(look)) {
      if (p.loc === 'ST1') {
        plc.v.HMI_DogHold = 1; h.tick(30, () => w.dog.x < -8.4 || !w.dog.cur);
        const nest = h.act('look:nest');
        [0, 1, 2, 3].forEach(i => { if (new RegExp(['leg 1 \\(left end\\)', 'leg 2', 'leg 3', 'leg 4 \\(right end\\)'][i] + ': sitting high').test(nest)) h.act('reseat10:' + i); });
        plc.v.HMI_DogHold = 0;
      } else {
        const pal = h.act('look:pal40');
        [0, 1, 2, 3].forEach(k => { if (new RegExp(`slot ${k + 1}: leg slid`).test(pal)) h.act('reseat40:' + k); });
      }
      fixed = true;
    }
    if (fixed) fixes.push(p.dev);
    if (fixed) break;
  }
  ['A', 'B'].forEach(z => { if (w.zones[z].lock || !w.zones[z].gate) h.restore(z); });
  h.resetStart();
  return fixes;
}

function scenario(type, code) {
  const h = rig(type, code);
  const hit = h.tick(400, () => h.g.alarmLog.length > 0);
  assert.ok(hit, `${type}: no alarm showed up`);
  let fixes = [];
  for (let tries = 0; tries < 3 && h.g.openCauses().length; tries++) {
    fixes = fixes.concat(solve(h));
    h.tick(30, () => !h.g.openCauses().length);
    if (h.g.openCauses().length) { h.tick(60, () => h.alarms().length > 0); }
  }
  assert.strictEqual(h.g.openCauses().length, 0, `${type} (${code}): still broken after the tech worked it. fixes: ${fixes}`);
  // like a real tech: if something backed up and latched again, reset once more
  h.tick(25); if (h.alarms().length) h.resetStart();
  const b0 = h.built();
  h.tick(200, () => h.built() >= b0 + 2 && !h.alarms().length);
  assert.ok(h.built() >= b0 + 2, `${type} (${code}): line did not come back, alarms ${h.alarms()} auto ${h.plc.v.Line_Auto} steps ${['ST1','ST2','ST3','ST4','ST5'].map(s => s + ':' + h.plc.v[s + '_Step']).join(' ')} robots ${Object.values(h.w.rob).map(r => r.id + ':' + r.st + (r.msg ? '(' + r.msg + ')' : '')).join(' ')} dog ${h.w.dog.state} ${h.w.dog.waitMsg} flags ${["TT_Back_Clear","TT_Back_Loaded","TT_Back_Welded","ST1_StartReq","ST1_AllSeated","ST1_LoadOK_Lamp"].map(k => k + "=" + h.plc.get(k)).join(",")} sides ${JSON.stringify(h.w.tt.sides.map(s => s.map(g => g ? (g.welded ? "W" : "L") + (g.crooked ? "c" : "") : "-").join("")))} notes ${h.w.notes.slice(-12).map(n => n.text.slice(0,60)).join(" || ")} pallets ${h.w.pallets.map(p => p.s.toFixed(2) + ':' + p.slots.map(x => x ? 1 : 0).join('')).join(' ')} tt ${h.w.tt.ang.toFixed(2)} pin ${h.w.tt.pin.toFixed(2)} zones ${JSON.stringify(h.w.zones)}`);
  assert.strictEqual(h.w.counters.violations, 0); assert.strictEqual(h.w.counters.swaps, 0);
  return h;
}

['misload', 'bumpy', 'spatter', 'dustPE'].forEach(t => test('tech finds and fixes: ' + t, () => scenario(t)));

test('misload: a slow tech can still hold the dog and reseat the leg (no softlock)', () => {
  const h = rig('misload');
  assert.ok(h.tick(400, () => h.g.alarmLog.length > 0), 'no alarm');
  h.tick(90); // take your time: RD-01 comes back around and waits at the nest for a lamp that won't come
  h.go('ST1');
  const nest = h.act('look:nest');
  assert.match(nest, /sitting high/, 'look should find the high leg');
  assert.match(nest, /[Hh]old/, 'look should say to hold the dog first: ' + nest);
  const hold = h.DOG.Tech.actions(h.w, h.plc).find(a => a.id === 'holddog');
  assert.ok(hold && hold.ok, 'Nic should be able to hold the dog from ST1');
  h.act('holddog');
  assert.strictEqual(h.plc.v.HMI_DogHold, 1, 'holding the dog should press HOLD DOG');
  h.tick(10);
  const slot = [0, 1, 2, 3].find(i => new RegExp(['leg 1 \\(left end\\)', 'leg 2', 'leg 3', 'leg 4 \\(right end\\)'][i] + ': sitting high').test(nest));
  const re = h.DOG.Tech.actions(h.w, h.plc).find(a => a.id === 'reseat10:' + slot);
  assert.ok(re && re.ok, 'reseat still locked with the dog held: ' + (re && re.why) + ' dog ' + h.w.dog.state);
  h.act('reseat10:' + slot);
  h.plc.v.HMI_DogHold = 0;
  h.resetStart();
  h.tick(30, () => !h.g.openCauses().length);
  assert.strictEqual(h.g.openCauses().length, 0, 'misload not counted as fixed');
  const b0 = h.built();
  h.tick(240, () => h.built() >= b0 + 2);
  assert.ok(h.built() >= b0 + 2, 'line did not come back after the reseat, dog ' + h.w.dog.state + ' alarms ' + h.alarms());
});
['looseTerm', 'brokenCable', 'deadSensor'].forEach(t => {
  test('tech finds and fixes: ' + t + ' (several sensors)', () => {
    const seen = new Set();
    for (let i = 0; i < 40 && seen.size < 7; i++) {
      const code = t + i; const h0 = rig(t, code); const tag = h0.g.causes[0].tag;
      if (seen.has(tag)) continue; seen.add(tag);
      scenario(t, code);
    }
  });
});

test('wrong fix leaves the alarm and counts a swap', () => {
  const h = rig('spatter');
  h.tick(400, () => h.g.alarmLog.length > 0);
  h.lockout('A'); h.go('ST2');
  h.act('sensor:PX-112');
  assert.strictEqual(h.w.counters.swaps, 1);
  assert.strictEqual(h.g.openCauses().length, 1);
});

test('opening a gate on a live zone is a violation and stops the zone', () => {
  const h = rig('spatter');
  h.go('GATE_B'); h.act('gate:B:open'); h.tick(1);
  assert.strictEqual(h.w.counters.violations, 1);
  assert.strictEqual(h.plc.v.Line_Auto, 0);
  assert.ok(h.plc.v.ALM_ZB_Gate);
});

test('cannot walk inside without a lockout', () => {
  const h = rig('spatter');
  const r = h.DOG.Line.techGo(h.w, 'ST4');
  assert.ok(!r.ok); assert.match(r.why, /not locked out/);
});

test('shift mode injects faults over time and scores, and every shift is 15 minutes', () => {
  const h = harness(['faults.js']); h.start();
  const g = new h.DOG.Game(h.w, h.plc, { mode: 'shift', diff: 'legendary', code: 'abc', lengthMin: 60 });
  assert.strictEqual(g.lengthS, 15 * 60, 'a shift should last 15 minutes whatever length is asked for');
  for (let i = 0; i < 899 * 20; i++) { h.DOG.Line.step(h.w, h.plc, 0.05); g.step(0.05); }
  assert.ok(!g.over, 'shift ended before 15 minutes');
  for (let i = 0; i < 2 * 20; i++) { h.DOG.Line.step(h.w, h.plc, 0.05); g.step(0.05); }
  assert.ok(g.causes.length >= 1); assert.ok(g.over, 'shift not over after 15 minutes');
  const s = g.score(); assert.ok(s.rows.length > 3); assert.strictEqual(typeof s.total, 'number');
});

test('shift difficulty: easy, hard and legendary', () => {
  const h = harness(['faults.js']); h.start();
  const D = h.DOG.Faults.DIFF, all = Object.keys(h.DOG.Faults.TYPES);
  assert.deepStrictEqual(Object.keys(D), ['easy', 'hard', 'legendary']);
  // how often (nic, round 4): easy every 90 to 180 s, hard more often than easy, legendary a tad harder
  assert.deepStrictEqual([D.easy.lo, D.easy.hi], [90, 180]);
  assert.deepStrictEqual([D.hard.lo, D.hard.hi], [60, 120]);
  assert.deepStrictEqual([D.legendary.lo, D.legendary.hi], [40, 80]);
  assert.strictEqual(D.legendary.stack, 2); assert.strictEqual(D.hard.stack, 1); assert.strictEqual(D.easy.stack, 1);
  ['easy', 'hard', 'legendary'].forEach(k => {
    const g = new h.DOG.Game(h.w, h.plc, { mode: 'shift', diff: k, code: 'gap-' + k });
    for (let i = 0; i < 200; i++) { const s = g.nextGap(); assert.ok(s >= D[k].lo && s <= D[k].hi, k + ' gap ' + s); }
  });
  const picks = (diff, n) => { const g = new h.DOG.Game(h.w, h.plc, { mode: 'shift', diff, code: 'pick-' + diff }); const out = []; for (let i = 0; i < n; i++) out.push(g.pickType()); return out; };
  // easy: a few faults of the same simple kinds, parts and dirty sensors
  const e = picks('easy', 40);
  e.forEach(k => assert.ok(['misload', 'spatter', 'dustPE'].includes(k), 'easy picked ' + k));
  // hard: more kinds, wiring included, never the same one twice in a row
  const hd = picks('hard', 40), hk = new Set(hd);
  assert.ok(hk.size > new Set(e).size, `hard should mix more kinds than easy: ${[...hk]}`);
  assert.ok(hd.some(k => k === 'looseTerm'), 'hard should include wiring faults');
  hd.forEach((k, i) => i && assert.notStrictEqual(k, hd[i - 1], 'hard repeated ' + k + ' back to back'));
  // legendary: every kind, each one before any repeats
  const lg = picks('legendary', all.length);
  assert.deepStrictEqual([...lg].sort(), [...all].sort(), 'legendary should go through every fault before repeating: ' + lg);
  // old names from before the rename still work
  assert.strictEqual(new h.DOG.Game(h.w, h.plc, { mode: 'shift', diff: 'rough' }).diff, 'legendary');
  assert.strictEqual(new h.DOG.Game(h.w, h.plc, { mode: 'shift', diff: 'normal' }).diff, 'hard');
});

test('fix times are short (round 4)', () => {
  const h = harness(['faults.js']); h.start();
  const TM = h.DOG.Tech.TIMES;
  const want = { look: 1.5, meter: 3, metertb: 3, clean: 4, tighten: 3, reseat10: 3, reseat40: 3, cable: 12, sensor: 10, loto: 1.5, gate: 1.2, holddog: 1, releasedog: 1, press10: 1 };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(TM)), want);
  h.DOG.Line.techGo(h.w, 'PE'); for (let i = 0; i < 400 && h.w.tech.spot !== 'PE'; i++) h.DOG.Line.step(h.w, h.plc, 0.05);
  const r = h.DOG.Tech.do(h.w, h.plc, 'clean:PE-351');
  assert.ok(r.ok, r.msg); assert.strictEqual(h.w.tech.act.dur, 4); assert.strictEqual(h.w.tech.act.anim, 'clean');
});

// following only the glowing buttons must always get the line fixed and running again
function followGlow(type, code) {
  const h = rig(type, code), { DOG, w, plc, g } = h;
  assert.strictEqual(typeof DOG.Faults.nextStep, 'function');
  assert.ok(h.tick(400, () => g.alarmLog.length > 0), type + ': no alarm');
  const trail = [];
  for (let n = 0; n < 120; n++) {
    const s = DOG.Faults.nextStep(w, plc, g);
    if (!s) break;
    trail.push(JSON.stringify(s));
    if (s.spot) h.go(s.spot);
    else if (s.act) h.act(s.act);
    else if (s.hmi === 'hold') { plc.v.HMI_DogHold = plc.v.HMI_DogHold ? 0 : 1; h.tick(0.5); }
    else if (s.hmi) { h.press(s.hmi === 'reset' ? 'HMI_Reset' : s.hmi === 'start' ? 'HMI_Start' : 'HMI_Stop'); h.tick(0.6); }
    else if (s.wait) h.tick(1);
    else throw new Error('odd step ' + JSON.stringify(s));
  }
  assert.strictEqual(DOG.Faults.nextStep(w, plc, g), null, type + ' glow never finished: ' + trail.slice(-6).join(' '));
  assert.strictEqual(g.openCauses().length, 0, type + ' still broken: ' + trail.join(' '));
  assert.strictEqual(w.counters.violations, 0, 'violations'); assert.strictEqual(w.counters.swaps, 0, 'swaps'); assert.strictEqual(w.counters.trySkips, 0, 'try skips');
  ['A', 'B'].forEach(z => assert.ok(w.zones[z].disc && !w.zones[z].lock && w.zones[z].gate, 'zone ' + z + ' not restored'));
  const b0 = h.built(); h.tick(200, () => h.built() >= b0 + 2);
  assert.ok(h.built() >= b0 + 2, type + ': line did not come back. ' + trail.slice(-5).join(' '));
}
Object.keys(require('./load')(['plc.js', 'kin.js', 'io.js', 'line.js', 'faults.js']).Faults.TYPES).forEach(t =>
  test('hint glow path fixes ' + t, () => { followGlow(t, 'glow1'); followGlow(t, 'glow2'); }));

// round 5: fast fix bonus. Solve time runs from the alarm to the line back in auto. Counted once per fault.
test('fast fix bonus: tiers by solve time, once per fault, thumbs up or down', () => {
  const h = harness(['faults.js']), { DOG, w, plc } = h;
  h.start(); h.run(70);
  const g = new DOG.Game(w, plc, { mode: 'shift', diff: 'easy', code: 'bonus1' }); g.next = Infinity;
  const tick = (sec, stop) => { const n = Math.round(sec / 0.05); for (let i = 0; i < n; i++) { DOG.Line.step(w, plc, 0.05); g.step(0.05); if (stop && stop()) return true; } return false; };
  const solve = () => { for (let n = 0; n < 120; n++) { const s = DOG.Faults.nextStep(w, plc, g); if (!s) break;
    if (s.spot) { DOG.Line.techGo(w, s.spot); tick(60, () => w.tech.spot === s.spot); }
    else if (s.act) { DOG.Tech.do(w, plc, s.act); tick(60, () => !w.tech.act); }
    else if (s.hmi === 'hold') { plc.v.HMI_DogHold = plc.v.HMI_DogHold ? 0 : 1; tick(0.5); }
    else if (s.hmi) { DOG.Line.press(w, plc, s.hmi === 'reset' ? 'HMI_Reset' : s.hmi === 'start' ? 'HMI_Start' : 'HMI_Stop'); tick(0.6); }
    else tick(1); }
    tick(10, () => g.reacts.length); };
  assert.strictEqual(JSON.stringify(DOG.Faults.BONUS.map(b => [b.s, b.pts])), '[[30,150],[60,100],[90,50]]');
  // a quick one: dust on a photo eye, fixed straight off the hint path
  const c1 = g.inject('dustPE'); tick(400, () => c1.alarmAt != null); assert.ok(c1.alarmAt != null, 'dust never alarmed');
  solve();
  assert.ok(c1.solve > 0 && c1.solve < 30, 'dust solve ' + c1.solve);
  assert.strictEqual(c1.tier, 'Lightning fix'); assert.strictEqual(c1.bonus, 150);
  assert.strictEqual(g.reacts.length, 1); assert.strictEqual(JSON.stringify([g.reacts[0].good, g.reacts[0].pts]), '[true,150]');
  const row = g.score().rows.find(r => /Lightning/.test(r[0])); assert.strictEqual(JSON.stringify(row.slice(1)), '[1,150]');
  g.reacts.length = 0; tick(30); assert.strictEqual(g.reacts.length, 0, 'counted twice');
  // a slow one: walk away for 100 s before fixing. No bonus, thumbs down.
  const c2 = g.inject('dustPE'); tick(400, () => c2.alarmAt != null); assert.ok(c2.alarmAt != null, 'second dust never alarmed');
  tick(100); solve();
  assert.ok(c2.solve >= 90, 'slow solve ' + c2.solve); assert.strictEqual(c2.bonus, 0); assert.strictEqual(c2.tier, '');
  assert.strictEqual(g.reacts.length, 1); assert.strictEqual(g.reacts[0].good, false);
  const rep = g.report(); assert.strictEqual(rep.length, 2); assert.ok(rep[0].solve < 30 && rep[0].bonus === 150 && rep[1].bonus === 0, JSON.stringify(rep));
});

let fail = 0; const flt = process.argv[2];
for (const [n, f] of T) { if (flt && !n.includes(flt)) continue; try { f(); console.log('ok  ', n); } catch (e) { fail++; console.log('FAIL', n, '\n   ', e.message.split('\n').slice(0,6).join(' | ')); } }
console.log(fail ? `${fail} failed` : 'all passed'); process.exit(fail ? 1 : 0);
