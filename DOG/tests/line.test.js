const assert = require('assert');
const harness = require('./harness');
const T = []; const test = (n, f) => T.push([n, f]);

test('signal chain: healthy, loose terminal, broken cable, dead sensor, dirty', () => {
  const { DOG } = harness(); const IO = DOG.IO, p = IO.byTag.ST1_Leg1_Seated;
  let v = IO.chain(p, IO.newLink(), true, true); assert.strictEqual(v.moduleIn, 1);
  v = IO.chain(p, Object.assign(IO.newLink(), { looseSig: 1 }), true, true);
  assert.ok(v.sensorOut); assert.strictEqual(v.moduleIn, 0); assert.ok(v.plugBlack > 20); assert.strictEqual(v.tbSignal, 0);
  v = IO.chain(p, Object.assign(IO.newLink(), { cable: 0 }), true, true); assert.strictEqual(v.plugBrown, 0); assert.ok(!v.sensorOut); assert.strictEqual(v.tbSupply, 24);
  v = IO.chain(p, Object.assign(IO.newLink(), { sensor: 0 }), true, true); assert.strictEqual(v.plugBrown, 24); assert.ok(!v.sensorOut);
  v = IO.chain(p, Object.assign(IO.newLink(), { dirty: 1 }), false, true); assert.strictEqual(v.moduleIn, 1);
});

test('clean run builds dogs with no alarms', () => {
  const h = harness(); h.start();
  h.run(360);
  assert.deepStrictEqual(JSON.stringify(h.alarms()), '[]');
  assert.ok(h.built() >= 4, 'built ' + h.built() + ' steps ' + ['ST1', 'ST2', 'ST3', 'ST4', 'ST5'].map(s => s + '=' + h.plc.v[s + '_Step']).join(' '));
});

test('zone A disconnect off stops the weld robots and drops auto', () => {
  const h = harness(); h.start();
  h.run(60, () => h.w.rob.R1.st === 'run');
  const before = Object.assign({}, h.w.rob.R1.tcp);
  h.w.zones.A.disc = 0; h.run(3);
  assert.strictEqual(h.w.rob.R1.st, 'fault');
  assert.strictEqual(h.plc.v.Line_Auto, 0);
  const t = h.w.rob.R1.tcp; h.run(2);
  assert.ok(Math.abs(t.x - h.w.rob.R1.tcp.x) < 1e-9);
});

test('G1 refuses with no pallet at ST3', () => {
  const h = harness();
  h.w.pallets.forEach(p => { if (Math.abs(p.s - h.DOG.Line.L.CV.s30) < 0.05) p.s += 3; });
  h.plc.v.G1.Cmd_Prog = 1; h.plc.v.G1.Cmd_Start = 1;
  // put legs in the weld nest so that is not the reason
  const back = 1 - h.DOG.Line.ttFront(h.w); for (let k = 0; k < 4; k++) h.w.tt.sides[back][k] = { id: 900 + k, p: { x: 0, y: 0, z: 0 }, welded: 1 };
  h.DOG.Line.step(h.w, { v: h.plc.v, io: {}, scan() {}, get: () => 0 }, 0.05);
  assert.strictEqual(h.w.rob.G1.st, 'fault'); assert.match(h.w.rob.G1.msg, /no pallet/);
});

test('Nic left standing at ST1 does not block RD-01, and the line keeps building', () => {
  const h = harness(); h.start();
  const r = h.DOG.Line.techGo(h.w, 'ST1'); assert.ok(r.ok, r.why);
  h.run(30, () => h.w.tech.spot === 'ST1');
  assert.strictEqual(h.w.tech.spot, 'ST1');
  h.run(300);
  assert.ok(h.built() >= 3, 'built ' + h.built() + ', RD-01 ' + h.w.dog.state + ' at ' + h.w.dog.x.toFixed(2) + ',' + h.w.dog.z.toFixed(2) + ', Nic at ' + h.w.tech.spot);
  assert.strictEqual(h.w.tech.spot, 'ST1', 'Nic should still be at ST1');
});

// ---------- round 4 walks ----------
const L4 = () => require('./load')(['plc.js', 'kin.js', 'io.js', 'line.js']).Line;
const plen = (N, p) => p.slice(1).reduce((a, k, i) => a + Math.hypot(N[k][0] - N[p[i]][0], N[k][1] - N[p[i]][1]), 0);
const outsideFences = s => !s.INSIDE;
test('walks are direct: no long way round between spots outside the fences', () => {
  const Line = L4(), S = Line.SPOTS, N = Line.NODES, out = Object.keys(S).filter(k => !Line.INSIDE[k]);
  const bad = [];
  out.forEach((a, i) => out.slice(i + 1).forEach(b => {
    const p = Line.route(a, b, () => true, () => 0); const L = plen(N, p), d = Math.hypot(S[a][0] - S[b][0], S[a][1] - S[b][1]);
    if (L > 1.5 * d + 0.6) bad.push(`${a}->${b} ${L.toFixed(1)} m for ${d.toFixed(1)} m`);
  }));
  const pair = (a, b) => plen(N, Line.route(a, b, () => true, () => 0));
  assert.ok(pair('LOTO_A', 'GATE_A') <= 1.2, 'LOTO A to gate A ' + pair('LOTO_A', 'GATE_A'));
  assert.ok(pair('LOTO_B', 'GATE_B') <= 1.2, 'LOTO B to gate B ' + pair('LOTO_B', 'GATE_B'));
  // the ST1 spot sits in RD-01's lane, so trips there have to use the aisle; allow those
  const real = bad.filter(x => !/ST1|BF|ST5/.test(x));
  assert.deepStrictEqual(real, [], real.join('; '));
});
test('walks vary: the same trip does not always take the same path', () => {
  const Line = L4(); let varied = 0;
  [['BENCH', 'LOTO_A'], ['PANEL', 'GATE_B'], ['BENCH', 'ZA_IO'], ['PANEL', 'LOTO_B'], ['BENCH', 'PE'], ['ZA_IO', 'BENCH'], ['LOTO_B', 'PANEL']].forEach(([a, b]) => {
    const seen = new Set(); let r = 0.01;
    for (let i = 0; i < 30; i++) { r = (r * 9301 + 0.4927) % 1; const rr = r; seen.add(Line.route(a, b, () => true, () => rr).join(' ')); }
    if (seen.size >= 2) varied++;
  });
  assert.ok(varied >= 5, 'only ' + varied + ' trips had more than one path');
});
test('walks stay out of the fences, the robots and RD-01 lane', () => {
  const Line = L4(), N = Line.NODES, Z = [Line.L.ZONE_A, Line.L.ZONE_B], R = 0.2, bad = [];
  const inBox = (b, x, z, m) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
  const RD = { x0: -7.7, x1: -3.95, z0: 1.9, z1: 3.3 };
  Line.EDGES.forEach(e => {
    const [a, b] = e, A = N[a], B = N[b];
    const n = Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 0.1);
    for (let i = 0; i <= n; i++) {
      const x = A[0] + (B[0] - A[0]) * i / n, z = A[1] + (B[1] - A[1]) * i / n;
      const ins = Line.INSIDE[a] || Line.INSIDE[b];
      if (!e[2] && !ins && Z.some(b2 => inBox(b2, x, z, R))) { bad.push(`${a}-${b} into a fence at ${x.toFixed(2)},${z.toFixed(2)}`); break; }
      if (!/ST1|a_ST10|a_m9/.test(a + b) && inBox(RD, x, z, 0)) { bad.push(`${a}-${b} through RD-01 lane`); break; }
    }
  });
  assert.deepStrictEqual(bad, [], bad.join('; '));
});
test('Nic walks a trip faster than before and rounds corners', () => {
  const h = harness(); h.start(); const w = h.w;
  ['LOTO_A', 'PE', 'GATE_B', 'BENCH', 'ZA_IO'].forEach(dest => {
    const r = h.DOG.Line.techGo(w, dest); assert.ok(r.ok, r.why);
    let t = 0, minV = 9, dist = 0, px = w.tech.x, pz = w.tech.z, corners = 0;
    for (let i = 0; i < 1200 && w.tech.spot !== dest; i++) {
      const n0 = w.tech.path.length;
      h.DOG.Line.step(w, h.plc, 0.05); t += 0.05; dist += Math.hypot(w.tech.x - px, w.tech.z - pz); px = w.tech.x; pz = w.tech.z;
      if (w.tech.path.length < n0 && w.tech.path.length) { corners++; minV = Math.min(minV, w.tech.v); }
    }
    assert.strictEqual(w.tech.spot, dest);
    assert.ok(dist / t > 1.1, `${dest}: average ${(dist / t).toFixed(2)} m/s over ${dist.toFixed(1)} m`);
    if (corners) assert.ok(minV > 0.5, `${dest}: Nic slowed to ${minV.toFixed(2)} m/s at a corner`);
  });
});

// round 5 softlock: RD-01 needed to turn while Nic stood 0.84 m behind it, and waited for him forever.
test('RD-01 never freezes because Nic is standing close while it turns', () => {
  const h = harness(), { w } = h; h.start(); h.run(1);
  const d = w.dog, to = [-5.6, 2.52, Math.PI];
  Object.assign(d, { x: -6.31, z: 2.95, ry: 1.56, v: 0, state: 'walk', el: 0 }); d.cur = { t: 'walk', to }; d.q = d.q || [];
  Object.assign(w.tech, { x: -6.9, z: 2.35, path: [], act: null });
  const d0 = Math.hypot(to[0] - d.x, to[1] - d.z);
  h.run(8, () => d.cur && d.cur.to !== to);
  const d1 = Math.hypot(to[0] - d.x, to[1] - d.z);
  assert.ok(!d.cur || d.cur.to !== to || d1 < d0 - 0.3, `RD-01 stuck: ${d0.toFixed(2)} m to go, still ${d1.toFixed(2)} m after 8 s`);
});

let fail = 0; const flt = process.argv[2];
for (const [n, f] of T) { if (flt && !n.includes(flt)) continue; try { f(); console.log('ok  ', n); } catch (e) { fail++; console.log('FAIL', n, '\n   ', e.message); } }
console.log(fail ? `${fail} failed` : 'all passed'); process.exit(fail ? 1 : 0);
