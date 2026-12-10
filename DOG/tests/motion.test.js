// Motion audit: runs the line in the real page (no drawing) and checks the poses the 3D draws.
// Robots: no folding, no dipping, nothing through the machines, each other or their own turret.
// Dogs, people and the AGV: no walking through machines, each other, or the floor.
// Run: node tests/motion.test.js [robots|movers] [steps]
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const path = require('path');
const PAGE = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?test';
const which = process.argv[2] || 'all', STEPS = +(process.argv[3] || 0), WHERE = !!process.env.WHERE;

// Runs inside the page. Returns { viol: [{kind, who, what, t, n}], stats }.
function audit(opt) {
  const { DEV, ROB, MISC, POOL, K, ZN } = DOG.Scene.debug(), Kin = DOG.Kin, w = __dog.w, plc = __dog.plc;
  const B3 = new THREE.Box3();
  const skipRoots = new Set();
  Object.values(ROB).forEach(R => { skipRoots.add(R.g); skipRoots.add(R.tool); skipRoots.add(R.wr); });
  ['rd', 'tech', 'insp'].forEach(k => MISC[k] && skipRoots.add(MISC[k].g));
  MISC.agv && skipRoots.add(MISC.agv.g);
  ['tubeB1', 'tubeB2'].forEach(k => MISC[k] && MISC[k].mesh && skipRoots.add(MISC[k].mesh));
  K.walls.forEach(x => skipRoots.add(x));
  const pooled = new Set(); [POOL.legs, POOL.carriers, POOL.pdogs, POOL.pallets].forEach(M => M.forEach(m => pooled.add(m.g))); POOL.bolts.forEach(m => pooled.add(m));
  const under = (o, set) => { for (let x = o; x; x = x.parent) if (set.has(x)) return true; return false; };
  const shown = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; }; // a hidden group hides its meshes (spare rigs after a reboot)
  const lblName = o => { for (let x = o; x; x = x.parent) if (x.userData.lbl) return x.userData.lbl; return o.name || '?'; };
  const anim = new Set([MISC.disc, MISC.pin, ...(MISC.lifts || []), ...(MISC.clamp || []), ZN.gA, ZN.gB].filter(Boolean));
  Object.values(DEV).forEach(D => { if (D.blade) anim.add(D.blade); });
  const stat = [], dyn = [];
  K.scene.updateMatrixWorld(true);
  K.scene.traverse(o => {
    if (!o.isMesh || !shown(o) || under(o, skipRoots) || under(o, pooled)) return;
    const m = o.material, f0 = m && m.userData.f0; if (m && (f0 ? f0.tr && f0.op < 0.5 : m.transparent && m.opacity < 0.5)) return;
    if (o.geometry && o.geometry.type === 'PlaneGeometry') return;
    B3.setFromObject(o);
    const sz = B3.getSize(new THREE.Vector3());
    if (B3.max.y < 0.045 && !o.geometry.userData.parts) return;                                  // floor paint, floor cable covers
    if (sz.x * sz.y * sz.z > 12 || sz.x > 14 || sz.z > 14) return; // hall, floor
    const isAnim = under(o, anim);
    const c = B3.getCenter(new THREE.Vector3());
    const name = lblName(o) + (opt.where ? ` ${o.geometry.type.replace('Geometry', '')}@${c.x.toFixed(2)},${c.y.toFixed(2)},${c.z.toFixed(2)} ${sz.x.toFixed(2)}x${sz.y.toFixed(2)}x${sz.z.toFixed(2)}` : '');
    (isAnim ? dyn : stat).push(...shapes(o, name));
  });
  // world shapes of a mesh: merged meshes give one shape per part, cylinders stay cylinders
  function shapes(o, name) {
    let parts = o.geometry.userData.parts;
    if (!parts && o.geometry.type === 'TubeGeometry') {
      // cables: a chain of small boxes along the path
      const P0 = o.geometry.parameters, n = Math.max(4, Math.ceil(P0.path.getLength() / 0.08)), r = P0.radius; parts = [];
      for (let i = 0; i < n; i++) { const a = P0.path.getPoint(i / n), b = P0.path.getPoint((i + 1) / n); parts.push({ min: [Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.min(a.z, b.z) - r], max: [Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r, Math.max(a.z, b.z) + r] }); }
    }
    parts = parts || [K.shapeOf(o.geometry, null)];
    return parts.map(pt => { const e = { o, pt, name }; place(e); return e; });
  }
  function place(e) {
    const M = e.o.matrixWorld, el = M.elements;
    if (e.pt.cyl && Math.abs(el[5]) > 0.999 * Math.hypot(el[4], el[5], el[6])) {
      const c = e.pt.cyl, sy = Math.hypot(el[4], el[5], el[6]), sx = Math.hypot(el[0], el[1], el[2]);
      const p = new THREE.Vector3(c[0], (c[1] + c[3]) / 2, c[2]).applyMatrix4(M), hh = (c[3] - c[1]) / 2 * sy, r = c[4] * sx;
      e.cyl = [p.x, p.y - hh, p.z, p.y + hh, r]; e.min = [p.x - r, p.y - hh, p.z - r]; e.max = [p.x + r, p.y + hh, p.z + r];
    } else {
      const bx = e.pt.cyl ? new THREE.Box3(new THREE.Vector3(e.pt.cyl[0] - e.pt.cyl[4], e.pt.cyl[1], e.pt.cyl[2] - e.pt.cyl[4]), new THREE.Vector3(e.pt.cyl[0] + e.pt.cyl[4], e.pt.cyl[3], e.pt.cyl[2] + e.pt.cyl[4])) : new THREE.Box3(new THREE.Vector3(...e.pt.min), new THREE.Vector3(...e.pt.max));
      bx.applyMatrix4(M); e.cyl = null; e.min = [bx.min.x, bx.min.y, bx.min.z]; e.max = [bx.max.x, bx.max.y, bx.max.z];
    }
  }
  // pallets and body carriers (with their bodies) move, so they are rebuilt from the pools every step
  let moving = [];
  const refresh = () => {
    dyn.forEach(place);
    moving = [];
    [POOL.pallets, POOL.carriers].forEach(M => M.forEach(m => { if (!m.g.visible) return; m.g.traverse(o => { if (o.isMesh && o.visible && !(o.material.transparent && o.material.opacity < 0.5)) moving.push(...shapes(o, lblName(o))); }); }));
  };
  const segAB = (a, b, r) => ({ min: [Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.min(a.z, b.z) - r], max: [Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r, Math.max(a.z, b.z) + r] });
  const ov = (A, B) => A.min[0] <= B.max[0] && A.max[0] >= B.min[0] && A.min[1] <= B.max[1] && A.max[1] >= B.min[1] && A.min[2] <= B.max[2] && A.max[2] >= B.min[2];
  const shrink = (B, k) => B.cyl ? { cyl: [B.cyl[0], B.cyl[1] + k, B.cyl[2], B.cyl[3] - k, B.cyl[4] - k] } : { min: B.min.map(v => v + k), max: B.max.map(v => v - k) };
  const f2 = v => [v.x, v.y, v.z].map(n => n.toFixed(2)).join(',');
  const hits = (a, b, r, list, skip) => { const bb = segAB(a, b, r), out = []; for (const B of list) { if (!ov(bb, B)) continue; if (skip && skip(B)) continue; if (Kin.segShape(a, b, shrink(B, 0.004), r)) out.push(B.name + (opt.where ? ` part[${B.min.map(v => v.toFixed(2))}..${B.max.map(v => v.toFixed(2))}]${B.cyl ? 'cyl' : ''}  seg ${f2(a)} -> ${f2(b)} r${r}` : '')); } return out; };
  const viol = new Map();
  const add = (kind, who, what) => { const k = kind + '|' + who + '|' + what.replace(/  seg .*/, ''); const v = viol.get(k); if (v) v.n++; else viol.set(k, { kind, who, what, t: +w.t.toFixed(2), n: 1 }); };
  const steps = opt.steps;
  const ids = Object.keys(ROB);
  const P = v => ({ x: v.x, y: v.y, z: v.z });
  const lerpP = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
  let minFold = 9;
  for (let i = 0; i < steps; i++) {
    // Nic walks a loop of spots that cross the dog aisle, the hire line end and RD-01's walkway (waits 1 s at each)
    if (opt.loop) { const t = w.tech; if (!t.path.length && !t.busy) { opt._w = (opt._w || 0) - 0.05; if (opt._w <= 0) { __dog.Line.techGo(w, opt.loop[(opt._i = (opt._i || 0) + 1) % opt.loop.length]); opt._w = 1; } } }
    __dog.step(1);
    DOG.Scene.pose(0.05, w, plc);
    refresh();
    const all = stat.concat(dyn, moving);
    if (opt.robots) {
      const caps = {};
      ids.forEach(id => {
        const r = w.rob[id], A = ROB[id].A; if (!A) return;
        minFold = Math.min(minFold, A.fold);
        if (A.fold < 25 * Math.PI / 180) add('fold', id, 'elbow folded to ' + Math.round(A.fold * 180 / Math.PI) + ' deg');
        if (!A.reach) add('reach', id, 'target out of reach');
        if (A.E.y < 0.15 || A.W.y < 0.15) add('low', id, 'elbow or wrist near the floor');
        const tipCut = lerpP(A.W, A.T, Math.max(0, 1 - 0.07 / Kin.RSPEC[id].lt));
        caps[id] = [[A.S, A.E, Kin.RAD.up], [A.E, A.W, Kin.RAD.fore], [A.W, tipCut, Kin.RAD.tool]];
        // own turret and pedestal: forearm and tool must stay clear of the base axis below the shoulder
        const ax0 = { x: ROB[id].base.x, y: 0, z: ROB[id].base.z }, ax1 = { x: ROB[id].base.x, y: A.S.y + 0.1, z: ROB[id].base.z };
        if (Kin.segSeg(A.E, A.W, ax0, ax1) < 0.24 + Kin.RAD.fore) add('self', id, 'forearm through its own turret');
        if (Kin.segSeg(A.W, A.T, ax0, ax1) < 0.24 + Kin.RAD.tool) add('self', id, 'tool through its own turret');
        caps[id].forEach(([a, b, rad], k) => hits(a, b, rad, all).forEach(n => add('hit', id + ['.upper', '.fore', '.tool'][k], n)));
        // carried legs
        (r.carry || []).forEach(g => {
          const c = Math.cos(g.rx), s = Math.sin(g.rx), half = 0.25;
          const ax = { x: Math.sin(g.ry) * s, y: c, z: Math.cos(g.ry) * s };
          const a = { x: g.p.x - ax.x * half, y: g.p.y - ax.y * half, z: g.p.z - ax.z * half }, b = { x: g.p.x + ax.x * (half - 0.04), y: g.p.y + ax.y * (half - 0.04), z: g.p.z + ax.z * (half - 0.04) };
          hits(a, b, 0.006, all).forEach(n => add('hit', id + ' carried leg', n));
        });
      });
      // robot to robot: arms and the other robot's pedestal
      for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
        const A = caps[ids[a]], Bc = caps[ids[b]]; if (!A || !Bc) continue;
        if (Math.hypot(ROB[ids[a]].base.x - ROB[ids[b]].base.x, ROB[ids[a]].base.z - ROB[ids[b]].base.z) > 3.6) continue;
        A.forEach(([p, q, r1]) => Bc.forEach(([u, v, r2]) => { if (Kin.segSeg(p, q, u, v) < r1 + r2 + 0.02) add('robot', ids[a] + '/' + ids[b], 'arms touch'); }));
        [[ids[a], Bc, ids[b]], [ids[b], A, ids[a]]].forEach(([own, other, oid]) => {
          const R0 = ROB[own], ax0 = { x: R0.base.x, y: 0, z: R0.base.z }, ax1 = { x: R0.base.x, y: Kin.shY(own) + 0.1, z: R0.base.z };
          other.forEach(([p, q, r2]) => { if (Kin.segSeg(p, q, ax0, ax1) < 0.24 + r2) add('robot', oid, 'arm through ' + own + ' turret'); });
        });
      }
    }
    if (opt.movers) {
      // footprints as rectangles: half length along the heading, half width across. People are circles.
      const mv = [];
      w.pdogs.forEach(d => { if (d.y < 0.8) mv.push({ who: 'dog', st: d.st, x: d.x, z: d.z, ry: d.ry, hl: 0.42, hw: 0.25 }); });
      mv.push({ who: 'RD-01', st: w.dog.state, x: w.dog.x, z: w.dog.z, ry: w.dog.ry, hl: 0.42, hw: 0.25 });
      mv.push({ who: 'tech', x: w.tech.x, z: w.tech.z, ry: 0, hl: 0, hw: 0, r: 0.24 });
      if (MISC.insp) mv.push({ who: 'lead', x: MISC.inspA.x, z: MISC.inspA.z, ry: 0, hl: 0, hw: 0, r: 0.24 });
      if (MISC.agv) mv.push({ who: 'AGV', x: MISC.agv.g.position.x, z: MISC.agv.g.position.z, ry: Math.PI / 2, hl: 0.66, hw: 0.41 });
      const corners = m => { const c = Math.cos(m.ry), s = Math.sin(m.ry), ax = [s, c], ay = [c, -s]; return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => [m.x + ax[0] * u * m.hl + ay[0] * v * m.hw, m.z + ax[1] * u * m.hl + ay[1] * v * m.hw]); };
      // separating axis test on two rectangles (circles become small squares grown by r)
      const sat = (A, B, pad) => {
        const ca = corners(A), cb = corners(B), axes = [];
        [A, B].forEach(m => { axes.push([Math.sin(m.ry), Math.cos(m.ry)], [Math.cos(m.ry), -Math.sin(m.ry)]); });
        for (const [ux, uz] of axes) {
          const pa = ca.map(([x, z]) => x * ux + z * uz), pb = cb.map(([x, z]) => x * ux + z * uz);
          const ra = A.r || 0, rb = B.r || 0;
          if (Math.max(...pa) + ra + pad < Math.min(...pb) - rb || Math.max(...pb) + rb + pad < Math.min(...pa) - ra) return false;
        }
        return true;
      };
      for (let a = 0; a < mv.length; a++) for (let b = a + 1; b < mv.length; b++) {
        const A = mv[a], B = mv[b]; if (Math.hypot(A.x - B.x, A.z - B.z) > 2.2) continue;
        if (sat(A, B, 0.01)) add('bump', A.who + '/' + B.who, (A.st || '') + '/' + (B.st || '') + (opt.where ? ` ${A.x.toFixed(2)},${A.z.toFixed(2)},${A.ry.toFixed(2)} ${B.x.toFixed(2)},${B.z.toFixed(2)},${B.ry.toFixed(2)}` : ''));
      }
      // against the machines: sample the footprint at three heights
      mv.forEach(m => {
        if (m.who === 'AGV') return;
        const c = Math.cos(m.ry), s = Math.sin(m.ry), pts = [];
        const H = m.r ? [0.1, 0.9, 1.5] : [0.06, 0.3, 0.55];
        const nu = m.r ? 3 : 7, nv = m.r ? 3 : 4, hl = m.r ? m.r * 0.8 : m.hl, hw = m.r ? m.r * 0.8 : m.hw;
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const u = (i / (nu - 1) * 2 - 1) * hl, v = (j / (nv - 1) * 2 - 1) * hw; H.forEach(y => pts.push({ x: m.x + s * u + c * v, y, z: m.z + c * u - s * v })); }
        const bb = { min: [m.x - 0.6, 0, m.z - 0.6], max: [m.x + 0.6, 1.8, m.z + 0.6] };
        for (const B of stat.concat(dyn)) {
          if (!ov(bb, B) || B.max[1] < 0.1) continue;
          if (m.who === 'tech' && /^(Gate|LOTO|Main panel|Bench|Junction|Zone)/.test(B.name)) continue;
          const sh = shrink(B, 0.004);
          if (pts.some(p => (sh.cyl ? Kin.ptCyl(p, sh) : Kin.ptBox(p, sh)) === 0)) add('walk', m.who, (m.st ? m.st + ' ' : '') + B.name);
        }
      });
      // feet: lowest point of every posed dog
      // exact lowest vertex of the lower legs (a box around a turned sphere would read low)
      const V = new THREE.Vector3();
      const lowest = R => { let m = 9; R.body.parent.traverse(o => { if (!o.isMesh || o.geometry.type === 'PlaneGeometry') return; const a = o.geometry.attributes.position; for (let k = 0; k < a.count; k++) { V.fromBufferAttribute(a, k).applyMatrix4(o.matrixWorld); if (V.y < m) m = V.y; } }); return m; };
      POOL.pdogs.forEach((m, id) => { if (!m.g.visible) return; const d = w.pdogs.find(x => x.id === id); if (!d || d.y > 0.8 || d.st === 'hop') return; const y = lowest(m); if (y < -0.003) add('floor', 'dog', (d.st || '') + ' foot below floor by ' + (-y).toFixed(3)); if (y > 0.02 && d.st !== 'wake') add('floor', 'dog', (d.st || '') + (m.tr ? ' ' + m.tr.k : '') + ' floating ' + y.toFixed(3)); });
      if (MISC.rd) { const y = lowest(MISC.rd); if (y < -0.003) add('floor', 'RD-01', 'foot below floor by ' + (-y).toFixed(3)); if (y > 0.02) add('floor', 'RD-01', 'floating ' + y.toFixed(3)); }
    }
  }
  return { viol: [...viol.values()].sort((a, b) => b.n - a.n), stats: { t: w.t, built: w.counters.built, minFold: +(minFold * 180 / Math.PI).toFixed(1), nStat: stat.length, nDyn: dyn.length } };
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 900, height: 700 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route('**/three.min.js', r => r.fulfill({ path: '/tmp/wt/three.min.js', contentType: 'text/javascript' }));
  await p.goto(PAGE);
  await p.waitForFunction(() => window.__dog && DOG.Scene.ok);
  await p.click('#pauseBtn');
  let fail = 0;
  const run = async (name, opt) => {
    const r = await p.evaluate(audit, opt);
    const bad = r.viol;
    console.log(`${bad.length ? 'FAIL' : 'ok  '} ${name}  (sim ${r.stats.t.toFixed(0)} s, built ${r.stats.built}, min elbow ${r.stats.minFold} deg, ${r.stats.nStat}+${r.stats.nDyn} obstacles)`);
    bad.slice(0, 40).forEach(v => console.log(`     ${v.kind.padEnd(5)} ${v.who.padEnd(18)} ${v.what}  x${v.n} first at ${v.t}s`));
    if (bad.length) fail++;
  };
  if (which === 'all' || which === 'robots') await run('robots never fold, dip or hit things over 4 dogs', { robots: true, steps: STEPS || 4800, where: WHERE });
  if (which === 'all' || which === 'movers') {
    await p.evaluate(() => __dog.boot());
    await run('dogs, people and the AGV keep clear over 8 dogs', { movers: true, steps: STEPS || 8000, where: WHERE, loop: ['ST5', 'BF', 'BENCH', 'ST1', 'GATE_A', 'PANEL', 'PE', 'LOTO_B', 'ST5', 'BENCH', 'ST1'] });
  }
  if (errs.length) { console.log('page errors: ' + errs.join(' | ')); fail++; }
  await b.close();
  process.exit(fail ? 1 : 0);
})();
