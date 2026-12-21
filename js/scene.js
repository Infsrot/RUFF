// DOG 3D scene. Builds the hall and the line once, then every frame reads the world from line.js
// and moves things to match. Nothing in here changes the sim.
(function (root) {
  const DOG = root.DOG = root.DOG || {};
  const Scene = DOG.Scene = { ok: false };
  const PI = Math.PI;
  let K, L, Line, IO, V3, mk, RB, CAP, C, SPH, BX, at, lb, grp, merged, clamp, ease;
  let O, scene, showLbl = false, curW = null, T = 0, follow = false, ping = null, hmiAt = 0, watch = false, RDT = 0;
  // round 5: where the Maintenance Group Lead stands, just off the new hire square, facing the dogs
  const LEAD = { x: 10.15, z: -0.2, ry: -0.25 };
  const HOV = [], DEV = {}, ROB = {}, ZN = {}, MISC = {};
  const POOL = { legs: new Map(), pallets: new Map(), carriers: new Map(), pdogs: new Map(), bolts: new Map() };
  const FREE = { legs: [], carriers: [], pdogs: [], bolts: [] };
  const COL = { rob: 0x0e9f45, white: 0xf3f6f7, joint: 0x2f3439, acc: 0xf3f6f7, steel: 0x9aa6ad, alu: 0xc3cacf, frame: 0x6b767c, dark: 0x2a2f33, yel: 0xf2b705, blk: 0x1c1e20, graph: 0x3b4148, grn: 0x19d36b };
  const GREEN = 0x20ff60, AMBER = 0xffa020, RED = 0xff3040;
  // camera presets: steep, mostly looking down, so fences and machines don't stand in the way. ph is the angle from straight down.
  const CAMS = {
    line: { t: [-1.0, 0.0, -0.4], r: 17, th: 0.0, ph: 0.52, fit: [19, 10.5] },
    map: { t: [-1.2, 0.0, -0.1], r: 22, th: 0.0, ph: 0.03, fit: [24.5, 13.5] },
    st10: { t: [-7.4, 0.4, 1.3], r: 6.2, th: -0.2, ph: 0.55 },
    za: { t: [-5.4, 0.6, -0.9], r: 7.2, th: 0.12, ph: 0.48 },
    cv: { t: [-1.5, 0.6, -1.7], r: 7.6, th: 0.0, ph: 0.46 },
    zb: { t: [3.4, 0.8, -1.8], r: 6.4, th: -0.12, ph: 0.48 },
    st50: { t: [6.6, 0.3, 1.5], r: 7.4, th: -0.08, ph: 0.6 },
    tech: { t: [0.8, 1.0, 3.3], r: 4.6, th: 0.3, ph: 0.82 },
    tour: { t: [-1.0, 0.0, -0.4], r: 17, th: 0.0, ph: 0.52 },
    // face to face with the Maintenance Group Lead: the camera sits in front of him at eye height
    lead: { t: [LEAD.x, 1.6, LEAD.z], r: 1.3, th: LEAD.ry, ph: 1.47 }
  };

  // ---------- small helpers ----------
  const lblOf = o => { for (let x = o; x; x = x.parent) if (x.userData.lbl) return x; return null; };
  const shown = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  const addHov = g => g.traverse(o => { if (o.isMesh) HOV.push(o); });
  const dropHov = g => g.traverse(o => { if (o.isMesh) { const i = HOV.indexOf(o); if (i >= 0) HOV.splice(i, 1); } });
  const led = (par, pos, w, h, d) => mk(BX(w || 0.008, h || 0.005, d || 0.006), 0x1a1a1a, par, pos, { emissive: 0x000000, roughness: 0.4 });
  function setLed(m, col, on, k) {
    if (!m) return; const key = on ? col : 0;
    if (m.userData.c === key) return; m.userData.c = key;
    m.material.emissive.setHex(on ? col : 0).convertSRGBToLinear(); m.material.emissiveIntensity = on ? (k || 2.2) : 0;
    m.material.color.setHex(on ? col : 0x1a1a1a).convertSRGBToLinear();
  }
  const steel = { metalness: 0.75, roughness: 0.35 };

  // ---------- I/O devices ----------
  function devGrp(dev, pos, look) {
    const p = IO.byDev[dev], g = grp(null, pos.x, pos.y, pos.z);
    if (look) g.lookAt(look);
    lb(g, dev + '  ' + (p ? p.tag : ''), p ? p.desc : '', dev);
    return (DEV[dev] = { g, dev, p, pos: pos.clone(), exit: null });
  }
  const exitAt = (D, v) => { D.g.updateMatrixWorld(true); D.exit = D.g.localToWorld(v.clone()); };
  // inductive prox: barrel pointing at the target, LEDs on the back cap
  function prox(dev, pos, look, o) {
    o = o || {};
    const D = devGrp(dev, pos, look), g = D.g, len = o.len || 0.09, r = o.r || 0.015;
    mk(C(r, r, len, 24).rotateX(PI / 2), 0x9aa0a4, g, null, steel);
    [-0.014, 0.014].forEach(z => mk(C(r * 1.45, r * 1.45, 0.007, 6).rotateX(PI / 2), 0x868c90, g, V3(0, 0, z), steel));
    mk(C(r * 0.92, r * 0.92, 0.004, 24).rotateX(PI / 2), 0x2b4a7a, g, V3(0, 0, len / 2 + 0.002), { roughness: 0.4 });
    mk(C(r * 0.95, r * 0.95, 0.018, 24).rotateX(PI / 2), 0x25282b, g, V3(0, 0, -len / 2 - 0.009));
    D.pwr = led(g, V3(-0.006, r * 0.9, -len / 2 - 0.009), 0.007, 0.006, 0.008);
    D.out = led(g, V3(0.006, r * 0.9, -len / 2 - 0.009), 0.007, 0.006, 0.008);
    mk(C(0.009, 0.009, 0.03, 16).rotateX(PI / 2), 0x151515, g, V3(0, 0, -len / 2 - 0.033));
    const dm = new THREE.Mesh(new THREE.CircleGeometry(r * 1.08, 20), new THREE.MeshStandardMaterial({ map: K.spatT, transparent: true, roughness: 0.9, depthWrite: false }));
    dm.position.set(0, 0, len / 2 + 0.006); g.add(dm); dm.visible = false; D.dirt = dm;
    // round 11: blobs of spatter you can see from the side, and a scorched, split barrel on a dead one
    merged([[0, 0.9, 1], [1.1, 0.7, 0.8], [2.3, 1, 0.9], [3.4, 0.8, 1.1], [4.4, 0.95, 0.7], [5.5, 0.6, 0.9]].map(([a, q, k]) => [SPH(r * 0.42 * k, 6), at(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, len / 2 - r * (1 - q))]), 0x4a3a30, dm, { roughness: 0.95 }).position.z = -len / 2 - 0.004;
    D.dead = grp(g); D.dead.visible = false;
    mk(C(r * 1.03, r * 1.03, len * 0.42, 24).rotateX(PI / 2), 0x120d0a, D.dead, V3(0, 0, -len * 0.2), { roughness: 1, metalness: 0 });
    [0.9, 2.2].forEach((a, i) => { const m = mk(BX(0.0025, 0.0025, len * 0.36), 0xff7a2a, D.dead, V3(Math.cos(a) * r * 1.03, Math.sin(a) * r * 1.03, -len * 0.2), { roughness: 1, emissive: 0xff5a10, emissiveIntensity: 0.35 }); m.rotation.y = i ? 0.12 : -0.1; });
    exitAt(D, V3(0, 0, -len / 2 - 0.05));
    return D;
  }
  // photo eye with reflector across the gap
  function eye(dev, pos, refl) {
    const D = devGrp(dev, pos, refl), g = D.g;
    mk(RB(0.06, 0.08, 0.05, 0.01), 0x2d3236, g, null, { roughness: 0.5 });
    mk(RB(0.045, 0.045, 0.006, 0.004), 0x0e161c, g, V3(0, 0.006, 0.026), { metalness: 0.6, roughness: 0.1 });
    D.pwr = led(g, V3(-0.012, 0.041, 0), 0.01, 0.005, 0.01); D.out = led(g, V3(0.012, 0.041, 0), 0.01, 0.005, 0.01);
    const dm = new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), new THREE.MeshStandardMaterial({ map: K.dustT, transparent: true, roughness: 1, depthWrite: false }));
    dm.position.set(0, 0.006, 0.03); g.add(dm); dm.visible = false; D.dirt = dm;
    D.dead = grp(g); D.dead.visible = false;
    mk(RB(0.0615, 0.03, 0.0515, 0.004), 0x120d0a, D.dead, V3(0, 0.026, 0), { roughness: 1 });
    mk(BX(0.003, 0.034, 0.003), 0xff7a2a, D.dead, V3(0.012, 0.024, 0.0265), { emissive: 0xff5a10, emissiveIntensity: 0.35 }).rotation.z = 0.5;
    const rg = grp(null, refl.x, refl.y, refl.z); rg.lookAt(pos);
    mk(RB(0.06, 0.06, 0.012, 0.006), 0xc0222c, rg, null, { roughness: 0.25, metalness: 0.3, emissive: 0x400008, emissiveIntensity: 0.4 });
    lb(rg, dev + ' reflector', 'bounces the beam back to ' + dev, dev);
    const a = pos.clone(), b = refl.clone(), len = a.distanceTo(b);
    const beam = mk(C(0.002, 0.002, len, 6), 0xff2030, null, a.clone().add(b).multiplyScalar(0.5), { emissive: 0xff2030, emissiveIntensity: 1.2, transparent: true, opacity: 0.35, depthWrite: false });
    beam.lookAt(b); beam.rotateX(PI / 2); beam.castShadow = false; D.beam = beam;
    exitAt(D, V3(0, -0.02, -0.03));
    return D;
  }
  // solenoid valve on a little manifold, LED in the DIN plug
  function valve(dev, pos, ry) {
    const D = devGrp(dev, pos), g = D.g; g.rotation.y = ry || 0;
    mk(RB(0.06, 0.03, 0.06, 0.006), 0x7f8a90, g, V3(0, -0.02, 0), steel);
    mk(RB(0.034, 0.055, 0.05, 0.006), 0x24406a, g, V3(0, 0.02, 0), { metalness: 0.4, roughness: 0.4 });
    mk(RB(0.032, 0.038, 0.034, 0.005), 0x1b1d20, g, V3(0, 0.066, 0));
    mk(RB(0.03, 0.022, 0.03, 0.004), 0x2b2b2b, g, V3(0, 0.094, 0));
    D.out = led(g, V3(0, 0.1, 0.016), 0.01, 0.006, 0.004);
    [-1, 1].forEach(s => mk(C(0.006, 0.006, 0.03, 10).rotateZ(PI / 2), 0x3a6fb0, g, V3(s * 0.035, 0.02, 0), { roughness: 0.4 }));
    exitAt(D, V3(0, 0.11, 0));
    return D;
  }
  // gear motor: motor can, fan cover, gearbox, terminal box. The coupling spins when it runs.
  function motor(dev, pos, ry, s) {
    s = s || 1;
    const D = devGrp(dev, pos), g = D.g; g.rotation.y = ry || 0;
    mk(C(0.07 * s, 0.07 * s, 0.2 * s, 28).rotateZ(PI / 2), 0x3f5f7a, g, V3(-0.06 * s, 0, 0), { metalness: 0.5, roughness: 0.45 });
    mk(C(0.072 * s, 0.072 * s, 0.05 * s, 28).rotateZ(PI / 2), 0x2d3236, g, V3(-0.185 * s, 0, 0), { metalness: 0.4 });
    mk(RB(0.13 * s, 0.15 * s, 0.14 * s, 0.02), 0x3f5f7a, g, V3(0.1 * s, 0, 0), { metalness: 0.5, roughness: 0.45 });
    mk(RB(0.06 * s, 0.05 * s, 0.07 * s, 0.01), 0x2d3236, g, V3(-0.06 * s, 0.085 * s, 0));
    const sp = grp(g, 0.17 * s, 0, 0);
    mk(C(0.03 * s, 0.03 * s, 0.03 * s, 16).rotateZ(PI / 2), 0xb0b6ba, sp, null, steel);
    mk(BX(0.012 * s, 0.05 * s, 0.012 * s), 0xf2b705, sp, V3(0.016 * s, 0, 0));
    D.spin = sp; D.out = led(g, V3(-0.06 * s, 0.112 * s, 0.02), 0.01, 0.005, 0.01);
    exitAt(D, V3(-0.06 * s, 0.11 * s, 0));
    return D;
  }
  function stackLight(par, x, z, h, devs, key) {
    const g = grp(par, x, 0, z); lb(g, 'Stack light', 'green running, amber flashing stopped, red alarm' + (devs.length > 3 ? ', blue is a spare' : ''), 'STACK');
    mk(C(0.022, 0.022, h, 16), 0x4a5056, g, V3(0, h / 2, 0), steel);
    mk(C(0.06, 0.07, 0.02, 24), 0x2a2a2a, g, V3(0, 0.01, 0));
    mk(C(0.042, 0.042, 0.03, 24), 0x2a2a2a, g, V3(0, h + 0.015, 0));
    // round 10: a fourth, blue segment on top when there's a fourth device (zone A's spare for the PLC Try it guide)
    [[RED, 0.27], [AMBER, 0.17], [GREEN, 0.07], [0x2f7bff, 0.37]].slice(0, devs.length).forEach(([col, dy], i) => {
      const D = devGrp(devs[i], V3(x, h + dy, z)), lamp = mk(C(0.045, 0.045, 0.095, 28), col, D.g, null, { emissive: col, emissiveIntensity: 0.04, transparent: true, opacity: 0.9, roughness: 0.3 });
      D.lamp = lamp; D.col = col;
    });
    mk(new THREE.SphereGeometry(0.045, 24, 12, 0, PI * 2, 0, PI / 2), 0x333333, g, V3(0, h + 0.32 + (devs.length > 3 ? 0.1 : 0), 0));
    return g;
  }

  // ---------- hall and floor ----------
  function hall() {
    const H = grp(null);
    K.shopWalls(H, -13.5, 11, -6.9, 6.6, 7.5); K.hallFloor(-13.5, 11, -6.9, 6.6);
    const door = (x, z, ry, n, open) => {
      const g = grp(H, x, 0, z, ry);
      if (open) {
        K.plane(g, 2.8, 3.4, 0, 1.7, 0.03, { map: K.outT, emissive: 0xffffff, emissiveMap: K.outT, emissiveIntensity: 1.0, roughness: 1, metalness: 0 });
        K.plane(g, 2.8, 0.5, 0, 3.15, 0.04, { map: K.rep(K.drT, 1, 0.5), roughness: 0.45, metalness: 0.35 });
        mk(C(0.22, 0.22, 3.0, 24).rotateZ(PI / 2), 0xdcebef, g, V3(0, 3.65, 0.25), steel);
      } else K.plane(g, 3.4, 4, 0, 2, 0.03, { map: K.rep(K.drT, 1, 4), roughness: 0.45, metalness: 0.35 });
      const w = open ? 1.5 : 1.8;
      merged([[BX(0.18, 4.2, 0.16), at(-w, 2.1, 0.08)], [BX(0.18, 4.2, 0.16), at(w, 2.1, 0.08)], [BX(2 * w + 0.4, 0.5, 0.5), at(0, 4.4, 0.25)]], 0xf4fafb, g, { roughness: 0.3, metalness: 0.1 });
      [-w - 0.45, w + 0.45].forEach(bx => { mk(C(0.1, 0.1, 1.0, 24), 0x93d91f, g, V3(bx, 0.5, 0.45), { roughness: 0.3 }); mk(C(0.102, 0.102, 0.12, 24), 0xffffff, g, V3(bx, 0.72, 0.45)); });
      K.plane(g, 1.2, 0.3, 0, 4.95, 0.06, { map: K.sign('DOCK ' + n, { bg: '#1f56d6', fg: '#fff', w: 256, h: 64 }), roughness: 0.6, metalness: 0 });
    };
    door(-9.5, -6.9, 0, 1); door(-1.5, -6.9, 0, 2); door(7.0, -6.9, 0, 3); door(11, 2.2, -PI / 2, 4, true);
    // pallet rack on the left wall
    { const g = grp(H, -12.9, 0, -6.2), BW = 2.7, D = 1.1, U = [], BM = [], bays = 2;
      for (let b = 0; b <= bays; b++) { [-D / 2, D / 2].forEach(dx => U.push([BX(0.08, 4.3, 0.08), at(dx, 2.15, b * BW)])); for (let y = 0.35; y < 4.2; y += 0.62) U.push([BX(D, 0.035, 0.035), at(0, y, b * BW)]); }
      merged(U, 0x2f63a8, g, { roughness: 0.5, metalness: 0.4 });
      for (let b = 0; b < bays; b++) [0.14, 1.5, 2.86].forEach(y => [-D / 2, D / 2].forEach(dx => BM.push([BX(0.05, 0.12, BW - 0.08), at(dx, y, b * BW + BW / 2)])));
      merged(BM, 0x93d91f, g, { roughness: 0.4, metalness: 0.2 });
      for (let b = 0; b < bays; b++) [0.2, 1.56, 2.86].forEach((y, lv) => [-0.66, 0.66].forEach((dz, k) => { if ((b * 3 + lv * 2 + k) % 5 === 4) return; K.cartons(K.woodPallet(g, 0, y, b * BW + BW / 2 + dz, PI / 2), 1 + ((b + lv + k) % 2), 0.42); })); }
    K.cartons(K.woodPallet(H, -11.6, 0, -0.6, 0.05), 2, 0.4);
    K.cartons(K.woodPallet(H, -11.7, 0, 0.8, -0.04), 1, 0.45);
    { const p = K.woodPallet(H, 9.4, 0, -5.9, 0.04), Lp = []; for (let i = 0; i < 6; i++) Lp.push([BX(1.1, 0.02, 0.7), at(0, 0.152 + i * 0.021, 0)]); merged(Lp, COL.steel, p, steel); }
    // hanging zone signs
    const hang = (txt, x, z, w, ry) => {
      const g = grp(H, x, 0, z, ry || 0); (MISC.hangs = MISC.hangs || []).push(g);
      K.plane(g, w, 0.42, 0, 3.4, 0, { map: K.sign(txt, { w: 512, h: Math.round(512 * 0.42 / w), bg: '#1f56d6', fg: '#ffffff', border: '#93d91f', font: '"Segoe UI", Hind, Arial, sans-serif' }), roughness: 0.3, metalness: 0, side: THREE.DoubleSide });
      [-w / 2 + 0.1, w / 2 - 0.1].forEach(dx => mk(C(0.005, 0.005, 3.6, 6), 0xd8eef2, g, V3(dx, 5.4, 0)));
    };
    hang('ZONE A  WELD', -5.5, -2.62, 2.4); hang('ZONE B  MARRIAGE', 3.4, -3.42, 2.8); hang('ST1  LOAD', -7.8, 2.06, 1.6); hang('ST5  TEST', 5.0, 1.2, 1.6);
  }
  function floor() {
    const F = grp(null);
    K.flat(F, 6.2, 3.6, 0x3d9ab8, -5.5, 0.002, -0.8, { roughness: 0.22, envMapIntensity: 0.9 });
    K.flat(F, 4.4, 3.4, 0x3d9ab8, 3.4, 0.002, -1.7, { roughness: 0.22, envMapIntensity: 0.9 });
    const Y = [], Wt = [];
    // every painted line and every floor word is recorded, so a test can check no words sit on a line
    const FM = MISC.floorMarks = MISC.floorMarks || [], FT = MISC.floorText = MISC.floorText || [];
    const mark = (x0, x1, z0, z1) => FM.push([Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]);
    const rect = (x0, z0, x1, z1, list, wd) => { const t = wd || 0.08; mark(x0, x1, z0 - t / 2, z0 + t / 2); mark(x0, x1, z1 - t / 2, z1 + t / 2); mark(x0 - t / 2, x0 + t / 2, z0, z1); mark(x1 - t / 2, x1 + t / 2, z0, z1); list.push([new THREE.PlaneGeometry(x1 - x0, t).rotateX(-PI / 2), at((x0 + x1) / 2, 0, z0)], [new THREE.PlaneGeometry(x1 - x0, t).rotateX(-PI / 2), at((x0 + x1) / 2, 0, z1)], [new THREE.PlaneGeometry(t, z1 - z0).rotateX(-PI / 2), at(x0, 0, (z0 + z1) / 2)], [new THREE.PlaneGeometry(t, z1 - z0).rotateX(-PI / 2), at(x1, 0, (z0 + z1) / 2)]); };
    rect(-8.6, -2.6, -2.4, 1.0, Y); rect(1.2, -3.4, 5.6, 0.0, Y);
    rect(-10.6, 2.2, -3.7, 2.78, Y, 0.06);
    // the walkway is one clean L: the inner lines meet at (6.8, 2.86), the outer ones at (7.28, 3.22), well clear of the new hire square. No line crosses another.
    [[2.86, 6.8], [3.22, 7.28]].forEach(([z, xe]) => { const x0 = -10.1, x1 = xe + 0.035; Wt.push([new THREE.PlaneGeometry(x1 - x0, 0.07).rotateX(-PI / 2), at((x0 + x1) / 2, 0, z)]); mark(x0, x1, z - 0.035, z + 0.035); });
    [[6.8, 2.86], [7.28, 3.22]].forEach(([x, ze]) => { const z0 = -2.4, z1 = ze - 0.035; Wt.push([new THREE.PlaneGeometry(0.07, z1 - z0).rotateX(-PI / 2), at(x, 0, (z0 + z1) / 2)]); mark(x - 0.035, x + 0.035, z0, z1); });
    // round 5: the new hire area is one taped square, nothing else crosses it. The sign floats over it (newHireSign)
    { const q = L.HIRE.sq; rect(q[0], q[1], q[2], q[3], Wt, 0.08); }
    const y = merged(Y, 0x7fcf14, F, { roughness: 0.4, metalness: 0 }); y.position.y = 0.004; y.castShadow = false;
    const wt = merged(Wt, 0x1f56d6, F, { roughness: 0.4, metalness: 0 }); wt.position.y = 0.004; wt.castShadow = false;
    K.flat(F, 2.16, 0.14, 0xffffff, L.TT.x, 0.005, L.LC_Z + 0.08, { map: K.rep(K.hazT, 6, 1) }); mark(L.TT.x - 1.08, L.TT.x + 1.08, L.LC_Z + 0.01, L.LC_Z + 0.15);
    floorWord('DOG', 1.1, 0.35, -9.6, 2.49, '#1f56d6');
  }

  function floorWord(txt, w, d, x, z, col, par, ox, oz) {
    K.flat(par || null, w, d, 0xffffff, par ? ox : x, 0.005 + (par ? 0.009 : 0), par ? oz : z, { map: K.sign(txt, { bg: 'rgba(0,0,0,0)', fg: col, w: 512, h: Math.round(512 * d / w) }), transparent: true });
    (MISC.floorText = MISC.floorText || []).push({ txt, b: [x - w / 2, x + w / 2, z - d / 2, z + d / 2] });
  }
  // ---------- round 4: aquarium office dressing. Scenery only, none of it is on the PLC ----------
  const AQ = { tanks: [], t: 0 };
  const FISHC = [0xff8a3d, 0xffd23f, 0xffffff, 0x3d7bff, 0xff6fae, 0x93d91f, 0x5fe3ff];
  function fishGeo() {
    if (AQ.geo) return AQ.geo;
    const M = (px, rz, sx, sy, sz) => new THREE.Matrix4().compose(V3(px, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), V3(sx, sy, sz));
    AQ.geo = K.merge([[new THREE.OctahedronGeometry(0.5, 0), M(0, 0, 0.18, 0.08, 0.05)], [new THREE.ConeGeometry(0.5, 1, 4), M(-0.125, -PI / 2, 0.09, 0.07, 0.024)], [new THREE.ConeGeometry(0.5, 1, 3), M(0.0, PI / 2, 0.02, 0.05, 0.03)]]);
    AQ.geo.computeVertexNormals(); return AQ.geo;
  }
  // a school of fish swimming loops inside a tank; rx/rz is the loop size, y0..y1 the depth range
  function school(par, n, rx, rz, y0, y1, sc) {
    const m = new THREE.InstancedMesh(fishGeo(), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1, flatShading: true }), n);
    const F = [], c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      F.push({ a: Math.random() * TAU, w: (0.35 + Math.random() * 0.5) * (i % 3 ? 1 : -1), k: 0.45 + Math.random() * 0.55, y: y0 + Math.random() * (y1 - y0), yA: 0.04 + Math.random() * 0.08, ph: Math.random() * 7, s: (0.7 + Math.random() * 0.6) * (sc || 1) });
      m.setColorAt(i, c.setHex(FISHC[i % FISHC.length]).convertSRGBToLinear());
    }
    m.castShadow = false; m.frustumCulled = false; par.add(m);
    const T0 = { m, F, rx, rz }; AQ.tanks.push(T0); return T0;
  }
  function tankBubbles(par, n, rx, rz, y0, y1) {
    const g = new THREE.BufferGeometry(), P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { P[i * 3] = (Math.random() - 0.5) * rx; P[i * 3 + 1] = y0 + Math.random() * (y1 - y0); P[i * 3 + 2] = (Math.random() - 0.5) * rz; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: K.bubT, size: 0.07, transparent: true, depthWrite: false, opacity: 0.9 }));
    pts.userData = { y0, y1 }; pts.raycast = () => {}; par.add(pts); (AQ.bub = AQ.bub || []).push(pts); return pts;
  }
  const glassM = () => ({ color: 0xe8fbff, transparent: true, opacity: 0.14, roughness: 0.02, metalness: 0.3, envMapIntensity: 1.3, depthWrite: false, side: THREE.DoubleSide });
  const waterM = () => ({ color: 0x2fb8e3, transparent: true, opacity: 0.38, roughness: 0.1, metalness: 0, emissive: 0x168cc0, emissiveIntensity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  const kelp = (par, pts, h) => { const L = []; pts.forEach(([x, z], i) => L.push([new THREE.ConeGeometry(0.05, h * (0.6 + (i % 3) * 0.2), 5), at(x, h * (0.3 + (i % 3) * 0.1), z, i)])); const m = merged(L, 0x3fbf5a, par, { roughness: 0.6, flatShading: true }); m.castShadow = false; return m; };
  // round aquarium column, floor to well over head height
  function tankColumn(x, z) {
    const R = 0.58, H0 = 0.45, H = 2.0, g = grp(null, x, 0, z); lb(g, 'Fish tank', 'just for looks, the fish are not on the PLC', 'TANK');
    mk(C(R + 0.1, R + 0.14, H0, 40), 0xf6fbfc, g, V3(0, H0 / 2, 0), { roughness: 0.18, metalness: 0.05, envMapIntensity: 1.1 });
    mk(new THREE.TorusGeometry(R + 0.1, 0.025, 8, 48).rotateX(PI / 2), 0x93d91f, g, V3(0, H0, 0), { emissive: 0x93d91f, emissiveIntensity: 0.9 });
    mk(C(R, R, 0.08, 36), 0xeaf6f0, g, V3(0, H0 + 0.04, 0), { roughness: 0.9 });
    kelp(g, [[0.25, 0.1], [-0.2, 0.25], [-0.1, -0.3], [0.3, -0.25], [0.0, 0.35]], 0.9).position.y = H0;
    const wt = mk(C(R - 0.01, R - 0.01, H - 0.12, 40), 0xffffff, g, V3(0, H0 + (H - 0.12) / 2, 0), waterM()); wt.castShadow = false; wt.renderOrder = 1;
    const gl = mk(new THREE.CylinderGeometry(R, R, H, 40, 1, true), 0xffffff, g, V3(0, H0 + H / 2, 0), glassM()); gl.castShadow = false; gl.renderOrder = 2;
    mk(new THREE.TorusGeometry(R + 0.04, 0.06, 10, 48).rotateX(PI / 2), 0xf6fbfc, g, V3(0, H0 + H, 0), { roughness: 0.18, metalness: 0.05 });
    mk(new THREE.TorusGeometry(R + 0.04, 0.025, 8, 48).rotateX(PI / 2), 0x93d91f, g, V3(0, H0 + H - 0.1, 0), { emissive: 0x93d91f, emissiveIntensity: 0.9 });
    const sc = grp(g, 0, H0, 0); school(sc, 11, R - 0.2, R - 0.2, 0.35, H - 0.4);
    tankBubbles(g, 40, R, R, H0 + 0.1, H0 + H - 0.15);
    return g;
  }
  // a wide tank built into the back wall, between docks 1 and 2
  function tankWall(wall, wx) {
    const W = 3.6, D = 0.42, Y0 = 0.9, H = 1.9, g = grp(wall, wx + 1.25, 0, 0); lb(g, 'Fish tank', 'just for looks, the fish are not on the PLC', 'TANK');
    mk(RB(W + 0.3, Y0, D + 0.14, 0.04), 0xf6fbfc, g, V3(0, Y0 / 2, D / 2 + 0.07), { roughness: 0.18, metalness: 0.05 });
    mk(RB(W + 0.3, 0.3, D + 0.14, 0.04), 0xf6fbfc, g, V3(0, Y0 + H + 0.15, D / 2 + 0.07), { roughness: 0.18, metalness: 0.05 });
    mk(BX(W + 0.32, 0.04, 0.03), 0x93d91f, g, V3(0, Y0 + 0.02, D + 0.15), { emissive: 0x93d91f, emissiveIntensity: 0.9 });
    mk(BX(W + 0.32, 0.04, 0.03), 0x93d91f, g, V3(0, Y0 + H - 0.02, D + 0.15), { emissive: 0x93d91f, emissiveIntensity: 0.9 });
    K.plane(g, W, H, 0, Y0 + H / 2, 0.02, { color: 0x1f8fb8, emissive: 0x1f8fb8, emissiveIntensity: 0.5, roughness: 0.4 });
    mk(BX(W, 0.06, D), 0xeaf6f0, g, V3(0, Y0 + 0.03, D / 2), { roughness: 0.9 });
    kelp(g, [[-1.5, 0.12], [-1.2, 0.25], [-0.4, 0.1], [0.5, 0.2], [1.1, 0.12], [1.55, 0.28]], 1.1).position.y = Y0;
    const wt = mk(BX(W - 0.02, H - 0.1, D - 0.02), 0xffffff, g, V3(0, Y0 + (H - 0.1) / 2, D / 2), waterM()); wt.castShadow = false; wt.renderOrder = 1;
    const gl = mk(new THREE.PlaneGeometry(W, H), 0xffffff, g, V3(0, Y0 + H / 2, D), glassM()); gl.castShadow = false; gl.renderOrder = 2;
    const sc = grp(g, 0, Y0, D / 2); school(sc, 14, W / 2 - 0.3, D / 2 - 0.08, 0.3, H - 0.35, 1.2);
    tankBubbles(g, 50, W, D * 0.6, Y0 + 0.1, Y0 + H - 0.15).position.z = D / 2;
  }
  // cube tank on a cabinet in the break nook
  function tankCube(x, z) {
    const S = 0.62, g = grp(null, x, 0, z); lb(g, 'Fish tank', 'just for looks, the fish are not on the PLC', 'TANK');
    mk(RB(S + 0.1, 0.8, S + 0.1, 0.04), 0xf6fbfc, g, V3(0, 0.4, 0), { roughness: 0.18 });
    mk(BX(S, 0.05, S), 0xeaf6f0, g, V3(0, 0.825, 0), { roughness: 0.9 });
    kelp(g, [[0.15, 0.1], [-0.18, -0.12], [0.05, -0.2]], 0.42).position.y = 0.82;
    const wt = mk(BX(S - 0.02, S - 0.06, S - 0.02), 0xffffff, g, V3(0, 0.8 + (S - 0.06) / 2, 0), waterM()); wt.castShadow = false; wt.renderOrder = 1;
    const gl = mk(BX(S, S, S), 0xffffff, g, V3(0, 0.8 + S / 2, 0), glassM()); gl.castShadow = false; gl.renderOrder = 2;
    const sc = grp(g, 0, 0.8, 0); school(sc, 5, 0.18, 0.18, 0.15, S - 0.15, 0.8);
    tankBubbles(g, 14, S * 0.8, S * 0.8, 0.85, 0.8 + S - 0.08);
  }
  // potted low-poly tree
  function planter(x, z, s) {
    s = s || 1; const g = grp(null, x, 0, z); lb(g, 'Planter', 'office plant, keeps the place feeling less like a warehouse', 'TANK');
    mk(C(0.32 * s, 0.24 * s, 0.5 * s, 28), 0xf6fbfc, g, V3(0, 0.25 * s, 0), { roughness: 0.2 });
    mk(new THREE.TorusGeometry(0.32 * s, 0.02, 6, 28).rotateX(PI / 2), 0x93d91f, g, V3(0, 0.5 * s, 0), { emissive: 0x93d91f, emissiveIntensity: 0.5 });
    mk(C(0.03 * s, 0.05 * s, 1.0 * s, 8), 0x8a6a4a, g, V3(0, 0.95 * s, 0), { roughness: 0.8 });
    [[0, 1.55, 0, 0.42], [0.2, 1.3, 0.1, 0.3], [-0.18, 1.35, -0.08, 0.32]].forEach(([dx, y, dz, r], i) => mk(new THREE.IcosahedronGeometry(r * s, 0), i ? 0x6fd13a : 0x4fbf3a, g, V3(dx * s, y * s, dz * s), { roughness: 0.55, flatShading: true }));
  }
  // green glass bubble pod chair
  function pod(x, z, ry) {
    const g = grp(null, x, 0, z, ry); lb(g, 'Pod chair', 'break nook seating', 'TANK');
    mk(C(0.06, 0.2, 0.06, 20), 0xdfeff2, g, V3(0, 0.03, 0), { metalness: 0.6, roughness: 0.2 });
    mk(C(0.03, 0.03, 0.3, 10), 0xdfeff2, g, V3(0, 0.2, 0), { metalness: 0.6, roughness: 0.2 });
    const sh = mk(new THREE.SphereGeometry(0.48, 28, 18, -PI * 0.25, PI * 1.5), 0x8fe04a, g, V3(0, 0.75, 0), { transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false, emissive: 0x4f9f10, emissiveIntensity: 0.25 });
    sh.rotation.y = PI / 2; sh.castShadow = false;
    mk(C(0.36, 0.36, 0.1, 24), 0xffffff, g, V3(0, 0.5, 0), { roughness: 0.6 });
  }
  // lime ring light hanging from the roof
  function ringLight(x, z, r, y) {
    const g = grp(null, x, y || 4.6, z);
    mk(new THREE.TorusGeometry(r, 0.04, 10, 64).rotateX(PI / 2), 0x93d91f, g, null, { emissive: 0x7fcf10, emissiveIntensity: 0.55, roughness: 0.3 }).castShadow = false;
    [0, 1, 2].forEach(i => { const a = i * TAU / 3; mk(C(0.006, 0.006, 7.5 - (y || 4.6), 6), 0xd8eef2, g, V3(Math.cos(a) * r, (7.5 - (y || 4.6)) / 2, Math.sin(a) * r)).castShadow = false; });
  }
  // the big screen on the back wall, shows how the line is doing
  function waterScreen(wall, wx) {
    const c = MISC.wallC = document.createElement('canvas'); c.width = 512; c.height = 256;
    MISC.wallT = new THREE.CanvasTexture(c); MISC.wallT.encoding = THREE.sRGBEncoding;
    const g = grp(wall, wx + 1.25, 0, 0); lb(g, 'Line screen', 'big screen with the dog count and line status', 'PANEL');
    mk(RB(3.3, 1.75, 0.08, 0.04), 0xf6fbfc, g, V3(0, 3.1, 0.06), { roughness: 0.2 });
    mk(BX(3.1, 1.55, 0.01), 0xffffff, g, V3(0, 3.1, 0.105), { map: MISC.wallT, emissive: 0xffffff, emissiveMap: MISC.wallT, emissiveIntensity: 0.8, roughness: 0.25 }).castShadow = false;
    mk(BX(3.32, 0.04, 0.03), 0x93d91f, g, V3(0, 2.2, 0.08), { emissive: 0x93d91f, emissiveIntensity: 0.9 });
  }
  function drawWall(w, plc) {
    const x = MISC.wallC.getContext('2d'), W = 512, H = 256, v = plc.v, auto = !!v.Line_Auto, al = !!v.Any_Alarm;
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, al ? '#3a5fd0' : '#1f8fd6'); g.addColorStop(1, al ? '#16246e' : '#0b4f8a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // slow light ripples
    x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = 3;
    for (let k = 0; k < 5; k++) { x.beginPath(); for (let i = 0; i <= 32; i++) { const px = i * 16, py = 60 + k * 44 + 8 * Math.sin(i * 0.5 + T * 0.7 + k); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
    x.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc((i * 61 + T * 9) % W, H - ((T * 22 + i * 37) % H), 4 + (i % 3) * 3, 0, TAU); x.fill(); }
    x.fillStyle = '#ffffff'; x.font = 'bold 34px "Segoe UI", Hind, Arial, sans-serif'; x.fillText('RUFF Line 01', 24, 52);
    x.font = 'bold 76px "Segoe UI", Hind, Arial, sans-serif'; x.fillStyle = '#d9ff9a'; x.fillText(String(w.counters.built || 0), 24, 150);
    x.font = '26px "Segoe UI", Hind, Arial, sans-serif'; x.fillStyle = '#e8fbff'; x.fillText('dogs built this shift', 24 + x.measureText('').width, 190);
    x.fillStyle = al ? '#ffb4b4' : auto ? '#d9ff9a' : '#ffe38a'; x.font = 'bold 28px "Segoe UI", Hind, Arial, sans-serif';
    x.fillText(al ? 'Line down, maintenance is on it' : auto ? 'Line running' : 'Line stopped', 24, 234);
    MISC.wallT.needsUpdate = true;
  }
  function aquaDecor() {
    const back = K.walls[0];
    tankWall(back, -5.5); waterScreen(back, 2.75);
    tankColumn(-4.6, 5.4); tankColumn(3.6, 5.4);
    // break nook, front left
    { const t = grp(null, -10.9, 0, 5.4); lb(t, 'Break table', 'break nook', 'TANK');
      mk(C(0.45, 0.45, 0.04, 32), 0x93d91f, t, V3(0, 0.74, 0), { roughness: 0.15, metalness: 0.1 }); mk(C(0.03, 0.03, 0.72, 10), 0xdfeff2, t, V3(0, 0.37, 0), { metalness: 0.6, roughness: 0.2 }); mk(C(0.25, 0.25, 0.03, 24), 0xdfeff2, t, V3(0, 0.015, 0), { metalness: 0.6, roughness: 0.2 }); }
    pod(-11.9, 5.5, PI / 2 + 0.3); pod(-9.9, 5.6, -PI / 2 - 0.3); tankCube(-12.7, 4.3);
    planter(-12.8, 6.0, 1.1); planter(10.3, 5.9, 1.2); planter(10.3, -2.2, 1); planter(-7.6, 6.0, 0.9); planter(7.6, 6.0, 0.9);
    ringLight(-0.1, 3.9, 1.1); ringLight(-10.9, 5.4, 0.8, 4.2);
  }
  function updAqua(dt) {
    if (!AQ.tanks.length) return;
    AQ.t += dt; const o = AQ.o || (AQ.o = new THREE.Object3D());
    AQ.tanks.forEach(T0 => {
      T0.F.forEach((f, i) => {
        f.a += f.w * dt / Math.max(0.4, T0.rx); const ca = Math.cos(f.a), sa = Math.sin(f.a);
        o.position.set(ca * T0.rx * f.k, f.y + f.yA * Math.sin(AQ.t * 0.7 + f.ph), sa * T0.rz * f.k);
        o.rotation.set(0, Math.atan2(f.w > 0 ? -ca * T0.rz : ca * T0.rz, f.w > 0 ? -sa * T0.rx : sa * T0.rx) + 0.18 * Math.sin(AQ.t * 9 + f.ph), 0);
        o.scale.setScalar(f.s); o.updateMatrix(); T0.m.setMatrixAt(i, o.matrix);
      });
      T0.m.instanceMatrix.needsUpdate = true;
    });
    (AQ.bub || []).forEach(p => { const a = p.geometry.attributes.position, d = p.userData; for (let i = 0; i < a.count; i++) { let y = a.getY(i) + dt * 0.25; if (y > d.y1) y = d.y0; a.setY(i, y); } a.needsUpdate = true; });
  }

  // ---------- the robot dog's corner: leg rack and charger ----------
  function dogArea() {
    const g = grp(null, L.RACK.x, 0, L.RACK.z); lb(g, 'Leg rack', 'bins of leg tubes waiting to be welded', 'RACK');
    const F = [];
    [[-0.25, -0.5], [-0.25, 0.5], [0.25, -0.5], [0.25, 0.5]].forEach(([x, z]) => F.push([BX(0.05, 1.1, 0.05), at(x, 0.55, z)]));
    [0.5, 0.64].forEach((y, i) => F.push([BX(0.56, 0.025, 1.05), at(0.02, y - 0.02, 0, 0, 0, -0.12 - i * 0.04)]));
    F.push([BX(0.56, 0.03, 1.05), at(0, 0.08, 0)], [BX(0.05, 0.05, 1.05), at(0.27, 0.92, 0)]);
    merged(F, 0x2f63a8, g, { roughness: 0.5, metalness: 0.4 });
    const T = [];
    [0.53, 0.67].forEach((y, i) => { for (let k = 0; k < 11; k++) T.push([C(0.021, 0.021, 0.52, 14).rotateX(PI / 2), at(0.2 - (i ? 0.02 : 0) - (k % 2) * 0.01, y + 0.012 * (k % 2) - 0.0, -0.42 + k * 0.084)]); });
    merged(T, COL.steel, g, steel);
    K.plane(g, 0.5, 0.16, 0.0, 1.0, -0.52, { map: K.sign('LEG RACK', { w: 256, h: 82 }), roughness: 0.6, side: THREE.DoubleSide });
    // charger pad
    const c = grp(null, L.DOG_SPOTS.CHG[0], 0, L.DOG_SPOTS.CHG[1]); lb(c, 'Robot dog charger', 'the dog parks here between trips', 'CHG');
    mk(RB(0.95, 0.03, 0.8, 0.01), 0x2a2e31, c, V3(0, 0.015, 0), { roughness: 0.8 });
    K.flat(c, 0.85, 0.7, 0xffffff, 0, 0.032, 0, { map: K.rep(K.hazT, 3, 0.4) }).scale.set(1, 1, 1);
    mk(RB(0.7, 0.032, 0.55, 0.01), 0x1c1e20, c, V3(0, 0.02, 0), { roughness: 0.6 });
    mk(RB(0.25, 0.5, 0.12, 0.03), 0x30353a, c, V3(0, 0.25, 0.64), { metalness: 0.3 });
    MISC.chg = mk(RB(0.14, 0.03, 0.01, 0.005), 0x103010, c, V3(0, 0.42, 0.578), { emissive: 0 });
  }

  // ---------- ST1 / ST2: turntable, nests, lock pin, sensors ----------
  function turntable() {
    const T = L.TT, g = grp(null, T.x, 0, T.z); lb(g, 'ST1 turntable', 'two sided index table, load side out front, weld side in zone A', 'TT');
    mk(C(0.55, 0.62, 0.7, 40), COL.graph, g, V3(0, 0.35, 0), { metalness: 0.4 });
    mk(C(0.64, 0.64, 0.04, 40), 0x2a2e31, g, V3(0, 0.02, 0));
    mk(BX(2.1, 0.7, 0.02), 0x3d4349, g, V3(0, 0.37, 0), { metalness: 0.4 });
    const disc = MISC.disc = grp(g, 0, 0, 0);
    mk(C(1.0, 1.0, 0.06, 64), 0x5f7383, disc, V3(0, 0.77, 0), { metalness: 0.55, roughness: 0.4 });
    const rim = mk(new THREE.CylinderGeometry(1.003, 1.003, 0.06, 64, 1, true), 0xffffff, disc, V3(0, 0.77, 0), { map: K.rep(K.hazT, 14, 1), roughness: 0.5 }); rim.castShadow = false;
    // divider wall across the middle keeps the zones apart while the table turns
    const dv = grp(disc, 0, 0.8, 0);
    merged([[BX(0.05, 1.5, 0.05), at(-0.98, 0.75, 0)], [BX(0.05, 1.5, 0.05), at(0.98, 0.75, 0)], [BX(2.0, 0.04, 0.04), at(0, 1.48, 0)], [BX(2.0, 0.04, 0.04), at(0, 0.04, 0)]], COL.yel, dv, { roughness: 0.5, metalness: 0.3 });
    const dm = mk(K.meshUV(new THREE.PlaneGeometry(1.9, 1.4), 1.9, 1.4), 0xffffff, dv, V3(0, 0.76, 0), K.meshMat); dm.castShadow = false; dm.userData.see = 1;
    // nests on both sides
    [0, 1].forEach(side => {
      const n = grp(disc, 0, 0, side ? -T.nestOff : T.nestOff); lb(n, 'Leg nest', 'fixture plate, four V-block pairs', 'NEST');
      if (side) n.rotation.y = PI;
      mk(RB(0.56, 0.02, 0.66, 0.006), 0x3b4248, n, V3(0, 0.81, 0), { metalness: 0.5 });
      const vb = []; L.SLOT.forEach(dx => [-0.2, 0.2].forEach(dz => vb.push([RB(0.05, 0.035, 0.05, 0.008), at(dx, 0.8375, dz)])));
      merged(vb, 0x2c3136, n, { metalness: 0.4 });
      L.SLOT.forEach(dx => mk(C(0.017, 0.017, 0.003, 16), 0x111111, n, V3(dx, 0.821, 0.2), {}));
    });
    // in-position flags under the rim
    [[0.35, -0.98], [-0.35, 0.98]].forEach(([x, z]) => mk(RB(0.05, 0.06, 0.012, 0.004), 0xb0b6ba, disc, V3(x, 0.71, z), steel));
    [[-0.35, -0.95], [0.35, 0.95]].forEach(([x, z]) => mk(C(0.03, 0.03, 0.02, 20), 0x222222, disc, V3(x, 0.735, z)));
    // lock pin unit (inside zone A)
    const pu = grp(null, T.x - 0.35, 0, T.z - 0.95); lb(pu, 'Turntable lock pin', 'air cylinder pushes a pin up into the table at each stop', 'TT');
    mk(RB(0.16, 0.03, 0.16, 0.008), 0x3a4046, pu, V3(0, 0.015, 0), { metalness: 0.5 });
    mk(RB(0.05, 0.42, 0.05, 0.01), COL.yel, pu, V3(-0.07, 0.24, 0));
    mk(C(0.035, 0.035, 0.22, 24), 0xc8ced2, pu, V3(0, 0.5, 0), steel);
    MISC.pin = mk(C(0.016, 0.016, 0.16, 16), 0xdfe4e7, pu, V3(0, 0.66, 0), { metalness: 0.9, roughness: 0.2 });
    prox('PX-112', V3(T.x - 0.35 + 0.05, 0.56, T.z - 0.95), V3(T.x - 0.35, 0.56, T.z - 0.95), { r: 0.009, len: 0.05 });
    prox('PX-113', V3(T.x - 0.35 + 0.05, 0.44, T.z - 0.95), V3(T.x - 0.35, 0.44, T.z - 0.95), { r: 0.009, len: 0.05 });
    valve('SOL-111', V3(T.x - 0.35, 0.07, T.z - 0.82), 0);
    prox('PX-111', V3(T.x + 0.35, 0.6, T.z - 0.98), V3(T.x + 0.35, 0.9, T.z - 0.98));
    mk(RB(0.06, 0.6, 0.06, 0.01), COL.yel, null, V3(T.x + 0.35, 0.28, T.z - 0.98));
    motor('M-111', V3(T.x + 0.45, 0.28, T.z - 0.35), -PI / 2 - 0.4, 1.1);
    // leg seated proxes under the front half, looking up through windows in the nest
    const fb = [];
    L.SLOT.forEach((dx, k) => prox('PX-10' + (k + 1), V3(T.x + dx, 0.64, T.z + T.nestOff + 0.2), V3(T.x + dx, 1, T.z + T.nestOff + 0.2), { r: 0.012, len: 0.07 }));
    fb.push([BX(0.5, 0.025, 0.05), at(T.x, 0.57, T.z + T.nestOff + 0.2)], [BX(0.04, 0.5, 0.04), at(T.x - 0.27, 0.32, T.z + T.nestOff + 0.2)]);
    merged(fb, COL.frame, null, steel);
    // weld nest prox (inside)
    prox('PX-201', V3(T.x, 0.64, T.z - T.nestOff - 0.2), V3(T.x, 1, T.z - T.nestOff - 0.2), { r: 0.012, len: 0.07 });
    merged([[BX(0.04, 0.6, 0.04), at(T.x + 0.06, 0.3, T.z - T.nestOff - 0.2)], [BX(0.1, 0.02, 0.04), at(T.x + 0.03, 0.59, T.z - T.nestOff - 0.2)]], COL.frame, null, steel);
  }
  function st10() {
    const T = L.TT, x0 = T.x - 1.1, x1 = T.x + 1.1, z = L.LC_Z;
    K.fenceRun(null, x0, 1.0, x0, z, { h: 1.6, t: 'Side guard', s: 'nothing gets past the curtain beside the table' });
    K.fenceRun(null, x1, z, x1, 1.0, { h: 1.6, t: 'Side guard', s: 'nothing gets past the curtain beside the table' });
    // light curtain: emitter left, receiver right
    const D = devGrp('LC-101', V3(T.x, 1.0, z));
    [x0, x1].forEach((x, i) => {
      mk(RB(0.05, 1.3, 0.05, 0.012), 0xf2b705, D.g, V3(x - T.x, 0.0, 0), { roughness: 0.45 });
      mk(RB(0.012, 1.2, 0.03, 0.004), 0x3a0a0a, D.g, V3(x - T.x + (i ? -0.026 : 0.026), 0.0, 0), { roughness: 0.1, metalness: 0.5 });
      mk(RB(0.1, 0.02, 0.1, 0.006), 0x2a2a2a, D.g, V3(x - T.x, -0.99, 0));
      mk(RB(0.03, 0.35, 0.03, 0.006), 0x3a4046, D.g, V3(x - T.x, -0.83, 0));
    });
    D.pwr = led(D.g, V3(x0 - T.x, 0.67, 0.026), 0.02, 0.02, 0.006); D.out = led(D.g, V3(x1 - T.x, 0.67, 0.026), 0.02, 0.02, 0.006);
    const bm = []; for (let i = 0; i < 12; i++) bm.push([C(0.0018, 0.0018, 2.15, 4).rotateZ(PI / 2), at(0, -0.55 + i * 0.1, 0)]);
    D.beams = merged(bm, 0xff2030, D.g, { emissive: 0xff2030, emissiveIntensity: 1.0, transparent: true, opacity: 0.08, depthWrite: false }); D.beams.castShadow = false;
    exitAt(D, V3(x1 - T.x, -0.98, 0));
    // two-hand start pedestal
    const px = L.PED.x - 0.12, pz = L.PED.z + 0.06, pg = grp(null, px, 0, pz); lb(pg, 'Two-hand start pedestal', 'press both buttons together, green lamp on top', 'PED');
    mk(RB(0.22, 0.03, 0.22, 0.008), 0x2a2e31, pg, V3(0, 0.015, 0));
    mk(RB(0.1, 0.42, 0.1, 0.02), COL.yel, pg, V3(0, 0.23, 0));
    mk(RB(0.26, 0.06, 0.14, 0.015), COL.yel, pg, V3(0, 0.45, 0));
    [['PB-101', -0.04], ['PB-102', 0.04]].forEach(([dev, dx]) => {
      const B = devGrp(dev, V3(px + dx, 0.485, pz));
      mk(C(0.026, 0.026, 0.012, 24), 0x2a2a2a, B.g, null);
      B.cap = mk(C(0.021, 0.024, 0.016, 24), 0x14b04a, B.g, V3(0, 0.012, 0), { roughness: 0.35, emissive: 0x0a5020, emissiveIntensity: 0.3 });
    });
    mk(C(0.012, 0.012, 0.14, 12), 0x3a4046, pg, V3(0.1, 0.55, 0));
    const LT = devGrp('LT-101', V3(px + 0.1, 0.65, pz));
    LT.lamp = mk(SPH(0.032), 0x20e060, LT.g, null, { emissive: 0x20e060, emissiveIntensity: 0.05, transparent: true, opacity: 0.92, roughness: 0.25 }); LT.col = GREEN;
    DEV['PB-101'].exit = V3(px, 0.03, pz);
  }

  // ---------- fences, gates, zone power posts, I/O drops ----------
  function gate(name, hx, z, key) {
    const g = grp(null, hx, 0, z); lb(g, name, 'interlocked gate, opens out', key);
    const P = [[BX(0.03, 1.8, 0.03), at(-0.04, 1.05, 0)], [BX(0.03, 1.8, 0.03), at(-0.86, 1.05, 0)], [BX(0.84, 0.03, 0.03), at(-0.45, 0.165, 0)], [BX(0.84, 0.03, 0.03), at(-0.45, 1.935, 0)], [BX(0.84, 0.03, 0.03), at(-0.45, 1.05, 0)]];
    merged(P, K.FRAME, g, { roughness: 0.3, metalness: 0.3 });
    const m = mk(K.meshUV(new THREE.PlaneGeometry(0.8, 1.74), 0.8, 1.74), 0xffffff, g, V3(-0.45, 1.05, 0), K.meshMat); m.castShadow = false; m.userData.see = 1;
    mk(C(0.012, 0.012, 0.22, 12).rotateX(PI / 2), 0x222222, g, V3(-0.78, 1.08, 0.05));
    mk(RB(0.02, 0.06, 0.03, 0.006), COL.yel, g, V3(-0.86, 1.25, 0.03));
    // round 11: Nic's lock goes through a hasp by the handle
    mk(RB(0.05, 0.03, 0.008, 0.003), 0xb0b6ba, g, V3(-0.78, 0.93, 0.02), steel);
    const lk = grp(g, -0.78, 0.885, 0.035); lk.scale.setScalar(1.7); lb(lk, 'Nic\'s lock', 'nobody can shut this gate or start the line until it comes off', key);
    mk(RB(0.04, 0.045, 0.018, 0.006), 0xc81e28, lk, null, { roughness: 0.35 });
    mk(new THREE.TorusGeometry(0.013, 0.003, 8, 20, PI), 0xc0c4c8, lk, V3(0, 0.022, 0), steel);
    mk(C(0.004, 0.004, 0.002, 12).rotateX(PI / 2), 0x1c1e20, lk, V3(0, -0.006, 0.01));
    lk.visible = false; g.userData.lock = lk;
    [0.5, 1.6].forEach(y => mk(C(0.018, 0.018, 0.1, 16), 0x6b7178, null, V3(hx, y, z), steel));
    merged([[BX(0.07, 2.05, 0.07), at(hx, 1.025, z)], [BX(0.07, 2.05, 0.07), at(hx - 0.92, 1.025, z)]], K.POST, null, { roughness: 0.25, metalness: 0.1 });
    merged([[BX(0.09, 0.05, 0.09), at(hx, 2.075, z)], [BX(0.09, 0.05, 0.09), at(hx - 0.92, 2.075, z)]], K.CAPC, null, { roughness: 0.3, emissive: 0x5a8f10, emissiveIntensity: 0.25 });
    return g;
  }
  function loto(name, x, z, zone, key) {
    const g = grp(null, x, 0, z); lb(g, name, 'zone power, safety relay and air. It stays on. The gate is what stops the line', key);
    mk(RB(0.3, 0.015, 0.3, 0.005), 0x3a4046, g, V3(0, 0.0075, 0), { metalness: 0.5 });
    mk(RB(0.08, 1.7, 0.08, 0.02), 0x1f56d6, g, V3(0, 0.85, -0.08), { roughness: 0.3 });
    const Z = ZN[zone] = { g, gateA: 0 };
    // disconnect DS
    const ds = devGrp('DS-' + zone + '1', V3(x, 1.35, z));
    mk(RB(0.34, 0.42, 0.18, 0.02), 0xc9cdca, ds.g, null, { roughness: 0.55, metalness: 0.45 });
    mk(RB(0.2, 0.05, 0.005, 0.004), COL.yel, ds.g, V3(0, 0.15, 0.092), { roughness: 0.6 });
    K.plane(ds.g, 0.2, 0.05, 0, 0.15, 0.096, { map: K.sign('ZONE ' + zone + ' MAIN', { w: 256, h: 64 }), roughness: 0.6 });
    mk(C(0.06, 0.06, 0.02, 32).rotateX(PI / 2), 0xd8402e, ds.g, V3(0, -0.02, 0.1), { roughness: 0.4 });
    Z.handle = grp(ds.g, 0, -0.02, 0.115);
    mk(RB(0.03, 0.15, 0.025, 0.008), 0xd8402e, Z.handle, V3(0, 0.05, 0), { roughness: 0.4 });
    mk(RB(0.05, 0.03, 0.03, 0.006), COL.yel, Z.handle, V3(0, -0.04, 0));
    // relay window for SR
    const sr = devGrp('SR-' + zone, V3(x - 0.12, 1.47, z + 0.092));
    mk(RB(0.05, 0.04, 0.004, 0.003), 0x0e1418, sr.g, null, { roughness: 0.1 });
    sr.out = led(sr.g, V3(0, 0, 0.003), 0.012, 0.012, 0.004);
    // air: FRL, dump valve, gauge, pressure switch
    const ps = devGrp('PS-' + zone + '1', V3(x, 0.85, z));
    mk(RB(0.22, 0.12, 0.08, 0.015), 0x5a6670, ps.g, null, steel);
    mk(C(0.035, 0.035, 0.11, 24), 0xc8d0d6, ps.g, V3(-0.06, -0.1, 0), { metalness: 0.3, roughness: 0.2, transparent: true, opacity: 0.7 });
    mk(C(0.04, 0.04, 0.02, 32).rotateX(PI / 2), 0xf0f0f0, ps.g, V3(0.04, 0.0, 0.05));
    Z.needle = mk(BX(0.003, 0.03, 0.002), 0xd02020, ps.g, V3(0.04, 0.0, 0.062));
    mk(RB(0.025, 0.06, 0.02, 0.006), 0x2a62a6, ps.g, V3(-0.07, 0.06, 0.05));
    ps.out = led(ps.g, V3(0.09, 0.04, 0.042), 0.01, 0.01, 0.004);
    mk(C(0.008, 0.008, 0.85, 10), 0x2a62a6, g, V3(0.12, 0.42, -0.05), { roughness: 0.5 });
    return Z;
  }
  function ioBox(name, bx, bz, ry, drop, key) {
    const g = grp(null, bx, 0, bz, ry); lb(g, name + ' remote I/O drop', 'adapter, 8 point modules, fused terminals. Clear door so you can read the LEDs', key);
    mk(RB(0.08, 1.0, 0.08, 0.02), COL.yel, g, V3(0, 0.5, -0.08));
    merged([[BX(0.72, 0.62, 0.09), at(0, 1.32, -0.055)], ...[-1, 1].map(s => [BX(0.03, 0.62, 0.11), at(s * 0.345, 1.32, 0.045)]), ...[-1, 1].map(s => [BX(0.72, 0.03, 0.11), at(0, 1.32 + s * 0.295, 0.045)])], 0xc9cdca, g, { roughness: 0.55, metalness: 0.45 });
    mk(RB(0.66, 0.56, 0.005, 0.004), 0xd8e4ea, g, V3(0, 1.32, 0.103), { transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.2 }).castShadow = false;
    mk(RB(0.66, 0.56, 0.01, 0.004), 0xe9ecea, g, V3(0, 1.32, 0.0), { roughness: 0.7 });
    mk(RB(0.62, 0.012, 0.02, 0.003), 0x9aa0a4, g, V3(0, 1.42, 0.015), steel);
    K.plane(g, 0.3, 0.06, 0, 1.68, 0.103, { map: K.sign(name, { bg: '#1c3fa8', fg: '#ffffff', w: 256, h: 52, font: 'monospace' }) });
    mk(RB(0.08, 0.13, 0.07, 0.01), 0x2a2d30, g, V3(-0.25, 1.42, 0.05));
    const mods = IO.modules.filter(m => m.drop === drop).sort((a, b) => a.slot - b.slot), leds = [];
    mods.forEach((m, i) => {
      const mx = -0.17 + i * 0.075;
      mk(RB(0.06, 0.13, 0.07, 0.008), m.dir === 'I' ? 0x2a2d30 : 0x3a2a2a, g, V3(mx, 1.42, 0.05));
      for (let k = 0; k < 8; k++) { const p = m.pts[k]; if (!p) continue; const l = led(g, V3(mx - 0.014 + (k % 2) * 0.028, 1.465 - Math.floor(k / 2) * 0.02, 0.086), 0.012, 0.008, 0.004); leds.push({ m: l, p }); }
    });
    for (let i = 0; i < 20; i++) mk(RB(0.012, 0.05, 0.04, 0.002), i % 4 === 3 ? 0x2a62a6 : 0x8c8c86, g, V3(-0.27 + i * 0.028, 1.17, 0.03));
    // round 11: every input has a terminal with a screw and its field wire, so a loose one can be seen from close up
    const pts = mods.filter(m => m.dir === 'I').reduce((a, m) => a.concat(m.pts.filter(Boolean)), []);
    const many = (geo, col, mo) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial(Object.assign({ color: col }, mo)), pts.length); m.material.color.convertSRGBToLinear(); m.frustumCulled = false; g.add(m); return m; };
    const screw = many(K.merge([[C(0.0042, 0.0042, 0.004, 12).rotateX(PI / 2), at(0, 0, 0)], [BX(0.0076, 0.0014, 0.002), at(0, 0, 0.0026)]]), 0xd9dee2, { metalness: 0.7, roughness: 0.35 });
    const wc = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, -0.02, 0.004), V3(0, -0.05, 0.002), V3(0, -0.085, -0.02)]);
    const wire = many(new THREE.TubeGeometry(wc, 10, 0.0026, 6, false), 0x2f6fd0, { roughness: 0.5 });
    const bare = mk(C(0.0016, 0.0016, 0.014, 6), 0xd98a4a, g, null, { metalness: 0.9, roughness: 0.3 }); bare.visible = false;
    const x = i => -0.27 + i * 0.028;
    MISC['tb' + drop] = { g, pts, screw, wire, bare, x, key: null, at: tag => V3(x(pts.findIndex(p => p.tag === tag)), 1.165, 0.055) };
    for (let i = 0; i < 3; i++) mk(RB(0.02, 0.06, 0.045, 0.003), 0x333333, g, V3(0.18 + i * 0.03, 1.27, 0.03));
    MISC[name] = leds;
    return g;
  }
  function zoneA() {
    const f = (a, b, c, d) => K.fenceRun(null, a, b, c, d);
    f(-8.6, 1.0, -6.75, 1.0); f(-4.45, 1.0, -3.95, 1.0); f(-2.95, 1.0, -2.4, 1.0);
    f(-2.4, 1.0, -2.4, -1.35); f(-2.4, -2.25, -2.4, -2.6); f(-2.4, -2.6, -8.6, -2.6); f(-8.6, -2.6, -8.6, 1.0);
    K.fenceRun(null, -6.75, 1.0, -6.66, 1.0, { h: 2.0 }); K.fenceRun(null, -4.54, 1.0, -4.45, 1.0, { h: 2.0 });
    ZN.gA = gate('Zone A gate', -3.0, 1.0, 'GATE_A');
    const sw = devGrp('SW-A1', V3(-3.92, 1.1, 1.04)); mk(RB(0.04, 0.1, 0.05, 0.01), 0x1d1f21, sw.g); sw.out = led(sw.g, V3(0, 0.04, 0.026), 0.01, 0.008, 0.004);
    stackLight(null, -2.92, 1.12, 2.1, ['LT-A1R', 'LT-A1A', 'LT-A1G', 'LT-A1B']);
    loto('Zone A power and air', -2.65, 1.25, 'A', 'LOTO_A');
    ioBox('ZA_IO', -2.3, 0.3, PI / 2, 'ZA', 'ZA_IO');
  }
  function zoneB() {
    const f = (a, b, c, d) => K.fenceRun(null, a, b, c, d);
    f(1.2, 0, 1.55, 0); f(2.4, 0, 3.2, 0); f(4.0, 0, 5.6, 0); f(5.6, 0, 5.6, -3.4); f(5.6, -3.4, 4.0, -3.4); f(3.2, -3.4, 1.2, -3.4);
    f(1.2, -3.4, 1.2, -2.25); f(1.2, -1.35, 1.2, 0);
    ZN.gB = gate('Zone B gate', 2.4, 0.0, 'GATE_B');
    const sw = devGrp('SW-B1', V3(1.52, 1.1, 0.04)); mk(RB(0.04, 0.1, 0.05, 0.01), 0x1d1f21, sw.g); sw.out = led(sw.g, V3(0, 0.04, 0.026), 0.01, 0.008, 0.004);
    stackLight(null, 2.48, 0.12, 2.1, ['LT-B1R', 'LT-B1A', 'LT-B1G']);
    loto('Zone B power and air', 2.75, 0.25, 'B', 'LOTO_B');
    ioBox('ZB_IO', 1.1, -0.6, -PI / 2, 'ZB', 'ZB_IO');
    // tunnels where conveyors pass through the fence
    const tun = (x, z, ry, w, h) => {
      const g = grp(null, x, 0, z, ry); lb(g, 'Tunnel guard', 'conveyor opening, too small and too long to reach through', 'FENCE');
      const E = []; [-w / 2, w / 2].forEach(sx => [-0.3, 0.3].forEach(sz => E.push([BX(0.035, h, 0.035), at(sx, h / 2, sz)]))); [-0.3, 0.3].forEach(sz => E.push([BX(w, 0.035, 0.035), at(0, h, sz)])); [-w / 2, w / 2].forEach(sx => E.push([BX(0.035, 0.035, 0.6), at(sx, h, 0)]));
      merged(E, COL.yel, g, { roughness: 0.5, metalness: 0.3 });
      const M = [[K.meshUV(new THREE.PlaneGeometry(0.56, h - 0.1), 0.56, h - 0.1).rotateY(PI / 2), at(-w / 2, h / 2 + 0.03, 0)], [K.meshUV(new THREE.PlaneGeometry(0.56, h - 0.1), 0.56, h - 0.1).rotateY(PI / 2), at(w / 2, h / 2 + 0.03, 0)], [K.meshUV(new THREE.PlaneGeometry(w - 0.04, 0.56), w - 0.04, 0.56).rotateX(PI / 2), at(0, h, 0)]];
      const m = merged(M, 0xffffff, g, K.meshMat); m.castShadow = false; m.userData.see = 1;
    };
    tun(-2.4, -1.8, PI / 2, 0.9, 1.25); tun(1.2, -1.8, PI / 2, 0.9, 1.25); tun(3.6, 0, 0, 0.8, 2.0); tun(3.6, -3.4, 0, 0.8, 2.0);
  }

  // ---------- pallet conveyor ----------
  function conveyor() {
    const Cv = L.CV, z = Cv.z, len = Cv.x1 - Cv.x0, cx = (Cv.x0 + Cv.x1) / 2;
    const g = grp(null); lb(g, 'Pallet conveyor', 'twin belt, ST3 to ST4. Empty pallets come back underneath', 'CV');
    const F = [];
    [Cv.top, Cv.bot].forEach(y => [-1, 1].forEach(s => F.push([RB(len + 0.1, 0.1, 0.05, 0.012), at(cx, y - 0.055, z + s * 0.33)])));
    [-1, 1].forEach(s => F.push([RB(len + 0.1, 0.02, 0.012, 0.004), at(cx, Cv.top + 0.04, z + s * 0.335)]));
    for (let x = Cv.x0 + 0.25; x <= Cv.x1 - 0.2; x += 1.3) [-1, 1].forEach(s => F.push([BX(0.05, Cv.top - 0.06, 0.05), at(x, (Cv.top - 0.06) / 2, z + s * 0.33)], [BX(0.12, 0.012, 0.12), at(x, 0.006, z + s * 0.33)]));
    [Cv.x0, Cv.x1].forEach(x => [-1, 1].forEach(s => [-1, 1].forEach(t => F.push([BX(0.04, 1.1, 0.04), at(x + t * 0.33, 0.55, z + s * 0.38)]))));
    merged(F, COL.alu, g, { metalness: 0.7, roughness: 0.35 });
    MISC.belts = [];
    [[Cv.top, 1], [Cv.bot, -1]].forEach(([y, dir]) => {
      const t = K.rep(K.beltT, len / 0.5, 1);
      [-0.22, 0.22].forEach(dz => { const m = mk(new THREE.PlaneGeometry(len, 0.08).rotateX(-PI / 2), 0xffffff, g, V3(cx, y + 0.001, z + dz), { map: t, roughness: 0.85, metalness: 0 }); m.castShadow = false; });
      MISC.belts.push({ t, dir });
    });
    // lift and lowerator carriages
    MISC.lifts = [Cv.x0, Cv.x1].map(x => { const c = mk(RB(0.6, 0.03, 0.62, 0.01), 0x4a545c, g, V3(x, Cv.top - 0.02, z), { metalness: 0.5 }); return c; });
    // transfer plate (the bump)
    mk(RB(0.04, 0.012, 0.62, 0.004), 0x9aa0a4, g, V3(L.BUMP_X, Cv.top - 0.004, z), steel);
    // ST3: pallet present prox, stop
    const stop = (dev, x) => {
      const D = valve(dev, V3(x + 0.31, 0.5, z - 0.42), 0);
      merged([[BX(0.06, 0.5, 0.04), at(x + 0.31, 0.25, z - 0.4)]], COL.frame, null, steel);
      mk(RB(0.06, 0.14, 0.06, 0.012), 0x2c3136, null, V3(x + 0.31, Cv.top - 0.12, z));
      D.blade = mk(RB(0.025, 0.08, 0.2, 0.006), COL.yel, null, V3(x + 0.31, Cv.top + 0.02, z)); D.bladeY = 1;
      return D;
    };
    stop('SOL-301', L.ST3_X); stop('SOL-401', L.ST4_X);
    prox('PX-301', V3(L.ST3_X, Cv.top + 0.015, z - 0.36), V3(L.ST3_X, Cv.top + 0.015, z));
    prox('PX-405', V3(L.ST4_X, Cv.top + 0.015, z - 0.36), V3(L.ST4_X, Cv.top + 0.015, z));
    merged([[BX(0.04, Cv.top, 0.04), at(L.ST3_X, Cv.top / 2 - 0.01, z - 0.43)], [BX(0.04, Cv.top, 0.04), at(L.ST4_X, Cv.top / 2 - 0.01, z - 0.43)], [BX(0.04, 0.02, 0.08), at(L.ST3_X, Cv.top + 0.0, z - 0.4)], [BX(0.04, 0.02, 0.08), at(L.ST4_X, Cv.top, z - 0.4)]], COL.frame, null, steel);
    // ST4 leg proxes looking at the leg ends
    L.SLOT.forEach((dx, k) => prox('PX-40' + (k + 1), V3(L.ST4_X + dx, Cv.top + 0.07, z + 0.36), V3(L.ST4_X + dx, Cv.top + 0.07, z), { r: 0.012, len: 0.07 }));
    merged([[BX(0.5, 0.02, 0.05), at(L.ST4_X, Cv.top + 0.045, z + 0.37)], [BX(0.04, Cv.top + 0.04, 0.04), at(L.ST4_X - 0.27, (Cv.top + 0.04) / 2, z + 0.37)]], COL.frame, null, steel);
    // photo eye between the zones
    eye('PE-351', V3(L.PE_X, Cv.top + 0.02, z + 0.42), V3(L.PE_X, Cv.top + 0.02, z - 0.42));
    merged([[BX(0.04, Cv.top, 0.04), at(L.PE_X, Cv.top / 2 - 0.02, z + 0.45)], [BX(0.04, Cv.top, 0.04), at(L.PE_X, Cv.top / 2 - 0.02, z - 0.45)]], COL.frame, null, steel);
    motor('M-351', V3(-1.45, 0.52, z + 0.48), PI, 1);
  }

  // ---------- body conveyor, carriers, clamp ----------
  function bodyConveyor() {
    const B = L.BC, x = B.x, z0 = -5.0, z1 = 1.05, len = z1 - z0, cz = (z0 + z1) / 2;
    const g = grp(null); lb(g, 'Body conveyor', 'roller conveyor: body supply, marriage nest, out to the test pad', 'BC');
    const F = [], R = [];
    [-1, 1].forEach(s => F.push([RB(0.05, 0.12, len, 0.012), at(x + s * 0.32, B.y - 0.05, cz)]));
    for (let zz = z0 + 0.2; zz < z1; zz += 1.2) [-1, 1].forEach(s => F.push([BX(0.05, B.y - 0.1, 0.05), at(x + s * 0.32, (B.y - 0.1) / 2, zz)], [BX(0.12, 0.012, 0.12), at(x + s * 0.32, 0.006, zz)]));
    merged(F, COL.alu, g, { metalness: 0.7, roughness: 0.35 });
    for (let zz = z0 + 0.06; zz < z1 - 0.05; zz += 0.1) R.push([C(0.024, 0.024, 0.6, 14).rotateZ(PI / 2), at(x, B.y - 0.024, zz)]);
    merged(R, 0xb8c0c5, g, { metalness: 0.85, roughness: 0.25 });
    // body supply hood at the back
    const h = grp(null, x, 0, -4.6); lb(h, 'Body supply', 'dog bodies come in here on carriers', 'BC');
    merged([[BX(0.03, 1.9, 0.7), at(-0.4, 0.95, 0)], [BX(0.03, 1.9, 0.7), at(0.4, 0.95, 0)], [BX(0.84, 0.03, 0.7), at(0, 1.9, 0)]], 0x5c6973, h, { metalness: 0.5, roughness: 0.4 });
    K.plane(h, 0.78, 1.86, 0, 0.95, -0.34, { color: 0x14181b, roughness: 1, metalness: 0 });
    K.plane(h, 0.6, 0.14, 0, 1.75, 0.36, { map: K.sign('BODY SUPPLY', { w: 256, h: 60 }) });
    // decorative body stack on a cart next to it
    { const c = grp(null, 4.75, 0, -4.7); lb(c, 'Body cart', 'spare dog bodies waiting for the supply', 'BODY');
      mk(RB(0.9, 0.04, 0.6, 0.01), 0x4c6a8a, c, V3(0, 0.3, 0), { metalness: 0.4 });
      [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]].forEach(([a, b]) => mk(C(0.04, 0.04, 0.05, 16).rotateX(PI / 2), 0x1a1a1a, c, V3(a, 0.04, b)));
      merged([[BX(0.04, 0.27, 0.04), at(-0.4, 0.15, -0.25)], [BX(0.04, 0.27, 0.04), at(0.4, 0.15, 0.25)], [BX(0.04, 0.27, 0.04), at(-0.4, 0.15, 0.25)], [BX(0.04, 0.27, 0.04), at(0.4, 0.15, -0.25)]], 0x9aa0a4, c, steel);
      [[-0.2, 0.42], [0.2, 0.42], [0, 0.6]].forEach(([dx, y]) => { const b = bodyShell(c, false); b.g.position.set(dx, y, 0); b.g.rotation.y = PI / 2; }); }
    // end lowerator pit
    mk(RB(0.62, 0.02, 0.5, 0.005), 0x161a1d, g, V3(x, B.y - 0.08, B.end + 0.05), { roughness: 0.9 });
    // clamp at the nest
    MISC.clamp = [-1, 1].map(s => {
      mk(C(0.025, 0.025, 0.14, 20).rotateZ(PI / 2), 0xc8ced2, null, V3(x + s * 0.45, B.y + 0.05, B.nest), steel);
      return mk(RB(0.05, 0.05, 0.16, 0.01), COL.yel, null, V3(x + s * 0.34, B.y + 0.05, B.nest), {});
    });
    prox('PX-407', V3(x + 0.45, B.y + 0.1, B.nest + 0.02), V3(x + 0.45, B.y, B.nest + 0.02), { r: 0.008, len: 0.04 });
    prox('PX-408', V3(x + 0.45, B.y + 0.1, B.nest - 0.04), V3(x + 0.45, B.y, B.nest - 0.04), { r: 0.008, len: 0.04 });
    valve('SOL-402', V3(x + 0.46, 0.5, B.nest + 0.3), PI / 2);
    const st = valve('SOL-451', V3(x - 0.46, 0.5, B.nest + 0.3), -PI / 2);
    st.blade = mk(RB(0.2, 0.08, 0.025, 0.006), COL.yel, null, V3(x, B.y + 0.02, B.nest + 0.27)); st.bladeY = 1;
    prox('PX-406', V3(x + 0.48, 1.47, B.nest), V3(x, 1.47, B.nest)); DEV['PX-406'].down = [x + 0.56, B.nest];
    merged([[BX(0.04, 1.47, 0.04), at(x + 0.56, 0.735, B.nest)], [BX(0.1, 0.03, 0.04), at(x + 0.52, 1.44, B.nest)], [BX(0.08, 0.04, 0.12), at(x + 0.56, 0.37, B.nest + 0.3)], [BX(0.08, 0.04, 0.12), at(x - 0.36, 0.37, B.nest + 0.3)]], COL.frame, null, steel);
    merged([[BX(0.04, 0.5, 0.04), at(x + 0.46, 0.25, B.nest + 0.3)], [BX(0.04, 0.5, 0.04), at(x - 0.46, 0.25, B.nest + 0.3)]], COL.frame, null, steel);
    motor('M-451', V3(x + 0.48, 0.5, -3.0), 0, 1);
  }
  // dog body shell: the same casting goes on carriers and on finished dogs
  function bodyShell(par, eyes) {
    const g = grp(par);
    mk(RB(0.27, 0.17, 0.64, 0.05), COL.yel, g, null, { roughness: 0.3, metalness: 0.1, envMapIntensity: 1.1 });
    mk(RB(0.2, 0.03, 0.44, 0.012), 0x2b3035, g, V3(0, 0.09, -0.02), { roughness: 0.6 });
    mk(RB(0.22, 0.13, 0.07, 0.03), 0x15191c, g, V3(0, 0.0, 0.33), { roughness: 0.15, metalness: 0.5 });
    const e = mk(RB(0.15, 0.02, 0.006, 0.004), 0x0a2a14, g, V3(0, 0.02, 0.367), { emissive: COL.grn, emissiveIntensity: 0 });
    [-1, 1].forEach(s => mk(RB(0.004, 0.018, 0.42, 0.002), COL.grn, g, V3(s * 0.136, 0.025, -0.01), { emissive: COL.grn, emissiveIntensity: 0.35 }));
    mk(RB(0.2, 0.05, 0.04, 0.015), 0x22272b, g, V3(0, -0.02, -0.33));
    const bolts = [];
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sz]) => {
      mk(RB(0.1, 0.045, 0.13, 0.012), 0x2b3035, g, V3(sx * L.HIP_DX, -0.0825, sz * L.HIP_DZ), { roughness: 0.5, metalness: 0.4 });
      [-1, 1].forEach(b => { const m = mk(C(0.011, 0.011, 0.012, 6), 0xc9ced2, g, V3(sx * L.HIP_DX, -0.054, sz * L.HIP_DZ + b * 0.035), { metalness: 0.9, roughness: 0.25 }); m.visible = false; bolts.push(m); });
    });
    return { g, eye: e, bolts };
  }
  function showBolts(b, arr, t) {
    b.bolts.forEach((m, i) => { const s = arr[i] | 0; m.visible = s > 0; if (s === 1) { m.position.y = -0.04 + 0.014 * Math.sin(t * 9); m.rotation.y = t * 30; } else if (s === 2) { m.position.y = -0.054; m.rotation.y = 0; } });
  }

  // ---------- robots ----------
  const RSPEC = DOG.Kin.RSPEC;
  const CABS = { Arm1: [-7.7, -3.2], Arm2: [-6.9, -3.2], Arm3: [-6.1, -3.2], Arm4: [1.7, -3.95], Arm5: [2.5, -3.95], Arm6: [4.75, -3.95], Arm7: [5.45, -3.95] };
  function robot(id) {
    const d = Line.ROB[id], S = RSPEC[id], bx = d.base[0], bz = d.base[1];
    const g = grp(null); lb(g, d.name, ({ torch: 'arc welding arm, welds the knee brackets', rake: 'four finger rake, moves all four legs at once', grip: 'picks a leg, turns it upright, holds it under the hip', nut: 'nutrunner, drives the hip bolts' })[d.tool], id);
    const robM = { roughness: 0.24, metalness: 0.05, envMapIntensity: 0.75 };
    mk(RB(0.56, 0.03, 0.56, 0.01), 0x3a4046, g, V3(bx, 0.015, bz), { metalness: 0.5 });
    mk(C(0.17, 0.2, S.ped, 32), COL.graph, g, V3(bx, 0.03 + S.ped / 2, bz), { metalness: 0.4 });
    const y0 = 0.03 + S.ped;
    mk(C(0.21, 0.23, 0.16, 40), COL.rob, g, V3(bx, y0 + 0.08, bz), robM);
    mk(C(0.215, 0.215, 0.02, 40), COL.acc, g, V3(bx, y0 + 0.13, bz), { roughness: 0.25 });
    const tu = grp(g, bx, y0 + 0.16, bz);
    mk(C(0.17, 0.2, 0.2, 40), COL.rob, tu, V3(0, 0.1, 0), robM);
    [-1, 1].forEach(s => mk(RB(0.06, 0.34, 0.3, 0.04), COL.rob, tu, V3(s * 0.16, 0.25, 0), robM));
    mk(C(0.09, 0.09, 0.14, 28).rotateZ(PI / 2), COL.joint, tu, V3(-0.27, 0.24, 0), { metalness: 0.5 });
    const sh = grp(tu, 0, 0.24, 0);
    mk(C(0.13, 0.13, 0.27, 36).rotateZ(PI / 2), COL.joint, sh, null, { metalness: 0.5, roughness: 0.4 });
    mk(RB(0.16, 0.19, S.L1, 0.07), COL.rob, sh, V3(0, 0, S.L1 / 2), robM);
    mk(RB(0.162, 0.03, S.L1 * 0.5, 0.012), COL.acc, sh, V3(0, 0.08, S.L1 * 0.45), { roughness: 0.25 });
    K.plane(sh, 0.12, 0.06, 0.0815, 0, S.L1 * 0.45, { map: K.sign(id.replace('Arm', 'ARM '), { bg: '#e8ebed', fg: '#1c1e20', w: 128, h: 64 }), roughness: 0.5 }).rotation.y = PI / 2;
    const el = grp(sh, 0, 0, S.L1);
    mk(C(0.1, 0.1, 0.24, 32).rotateZ(PI / 2), COL.joint, el, null, { metalness: 0.5, roughness: 0.4 });
    mk(C(0.085, 0.085, 0.2, 28), COL.rob, el, V3(0, 0.0, -0.1), robM).rotation.x = PI / 2;
    mk(RB(0.12, 0.13, S.L2 * 0.78, 0.055), COL.rob, el, V3(0, 0, S.L2 * 0.42), robM);
    mk(C(0.058, 0.064, 0.08, 28).rotateX(PI / 2), COL.joint, el, V3(0, 0, S.L2 - 0.06), { metalness: 0.5 });
    mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(0, 0.12, -0.05), V3(0, 0.15, S.L2 * 0.3), V3(0, 0.1, S.L2 * 0.7), V3(0, 0.03, S.L2 - 0.03)]), 24, 0.018, 8, false), 0x161616, el, null, { roughness: 0.6 });
    const wr = mk(SPH(0.06), COL.joint, g, null, { roughness: 0.4, metalness: 0.4 });
    const tool = grp(g); tool.rotation.order = 'YXZ';
    const R = ROB[id] = { id, S, g, tu, sh, el, wr, tool, shY: y0 + 0.16 + 0.24, base: V3(bx, 0, bz) };
    mk(C(0.05, 0.05, 0.03, 24), 0x30363a, tool, V3(0, -0.015, 0), steel);
    if (d.tool === 'torch') {
      mk(C(0.042, 0.042, 0.1, 28), 0x2a2a2a, tool, V3(0, -0.07, 0), { roughness: 0.4 });
      mk(C(0.028, 0.028, S.lt - 0.17, 24), 0x1c1c1c, tool, V3(0, -0.12 - (S.lt - 0.17) / 2, 0), { roughness: 0.4 });
      mk(C(0.02, 0.03, 0.06, 24), 0xc07a3a, tool, V3(0, -S.lt + 0.04, 0), { metalness: 0.9, roughness: 0.25 });
      mk(C(0.002, 0.002, 0.012, 6), 0xd0d0d0, tool, V3(0, -S.lt + 0.006, 0), steel);
    } else if (d.tool === 'rake') {
      mk(RB(0.1, 0.08, 0.1, 0.02), COL.joint, tool, V3(0, -0.06, 0));
      mk(RB(0.56, 0.04, 0.07, 0.012), 0x7f8a91, tool, V3(0, -0.12, 0), steel);
      R.fing = [-1, 1].map(s => { const f = grp(tool, 0, -0.14, 0); f.userData.s = s; const Lf = []; L.SLOT.forEach(dx => Lf.push([RB(0.02, 0.07, 0.012, 0.004), at(dx, -0.035, 0)])); merged(Lf, 0x2c3136, f, { metalness: 0.4 }); return f; });
    } else if (d.tool === 'grip') {
      mk(RB(0.09, 0.1, 0.09, 0.02), COL.joint, tool, V3(0, -0.08, 0));
      mk(RB(0.14, 0.04, 0.06, 0.01), 0x7f8a91, tool, V3(0, -0.15, 0), steel);
      R.fing = [-1, 1].map(s => { const f = grp(tool, 0, -0.17, 0); f.userData.s = s; mk(RB(0.014, 0.08, 0.04, 0.004), 0x2c3136, f, V3(0, -0.035, 0), { metalness: 0.4 }); return f; });
      R.gripAxis = 'x';
    } else if (d.tool === 'nut') {
      mk(C(0.045, 0.045, 0.16, 28), 0x30363a, tool, V3(0, -0.1, 0), { metalness: 0.4 });
      mk(C(0.035, 0.03, 0.05, 24), 0x9aa0a4, tool, V3(0, -0.2, 0), steel);
      R.sock = grp(tool, 0, -S.lt + 0.02, 0);
      mk(C(0.018, 0.018, 0.04, 6), 0x4a4f54, R.sock, null, steel);
      mk(BX(0.008, 0.04, 0.038), 0xf2b705, R.sock, V3(0.014, 0, 0));
      R.bolt = grp(tool, 0, -S.lt - 0.005, 0);
      mk(C(0.011, 0.011, 0.012, 6), 0xc9ced2, R.bolt, null, { metalness: 0.9, roughness: 0.25 }); mk(C(0.006, 0.006, 0.05, 10), 0xb0b6ba, R.bolt, V3(0, -0.03, 0), steel);
      mk(C(0.012, 0.012, 0.05, 12), 0x6a8fb0, tool, V3(0.05, -0.08, 0), { transparent: true, opacity: 0.5, roughness: 0.1 });
      const nx = prox(id === 'Arm6' ? 'PX-411' : 'PX-412', V3(0, 0, 0), null, { r: 0.008, len: 0.04 });
      tool.add(nx.g); nx.g.position.set(-0.05, -0.19, 0); nx.g.rotation.set(0, 0, 0); nx.g.rotateY(PI / 2); nx.exit = null; R.nx = nx;
    }
    // controller cabinet outside the fence
    const [cx, cz] = CABS[id], c = grp(null, cx, 0, cz); lb(c, id + ' controller', 'its own cabinet with a teach pendant. Cmd bits in, Sts bits out', 'CAB');
    mk(RB(0.6, 1.0, 0.5, 0.02), 0xd9dcda, c, V3(0, 0.55, 0), { roughness: 0.55, metalness: 0.3 });
    mk(RB(0.62, 0.05, 0.52, 0.01), 0x3a4046, c, V3(0, 0.025, 0));
    mk(RB(0.5, 0.86, 0.01, 0.006), 0xcfd2d0, c, V3(0, 0.55, 0.255), { roughness: 0.6 });
    K.plane(c, 0.2, 0.08, 0, 0.92, 0.262, { map: K.sign(id.replace('Arm', 'ARM '), { bg: '#1c3fa8', fg: '#ffffff', w: 128, h: 52, font: 'monospace' }) });
    R.cab = led(c, V3(0.18, 0.92, 0.262), 0.035, 0.035, 0.01);
    mk(RB(0.16, 0.24, 0.05, 0.02), 0x2a2d30, c, V3(0.33, 0.7, 0.1)).rotation.z = 0.1;
    mk(C(0.006, 0.006, 0.4, 8), 0x161616, c, V3(0.33, 0.45, 0.1));
    // power and signal cable along the floor to the robot base
    const p0 = V3(cx, 0.03, cz + 0.25), p1 = V3(bx, 0.03, bz);
    const mid = V3(cx, 0.03, (cz + bz) / 2 + (cz < bz ? 0.2 : -0.2)), mid2 = V3(bx, 0.03, (cz + bz) / 2);
    mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, mid, mid2, p1], false, 'catmullrom', 0.1), 40, 0.02, 8, false), 0x1d1f21, null, null, { roughness: 0.7 }).castShadow = false;
    return R;
  }
  function robPose(R, r) {
    const A = DOG.Kin.arm(R.id, R.base, r.tcp, r.tool, r.lp);
    R.tu.rotation.y = A.turret; R.sh.rotation.x = -A.sh; R.el.rotation.x = -A.el;
    R.wr.position.set(A.W.x, A.W.y, A.W.z); R.tool.position.copy(R.wr.position); R.tool.rotation.set(-A.a, A.tyaw, 0);
    if (R.fing) R.fing.forEach(fg => { const o = 0.022 + 0.03 * (1 - r.grip); if (R.gripAxis === 'x') fg.position.x = fg.userData.s * o; else fg.position.z = fg.userData.s * (o + 0.005); });
    if (R.sock) R.sock.rotation.y = r.spin || 0;
    if (R.bolt) R.bolt.visible = !!r.nose;
    R.W = R.wr.position; R.A = A;
  }

  // ---------- bolt feeders ----------
  function feeders() {
    ['BF1', 'BF2'].forEach((f, i) => {
      const p = L.FEEDER[f], rid = i ? 'Arm7' : 'Arm6', g = grp(null, p.x, 0, p.z); lb(g, f + ' bowl feeder', 'vibratory bowl, blows one bolt per pulse up the tube to ' + rid, f);
      mk(RB(0.6, 0.7, 0.6, 0.03), 0x5c6973, g, V3(0, 0.35, 0), { metalness: 0.4, roughness: 0.45 });
      const bowl = grp(g, 0, 0, 0);
      mk(C(0.16, 0.2, 0.14, 32), 0x2a2e31, bowl, V3(0, 0.77, 0), { metalness: 0.4 });
      const bw = mk(new THREE.CylinderGeometry(0.3, 0.26, 0.16, 48, 1, true), 0xc5ccd0, bowl, V3(0, 0.92, 0), { metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide });
      mk(C(0.26, 0.26, 0.01, 48), 0xb5bcc0, bowl, V3(0, 0.845, 0), steel);
      mk(new THREE.TorusGeometry(0.27, 0.012, 8, 48, PI * 1.6), 0xaeb5b9, bowl, V3(0, 0.95, 0), steel).rotation.x = PI / 2;
      const BL = []; for (let k = 0; k < 60; k++) { const a = k * 2.4, r = 0.04 + (k % 7) * 0.028; BL.push([C(0.01, 0.01, 0.035, 6), at(Math.cos(a) * r, 0.865 + (k % 3) * 0.012, Math.sin(a) * r, a, (k % 5) * 0.6, PI / 2)]); }
      merged(BL, 0xc9a24a, bowl, { metalness: 0.85, roughness: 0.3 });
      MISC[f] = bowl;
      mk(RB(0.12, 0.05, 0.06, 0.01), 0x8c9296, g, V3(-0.33, 0.95, 0), steel);
      valve('SOL-42' + (i + 1), V3(p.x - 0.36, 0.6, p.z + 0.12), 0);
      const ls = prox('LS-42' + (i + 1), V3(p.x - 0.1, 1.1, p.z), V3(p.x - 0.1, 0.8, p.z), { r: 0.012 });
      merged([[BX(0.03, 0.3, 0.03), at(0.32, 0.95, 0)], [BX(0.45, 0.025, 0.03), at(0.11, 1.13, 0)]], COL.frame, g, steel);
      ls.exit = V3(p.x + 0.32, 1.12, p.z);
      // feed tube: fixed run up over the fence to a hanger above the robot, then a hanging hose to the nose
      const hz = Line.ROB[rid].base[1], hx = Line.ROB[rid].base[0];
      const curve = new THREE.CatmullRomCurve3([V3(p.x - 0.38, 0.95, p.z), V3(p.x - 0.5, 1.4, p.z), V3(5.75, 2.3, (p.z + hz) / 2), V3(5.2, 2.5, hz), V3(hx, 2.55, hz)]);
      mk(new THREE.TubeGeometry(curve, 60, 0.012, 8, false), 0x9fc6e6, null, null, { transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0 }).castShadow = false;
      mk(RB(0.06, 0.06, 0.06, 0.01), COL.frame, null, V3(hx, 2.55, hz), steel);
      merged([[BX(0.04, 2.6, 0.04), at(5.78, 1.3, hz)]], COL.yel, null, { roughness: 0.5 });
      MISC['tube' + rid] = { curve, hx, hz, mesh: null, last: null };
    });
  }
  function hose(rid) {
    const T = MISC['tube' + rid], R = ROB[rid];
    if (!R.W) return null;
    const a = V3(T.hx, 2.55, T.hz), b = R.tool.localToWorld(V3(0.05, -0.06, 0));
    if (T.last && T.last.distanceTo(b) < 0.004) return T.curve2;
    T.last = b.clone();
    const m = a.clone().add(b).multiplyScalar(0.5); m.y = Math.min(a.y, b.y) - 0.15;
    T.curve2 = new THREE.QuadraticBezierCurve3(a, m, b);
    if (T.mesh) { T.mesh.geometry.dispose(); T.mesh.geometry = new THREE.TubeGeometry(T.curve2, 24, 0.012, 8, false); }
    else { T.mesh = mk(new THREE.TubeGeometry(T.curve2, 24, 0.012, 8, false), 0x9fc6e6, null, null, { transparent: true, opacity: 0.45, roughness: 0.1, metalness: 0 }); T.mesh.castShadow = false; }
    return T.curve2;
  }

  // ---------- ST5 test pad, radio console, new hire line ----------
  function st50() {
    const P = L.PAD, g = grp(null, P.x, 0, P.z); lb(g, 'ST5 test pad', 'finished dogs power up and self test here', 'PAD');
    mk(RB(1.5, 0.012, 1.1, 0.005), 0x23272a, g, V3(0, 0.006, 0), { roughness: 0.9 });
    MISC.padRing = mk(new THREE.RingGeometry(0.42, 0.46, 48).rotateX(-PI / 2), 0x0a3018, g, V3(0, 0.014, 0), { emissive: COL.grn, emissiveIntensity: 0.1, roughness: 0.5 });
    MISC.padRing.castShadow = false;
    // pad mat and ring are floor markings; the words go on clear floor just in front of the pad
    (MISC.floorMarks = MISC.floorMarks || []).push([P.x - 0.75, P.x + 0.75, P.z - 0.55, P.z + 0.55]);
    floorWord('ST5 TEST', 1.0, 0.24, P.x, P.z + 0.74, '#1f56d6', g, 0, 0.74);
    eye('PE-501', V3(2.85, 0.95, 1.05), V3(4.35, 0.95, 1.05));
    merged([[BX(0.04, 0.95, 0.04), at(2.85, 0.47, 1.0)], [BX(0.04, 0.95, 0.04), at(4.35, 0.47, 1.0)], [BX(0.14, 0.012, 0.14), at(2.85, 0.006, 1.0)], [BX(0.14, 0.012, 0.14), at(4.35, 0.006, 1.0)]], COL.yel, null, { roughness: 0.5 });
    const c = grp(null, 4.75, 0, 0.42, -PI / 2); lb(c, 'ST5 test stand', 'radio link to the finished dog: test start, release, test result', 'PAD');
    mk(RB(0.42, 1.15, 0.3, 0.03), 0xc9cdca, c, V3(0, 0.575, 0), { roughness: 0.55, metalness: 0.4 });
    MISC.st50c = document.createElement('canvas'); MISC.st50c.width = 256; MISC.st50c.height = 160;
    MISC.st50t = new THREE.CanvasTexture(MISC.st50c); MISC.st50t.encoding = THREE.sRGBEncoding;
    const scr = mk(RB(0.32, 0.2, 0.01, 0.004), 0xffffff, c, V3(0, 0.95, 0.152), { map: MISC.st50t, emissive: 0xffffff, emissiveMap: MISC.st50t, emissiveIntensity: 0.6, roughness: 0.3 });
    scr.rotation.x = -0.25;
    mk(C(0.008, 0.012, 0.4, 10), 0x222222, c, V3(0.14, 1.35, 0));
    [['TX-501', -0.1], ['TX-502', 0], ['RX-502', 0.1]].forEach(([dev, dx]) => {
      const D = devGrp(dev, new THREE.Vector3(), null); c.add(D.g); D.g.position.set(dx, 0.72, 0.153);
      mk(RB(0.06, 0.04, 0.01, 0.004), 0x1d1f21, D.g); D.out = led(D.g, V3(0, 0, 0.007), 0.018, 0.018, 0.004);
      D.g.updateMatrixWorld(true); D.pos = D.g.getWorldPosition(V3(0, 0, 0));
    });
    newHireSign();
  }
  // round 5: a glossy sign floating over the new hire square. A sprite, so it reads from every view; it bobs gently.
  function newHireSign() {
    const q = L.HIRE.sq, cx = (q[0] + q[2]) / 2, cz = (q[1] + q[3]) / 2;
    const t = K.tex(1024, 256, (x, w, h) => {
      const r = h * 0.42, pad = 10, rr = (X, Y, W, H, R) => { x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath(); };
      x.clearRect(0, 0, w, h);
      x.shadowColor = 'rgba(10,60,120,0.45)'; x.shadowBlur = 18; x.shadowOffsetY = 6;
      rr(pad, pad, w - 2 * pad, h - 2 * pad - 8, r);
      const g = x.createLinearGradient(0, pad, 0, h - pad); g.addColorStop(0, '#5fc8ff'); g.addColorStop(0.48, '#1f6fe0'); g.addColorStop(0.52, '#1556c8'); g.addColorStop(1, '#2a8fe8');
      x.fillStyle = g; x.fill(); x.shadowColor = 'transparent';
      x.lineWidth = 9; x.strokeStyle = '#93d91f'; x.stroke();
      // gloss on the top half
      rr(pad + 16, pad + 10, w - 2 * pad - 32, (h - 2 * pad) * 0.42, r * 0.8);
      const gl = x.createLinearGradient(0, pad, 0, pad + (h - 2 * pad) * 0.45); gl.addColorStop(0, 'rgba(255,255,255,0.75)'); gl.addColorStop(1, 'rgba(255,255,255,0.05)'); x.fillStyle = gl; x.fill();
      x.font = '800 104px Nunito, "Segoe UI", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.lineWidth = 10; x.strokeStyle = 'rgba(8,40,110,0.55)'; x.strokeText('New hires welcome!', w / 2, h / 2 - 2);
      x.fillStyle = '#ffffff'; x.fillText('New hires welcome!', w / 2, h / 2 - 2);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
    sp.scale.set(2.6, 0.65, 1); sp.position.set(cx, 2.55, cz); sp.renderOrder = 2; sp.raycast = () => {};
    scene.add(sp); MISC.hireSign = sp;
    // the square itself has a card when you click it
    const g = grp(null, cx, 0, cz); lb(g, 'New hire check-in', 'finished dogs check in here, then go explore the shop', 'HIRE');
    const f = mk(new THREE.PlaneGeometry(q[2] - q[0] - 0.12, q[3] - q[1] - 0.12).rotateX(-PI / 2), 0x7fe6ff, g, V3(0, 0.003, 0), { transparent: true, opacity: 0.16, roughness: 0.3, depthWrite: false });
    f.castShadow = false; f.receiveShadow = false;
  }
  function drawST50(w) {
    const x = MISC.st50c.getContext('2d'), ok = w.chain && w.chain.ST5_Test_OK && w.chain.ST5_Test_OK.target, dog = w.pdogs.find(d => d.st === 'wake' || d.st === 'hop' || d.st === 'test' || d.st === 'ready');
    { const g = x.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#2446d8'); g.addColorStop(1, '#0f2390'); x.fillStyle = g; } x.fillRect(0, 0, 256, 160);
    x.fillStyle = '#ffffff'; x.font = '26px monospace'; x.fillText('ST5 TEST', 14, 34);
    x.font = '20px monospace';
    x.fillStyle = '#cfe0ff'; x.fillText(dog ? 'DOG #' + dog.id : 'NO DOG', 14, 70);
    const st = dog ? ({ wake: 'POWER UP', hop: 'STEP OFF', test: 'TESTING', ready: 'PASS' })[dog.st] || '' : '';
    x.fillStyle = ok ? '#b6ff6a' : '#ffd24a'; x.fillText(st, 14, 100);
    x.fillStyle = '#9fb7f5'; x.fillText('BUILT ' + (w.counters.built || 0), 14, 136);
    MISC.st50t.needsUpdate = true;
  }

  // ---------- main panel and bench ----------
  function panelBench() {
    const p = grp(null, -1.0, 0, 3.95, PI); lb(p, 'Main control panel', 'controller, 24V supply PS1 and the line HMI', 'PANEL');
    mk(RB(2.0, 2.0, 0.5, 0.03), 0xd2d5d2, p, V3(0, 1.1, 0), { roughness: 0.55, metalness: 0.45 });
    mk(RB(2.02, 0.1, 0.52, 0.02), 0x3a4046, p, V3(0, 0.05, 0));
    [-0.5, 0.5].forEach(x => mk(RB(0.97, 1.9, 0.02, 0.01), 0xcfd2cf, p, V3(x, 1.1, 0.255), { roughness: 0.6, metalness: 0.4 }));
    [-0.08, 0.08].forEach(x => mk(RB(0.03, 0.2, 0.04, 0.01), 0x222222, p, V3(x, 1.2, 0.28)));
    MISC.hmiC = document.createElement('canvas'); MISC.hmiC.width = 320; MISC.hmiC.height = 200;
    MISC.hmiT = new THREE.CanvasTexture(MISC.hmiC); MISC.hmiT.encoding = THREE.sRGBEncoding;
    mk(RB(0.56, 0.38, 0.03, 0.01), 0x1c1e20, p, V3(-0.5, 1.45, 0.27));
    mk(new THREE.PlaneGeometry(0.5, 0.31), 0xffffff, p, V3(-0.5, 1.45, 0.287), { map: MISC.hmiT, emissive: 0xffffff, emissiveMap: MISC.hmiT, emissiveIntensity: 0.7, roughness: 0.3 }).castShadow = false;
    MISC.pl = [[0x20e060, 0.3], [0xffb000, 0.45], [0xff3040, 0.6]].map(([c, x]) => { mk(C(0.03, 0.03, 0.02, 24).rotateX(PI / 2), 0x2a2a2a, p, V3(x, 1.5, 0.27)); return mk(C(0.024, 0.024, 0.02, 24).rotateX(PI / 2), c, p, V3(x, 1.5, 0.28), { emissive: c, emissiveIntensity: 0.05 }); });
    mk(C(0.045, 0.045, 0.03, 24).rotateX(PI / 2), 0xf2d000, p, V3(0.45, 1.25, 0.27)); mk(C(0.035, 0.04, 0.04, 24).rotateX(PI / 2), 0xd01a1a, p, V3(0.45, 1.25, 0.3), { roughness: 0.35 });
    K.plane(p, 0.5, 0.1, 0.5, 1.85, 0.267, { map: K.sign('RUFF LINE 01', { bg: '#1c3fa8', fg: '#ffffff', w: 256, h: 52, font: 'monospace' }) });
    const ol = devGrp('OL-351', V3(-1.0 + 0.3, 1.0, 3.95 - 0.26)); mk(RB(0.06, 0.04, 0.02, 0.006), 0x2a2d30, ol.g); ol.out = led(ol.g, V3(0, 0, 0.012), 0.01, 0.01, 0.004);
    MISC.beacon = mk(C(0.05, 0.05, 0.1, 24), 0x20e060, p, V3(0.8, 2.15, 0), { emissive: 0x20e060, emissiveIntensity: 0.2, transparent: true, opacity: 0.9 });
    // maintenance bench
    const b = grp(null, 0.8, 0, 3.95, PI); lb(b, 'Maintenance bench', 'spare sensors, cables, a meter and the lock box', 'BENCH');
    mk(RB(1.8, 0.05, 0.75, 0.01), 0x8a6a48, b, V3(0, 0.9, 0), { roughness: 0.8, metalness: 0 });
    merged([[BX(0.05, 0.88, 0.05), at(-0.85, 0.44, -0.33)], [BX(0.05, 0.88, 0.05), at(0.85, 0.44, -0.33)], [BX(0.05, 0.88, 0.05), at(-0.85, 0.44, 0.33)], [BX(0.05, 0.88, 0.05), at(0.85, 0.44, 0.33)], [BX(1.75, 0.03, 0.7), at(0, 0.2, 0)]], 0x2f63a8, b, { metalness: 0.4 });
    mk(RB(0.6, 0.62, 0.7, 0.02), 0xc8402e, b, V3(-0.5, 0.52, 0), { roughness: 0.45, metalness: 0.4 });
    for (let i = 0; i < 4; i++) mk(RB(0.5, 0.012, 0.01, 0.004), 0xb0b6ba, b, V3(-0.5, 0.34 + i * 0.14, 0.36), steel);
    mk(RB(1.8, 1.1, 0.03, 0.01), 0x9aa0a4, b, V3(0, 1.5, -0.36), { roughness: 0.7 });
    for (let i = 0; i < 6; i++) { mk(RB(0.05, 0.06, 0.02, 0.008), 0xc81e28, b, V3(-0.7 + i * 0.08, 1.75, -0.33), { roughness: 0.35 }); mk(RB(0.045, 0.08, 0.004, 0.002), 0xffffff, b, V3(-0.7 + i * 0.08, 1.65, -0.335), { map: K.sign('DANGER', { bg: '#c81e28', fg: '#fff', w: 64, h: 110 }) }); }
    mk(RB(0.16, 0.06, 0.24, 0.02), 0xf2b705, b, V3(0.3, 0.955, 0.05), { roughness: 0.5 });
    mk(RB(0.12, 0.02, 0.06, 0.005), 0x1c1e20, b, V3(0.3, 0.99, 0.02));
    mk(RB(0.36, 0.015, 0.25, 0.005), 0x2a2d30, b, V3(0.65, 0.933, 0.0), { metalness: 0.5 });
    const lap = mk(RB(0.36, 0.22, 0.008, 0.004), 0x2a2d30, b, V3(0.65, 1.04, -0.12), { metalness: 0.5 }); lap.rotation.x = -0.2;
    const BX2 = []; for (let i = 0; i < 6; i++) BX2.push([C(0.012, 0.012, 0.08, 12).rotateZ(PI / 2), at(-0.05 + (i % 3) * 0.05, 0.94, 0.2 + Math.floor(i / 3) * 0.05)]);
    merged(BX2, 0x9aa0a4, b, steel);
  }
  function drawHMI(w, plc) {
    const x = MISC.hmiC.getContext('2d'), v = plc.v, auto = !!v.Line_Auto, za = !!v.ZA_Alarm, zb = !!v.ZB_Alarm;
    { const g = x.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, '#2446d8'); g.addColorStop(1, '#0f2390'); x.fillStyle = g; } x.fillRect(0, 0, 320, 200);
    x.fillStyle = '#ffffff'; x.font = '24px monospace'; x.fillText('RUFF LINE 01', 12, 30);
    x.fillStyle = auto ? '#b6ff6a' : '#ffd24a'; x.font = '30px monospace'; x.fillText(auto ? 'AUTO' : 'STOPPED', 12, 72);
    x.font = '20px monospace';
    x.fillStyle = za ? '#ff9a9a' : '#cfe0ff'; x.fillText('ZONE A ' + (za ? 'ALARM' : 'OK'), 12, 108);
    x.fillStyle = zb ? '#ff9a9a' : '#cfe0ff'; x.fillText('ZONE B ' + (zb ? 'ALARM' : 'OK'), 12, 136);
    x.fillStyle = '#9fb7f5'; x.fillText('BUILT ' + (w.counters.built || 0), 12, 170);
    x.fillText('T ' + Math.floor(w.clock / 60) + ':' + String(Math.floor(w.clock % 60)).padStart(2, '0'), 190, 170);
    MISC.hmiT.needsUpdate = true;
    setLed(MISC.pl[0], 0x20e060, auto, 1.8); setLed(MISC.pl[1], 0xffb000, !auto && !(za || zb), 1.8); setLed(MISC.pl[2], 0xff3040, za || zb, 1.8);
  }

  // ---------- dogs ----------
  const HIPS = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
  function legGeo() {
    if (MISC.legG) return MISC.legG;
    const s = K.merge([[RB(0.07, 0.016, 0.07, 0.005), at(0, 0.262, 0)], [C(0.021, 0.021, 0.25, 18), at(0, 0.135, 0)], [C(0.018, 0.018, 0.23, 18), at(0, -0.125, 0)]]);
    const d = K.merge([[RB(0.056, 0.05, 0.05, 0.01), at(0, 0, 0)], [SPH(0.028, 16), at(0, -0.255, 0)]]);
    const b = K.merge([[new THREE.TorusGeometry(0.022, 0.006, 8, 22).rotateX(PI / 2), at(0, 0.03, 0)], [new THREE.TorusGeometry(0.02, 0.006, 8, 22).rotateX(PI / 2), at(0, -0.03, 0)]]);
    // the same leg split at the knee for walking dogs
    const up = K.merge([[RB(0.07, 0.016, 0.07, 0.005), at(0, -0.008, 0)], [C(0.021, 0.021, 0.25, 18), at(0, -0.135, 0)]]);
    const lo = K.merge([[C(0.018, 0.018, 0.23, 18), at(0, -0.125, 0)]]);
    return (MISC.legG = { s, d, b, up, lo });
  }
  function legMesh() {
    const G = legGeo(), g = grp(null); g.rotation.order = 'YXZ'; lb(g, 'Leg tube', 'upper and lower tube, knee bracket in the middle', 'LEG');
    mk(G.s, COL.steel, g, null, steel); mk(G.d, 0x30363a, g, null, { metalness: 0.4 });
    const bead = mk(G.b, 0x8f8a80, g, null, { metalness: 0.6, roughness: 0.5, emissive: 0xff6a00, emissiveIntensity: 0 });
    addHov(g); return { g, bead, heat: 0, lastP: 0 };
  }
  // 2-link leg: foot target relative to the hip (fz forward, fy up). Knee bends back.
  function legIK(Lg, fz, fy, L1) {
    const D = Math.min(Math.hypot(fz, fy), 2 * L1 - 0.002), a0 = Math.atan2(fz, -fy), b = Math.acos(clamp(D / (2 * L1), -1, 1));
    Lg.hip.rotation.x = -(a0 - b); Lg.knee.rotation.x = -2 * b;
  }
  function pdogRig() {
    const G = legGeo(), g = grp(null); lb(g, 'New dog', 'finished dog, checks in at the new hire square, then explores the shop', 'PDOG');
    const body = grp(g), sh = bodyShell(body, true);
    const legs = HIPS.map(([sx, sz]) => {
      const hip = grp(body, sx * L.HIP_DX, -0.08, sz * L.HIP_DZ); hip.rotation.order = 'ZXY';
      mk(G.up, COL.steel, hip, null, steel);
      const knee = grp(hip, 0, -0.27, 0);
      mk(K.merge([[RB(0.056, 0.05, 0.05, 0.01), at(0, 0, 0)], [SPH(0.028, 16), at(0, -0.255, 0)]]), 0x30363a, knee, null, { metalness: 0.4 });
      mk(G.lo, COL.steel, knee, null, steel); mk(G.b, 0x8f8a80, knee, null, { metalness: 0.6, roughness: 0.5 });
      return { hip, knee };
    });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: K.blobT, transparent: true, depthWrite: false })); blob.position.y = 0.005; g.add(blob);
    addHov(g);
    return { g, body, sh, legs, blob };
  }
  function rd01() {
    const g = grp(null); lb(g, 'Robot dog', 'the production dog, loads legs and starts the line', 'RD01');
    const body = grp(g, 0, 0.56, 0), Y = COL.yel, B = COL.blk;
    mk(RB(0.3, 0.2, 0.72, 0.06), Y, body, null, { roughness: 0.4, metalness: 0.15 });
    [-1, 1].forEach(s => mk(RB(0.006, 0.12, 0.5, 0.003), B, body, V3(s * 0.152, -0.01, -0.02), { roughness: 0.5 }));
    mk(RB(0.26, 0.15, 0.09, 0.03), B, body, V3(0, -0.005, 0.37), { roughness: 0.3, metalness: 0.4 });
    MISC.rdEyes = [-0.06, 0.06].map(x => mk(C(0.016, 0.016, 0.01, 18).rotateX(PI / 2), 0x0a0a0a, body, V3(x, 0.02, 0.418), { emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.1 }));
    [-0.09, -0.03, 0.03, 0.09].forEach(x => mk(C(0.008, 0.008, 0.008, 12).rotateX(PI / 2), 0x223344, body, V3(x, -0.035, 0.416), { metalness: 0.7, roughness: 0.1 }));
    mk(RB(0.24, 0.05, 0.05, 0.015), B, body, V3(0, -0.04, -0.37));
    K.plane(body, 0.2, 0.06, 0.1525, 0.03, -0.15, { map: K.sign('ROBOT DOG', { bg: '#f2b705', fg: '#1c1e20', w: 192, h: 58 }) }).rotation.y = PI / 2;
    K.plane(body, 0.2, 0.06, -0.1525, 0.03, -0.15, { map: K.sign('ROBOT DOG', { bg: '#f2b705', fg: '#1c1e20', w: 192, h: 58 }) }).rotation.y = -PI / 2;
    MISC.rdBatt = mk(RB(0.006, 0.02, 0.1, 0.002), 0x20e060, body, V3(0.155, 0.05, 0.12), { emissive: 0x20e060, emissiveIntensity: 1 });
    // tray
    mk(RB(0.25, 0.012, 0.58, 0.004), 0x30353a, body, V3(0, 0.106, -0.06), { metalness: 0.4 });
    const TR = []; [-0.12, -0.06, 0, 0.06, 0.12].forEach(x => TR.push([BX(0.006, 0.022, 0.56), at(x, 0.122, -0.06)]));
    merged(TR, 0x1c1e20, body, { metalness: 0.4 });
    const legs = HIPS.map(([sx, sz]) => {
      const hip = grp(body, sx * 0.17, -0.08, sz * 0.28); hip.rotation.order = 'ZXY';
      mk(C(0.045, 0.045, 0.07, 24).rotateZ(PI / 2), Y, hip, V3(sx * 0.02, 0, 0), { roughness: 0.4 });
      mk(CAP(0.032, 0.2, 18), B, hip, V3(0, -0.135, 0), { roughness: 0.45 });
      const knee = grp(hip, 0, -0.27, 0);
      mk(SPH(0.036, 18), 0x30353a, knee, null, { roughness: 0.4 });
      mk(CAP(0.024, 0.2, 18), B, knee, V3(0, -0.13, 0), { roughness: 0.45 });
      mk(SPH(0.032, 16), 0x111111, knee, V3(0, -0.265, 0), { roughness: 0.9 });
      return { hip, knee };
    });
    // arm
    const tu = grp(body, 0, 0.1, 0.26);
    mk(C(0.05, 0.055, 0.06, 28), B, tu, V3(0, 0.03, 0), { roughness: 0.4 });
    const sh = grp(tu, 0, 0.09, 0);
    mk(C(0.04, 0.04, 0.12, 24).rotateZ(PI / 2), B, sh, null, { roughness: 0.4 });
    mk(RB(0.06, 0.065, 0.5, 0.025), Y, sh, V3(0, 0, 0.25), { roughness: 0.4 });
    const el = grp(sh, 0, 0, 0.5);
    mk(C(0.035, 0.035, 0.1, 24).rotateZ(PI / 2), B, el, null, { roughness: 0.4 });
    mk(RB(0.05, 0.055, 0.48, 0.022), B, el, V3(0, 0, 0.25), { roughness: 0.45 });
    const wr = mk(SPH(0.034, 18), B, g, null);
    const tool = grp(null); tool.rotation.order = 'YXZ'; lb(tool, 'Robot dog arm', 'gripper on the production dog', 'RD01');
    mk(RB(0.06, 0.06, 0.07, 0.015), Y, tool, V3(0, -0.03, 0));
    const fing = [-1, 1].map(s => { const f = grp(tool, 0, -0.07, 0); f.userData.s = s; mk(RB(0.012, 0.06, 0.03, 0.004), B, f, V3(0, -0.02, 0)); return f; });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: K.blobT, transparent: true, depthWrite: false })); blob.position.y = 0.005; g.add(blob);
    return (MISC.rd = { g, body, legs, tu, sh, el, wr, tool, fing, yw: 0 });
  }
  const DOG_A = 0.6 * PI / 9; // stride so feet stay planted at the logic's 9 rad per meter
  // foot: how far the foot ball reaches past the IK end, per rig (pdog 0.013, robot dog 0.027) plus 6 mm air for shin tilt
  const HV = new THREE.Vector3();
  // hip height comes from the body's real tilt (roll and pitch), so a leaning body never pushes a foot into the floor
  function dogLegs(R, bodyY, phase, v, hipDZ, crouch, foot, roll, pitch) {
    const w = ease(v / 0.2), by = bodyY - (w ? 0.008 * Math.abs(Math.sin(phase)) : 0);
    R.body.position.set(0, by, 0); R.body.rotation.set(pitch || 0, 0, roll || 0); R.body.updateMatrix();
    R.legs.forEach((Lg, h) => {
      Lg.hip.rotation.z = 0;
      const pair = (h === 0 || h === 3) ? 0 : PI, p = K.gait(phase + pair, w);
      const hipH = HV.copy(Lg.hip.position).applyMatrix4(R.body.matrix).y - (foot || 0.019);
      legIK(Lg, p.xf * DOG_A / 0.29, -hipH + 0.07 * p.lift + (crouch || 0) * 0.08, 0.27);
    });
  }
  // ---------- tricks: butt wag, sit, give paw, flop over and get back up. Looks only, the line logic never waits on them ----------
  // feet stay planted where they stood (legs solve hip swing and bend for each foot), and nothing leaves the dog's 1 m slot
  const TAU = PI * 2, TRK = DOG.Line.TRK, TLIST = ['wag', 'sit', 'paw', 'flop'];
  const TV = new THREE.Vector3(), TM = new THREE.Matrix4();
  let SDT = 0;
  function legIK3(Lg, v) { Lg.hip.rotation.z = Math.atan2(v.x, -v.y); legIK(Lg, v.z, -Math.hypot(v.x, v.y), 0.27); }
  // lowest point of a posed dog from a few key points (shell corners, hip pods, legs), so a trick never sinks or hovers
  const KP = new THREE.Vector3();
  function lowKey(R) {
    let lo = 9; const P = (o, x, y, z, r) => { KP.set(x, y, z); o.localToWorld(KP); lo = Math.min(lo, KP.y - r); };
    for (const x of [-0.135, 0.135]) for (const y of [-0.085, 0.085]) for (const z of [-0.32, 0.32]) P(R.body, x, y, z, 0);
    R.legs.forEach(Lg => { P(Lg.hip, 0, 0, 0, 0.065); for (const f of [0.33, 0.66, 1]) P(Lg.hip, 0, -0.27 * f, 0, 0.034); for (const f of [0.33, 0.66]) P(Lg.knee, 0, -0.27 * f, 0, 0.03); P(Lg.knee, 0, -0.255, 0, 0.03); });
    return lo;
  }
  // rig: { hx, hz, foot } hip spacing and foot-ball offset; y: standing body height
  function poseTrick(R, tr, y, rig) {
    const T0 = TRK[tr.k], u = clamp(tr.t / T0, 0, 1), e = ease(Math.min(1, u / 0.14, (1 - u) / 0.16)), side = tr.n % 2 ? 1 : -1;
    let px = 0, py = y, pz = 0, pitch = 0, yaw = 0, roll = 0, tuck = 0, kick = 0, settle = false;
    const feet = HIPS.map(([sx, sz]) => [sx * rig.hx, rig.foot, sz * rig.hz]);
    if (tr.k === 'wag') {
      // the back end swings side to side around the front hips
      const ph = Math.sin(u * TAU * 4.5); yaw = 0.19 * ph * e; roll = -0.05 * ph * e;
      px = -rig.hz * Math.sin(yaw); pz = rig.hz - rig.hz * Math.cos(yaw); py = y - 0.025 * e;
    } else if (tr.k === 'sit' || tr.k === 'paw') {
      pitch = -0.5 * e; py = y - 0.13 * e; feet.forEach(f => { f[1] += 0.012 * e; }); feet[2][2] += 0.07 * e; feet[3][2] += 0.07 * e;
      if (tr.k === 'paw') {
        // front right paw comes up and shakes
        const r = ease(Math.min(1, Math.max(0, (u - 0.2) / 0.14), Math.max(0, (0.84 - u) / 0.12)));
        feet[1] = [-rig.hx * (1 - 0.25 * r), rig.foot + r * (0.25 + 0.035 * Math.sin(u * TAU * 6)), rig.hz + r * 0.17];
      }
    } else if (tr.k === 'bow') {
      // play bow: chest down, rear up, tail end wagging
      pitch = 0.3 * e; py = y - 0.06 * e; feet[0][2] += 0.05 * e; feet[1][2] += 0.05 * e; feet.forEach(f => { f[1] += 0.008 * e; });
      yaw = 0.12 * Math.sin(u * TAU * 3.5) * e; px = -rig.hz * Math.sin(yaw); pz = rig.hz - rig.hz * Math.cos(yaw);
    } else if (tr.k === 'flop') {
      // crouch, tuck and tip onto one side, kick a little, roll back up. Gravity: while tipped it rests on the floor
      const c = ease(clamp(u / 0.12, 0, 1)) * ease(clamp((1 - u) / 0.1, 0, 1));
      const tip = ease(clamp((u - 0.1) / 0.2, 0, 1)) * ease(clamp((0.9 - u) / 0.2, 0, 1));
      tuck = tip; roll = side * 1.42 * tip; py = y - 0.14 * c; settle = tip > 0.02; kick = tip > 0.95 ? Math.sin(u * TAU * 7) : 0;
    }
    const apply = by => {
      R.body.position.set(px, by, pz); R.body.rotation.set(pitch, yaw, roll); R.body.updateMatrix();
      TM.copy(R.body.matrix).invert();
      R.legs.forEach((Lg, h) => {
        TV.set(feet[h][0], feet[h][1], feet[h][2]).applyMatrix4(TM).sub(Lg.hip.position);
        if (tuck) { const sz = HIPS[h][1]; TV.x *= 1 - tuck; TV.y += (-0.2 + 0.05 * kick - TV.y) * tuck; TV.z += (sz * 0.1 - TV.z) * tuck; }
        legIK3(Lg, TV);
      });
      R.g.updateMatrixWorld(true); return lowKey(R);
    };
    const CL = 0.004, lo = apply(py);
    if (lo < CL || (settle && lo > CL)) apply(py + CL - lo);

  }
  const HELLO = new Set();
  const tricksOn = () => { let n = 0; POOL.pdogs.forEach(m => { if (m.tr) n++; }); return n; };
  // one trick at a time per dog, every few seconds, at most two dogs at once
  // a model going back to the spares forgets its trick, so the next dog that gets it starts clean
  function freeDog(m) { m.g.visible = false; m.tr = null; m.next = null; m.n = null; m.body.position.set(0, m.body.position.y, 0); m.body.rotation.set(0, 0, 0); return m; }
  function trickStep(m, d, dt) {
    const settled = d.st === 'line' && Math.abs(K.angd(0, d.ry)) < 0.05 && !d.turnWait;
    if (m.tr) {
      if (!settled) m.tr.t = Math.max(m.tr.t, TRK[m.tr.k] * 0.86);
      m.tr.t += dt; if (m.tr.t >= TRK[m.tr.k]) { m.tr = null; m.next = 3 + Math.random() * 4; }
      return;
    }
    if (!settled) return;
    m.next = (m.next == null ? 0.8 + Math.random() * 2.5 : m.next) - dt;
    if (m.next <= 0 && tricksOn() < 2) { m.n = (m.n == null ? d.id : m.n) + 1; m.tr = { k: TLIST[m.n % TLIST.length], t: 0, n: m.n }; }
  }
  function poseRD(w) {
    const d = w.dog, R = MISC.rd || rd01();
    R.g.position.set(d.x, 0, d.z); R.g.rotation.y = d.ry;
    const rv = Math.max(d.v, d.state === 'walk' ? 0.12 : 0);
    // the robot dog wags while it waits on the charger
    const atChg = d.state === 'wait' && Math.hypot(d.x - L.DOG_SPOTS.CHG[0], d.z - L.DOG_SPOTS.CHG[1]) < 0.2 && rv < 0.01;
    if (R.tr) { R.tr.t += SDT; if (R.tr.t >= TRK.wag || (!atChg && R.tr.t < TRK.wag * 0.86)) { if (R.tr.t >= TRK.wag) { R.tr = null; R.next = 4 + Math.random() * 4; } else R.tr.t = TRK.wag * 0.86; } }
    else if (atChg) { R.next = (R.next == null ? 0.2 : R.next) - SDT; if (R.next <= 0) R.tr = { k: 'wag', t: 0, n: 0 }; }
    else R.next = null;
    if (R.tr) poseTrick(R, R.tr, 0.56, { hx: 0.17, hz: 0.28, foot: 0.033 });
    else dogLegs(R, 0.56, d.phase, rv, 0.28, 0, 0.033, 0.02 * Math.sin(d.phase) * ease(rv / 0.2));
    R.g.updateMatrixWorld(true);
    const S = R.tu.localToWorld(V3(0, 0.09, 0)), tip = d.arm.tip, sp = d.arm.stowP || tip;
    const sf = ease(1 - Math.hypot(tip.x - sp.x, tip.y - sp.y, tip.z - sp.z) / 0.3), a = sf * PI / 2;
    const TD = V3(Math.sin(d.ry) * Math.sin(a), -Math.cos(a), Math.cos(d.ry) * Math.sin(a)), LT = 0.1;
    const W = V3(tip.x, tip.y, tip.z).sub(TD.clone().multiplyScalar(LT));
    const dx = W.x - S.x, dz = W.z - S.z, rr = Math.hypot(dx, dz);
    if (rr > 0.03) R.yw = Math.atan2(dx, dz); else if (sf > 0.9) R.yw = d.ry;
    R.tu.rotation.y = K.angd(R.yw, d.ry);
    const L1 = 0.5, L2 = 0.5, h = W.y - S.y, D = Math.min(Math.hypot(rr, h), L1 + L2 - 0.001), aa = Math.atan2(h, rr);
    const s = aa + Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1)), ex = L1 * Math.cos(s), ey = L1 * Math.sin(s);
    R.sh.rotation.x = -s; R.el.rotation.x = -(Math.atan2(h - ey, rr - ex) - s);
    R.wr.position.copy(W).sub(V3(d.x, 0, d.z)).applyAxisAngle(V3(0, 1, 0), -d.ry);
    R.tool.position.copy(W); R.tool.rotation.set(-a, d.ry, 0);
    const grip = d.held ? 1 : 0; R.fing.forEach(f => { f.position.x = f.userData.s * (0.022 + 0.018 * (1 - grip)); });
    const k = d.battery / 100; K.setC(MISC.rdBatt.material, k > 0.5 ? 0x20e060 : k > 0.2 ? 0xffb000 : 0xff3040, true);
    MISC.rdEyes.forEach(e => { e.material.emissiveIntensity = 0.5 + 0.3 * Math.sin(T * 2); });
    setLed(MISC.chg, GREEN, Math.hypot(d.x - L.DOG_SPOTS.CHG[0], d.z - L.DOG_SPOTS.CHG[1]) < 0.2, 1.6);
  }
  function posePdog(R, d) {
    R.g.position.set(d.x, 0, d.z); R.g.rotation.y = d.ry;
    const st = d.st;
    let v = 0; if (st === 'test' || st === 'walk' || st === 'leave' || st === 'toCK' || (st === 'roam' && d.tgt)) v = Math.max(0.12, d.v);
    if (d.tk && d.tk.k === 'spin') v = 0.3;
    if (st === 'wake') { R.legs.forEach((Lg, i) => legIK(Lg, 0.01 * Math.sin(T * 8 + i), -0.6, 0.27)); R.body.position.y = d.y; }
    else {
      // tricks the sim runs (check-in, roaming, playing with other dogs) are shown as they are; spin is just walking in a circle
      if (d.tk) R.tr = d.tk.k === 'spin' ? null : { k: d.tk.k, t: d.tk.t, n: d.tk.n }; else if (st === 'roam' || st === 'checkin') R.tr = null; else trickStep(R, d, SDT);
      if (R.tr) poseTrick(R, R.tr, d.y, { hx: L.HIP_DX, hz: L.HIP_DZ, foot: 0.019 });
      else dogLegs(R, d.y, d.phase, v, L.HIP_DZ, d.crouch || 0, 0.019, 0, st === 'line' || st === 'ready' ? 0.03 * Math.sin(T * 0.8 + d.id) : 0);
    }
    if (st === 'wake') { R.body.position.y = d.y; R.body.rotation.set(0, 0, 0); }
    R.sh.eye.material.emissiveIntensity = (d.eyes || 1) * (st === 'test' ? 1.2 + 0.8 * Math.sin(T * 10) : 1.6);
    R.blob.visible = d.y < 0.8;
    showBolts(R.sh, d.bolts || [], T);
  }

  // ---------- people and the AGV ----------
  function people() {
    // Nic: black cap with safety glasses on it, black sweatshirt, dark olive work pants, black shoes, black backpack, dark curly hair
    MISC.tech = K.human(null, { t: 'Nic', s: 'maintenance tech, that\'s you. Pick where to go from the Nic tab', key: 'TECH', suit: 0x1d1e21, pants: 0x4b4a33, shoes: 0x141416, cap: 0x17181a, glasses: 1, curls: 0x2a1d16, backpack: 0x18191c, skin: 0xf0c9ab, eyes: 0x4f9a48, hands: 1, logo: { fg: '#ffffff' } });
    MISC.tool = grp(MISC.tech.arms[1].el, 0, -0.33, 0.04);
    mk(RB(0.06, 0.11, 0.03, 0.01), 0xf2b705, MISC.tool); mk(RB(0.045, 0.035, 0.004, 0.003), 0x223322, MISC.tool, V3(0, 0.025, 0.016), { emissive: 0x20ff60, emissiveIntensity: 0.4 });
    techProps();
    MISC.techA = { x: 0, z: 0, ry: 0, v: 0, phase: 0, reach: 0, lx: null, lz: null };
    // round 5: the Maintenance Group Lead. Same cap as Nic with RUFF. on the front, grey long sleeve button-up,
    // baggy work pants, boots, safety glasses, short brown hair and a full beard, a radio. A bit shorter and stockier than Nic.
    MISC.insp = K.human(null, { t: 'Maintenance Group Lead', s: 'runs the crew. Fix it fast and you get a thumbs up', key: 'LEAD', suit: 0x8d9297, pants: 0x2c3646, legR: 1.28, cargo: 1, belt: 0x2a2018,
      shoes: 0x5e3d22, boots: 1, cap: 0x17181a, capText: 'RUFF.', eyeGlasses: 1, hair2: 0x5b3b22, stubble: 0x4a2f1b, hairyHands: 0x3b2616, skin: 0xf0c9ab, hands: 1, button: 1, logo: { fg: '#1f56d6' }, thumbs: 1, walkie: 1, build: { h: 0.955, w: 1.1, d: 1.16 } });
    MISC.inspA = { x: LEAD.x, z: LEAD.z, ry: LEAD.ry, v: 0, phase: 0, reach: 0 };
    MISC.leadI = { bit: null, react: null, talk: 0, n: 0 };
    // AGV with a cart of cartons runs up and down the back aisle
    const a = grp(null); lb(a, 'AGV', 'automatic cart, brings parts down the back aisle. Scenery, not on the PLC', 'AGV');
    mk(RB(1.3, 0.3, 0.8, 0.05), 0xd9dcda, a, V3(0, 0.2, 0), { roughness: 0.5, metalness: 0.3 });
    mk(RB(1.32, 0.06, 0.82, 0.02), 0x1c1e20, a, V3(0, 0.08, 0));
    K.flat(a, 1.2, 0.1, 0xffffff, 0, 0.352, 0.34, { map: K.rep(K.hazT, 5, 1) });
    mk(C(0.06, 0.06, 0.07, 24), 0x1c1e20, a, V3(0.55, 0.39, 0));
    MISC.agvB = mk(C(0.035, 0.035, 0.06, 20), 0xffa020, a, V3(0.55, 0.45, 0.0), { emissive: 0xffa020, emissiveIntensity: 1, transparent: true, opacity: 0.9 });
    MISC.agvL = mk(RB(0.02, 0.04, 0.6, 0.01), 0x0a3018, a, V3(0.66, 0.22, 0), { emissive: 0x20ff60, emissiveIntensity: 1 });
    const cart = K.woodPallet(a, -0.1, 0.35, 0, 0); K.cartons(cart, 1, 0.38);
    MISC.agv = { g: a, x: -10, dir: 1, wait: 0 };
  }

  // ---------- Nic's tools: one group per tool, held in his right (arms[0]) or left (arms[1]) hand ----------
  function techProps() {
    const H = MISC.tech, Rh = H.arms[0].el, Lh = H.arms[1].el, P = MISC.props = { meter: MISC.tool };
    const hand = (h, x, y, z) => grp(h, x || 0, y == null ? -0.33 : y, z == null ? 0.04 : z);
    const steel = { metalness: 0.6, roughness: 0.3 };
    // flashlight with a soft beam
    P.flash = hand(Rh); P.flash.rotation.x = -PI / 2;
    mk(C(0.018, 0.016, 0.16, 12), 0x1c1e20, P.flash, V3(0, 0.02, 0));
    mk(C(0.024, 0.02, 0.03, 12), 0x93d91f, P.flash, V3(0, 0.11, 0));
    mk(C(0.02, 0.02, 0.004, 12), 0xffffff, P.flash, V3(0, 0.127, 0), { emissive: 0xfff6c0, emissiveIntensity: 1.2 });
    mk(C(0.13, 0.02, 0.6, 16), 0xfff4b8, P.flash, V3(0, 0.43, 0), { transparent: true, opacity: 0.16, emissive: 0xfff4b8, emissiveIntensity: 0.6, depthWrite: false }).castShadow = false;
    // meter probe in the right hand
    P.probe = hand(Rh); P.probe.rotation.x = -PI / 2;
    mk(C(0.008, 0.008, 0.1, 8), 0xd8302a, P.probe, V3(0, 0.04, 0)); mk(C(0.002, 0.002, 0.05, 6), 0xc0c4c8, P.probe, V3(0, 0.11, 0), steel);
    // spray bottle (left) and rag (right)
    P.spray = hand(Lh, 0, -0.36, 0.03);
    mk(C(0.032, 0.035, 0.13, 14), 0xf3f8fb, P.spray, V3(0, 0, 0)); mk(RB(0.03, 0.05, 0.04, 0.008), 0x93d91f, P.spray, V3(0, 0.09, 0.01));
    P.rag = hand(Rh, 0, -0.35, 0.03); mk(RB(0.09, 0.02, 0.08, 0.01), 0x3ec7d8, P.rag, null, { roughness: 0.95 });
    // screwdriver
    P.driver = hand(Rh); P.driver.rotation.x = -PI / 2;
    mk(C(0.016, 0.014, 0.09, 10), 0x93d91f, P.driver, V3(0, 0.01, 0)); mk(C(0.004, 0.004, 0.11, 6), 0xc0c4c8, P.driver, V3(0, 0.1, 0), steel);
    // wrench
    P.wrench = hand(Rh); P.wrench.rotation.x = -PI / 2;
    mk(RB(0.024, 0.18, 0.008, 0.004), 0xb8c0c6, P.wrench, V3(0, 0.06, 0), steel); mk(new THREE.TorusGeometry(0.02, 0.007, 6, 12, PI * 1.4), 0xb8c0c6, P.wrench, V3(0, 0.16, 0), steel);
    // new cable on a coil, left hand
    P.coil = hand(Lh, 0, -0.36, 0.02);
    mk(new THREE.TorusGeometry(0.06, 0.012, 8, 20), 0x1c1e20, P.coil, null, { roughness: 0.6 }); mk(C(0.012, 0.012, 0.05, 10), 0x2c7be0, P.coil, V3(0.07, -0.02, 0));
    // a new sensor, left hand
    P.newSensor = hand(Lh); P.newSensor.rotation.x = -PI / 2;
    mk(C(0.016, 0.016, 0.09, 12), 0xc0c4c8, P.newSensor, V3(0, 0.03, 0), steel); mk(C(0.017, 0.017, 0.012, 12), 0x2c7be0, P.newSensor, V3(0, -0.02, 0)); mk(C(0.01, 0.01, 0.005, 10), 0x40ff80, P.newSensor, V3(0, 0.077, 0), { emissive: 0x40ff80, emissiveIntensity: 0.8 });
    // padlock, right hand (the one on the gate is separate)
    P.padlock = hand(Rh, 0, -0.35, 0.03);
    mk(RB(0.04, 0.045, 0.018, 0.006), 0xc81e28, P.padlock, null, { roughness: 0.35 }); mk(new THREE.TorusGeometry(0.013, 0.003, 8, 20, PI), 0xc0c4c8, P.padlock, V3(0, 0.022, 0), steel);
    // work gloves for hands-on jobs
    P.gloves = grp(null);
    [Rh, Lh].forEach(h => { const g = mk(SPH(0.054, 12), 0x93d91f, h, V3(0, -0.3, 0.005), { roughness: 0.9 }); g.scale.set(0.85, 1.2, 0.68); g.visible = false; (P.gloves.userData.parts = P.gloves.userData.parts || []).push(g); });
    // idle things: coffee mug, phone, three bolts to juggle
    P.mug = hand(Rh, 0, -0.33, 0.06); mk(C(0.032, 0.028, 0.08, 14), 0xf3f8fb, P.mug); mk(new THREE.TorusGeometry(0.02, 0.006, 6, 12), 0xf3f8fb, P.mug, V3(0.035, 0, 0)); mk(C(0.028, 0.028, 0.004, 14), 0x5a3418, P.mug, V3(0, 0.036, 0));
    P.phone = hand(Lh, 0, -0.34, 0.05); P.phone.rotation.x = -1.1;
    mk(RB(0.07, 0.14, 0.01, 0.008), 0x141619, P.phone); mk(RB(0.062, 0.125, 0.002, 0.006), 0x3ec7ff, P.phone, V3(0, 0, 0.006), { emissive: 0x3ec7ff, emissiveIntensity: 0.7 });
    P.bolts = grp(H.up, 0, 0, 0); P.bolts.userData.b = [0, 1, 2].map(() => mk(SPH(0.025, 10), 0xb8c0c6, P.bolts, null, steel));
    Object.keys(P).forEach(k => { P[k].visible = false; });
  }
  function showProps(list) {
    const P = MISC.props; if (!P) return;
    Object.keys(P).forEach(k => {
      const on = list.indexOf(k) >= 0;
      P[k].visible = on;
      if (k === 'gloves') P[k].userData.parts.forEach(g => { g.visible = on; });
    });
  }
  function agvStep(dt) {
    const A = MISC.agv, x0 = -10.8, x1 = 8.6;
    if (A.wait > 0) A.wait -= dt;
    else { A.x += A.dir * 0.7 * dt; if (A.x > x1) { A.x = x1; A.dir = -1; A.wait = 4; } if (A.x < x0) { A.x = x0; A.dir = 1; A.wait = 4; } }
    A.g.position.set(A.x, 0, -5.75); A.g.rotation.y = A.dir > 0 ? 0 : PI;
    MISC.agvB.material.emissiveIntensity = (Math.sin(T * 6) > 0 && A.wait <= 0) ? 2 : 0.2;
  }

  // ---------- cables: device to junction box, junction box home run to the I/O drop ----------
  // home runs leave the junction box, drop to the floor and run under yellow cable covers to the I/O drop stand
  const JUN = {
    J10: { p: [-4.42, 0.45, 1.95], box: 'ZA', via: [[-4.42, 1.1], [-2.3, 1.1]], devs: ['PX-101', 'PX-102', 'PX-103', 'PX-104', 'LC-101', 'PB-101'] },
    J20: { p: [-4.47, 0.45, 0.92], box: 'ZA', via: [[-2.5, 0.92], [-2.5, 0.3]], devs: ['PX-111', 'PX-112', 'PX-113', 'PX-201', 'SOL-111', 'M-111'] },
    J30: { p: [-5.0, 0.45, -2.52], box: 'ZA', via: [[-2.5, -2.52], [-2.5, 0.3]], devs: ['PX-301', 'SOL-301'] },
    JPE: { p: [-1.0, 0.45, -1.3], box: 'ZA', via: [[-1.0, 0.3]], devs: ['PE-351', 'M-351'] },
    JGA: { p: [-2.95, 0.45, 1.06], box: 'ZA', via: [[-2.95, 1.1], [-2.3, 1.1]], devs: ['SW-A1'] },
    J40: { p: [1.28, 0.45, -1.1], box: 'ZB', via: [[1.28, -0.6]], devs: ['PX-401', 'PX-402', 'PX-403', 'PX-404', 'PX-405', 'SOL-401'] },
    JBC: { p: [4.08, 0.45, -3.32], box: 'ZB', via: [[1.3, -3.32], [1.3, -0.6]], devs: ['PX-406', 'PX-407', 'PX-408', 'SOL-402', 'SOL-451', 'M-451'] },
    JBF: { p: [6.25, 0.45, -1.8], box: 'ZB', via: [[6.25, -3.52], [1.1, -3.52]], devs: ['LS-421', 'LS-422', 'SOL-421', 'SOL-422'] },
    J50: { p: [2.72, 0.45, 0.9], box: 'ZB', via: [[2.72, 0.1], [1.1, 0.1]], devs: ['PE-501'] },
    JGB: { p: [2.45, 0.45, 0.06], box: 'ZB', via: [[2.45, 0.1], [1.1, 0.1]], devs: ['SW-B1'] },
    JLA: { p: [-2.65, 0.75, 1.25], box: 'ZA', via: [[-2.65, 1.1], [-2.3, 1.1]], devs: [], none: 1 },
    JLB: { p: [2.75, 0.75, 0.25], box: 'ZB', via: [[2.75, 0.1], [1.1, 0.1]], devs: [], none: 1 }
  };
  const BOXP = { ZA: [-2.38, 0.3], ZB: [1.18, -0.6] };
  function cables() {
    const runs = [], covers = new Map(), FY = 0.016;
    Object.keys(JUN).forEach(k => {
      const J = JUN[k], p = V3(J.p[0], J.p[1], J.p[2]), bp = BOXP[J.box];
      if (!J.none) {
        const jb = grp(null, p.x, p.y, p.z); lb(jb, 'Junction box ' + k, 'field cables land here, one home run cable goes to ' + J.box + '_IO', J.box + '_IO');
        mk(RB(0.12, 0.16, 0.06, 0.015), 0x2a2d30, jb); mk(RB(0.1, 0.03, 0.01, 0.004), COL.yel, jb, V3(0, 0.05, 0.032));
        for (let i = 0; i < 4; i++) mk(C(0.008, 0.008, 0.015, 12).rotateX(PI / 2), 0x151515, jb, V3(-0.036 + i * 0.024, -0.03, 0.035));
        merged([[BX(0.03, p.y, 0.03), at(p.x, p.y / 2 - 0.08, p.z - 0.04)]], COL.frame, null, steel);
      }
      // the visible bits: down from the box, up into the drop
      runs.push([C(0.011, 0.011, p.y - 0.08 - FY, 8), at(p.x, (p.y - 0.08 + FY) / 2, p.z + 0.02)]);
      runs.push([C(0.013, 0.013, 1.0 - FY, 8), at(bp[0] + (J.box === 'ZA' ? -0.03 : 0.03), (1.0 + FY) / 2, bp[1] + (k.charCodeAt(1) % 5 - 2) * 0.03)]);
      const pts = [[p.x, p.z]].concat(J.via, [bp]);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.02) continue;
        covers.set([a[0], a[1], b[0], b[1]].map(v => v.toFixed(2)).join(','), [a, b]);
      }
      J.devs.forEach(dev => {
        const D = DEV[dev]; if (!D || !D.exit) return;
        const e = D.exit, j = p, dist = e.distanceTo(j), dir = e.clone().sub(D.g.getWorldPosition(V3(0, 0, 0))).normalize();
        const m = e.clone().add(j).multiplyScalar(0.5); m.y = Math.max(0.025, Math.min(e.y, j.y) - 0.1 - 0.15 * dist);
        // a sensor up on a post runs its cable down the post and along the floor, out of the robots' way
        const c = D.down ? new THREE.CatmullRomCurve3([e, e.clone().add(dir.multiplyScalar(0.04)), V3(D.down[0] + 0.025, e.y - 0.06, D.down[1] + 0.025), V3(D.down[0] + 0.025, 0.2, D.down[1] + 0.025),
          V3(D.down[0] + 0.03, 0.02, D.down[1] - 0.12), V3(j.x + 0.03, 0.02, j.z + 0.2), j.clone().add(V3(0, -0.06, 0.035))], false, 'centripetal')
          : new THREE.CatmullRomCurve3([e, e.clone().add(dir.multiplyScalar(0.05)), m, j.clone().add(V3(0, -0.06, 0.035))], false, 'centripetal');
        D.cable = mk(new THREE.TubeGeometry(c, 40, 0.006, 6, false), 0x25292c, null, null, { roughness: 0.6, emissive: 0x000000 }); D.cable.castShadow = false;
        D.cut = grp(null); const gap = 0.035 / c.getLength(), t0 = 0.5 - gap, t1 = 0.5 + gap;
        [[0, t0], [t1, 1]].forEach(([a, b]) => mk(new THREE.TubeGeometry(K.sub(c, a, b), 24, 0.006, 6, false), 0x25292c, D.cut, null, { roughness: 0.6 }));
        // each cut end splays its bare copper into the gap
        [t0, t1].forEach((t, i) => { const m = merged([-1, 0, 1].map(a => [C(0.0022, 0.0022, 0.034, 6), new THREE.Matrix4().makeRotationZ(a * 0.5).multiply(at(0, 0.014, 0))]), 0xd98a4a, D.cut, { metalness: 0.6, roughness: 0.35 }); m.position.copy(c.getPoint(t)); m.quaternion.setFromUnitVectors(V3(0, 1, 0), c.getTangent(t).multiplyScalar(i ? -1 : 1)); });
        D.cut.visible = false;
        lb(D.cable, dev + ' cable', 'field cable from ' + dev + ' to junction ' + k, dev); lb(D.cut, dev + ' cable', 'field cable from ' + dev + ' to junction ' + k, dev);
      });
    });
    merged(runs, 0x1d1f21, null, { roughness: 0.6 }).castShadow = false;
    const CV = [], ED = [];
    covers.forEach(([a, b]) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(b[0] - a[0], b[1] - a[1]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
      CV.push([BX(0.12, FY, len + 0.12), K.at(cx, FY / 2, cz, ry)]);
      [-1, 1].forEach(s => ED.push([BX(0.018, 0.002, len + 0.12), K.at(cx + Math.cos(ry) * s * 0.045, FY + 0.001, cz - Math.sin(ry) * s * 0.045, ry)]));
    });
    const cm = merged(CV, 0x232629, null, { roughness: 0.85 }); cm.castShadow = false; lb(cm, 'Cable cover', 'home run cables from the junction boxes to the I/O drops run under here', 'ZA_IO');
    const em = merged(ED, COL.yel, null, { roughness: 0.6 }); em.castShadow = false;
  }

  // ---------- labels ----------
  function labels(w0) {
    // priority 3 people and the robot dog, 2 robots and stations, 1 the rest
    const A = (t, f, pri) => K.addLbl(O.lbls, DOG.nm(t), f, pri), W = () => curW || w0;
    A('Robot dog', () => V3(W().dog.x, 1.25, W().dog.z), 3);
    A('Turntable', () => V3(L.TT.x, 2.45, L.TT.z), 2);
    A('Light curtain', () => V3(L.TT.x - 1.1, 1.75, L.LC_Z));
    A('Start pedestal', () => V3(L.PED.x - 0.12, 0.85, L.PED.z), 2);
    Object.keys(Line.ROB).forEach(id => A(id, () => { const r = W().rob[id]; return V3(r.base.x, 2.15, r.base.z); }, 2));
    A('Pallet conveyor', () => V3(-1.6, 1.15, L.CV.z), 2);
    A('Conveyor eye', () => V3(L.PE_X, 1.05, L.CV.z + 0.42));
    A('Body conveyor', () => V3(L.BC.x, 1.2, -3.9), 2);
    A('Bolt feeder 1', () => V3(L.FEEDER.BF1.x, 1.35, L.FEEDER.BF1.z)); A('Bolt feeder 2', () => V3(L.FEEDER.BF2.x, 1.35, L.FEEDER.BF2.z));
    A('ST5 test pad', () => V3(L.PAD.x, 0.5, L.PAD.z + 0.5), 2);
    A('New hire check-in', () => V3((L.HIRE.sq[0] + L.HIRE.sq[2]) / 2, 0.3, L.HIRE.sq[1] + 0.35), 2);
    A('Leg rack', () => V3(L.RACK.x, 1.25, L.RACK.z));
    A('Charger', () => V3(L.DOG_SPOTS.CHG[0], 0.85, L.DOG_SPOTS.CHG[1]));
    A('ZA_IO', () => V3(-2.3, 1.95, 0.3)); A('ZB_IO', () => V3(1.1, 1.95, -0.6));
    A('Zone A power', () => V3(-2.65, 1.85, 1.25)); A('Zone B power', () => V3(2.75, 1.85, 0.25));
    A('Gate A', () => V3(-3.45, 2.2, 1.0)); A('Gate B', () => V3(1.95, 2.2, 0.0));
    A('Main panel', () => V3(-0.72, 2.3, 3.75)); A('Bench', () => V3(0.8, 2.2, 3.95));
    A('Nic', () => V3(W().tech.x, 2.05, W().tech.z), 3);
    // round 4 office: the tank columns and the break nook, so people know they are just for looks
    A('Fish tank', () => V3(3.6, 1.7, 5.4)); A('Fish tank', () => V3(-4.6, 1.7, 5.4)); A('Break nook', () => V3(-10.9, 1.3, 5.4));
  }

  // ---------- pools ----------
  function clearPools() {
    HELLO.clear();
    POOL.legs.forEach(m => { m.g.visible = false; FREE.legs.push(m); }); POOL.legs.clear();
    POOL.carriers.forEach(m => { m.g.visible = false; FREE.carriers.push(m); }); POOL.carriers.clear();
    POOL.pdogs.forEach(m => FREE.pdogs.push(freeDog(m))); POOL.pdogs.clear();
    POOL.bolts.forEach(m => { m.visible = false; FREE.bolts.push(m); }); POOL.bolts.clear();
    POOL.pallets.forEach(m => { m.g.visible = false; });
  }
  function carrierMesh() {
    const g = grp(null); lb(g, 'Body carrier', 'holds a dog body up on a post so the legs hang free', 'CARRIER');
    mk(RB(0.5, 0.04, 0.5, 0.01), 0x4a545c, g, V3(0, 0.02, 0), { metalness: 0.5 });
    mk(C(0.035, 0.04, 0.525, 20), 0x9aa0a4, g, V3(0, 0.3, 0), steel);
    mk(RB(0.16, 0.04, 0.28, 0.01), 0x2c3136, g, V3(0, 0.585, 0), { metalness: 0.4 });
    const bg = grp(g, 0, L.BODY_Y - L.BC.y, 0); lb(bg, 'Dog body', 'chassis with four hip shoulders, 2 bolts per leg', 'BODY');
    const sh = bodyShell(bg, false);
    addHov(g);
    return { g, bg, sh };
  }
  function palletMesh() {
    const g = grp(null); lb(g, 'Leg pallet', 'carries 4 legs from ST3 to ST4', 'PALLET');
    mk(RB(0.58, 0.03, 0.6, 0.01), COL.alu, g, V3(0, 0.015, 0), { metalness: 0.75, roughness: 0.35 });
    const vb = []; L.SLOT.forEach(dx => [-0.2, 0.2].forEach(dz => vb.push([RB(0.05, 0.03, 0.05, 0.008), at(dx, 0.045, dz)])));
    merged(vb, 0x2c3136, g, { metalness: 0.4 });
    mk(RB(0.1, 0.004, 0.05, 0.002), 0xffffff, g, V3(-0.22, 0.031, 0.26), { roughness: 0.6 });
    addHov(g);
    return { g };
  }
  function syncPools(w) {
    // legs
    const seen = new Set();
    w.legs.forEach(g => {
      if (g.where === 'gone') return;
      let m = POOL.legs.get(g.id);
      if (!m) { m = FREE.legs.pop() || legMesh(); m.heat = 0; m.lastP = g.weldP || 0; POOL.legs.set(g.id, m); }
      seen.add(g.id); m.g.visible = true;
      m.g.position.set(g.p.x, g.p.y, g.p.z); m.g.rotation.set(g.rx, g.ry, g.rz);
      const wp = g.weldP || 0; if (wp > m.lastP + 1e-4) m.heat = 1; m.lastP = wp;
      m.bead.visible = wp > 0; m.bead.scale.set(Math.max(0.01, Math.min(1, wp)), 1, Math.max(0.01, Math.min(1, wp)));
      m.bead.material.emissiveIntensity = 2.2 * m.heat;
    });
    POOL.legs.forEach((m, id) => { if (!seen.has(id)) { m.g.visible = false; POOL.legs.delete(id); FREE.legs.push(m); } });
    // pallets
    w.pallets.forEach(p => {
      let m = POOL.pallets.get(p.id); if (!m) { m = palletMesh(); POOL.pallets.set(p.id, m); }
      const P = Line.palletPos(p.s); m.g.visible = true;
      m.g.position.set(P.x, P.y + (p.bump ? p.bump * 0.01 * Math.sin(w.t * 40) : 0), P.z);
    });
    // carriers
    const cs = new Set();
    w.carriers.forEach(c => {
      let m = POOL.carriers.get(c.id); if (!m) { m = FREE.carriers.pop() || carrierMesh(); POOL.carriers.set(c.id, m); }
      cs.add(c.id); m.g.visible = c.y > L.BC.y - 0.42; m.g.position.set(L.BC.x, c.y, c.z);
      m.bg.visible = !!c.body; if (c.body) showBolts(m.sh, c.body.bolts, T);
    });
    POOL.carriers.forEach((m, id) => { if (!cs.has(id)) { m.g.visible = false; POOL.carriers.delete(id); FREE.carriers.push(m); } });
    // finished dogs
    const ps = new Set();
    w.pdogs.forEach(d => {
      let m = POOL.pdogs.get(d.id); if (!m) { m = FREE.pdogs.pop() || pdogRig(); POOL.pdogs.set(d.id, m); }
      ps.add(d.id); m.g.visible = true; posePdog(m, d);
    });
    POOL.pdogs.forEach((m, id) => { if (!ps.has(id)) { POOL.pdogs.delete(id); FREE.pdogs.push(freeDog(m)); } });
    // bolts riding up the feed tubes
    const bs = new Set();
    w.bolts.forEach(b => {
      if (b.where !== 'tube') return;
      let m = POOL.bolts.get(b.id);
      if (!m) { m = FREE.bolts.pop(); if (!m) { m = mk(C(0.011, 0.011, 0.03, 8), 0xd8b04a, null, null, { metalness: 0.9, roughness: 0.25, emissive: 0x332200, emissiveIntensity: 0.3 }); m.castShadow = false; } POOL.bolts.set(b.id, m); }
      bs.add(b.id); m.visible = true;
      const T1 = MISC['tube' + b.rob], u = clamp(b.t, 0, 1);
      const p = u < 0.75 || !T1.curve2 ? T1.curve.getPoint(Math.min(1, u / 0.75)) : T1.curve2.getPoint((u - 0.75) / 0.25);
      m.position.copy(p); m.rotation.z = u * 20;
    });
    POOL.bolts.forEach((m, id) => { if (!bs.has(id)) { m.visible = false; POOL.bolts.delete(id); FREE.bolts.push(m); } });
  }

  // ---------- per frame ----------
  const smooth = (cur, tgt, k) => cur + (tgt - cur) * k;
  function updDevices(w, dt) {
    if (!w.chain) return;
    const k = 1 - Math.exp(-dt * 10);
    IO.points.forEach(p => {
      const D = DEV[p.dev]; if (!D) return;
      if (p.dir === 'I') {
        const ch = w.chain[p.tag], lk = w.links[p.tag]; if (!ch || !lk) return;
        const pw = ch.power && lk.sensor, on = ch.sensorOut;
        if (p.kind === 'lc') { setLed(D.pwr, on ? GREEN : RED, pw, 2.4); setLed(D.out, on ? GREEN : RED, pw, 2.4); D.beams.material.opacity = pw ? (on ? 0.06 : 0.3) : 0.02; K.setC(D.beams.material, on ? 0x40ff60 : 0xff2030, true); }
        else if (p.kind === 'pb') { if (D.cap) D.cap.position.y = ch.target ? 0.006 : 0.012; }
        else if (D.out && !D.pwr) setLed(D.out, p.kind === 'sw' ? GREEN : AMBER, on, 2);
        else { setLed(D.pwr, GREEN, pw, 1.8); setLed(D.out, AMBER, on, 2.4); }
        if (D.dirt) D.dirt.visible = !!lk.dirty;
        if (D.dead) D.dead.visible = !lk.sensor;
        if (D.cable) { D.cable.visible = !!lk.cable; D.cut.visible = !lk.cable; setLed(D.cable, 0x0e7a2a, ch.tbWire > 12, 0.5); }
        if (D.beam) D.beam.material.opacity = pw ? 0.35 : 0.05;
      } else {
        const on = !!w.out[p.tag];
        if (D.lamp) { const tg = on ? 2.4 : 0.04; D.lamp.material.emissiveIntensity = smooth(D.lamp.material.emissiveIntensity, tg, k); }
        if (D.out) setLed(D.out, AMBER, on, 2.2);
        if (D.spin && on) D.spin.rotation.x += dt * 14;
        if (D.cable) setLed(D.cable, 0x0e7a2a, on, 0.5);
        if (D.blade) { D.bladeY = smooth(D.bladeY, on ? 0 : 1, 1 - Math.exp(-dt * 12)); }
      }
    });
    const b = (dev, y0, dy) => { const D = DEV[dev]; if (D && D.blade) D.blade.position.y = y0 - dy * (1 - D.bladeY); };
    b('SOL-301', L.CV.top + 0.02, 0.09); b('SOL-401', L.CV.top + 0.02, 0.09); b('SOL-451', L.BC.y + 0.02, 0.09);
  }
  // screws and wires in the I/O boxes: a loose one is backed out, its wire hanging clear with bare copper showing
  function updTerminals(w) {
    ['ZA', 'ZB'].forEach(d => {
      const B = MISC['tb' + d], bad = B.pts.findIndex(p => w.links[p.tag].looseSig), key = B.pts.map(p => w.links[p.tag].looseSig ? 1 : 0).join('');
      if (key === B.key) return; B.key = key;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = V3(1, 1, 1);
      B.pts.forEach((p, i) => {
        const L1 = !!w.links[p.tag].looseSig;
        B.screw.setMatrixAt(i, m.compose(V3(B.x(i), 1.182, L1 ? 0.064 : 0.052), q.setFromEuler(e.set(L1 ? 0.35 : 0, 0, L1 ? 0.9 : (i * 1.7) % 1.5)), one));
        B.wire.setMatrixAt(i, m.compose(V3(B.x(i) + (L1 ? 0.009 : 0), L1 ? 1.128 : 1.148, L1 ? 0.078 : 0.049), q.setFromEuler(e.set(L1 ? 0.75 : 0, 0, L1 ? -0.4 : 0)), one));
      });
      B.screw.instanceMatrix.needsUpdate = B.wire.instanceMatrix.needsUpdate = true;
      B.bare.visible = bad >= 0; if (bad >= 0) { B.bare.position.set(B.x(bad) + 0.0065, 1.1335, 0.0825); B.bare.rotation.set(0.75, 0, -0.4); }
    });
  }
  function updZones(w, dt) {
    const k = 1 - Math.exp(-dt * 3);
    ['A', 'B'].forEach(z => {
      const Z = ZN[z], S = w.zones[z]; if (!Z) return;
      Z.gateA = smooth(Z.gateA, S.gate ? 0 : 1, k);
      (z === 'A' ? ZN.gA : ZN.gB).rotation.y = ease(Z.gateA) * 1.45;
      Z.handle.rotation.z = S.disc ? 0 : -PI / 2;
      (z === 'A' ? ZN.gA : ZN.gB).userData.lock.visible = !!S.lock;
      Z.needle.rotation.z = 1.2 - 2.4 * clamp(S.airP / 120, 0, 1);
      setLed(DEV['SR-' + z].out, S.gate && !S.estop ? GREEN : RED, true, 1.8);
      setLed(DEV['PS-' + z + '1'].out, GREEN, S.airP > 75, 1.8);
      setLed(DEV['SW-' + z + '1'].out, GREEN, !!S.gate, 1.8);
    });
  }
  function updMisc(w, plc, sdt, dt) {
    MISC.disc.rotation.y = w.tt.ang;
    MISC.pin.position.y = 0.6 + 0.14 * w.tt.pin;
    const mv = (w.cvMove || 0) * 0.5;
    MISC.belts.forEach(b => { b.t.offset.x = -b.dir * mv / 0.5; });
    const Cv = L.CV;
    [[Cv.Ltop + Cv.drop * 0.5, 0], [2 * Cv.Ltop + Cv.drop + Cv.drop * 0.5, 1]].forEach(([s0, i]) => {
      const p = w.pallets.find(q => Math.abs(q.s - s0) < Cv.drop * 0.5 + 0.02); MISC.lifts[i].position.y = (p ? Line.palletPos(p.s).y : (i ? Cv.top : Cv.bot)) - 0.02;
    });
    const c = w.clamp || 0; MISC.clamp.forEach((m, i) => { m.position.x = L.BC.x + (i ? 1 : -1) * (0.34 - 0.07 * c); });
    ['BF1', 'BF2'].forEach(f => { const on = w.zones.B.airP > 60; MISC[f].rotation.y = on ? 0.012 * Math.sin(T * 50) : 0; MISC[f].position.y = on ? 0.0015 * Math.sin(T * 63) : 0; });
    MISC.padRing.material.emissiveIntensity = w.chain && w.chain.ST5_Test_OK && w.chain.ST5_Test_OK.sensorOut ? 1.6 + 0.5 * Math.sin(T * 5) : 0.12;
    MISC.beacon.material.emissiveIntensity = plc.v.Line_Auto ? 1.2 : 0.1;
    updLead(w, sdt > 0 ? Math.min(RDT || sdt, 0.25) : 0); // reactions and talking run in real time; his walk and bits follow the sim
    if (sdt > 0) agvStep(sdt);
    MISC.agvL.material.emissiveIntensity = 0.6 + 0.6 * Math.sin(T * 3);
    updAqua(dt);
    if (MISC.hireSign) MISC.hireSign.position.y = 2.55 + 0.06 * Math.sin(T * 1.3);
    if (T - hmiAt > 0.5) { hmiAt = T; drawHMI(w, plc); drawST50(w); MISC.wallC && drawWall(w, plc); }
  }
  // arc light, sparks
  const NSP = 260, spP = new Float32Array(NSP * 3), spV = new Float32Array(NSP * 3), spL = new Float32Array(NSP);
  function arcs(w, dt) {
    let on = null;
    ['Arm1', 'Arm2'].forEach(id => { const r = w.rob[id]; if (r.arc) { on = r; if (dt > 0) for (let n = 0; n < 4; n++) { const i = (Math.random() * NSP) | 0; spP[i * 3] = r.tcp.x; spP[i * 3 + 1] = r.tcp.y; spP[i * 3 + 2] = r.tcp.z; spV[i * 3] = (Math.random() - 0.5) * 2.2; spV[i * 3 + 1] = Math.random() * 2.2; spV[i * 3 + 2] = (Math.random() - 0.5) * 2.2; spL[i] = 0.4 + Math.random() * 0.5; } } });
    MISC.arcL.intensity = on ? 1.6 + Math.random() * 1.6 : 0;
    MISC.arcS.visible = !!on;
    if (on) { MISC.arcL.position.set(on.tcp.x, on.tcp.y + 0.05, on.tcp.z); MISC.arcS.position.set(on.tcp.x, on.tcp.y, on.tcp.z); const s = 0.12 + Math.random() * 0.08; MISC.arcS.scale.set(s, s, s); }
    for (let i = 0; i < NSP; i++) {
      if (spL[i] > 0 && dt > 0) {
        spL[i] -= dt; spV[i * 3 + 1] -= 6 * dt;
        spP[i * 3] += spV[i * 3] * dt; spP[i * 3 + 1] += spV[i * 3 + 1] * dt; spP[i * 3 + 2] += spV[i * 3 + 2] * dt;
        if (spP[i * 3 + 1] < 0.01) { spP[i * 3 + 1] = 0.01; spV[i * 3 + 1] *= -0.3; spV[i * 3] *= 0.6; spV[i * 3 + 2] *= 0.6; }
      } else if (spL[i] <= 0) spP[i * 3 + 1] = -9;
    }
    MISC.spG.attributes.position.needsUpdate = true;
    POOL.legs.forEach(m => { m.heat = Math.max(0, m.heat - dt * 0.25); });
  }
  function arcSetup() {
    MISC.arcL = new THREE.PointLight(0xa8d4ff, 0, 6); scene.add(MISC.arcL);
    MISC.arcS = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.arcT, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); MISC.arcS.visible = false; scene.add(MISC.arcS);
    for (let i = 0; i < NSP; i++) spP[i * 3 + 1] = -9;
    MISC.spG = new THREE.BufferGeometry(); MISC.spG.setAttribute('position', new THREE.BufferAttribute(spP, 3));
    const sp = new THREE.Points(MISC.spG, new THREE.PointsMaterial({ color: 0xffc070, size: 0.028, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); sp.frustumCulled = false; scene.add(sp);
    ping = new THREE.Sprite(new THREE.SpriteMaterial({ map: K.glowT, color: 0x40ff80, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); ping.visible = false; scene.add(ping); ping.userData.t = 0;
  }
  function updTech(w, dt) {
    const t = w.tech, A = MISC.techA;
    if (A.lx != null) { const d = Math.hypot(t.x - A.lx, t.z - A.lz); A.phase += d * K.KG; A.v = dt > 0 ? smooth(A.v, d / dt, 1 - Math.exp(-dt * 10)) : A.v; }
    A.lx = t.x; A.lz = t.z; A.x = t.x; A.z = t.z; A.ry = t.ry; A.reach = t.reach || 0; A.work = t.act && t.act.dur > 6 ? 1 : 0;
    // wave at the camera when Follow Nic is picked: arm up, head and (if standing) body turn to the camera
    const wt = MISC.waveT || 0, wv = wt > 0 ? Math.min(1, (2.6 - wt) / 0.35, wt / 0.45) : 0;
    A.wave = Math.max(0, wv); A.look = 0;
    if (A.wave > 0) {
      const toCam = K.angd(Math.atan2(K.camera.position.x - t.x, K.camera.position.z - t.z), t.ry);
      if (A.v < 0.1 && !t.act) { A.ry = t.ry + toCam * A.wave; A.look = 0; } else A.look = clamp(toCam, -1.1, 1.1) * A.wave;
      A.reach = A.reach * (1 - A.wave);
    }
    // idle life: standing around with nothing to do, Nic gets bored and starts goofing off
    const I = MISC.idle || (MISC.idle = { t: 0, bit: null, bt: 0, k: 0, rest: 0, last: '', n: 0 });
    // a job: its own moves and tools (WORK), blended in and out so he never snaps
    const Wk = MISC.work || (MISC.work = { anim: null, arg: null, u: 0, el: 0, k: 0 });
    const job = t.act && WORK[t.act.anim] ? t.act : null;
    if (job) { Wk.anim = job.anim; Wk.arg = job.arg; Wk.el = job.el; Wk.u = clamp(job.el / Math.max(0.1, job.dur), 0, 1); Wk.k = Math.min(1, Wk.k + dt * 5); A.reach = 0; A.work = 0; }
    else Wk.k = Math.max(0, Wk.k - dt * 4);
    const idle = A.v < 0.05 && !t.act && !(t.path && t.path.length) && !(A.wave > 0) && !(t.reach > 0.01) && Wk.k <= 0;
    if (idle) I.t += dt; else I.t = 0;
    if (I.bit) {
      I.bt += dt;
      const B = BITS[I.bit], end = !idle || I.bt >= B.d;
      I.k = end ? Math.max(0, I.k - dt * 4) : Math.min(1, I.k + dt / (B.rin || 0.35), Math.max(0, (B.d - I.bt) / 0.4));
      if (end && I.k <= 0) { I.bit = null; I.rest = 1.5 + Math.random() * 3; }
    } else if (idle && I.t > 4) {
      I.rest -= dt;
      if (I.rest <= 0) {
        I.bit = I.last = nextBit();
        I.bt = 0; I.k = 0; I.seed = Math.random();
      }
    }
    const Wf = Wk.anim && Wk.k > 0 ? WORK[Wk.anim] : null;
    const P = Wf ? Wf.f(Wk.u, Wk.el, Wk.arg) : I.bit ? BITS[I.bit].f(I.bt, I.seed) : null, k = Wf ? ease(Wk.k) : I.bit ? ease(I.k) : 0;
    const st = Wf ? Wk.el : I.bt;
    const Ap = P && (P.yaw || P.stepV) ? Object.assign({}, A, { ry: A.ry + (P.yaw || 0) * k, v: Math.max(A.v, Math.abs(P.stepV || 0) * k), phase: A.phase + (P.stepV ? st * 4 * Math.sign(P.stepV) : 0) }) : A;
    if (t.jog && A.v > 1.8) Ap.jog = 1;
    K.poseHuman(MISC.tech, Ap, T);
    idlePose(MISC.tech, P, k);
    if (P && P.slide) { const G = MISC.tech.g; G.position.x -= Math.sin(Ap.ry) * P.slide * k; G.position.z -= Math.cos(Ap.ry) * P.slide * k; }
    // tools in hand: the job's, or the idle bit's
    const props = Wf ? (typeof Wf.props === 'function' ? Wf.props(Wk.u, Wk.arg) : Wf.props) : I.bit && I.k > 0.3 ? BITS[I.bit].props || [] : [];
    showProps(props);
    if (I.bit === 'juggle' && MISC.props) {
      MISC.props.bolts.userData.b.forEach((m, i) => { const ph = (I.bt * 1.6 + i / 3) % 1, a2 = ph * PI * 2; m.position.set(0.2 * Math.cos(a2), 0.72 + 0.28 * Math.max(0, Math.sin(a2)) + 0.05 * Math.sin(a2), 0.3); });
    }
  }
  // the idle bits in a shuffled bag: he goes through every one before any repeats, and never the same one twice in a row
  let BAG = [];
  function nextBit() {
    if (!BAG.length) {
      const last = MISC.idle && MISC.idle.last;
      BAG = Object.keys(BITS);
      for (let i = BAG.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [BAG[i], BAG[j]] = [BAG[j], BAG[i]]; }
      if (BAG[BAG.length - 1] === last) BAG.unshift(BAG.pop());
    }
    const k = BAG.pop(); if (MISC.idle) MISC.idle.last = k; return k;
  }
  // keyframes: [[u, {joint targets}], ...] eased between, u from 0 to 1 through the job
  function kf(u, F) {
    let i = 0; while (i < F.length - 2 && u > F[i + 1][0]) i++;
    const [u0, A] = F[i], [u1, B] = F[i + 1], m = ease(clamp((u - u0) / Math.max(1e-3, u1 - u0), 0, 1)), o = {};
    new Set(Object.keys(A).concat(Object.keys(B))).forEach(key => { const a = A[key] || 0, b = B[key] || 0; o[key] = a + (b - a) * m; });
    return o;
  }
  const add = (o, x) => { Object.keys(x).forEach(k => { o[k] = (o[k] || 0) + x[k]; }); return o; };
  const sn = Math.sin, cs = Math.cos;
  // Nic's jobs. f(u 0..1 through the job, seconds into it, arg) returns joint targets the same way the idle bits do
  // (aR/aL shoulders, eR/eL elbows, eRy twists the right forearm, up = upper body, h = head, knee = crouch).
  const WORK = {
    look: { props: ['flash'], f: (u, t) => add(kf(u, [[0, { knee: 0.1, upx: 0.15, aRx: -0.9, eRx: -0.5 }], [0.2, { knee: 0.34, upx: 0.42, hx: 0.25, aRx: -1.35, eRx: -0.3, aLx: -0.35, aLz: 0.3, eLx: -1.0 }], [0.85, { knee: 0.34, upx: 0.42, hx: 0.25, aRx: -1.35, eRx: -0.3, aLx: -0.35, aLz: 0.3, eLx: -1.0 }], [1, { knee: 0.1, upx: 0.12, aRx: -0.8, eRx: -0.5 }]]),
      { aRz: 0.28 * sn(t * 3.1) * sn(u * PI), upy: 0.22 * sn(t * 3.1) * sn(u * PI), hy: 0.3 * sn(t * 3.1) * sn(u * PI) }) },
    meter: { props: ['meter', 'probe'], f: (u, t) => add(kf(u, [[0, { aLx: -0.5, eLx: -0.6 }], [0.18, { knee: 0.18, upx: 0.3, aLx: -0.95, aLz: 0.15, eLx: -1.35, aRx: -1.2, aRz: -0.2, eRx: -0.5, hx: 0.3 }], [0.72, { knee: 0.18, upx: 0.32, aLx: -0.95, aLz: 0.15, eLx: -1.35, aRx: -1.3, aRz: -0.15, eRx: -0.4, hx: 0.3 }], [0.86, { knee: 0.1, upx: 0.2, aLx: -1.1, eLx: -1.5, aRx: -0.6, eRx: -0.8, hx: 0.5, hy: 0.25 }], [1, { aLx: -0.6, eLx: -1.0, hx: 0.3 }]]),
      { aRx: u > 0.18 && u < 0.72 ? 0.1 * sn(t * 9) : 0 }) },
    clean: { props: u => u < 0.33 ? ['spray'] : ['spray', 'rag'], f: (u, t) => add(kf(u, [[0, { aLx: -0.6, eLx: -0.5 }], [0.12, { upx: 0.3, knee: 0.12, aLx: -1.35, aLz: 0.1, eLx: -0.25, hx: 0.3 }], [0.33, { upx: 0.3, knee: 0.12, aLx: -1.3, eLx: -0.3, hx: 0.3 }], [0.42, { upx: 0.35, knee: 0.14, aLx: -0.5, aLz: 0.2, eLx: -1.1, aRx: -1.25, aRz: -0.15, eRx: -0.55, hx: 0.32 }], [0.92, { upx: 0.35, knee: 0.14, aLx: -0.5, aLz: 0.2, eLx: -1.1, aRx: -1.25, aRz: -0.15, eRx: -0.55, hx: 0.32 }], [1, { upx: 0.1, aRx: -0.5, eRx: -0.4 }]]),
      u < 0.33 ? { eLx: 0.12 * Math.max(0, sn(t * 14)) } : u < 0.92 ? { aRx: 0.18 * sn(t * 11), aRz: 0.2 * cs(t * 11), upy: 0.08 * sn(t * 11) } : {}) },
    tighten: { props: ['driver'], f: (u, t) => add(kf(u, [[0, { aRx: -0.6 }], [0.15, { upx: 0.32, knee: 0.15, aRx: -1.3, eRx: -0.4, aLx: -0.9, aLz: 0.2, eLx: -0.9, hx: 0.35 }], [0.72, { upx: 0.32, knee: 0.15, aRx: -1.3, eRx: -0.4, aLx: -0.9, aLz: 0.2, eLx: -0.9, hx: 0.35 }], [0.8, { upx: 0.3, knee: 0.15, aRx: -0.9, eRx: -0.9, aLx: -1.15, eLx: -0.6, hx: 0.35 }], [1, { upx: 0.15, aRx: -0.6, eRx: -0.6, aLx: -0.7, eLx: -0.8 }]]),
      u > 0.15 && u < 0.72 ? { eRy: 1.1 * sn(t * 12) } : u > 0.78 && u < 0.95 ? { eLx: 0.3 * sn(t * 16), upx: 0.04 * sn(t * 16) } : {}) },
    reseat: { props: ['gloves'], f: (u, t) => add(kf(u, [[0, { aRx: -0.7, aLx: -0.7 }], [0.25, { knee: 0.45, upx: 0.62, hx: 0.3, aRx: -1.5, aLx: -1.5, eRx: -0.3, eLx: -0.3 }], [0.48, { knee: 0.28, upx: 0.42, hx: 0.25, aRx: -1.15, aLx: -1.15, eRx: -0.9, eLx: -0.9 }], [0.75, { knee: 0.38, upx: 0.55, hx: 0.3, aRx: -1.45, aLx: -1.45, eRx: -0.4, eLx: -0.4 }], [0.9, { knee: 0.38, upx: 0.6, hx: 0.3, aRx: -1.4, aLx: -1.4, eRx: -0.15, eLx: -0.15 }], [1, { knee: 0.1, upx: 0.15, aRx: -0.6, aLx: -0.6, eRx: -0.5, eLx: -0.5 }]]),
      u > 0.75 && u < 0.92 ? { upx: 0.06 * sn(t * 15) } : {}) },
    cable: { props: u => u > 0.45 && u < 0.92 ? ['gloves', 'coil'] : ['gloves'], f: (u, t) => add(kf(u, [[0, { knee: 0.2, upx: 0.2 }], [0.1, { knee: 0.75, upx: 0.45, hx: 0.3, aRx: -1.3, eRx: -0.4, aLx: -0.9, eLx: -0.7 }], [0.24, { knee: 0.75, upx: 0.3, hx: 0.3, aRx: -0.7, eRx: -1.0, aLx: -0.9, eLx: -0.7 }], [0.45, { knee: 0.72, upx: 0.4, hx: 0.25, aRx: -1.1, eRx: -0.6, aLx: -1.1, eLx: -0.6 }], [0.75, { knee: 0.72, upx: 0.4, hx: 0.25, aRx: -1.2, eRx: -0.5, aLx: -0.8, aLz: 0.25, eLx: -1.1 }], [0.88, { knee: 0.75, upx: 0.48, hx: 0.3, aRx: -1.35, eRx: -0.3, aLx: -1.2, eLx: -0.5 }], [1, { knee: 0.15, upx: 0.15, aRx: -0.6, aLx: -0.6 }]]),
      u > 0.24 && u < 0.45 ? { aRx: 0.3 * sn(t * 7), aLx: -0.3 * sn(t * 7) } : u > 0.45 && u < 0.75 ? { aRx: 0.15 * sn(t * 6), aRz: 0.1 * cs(t * 6) } : u > 0.75 && u < 0.88 ? { eRy: 0.9 * sn(t * 10) } : {}) },
    sensor: { props: u => u < 0.28 || (u > 0.72 && u < 0.88) ? ['wrench'] : u < 0.55 ? ['newSensor'] : ['newSensor', 'gloves'], f: (u, t) => add(kf(u, [[0, { knee: 0.1, upx: 0.15 }], [0.1, { knee: 0.3, upx: 0.4, hx: 0.3, aRx: -1.3, aRz: -0.2, eRx: -0.45, aLx: -1.0, eLx: -0.8 }], [0.28, { knee: 0.3, upx: 0.4, hx: 0.3, aRx: -1.3, aRz: -0.2, eRx: -0.45, aLx: -1.0, eLx: -0.8 }], [0.4, { knee: 0.25, upx: 0.3, hx: 0.25, aRx: -0.9, eRx: -1.0, aLx: -1.35, eLx: -0.35 }], [0.72, { knee: 0.3, upx: 0.4, hx: 0.3, aRx: -1.3, eRx: -0.4, aLx: -1.3, eLx: -0.4 }], [0.88, { knee: 0.3, upx: 0.42, hx: 0.3, aRx: -1.3, eRx: -0.45, aLx: -0.8, eLx: -0.8 }], [1, { knee: 0.2, upx: 0.5, hx: 0.45, aRx: -0.5, aLx: -0.5 }]]),
      u > 0.1 && u < 0.28 ? { aRz: 0.25 * sn(t * 9), eRy: 0.5 * sn(t * 9) } : u > 0.45 && u < 0.72 ? { eRy: 1.0 * sn(t * 11) } : u > 0.72 && u < 0.88 ? { aRz: 0.15 * sn(t * 8) } : {}) },
    // lock on or off the gate: reach in, a few small moves at the hasp, step back
    lock: { props: (u, a) => (a === 'lock_on' ? u < 0.75 : u > 0.45) ? ['padlock'] : [],
      f: (u, t) => add(kf(u, [[0, { aRx: -0.6 }], [0.3, { upx: 0.18, knee: 0.08, aRx: -1.3, aRz: -0.1, eRx: -0.7, aLx: -1.0, eLx: -0.9, hx: 0.35 }], [0.75, { upx: 0.2, knee: 0.08, aRx: -1.35, aRz: -0.05, eRx: -0.6, aLx: -1.05, eLx: -0.85, hx: 0.35 }], [1, { aRx: -0.5, eRx: -0.4, hx: 0.1 }]]), u > 0.35 && u < 0.72 ? { eRy: 0.6 * sn(t * 13), eRx: 0.12 * sn(t * 7) } : {}) },
    gate: { props: ['gloves'], f: (u, t, a) => add(kf(u, [[0, {}], [0.25, { upx: 0.15, aRx: -1.15, aRz: -0.35, eRx: -0.35, aLx: -1.15, aLz: 0.1, eLx: -0.6, upy: a === 'close' ? -0.35 : 0.35 }], [0.8, { upx: 0.22, aRx: -1.1, aRz: -0.45, eRx: -0.3, aLx: -1.1, aLz: 0.2, eLx: -0.5, upy: a === 'close' ? -0.5 : 0.5 }], [1, {}]]),
      u > 0.25 && u < 0.8 ? { stepV: 0.35, yaw: (a === 'close' ? -0.25 : 0.25) } : {}) },
    press: { props: ['gloves'], f: (u, t) => kf(u, [[0, { aRx: -0.5 }], [0.4, { upx: 0.1, aRx: -1.4, eRx: -0.45, hx: 0.15 }], [0.55, { upx: 0.14, aRx: -1.48, eRx: -0.05, hx: 0.15 }], [0.75, { aRx: -1.3, eRx: -0.5 }], [1, { aRx: -0.4 }]]) }
  };
  // Nic's idle bits. Each f(time in the bit, a random 0-1 per bit) returns joint targets:
  // aR/aL = right/left shoulder (x forward is negative, z raises to the side), eR/eL = elbows, up = upper body,
  // h = head, knee = how far he sinks into his knees, hipY = hip twist, yaw = turn in place, stepV = shuffle his feet
  const TAU2 = Math.PI * 2;
  const BITS = {
    stretch: { d: 3.4, rin: 0.6, f: t => ({ aRx: -2.9, aRz: -0.28, eRx: -0.35, aLx: -2.9, aLz: 0.28, eLx: -0.35, upx: -0.14 - 0.04 * Math.sin(t * 2), hx: -0.38, hz: 0.12 * Math.sin(t * 1.4) }) },
    disco: { d: 5.5, f: t => {
      const b = t * 2.2, ph = b * TAU2, up = (b % 2) < 1 ? 1 : 0;
      return { aRx: up ? -0.35 : -0.55, aRz: up ? -2.5 : 0.45, eRx: -0.1, aLx: 0.2, aLz: 0.55, eLz: -1.6, upz: 0.12 * Math.sin(ph / 2), hx: 0.1 * Math.sin(ph), hy: 0.25 * Math.sin(ph / 4), knee: 0.1 + 0.09 * (0.5 - 0.5 * Math.cos(ph)), yaw: 0.45 * Math.sin(t * 0.8) };
    } },
    robot: { d: 4.4, f: t => {
      const P = [[0, 0, 0, 0, -1.57, -1.57], [0.5, -0.5, 0, 0, -1.57, -1.57], [0.5, 0.6, -0.7, 0, -1.2, -1.57], [0, 0, 0, -0.7, -1.57, -1.2], [-0.5, 0.5, 0, 0, -1.57, -1.57], [-0.5, -0.6, 0, 0, -2.3, -2.3]];
      const s = Math.floor(t * 3.2), p = P[s % P.length];
      return { upy: p[0], hy: p[1], aRx: p[2], aLx: p[3], eRx: p[4], eLx: p[5], aRz: -0.25, aLz: 0.25, knee: 0.1 + 0.06 * (s % 2) };
    } },
    wag: { d: 3.6, f: t => {
      const w = Math.sin(t * TAU2 * 3);
      return { upx: 0.5, hx: -0.45, aRx: -0.55, aLx: -0.55, eRx: -0.35, eLx: -0.35, knee: 0.3, hipY: 0.32 * w, upy: -0.32 * w, hz: 0.12 * w };
    } },
    guitar: { d: 4.2, f: t => ({ upx: -0.18, aLx: -1.05, aLz: 0.45, eLx: -0.25, aRx: -0.55, aRz: -0.15, eRx: -1.25 + 0.4 * Math.sin(t * TAU2 * 4.5), hx: 0.2 + 0.28 * Math.sin(t * TAU2 * 2.2), knee: 0.2 + 0.08 * Math.sin(t * TAU2 * 2.2) }) },
    dab: { d: 2.6, rin: 0.2, f: t => ({ aRx: -0.5, aRz: -2.3, eRx: 0, aLx: -1.45, aLz: -0.5, eLx: -1.9, hx: 0.5, hy: 0.55, knee: 0.08 + (t < 0.4 ? 0.15 : 0) }) },
    look: { d: 4.6, f: (t, r) => {
      const Y = (r < 0.5 ? -1 : 1) * (0.7 + r * 0.8), u = t / 4.6, out = ease(u / 0.22) * (1 - ease((u - 0.75) / 0.22));
      return { yaw: Y * out, stepV: u < 0.25 || u > 0.72 ? 0.13 : 0, hy: 0.45 * Math.sin(t * 1.1), hx: -0.05, aRx: 0.08, aLx: 0.08, upz: 0.04 * Math.sin(t * 2.5) };
    } },
    // round 4 bits
    watch: { d: 3.8, f: t => {
      const u = t / 3.8, up = ease(u / 0.15) * (1 - ease((u - 0.8) / 0.15));
      return { aLx: -1.25 * up, aLz: 0.35 * up, eLx: -1.5 * up, eLz: -0.5 * up, hx: 0.42 * up, hy: 0.25 * up, aRx: u > 0.4 && u < 0.6 ? -1.0 : 0, eRx: u > 0.4 && u < 0.6 ? -1.3 + 0.2 * Math.sin(t * 20) : 0, upz: u > 0.62 && u < 0.8 ? 0.1 * Math.sin(t * 9) : 0 };
    } },
    coffee: { d: 5, props: ['mug'], f: t => {
      const u = t / 5, sip = (u > 0.2 && u < 0.4) || (u > 0.62 && u < 0.78) ? 1 : 0;
      return { aRx: sip ? -1.35 : -0.75, aRz: -0.12, eRx: sip ? -2.0 : -1.35, hx: sip ? -0.3 : 0.05, hy: sip ? 0 : 0.25 * Math.sin(t * 0.8), upx: sip ? -0.06 : 0, knee: 0.04 };
    } },
    phone: { d: 5.5, props: ['phone'], f: t => ({ aLx: -1.0, aLz: 0.12, eLx: -1.5, aRx: -0.95, aRz: -0.05, eRx: -1.4 + 0.12 * Math.max(0, Math.sin(t * 7)), hx: 0.5, upx: 0.08, upz: t > 3.2 && t < 4 ? 0.12 * Math.sin(t * 18) : 0 }) },
    juggle: { d: 5, props: ['bolts'], f: t => ({ aRx: -0.75 + 0.25 * Math.sin(t * 10), aLx: -0.75 - 0.25 * Math.sin(t * 10), eRx: -1.0, eLx: -1.0, aRz: -0.2, aLz: 0.2, hx: -0.28 + 0.06 * Math.sin(t * 5), knee: 0.08 }) },
    squat: { d: 4.6, rin: 0.6, f: t => ({ knee: 0.82, upx: 0.42, aRx: -0.7, eRx: -0.9, aLx: -0.7, eLx: -0.9, aRz: -0.25, aLz: 0.25, hx: -0.12, hy: 0.35 * Math.sin(t * 0.9) }) },
    waveDog: { d: 3.4, f: (t, r) => {
      const Y = r < 0.5 ? -0.9 : 0.9;
      return { yaw: Y, aRx: -0.4, aRz: -2.4, eRz: 0, eRx: -0.2 + 0.4 * Math.sin(t * 11), hy: 0.2 * Math.sign(Y), hx: -0.05, knee: 0.06 + 0.06 * Math.max(0, Math.sin(t * 6)) };
    } },
    moonwalk: { d: 4.4, f: t => ({ slide: 0.5 * Math.sin(Math.min(1, t / 4.4) * Math.PI), stepV: -0.45, upx: -0.1, aRx: 0.25 * Math.sin(t * 6), aLx: -0.25 * Math.sin(t * 6), eRx: -0.6, eLx: -0.6, hx: 0.1, hy: 0.15 * Math.sin(t * 3) }) },
    yawn: { d: 3.6, rin: 0.5, f: t => {
      const u = t / 3.6, big = Math.sin(Math.min(1, u / 0.7) * Math.PI);
      return { aRx: -2.6 * big, aRz: -0.4 * big, eRx: -0.6 * big, aLx: -0.9 * big, eLx: -1.8 * big, hx: -0.45 * big, upx: -0.15 * big, upz: 0.06 * big };
    } }
  };
  // lays an idle bit over the normal standing pose, k = how far in (0-1). Joints poseHuman leaves alone get reset here.
  function idlePose(H, P, k) {
    const R = H.arms[0], Lf = H.arms[1];
    Lf.sh.rotation.z = 0.07; Lf.el.rotation.z = 0; H.up.rotation.z = 0; H.head.rotation.z = 0; H.root.rotation.y = 0; R.el.rotation.y = 0; Lf.el.rotation.y = 0;
    if (!P || k <= 0) return;
    const to = (o, ax, v) => { if (v !== undefined) o.rotation[ax] += (v - o.rotation[ax]) * k; };
    to(R.sh, 'x', P.aRx); to(R.sh, 'z', P.aRz); to(R.el, 'x', P.eRx);
    to(Lf.sh, 'x', P.aLx); to(Lf.sh, 'z', P.aLz); to(Lf.el, 'x', P.eLx); to(Lf.el, 'z', P.eLz); to(R.el, 'y', P.eRy); to(Lf.el, 'y', P.eLy);
    to(H.up, 'x', P.upx); to(H.up, 'y', P.upy); to(H.up, 'z', P.upz);
    to(H.head, 'x', P.hx); to(H.head, 'y', P.hy); to(H.head, 'z', P.hz);
    if (P.hipY) H.root.rotation.y = P.hipY * k;
    const b = (P.knee || 0) * k;
    if (b) { H.legs.forEach(L => { L.hip.rotation.x -= b; L.knee.rotation.x += 2 * b; L.ank.rotation.x -= b; }); H.root.position.y -= 0.85 * (1 - Math.cos(b)); }
  }


  // ---------- the Maintenance Group Lead ----------
  // round 8: he walks the shop (line.js moves him and times his bits). Arms crossed is his resting pose; walking swings
  // the arms; a bit lays its pose over the crossed arms. Reactions (thumbs) and talking cut in over everything.
  // Joint keys: aR/aL shoulders (x forward, y twist, z out), eR/eL elbows (x bend, y twist), up = upper body, h = head,
  // tap = toe tapping, shrug = shoulders up, radio = walkie in hand, thumb = show the thumb,
  // rx = hips side to side, bob = hips up and down, ty = turn at the hips, kn = bend both knees, stp = step in place
  const CROSS = { aRx: -0.46, aRy: 1.3, aRz: 0.06, eRx: -1.72, aLx: -0.54, aLy: -1.3, aLz: -0.06, eLx: -1.55 };
  const env = (u, a, b) => ease(u / a) * (1 - ease((u - (1 - b)) / b));
  // the robot dance: snaps between stiff poses. [aRx, aRz, eRx, aLx, aLz, eLx, hy, ty]
  const ROBO = [[-1.5, 0, 0, -0.2, 0.1, -1.5, 0, 0], [-1.5, 0, -1.5, -1.5, 0, 0, 0.5, 0.3], [0, -1.45, -1.55, 0, 1.45, -1.55, 0, 0],
    [-0.2, -0.1, -1.5, -1.5, 0, 0, -0.5, -0.3], [-2.9, -0.2, 0, -0.3, 0.2, -1.2, 0, 0], [-0.9, 0, -0.8, -0.9, 0, -0.8, 0, 0]];
  const LEAD_BITS = {
    look: { f: (t, r) => ({ hy: (r < 0.5 ? -1 : 1) * 0.75 * Math.sin(Math.min(1, t / 5.2) * PI), hx: -0.04 }) },
    radio: { radio: 1, f: t => { const u = t / 5, up = ease(u / 0.16) * (1 - ease((u - 0.84) / 0.14)); return { aRx: -0.45 * up, aRy: 0.25 * up, aRz: -0.12 * up, eRx: -2.3 * up, eRy: 0, hx: 0.12 * up, hy: 0.25 * up, upz: 0.015 * Math.sin(t * 11) * up }; } },
    watch: { f: t => { const u = t / 3.8, up = ease(u / 0.18) * (1 - ease((u - 0.8) / 0.18)); return { aLx: -1.1 * up, aLy: -0.6 * up, aLz: 0.25 * up, eLx: -1.55 * up, hx: 0.42 * up, hy: 0.28 * up, tap: u > 0.3 && u < 0.75 ? 1 : 0 }; } },
    beard: { f: t => { const u = t / 4.4, up = ease(u / 0.18) * (1 - ease((u - 0.82) / 0.16)); return { aRx: -0.75 * up, aRy: 0.45 * up, aRz: -0.05, eRx: -2.35 * up + 0.08 * Math.sin(t * 13) * up, hx: -0.12 * up, hy: -0.2 * up, hz: 0.08 * up }; } },
    tap: { f: t => ({ tap: 1, hx: 0.04 * Math.sin(t * 9), hy: 0.2 * Math.sin(t * 0.9) }) },
    stretch: { rin: 0.6, f: t => { const u = t / 3.8, up = Math.sin(Math.min(1, u) * PI); return { aRx: -2.7 * up, aRy: 0, aRz: -0.55 * up, eRx: -2.1 * up, aLx: -2.7 * up, aLy: 0, aLz: 0.55 * up, eLx: -2.1 * up, upx: -0.16 * up, hx: -0.3 * up }; } },
    shrug: { f: t => { const s2 = Math.max(0, Math.sin(Math.min(1, t / 2.6) * PI * 2)); return { shrug: s2, hz: 0.12 * s2, hx: -0.05 * s2, aRx: -0.35, aRy: 0, aRz: -0.35 * s2, eRx: -1.5, eRy: -0.9 * s2, aLx: -0.35, aLy: 0, aLz: 0.35 * s2, eLx: -1.5, eLy: 0.9 * s2 }; } },
    nod: { f: t => ({ hx: 0.22 * Math.max(0, Math.sin(t * 5.5)), hy: -0.35 }) },
    // a new dog checks in or a dog shows off for him: he looks over and nods (seed = which way to look)
    hi: { f: (t, r) => ({ hx: 0.2 * Math.max(0, Math.sin(t * 5)), hy: r }) },
    // round 8 dances: a two-step with finger snaps, the robot, the sprinkler
    sway: { rin: 0.5, f: t => { const b = t * PI * 2 * 0.9, s1 = Math.sin(b); return { rx: 0.05 * s1, ty: 0.14 * s1, upz: -0.06 * s1, hz: 0.09 * s1, hx: 0.06 * Math.abs(Math.sin(b * 2)), bob: -0.02 * Math.abs(s1), stp: 1, sb: b,
      aRx: -0.4, aRy: 0, aRz: -0.3, eRx: -1.55 + 0.25 * Math.sin(b * 2), eRy: 0, aLx: -0.4, aLy: 0, aLz: 0.3, eLx: -1.55 + 0.25 * Math.sin(b * 2 + PI), eLy: 0 }; } },
    robot: { rin: 0.25, f: t => { const T0 = 0.52, i = Math.floor(t / T0), f = ease(Math.min(1, (t - i * T0) / 0.11)), A = ROBO[(i + 5) % 6], B = ROBO[i % 6], m = j => A[j] + (B[j] - A[j]) * f;
      return { aRx: m(0), aRy: 0, aRz: m(1), eRx: m(2), eRy: 0, aLx: m(3), aLy: 0, aLz: m(4), eLx: m(5), eLy: 0, hy: m(6), ty: m(7), hx: 0, bob: -0.018 * (1 - f) }; } },
    sprinkler: { rin: 0.45, f: t => { const p = (t % 2.6) / 2.6, ty = p < 0.75 ? -0.55 + 1.1 * Math.floor(p / 0.75 * 7) / 6 : 0.55 - 1.1 * ease((p - 0.75) / 0.25);
      return { aLx: -2.65, aLy: 0, aLz: 0.75, eLx: -2.25, eLy: 0, aRx: -1.5, aRy: 0, aRz: -0.08, eRx: -0.08, eRy: 0, ty, hy: ty * 0.45, hx: -0.04, tap: 1, bob: p < 0.75 ? -0.012 * Math.abs(Math.sin(p * 7 * PI)) : 0 }; } },
    // being silly: air guitar with a windmill finish, the chicken dance, pretending to be one of the robot arms
    guitar: { rin: 0.4, f: (t, r) => { const u = t / 5.4, wind = u > 0.72 && u < 0.95;
      return { aLx: -0.95, aLy: -0.55, aLz: 0.65, eLx: -0.55, eLy: 0, aRx: wind ? -((t * 9) % (2 * PI)) : -0.55, aRy: wind ? 0 : 0.45, aRz: wind ? -0.25 : -0.22, eRx: wind ? -0.1 : -1.35 + 0.38 * Math.sin(t * 15), eRy: 0,
        hx: 0.28 * Math.max(0, Math.sin(t * 7.5)), hy: -0.25, upx: 0.12, kn: 0.22, ty: -0.2, bob: -0.012 * Math.abs(Math.sin(t * 7.5)) }; } },
    chicken: { rin: 0.35, f: t => { const u = t / 5.6, fl = Math.max(0, Math.sin(t * 13)), sq = u > 0.5 ? env((u - 0.5) / 0.5, 0.2, 0.2) : 0;
      return { aRx: -0.25, aRy: 0, aRz: -0.2 - 0.65 * fl * (1 - sq), eRx: -2.45, eRy: 0, aLx: -0.25, aLy: 0, aLz: 0.2 + 0.65 * fl * (1 - sq), eLx: -2.45, eLy: 0,
        hx: 0.24 * Math.max(0, Math.sin(t * 6.5)) * (1 - sq), kn: 0.38 * sq, ty: 0.3 * Math.sin(t * 9) * sq, rx: 0.03 * Math.sin(t * 9) * sq, bob: -0.015 * fl }; } },
    robotarm: { rin: 0.4, f: t => { const u = t / 6.4, s1 = Math.round(Math.sin(t * 1.4) * 4) / 4, s2 = Math.round(Math.cos(t * 1.1) * 4) / 4, weld = u > 0.62 && u < 0.84;
      return { aRx: -1.25 + 0.45 * s1, aRy: 0, aRz: -0.1, eRx: -0.9 + 0.35 * s2 + (weld ? 0.05 * Math.sin(t * 70) : 0), eRy: 0, aLx: 0.15, aLy: -0.7, aLz: 0.55, eLx: -1.7, eLy: 0,
        ty: 0.35 * Math.round(Math.sin(t * 0.8) * 3) / 3, hy: 0.2 * s2, hx: 0.15 + (weld ? 0.12 : 0), upx: weld ? 0.1 : 0.03 }; } },
    // touching things: pats the plant's leaves then smells it; knocks on the fish tank then looks in; waves at the fish
    plant: { rin: 0.5, f: t => { const u = t / 5.6, reach = env(u, 0.12, 0.45), sniff = u > 0.5 ? env((u - 0.5) / 0.5, 0.25, 0.35) : 0;
      return { aRx: -1.35 * reach + 0.08 * Math.sin(t * 9) * reach, aRy: 0, aRz: -0.12 * reach, eRx: -0.45 * reach - 0.05, eRy: 0, upx: 0.06 * reach + 0.2 * sniff, hx: 0.05 + 0.15 * sniff, hy: 0, hz: 0.06 * sniff }; } },
    knock: { rin: 0.45, f: t => { const u = t / 5.2, reach = env(u, 0.12, 0.5), kn2 = (u > 0.14 && u < 0.24) || (u > 0.28 && u < 0.38) ? Math.max(0, Math.sin(t * 22)) : 0, look = u > 0.42 ? env((u - 0.42) / 0.58, 0.2, 0.25) : 0;
      return { aRx: -1.3 * reach, aRy: 0, aRz: -0.06 * reach, eRx: -1.1 * reach - 0.28 * kn2, eRy: 0, upx: 0.05 * reach + 0.16 * look, hx: -0.05 * look, hy: 0.35 * Math.sin(t * 1.4) * look }; } },
    fish: { rin: 0.45, f: t => { const u = t / 5.2, up = env(u, 0.15, 0.2);
      return { aRx: -1.4 * up, aRy: 0.35 * Math.sin(t * 1.25) * up, aRz: -0.1 * up, eRx: -0.75 * up, eRy: 0.4 * Math.sin(t * 8) * up, upx: 0.12 * up, hx: 0, hy: 0.3 * Math.sin(t * 1.25) * up }; } }
  };
  const REACT = {
    up: { d: 2.8, f: t => { const u = t / 2.8, up = ease(u / 0.14) * (1 - ease((u - 0.86) / 0.14)); return { thumb: up > 0.5 ? 1 : 0, aRx: -0.85 * up, aRy: 0, aRz: -0.2 * up, eRx: -1.2 * up - 0.12 * Math.max(0, Math.sin(t * 9)) * up, eRy: 0, hx: 0.16 * Math.max(0, Math.sin(t * 6)) * up, upx: -0.04 * up }; } },
    down: { d: 2.8, f: t => { const u = t / 2.8, up = ease(u / 0.14) * (1 - ease((u - 0.86) / 0.14)); return { thumb: up > 0.5 ? 1 : 0, aRx: -0.85 * up, aRy: 0, aRz: -0.2 * up, eRx: -1.05 * up, eRy: PI * up, hy: 0.32 * Math.sin(t * 8) * up, hx: 0.1 * up, upx: 0.08 * up }; } },
    talk: { d: 1e9, f: t => ({ hx: 0.05 * Math.sin(t * 7.3), hy: 0.12 * Math.sin(t * 1.6), hz: 0.04 * Math.sin(t * 2.3), upz: 0.015 * Math.sin(t * 3.1) }) }
  };
  Scene.leadReact = function (good) { const I = MISC.leadI; if (!I) return; I.react = { k: good ? 'up' : 'down', t: 0, a: 0 }; I.n++; if (watch) { const L2 = (DOG.LEAD_SAYS || {})[good ? 'good' : 'bad'] || []; if (L2.length) { Q.text = L2[Math.floor(Math.random() * L2.length)]; Q.t = 0; Q.next = 0; } } };
  function updLead(w, dt) {
    const H = MISC.insp, A = MISC.inspA, I = MISC.leadI, G = w && w.lead; if (!H || !I || !G) return;
    A.x = G.x; A.z = G.z; A.ry = G.ry; A.v = G.v; A.phase = G.phase;
    G.hold = watch ? 1 : 0;
    // a reaction cuts in over everything; while he talks (face to face, or a joke bubble) his head moves with the words;
    // otherwise the bit the sim says he's doing
    let P = null, k = 0;
    const LB = Line.LBIT || {};
    if (I.react) {
      const R = I.react; R.t += dt; P = REACT[R.k].f(R.t); k = 1;
      if (R.t >= REACT[R.k].d) I.react = null;
      I.bit = null;
    } else if (watch && Q.shown) { I.talk += dt; P = REACT.talk.f(I.talk); k = Math.min(1, I.talk * 3); I.bit = null; }
    else {
      I.talk = 0;
      I.bit = G.bit && LEAD_BITS[G.bit] ? G.bit : null;
      if (I.bit) {
        const B = LEAD_BITS[I.bit], d = LB[I.bit] || 4, t = G.bt;
        k = ease(Math.min(1, t / (B.rin || 0.35))) * ease(Math.min(1, (d - t) / 0.3));
        P = B.f(t, G.seed);
      } else if (Q.shown && G.v < 0.05) { I.talk += dt; P = REACT.talk.f(I.talk); k = Math.min(1, I.talk * 3); }
    }
    K.poseHuman(H, A, T);
    // reset the joints poseHuman leaves alone, then cross the arms (less while walking), then lay the bit over that
    const Rr = H.arms[0], Ll = H.arms[1], cw = 1 - ease(G.v / 0.3);
    [Rr, Ll].forEach(a => { a.sh.rotation.y = 0; a.el.rotation.y = 0; a.el.rotation.z = 0; a.sh.position.y = 0.53; });
    Ll.sh.rotation.z = 0.07; H.up.rotation.z = 0; H.head.rotation.z = 0; H.root.rotation.y = 0; H.root.position.x = 0;
    const mix = (o, ax, v) => { o.rotation[ax] += (v - o.rotation[ax]) * cw; };
    mix(Rr.sh, 'x', CROSS.aRx); mix(Rr.sh, 'y', CROSS.aRy); mix(Rr.sh, 'z', CROSS.aRz); mix(Rr.el, 'x', CROSS.eRx);
    mix(Ll.sh, 'x', CROSS.aLx); mix(Ll.sh, 'y', CROSS.aLy); mix(Ll.sh, 'z', CROSS.aLz); mix(Ll.el, 'x', CROSS.eLx);
    if (cw > 0.99) { H.up.rotation.x = 0.02; H.head.rotation.y = 0.12 * Math.sin(T * 0.35); H.head.rotation.x = -0.03; H.torso.scale.y = 1 + 0.014 * Math.sin(T * 1.6); }
    const showThumb = !!(P && P.thumb && k > 0.5), radio = !!(I.bit && LEAD_BITS[I.bit].radio && k > 0.4);
    if (Rr.th) { Rr.th.visible = showThumb; if (Rr.th.userData.rest) Rr.th.userData.rest.visible = !showThumb; }
    if (H.walkie) { H.walkie.hand.visible = radio; H.walkie.belt.visible = !radio; }
    if (!P || k <= 0) return;
    const to = (o, ax, v) => { if (v !== undefined) o.rotation[ax] += (v - o.rotation[ax]) * k; };
    to(Rr.sh, 'x', P.aRx); to(Rr.sh, 'y', P.aRy); to(Rr.sh, 'z', P.aRz); to(Rr.el, 'x', P.eRx); to(Rr.el, 'y', P.eRy);
    to(Ll.sh, 'x', P.aLx); to(Ll.sh, 'y', P.aLy); to(Ll.sh, 'z', P.aLz); to(Ll.el, 'x', P.eLx); to(Ll.el, 'y', P.eLy);
    to(H.up, 'x', P.upx); to(H.up, 'z', P.upz); to(H.head, 'x', P.hx); to(H.head, 'y', P.hy); to(H.head, 'z', P.hz);
    if (P.ty) H.root.rotation.y = P.ty * k;
    if (P.rx) H.root.position.x = P.rx * k;
    if (P.shrug) { Rr.sh.position.y += 0.04 * P.shrug * k; Ll.sh.position.y += 0.04 * P.shrug * k; }
    if (P.tap) { const L1 = H.legs[0], b = Math.max(0, Math.sin(T * 10)) * k * P.tap; L1.ank.rotation.x -= 0.4 * b; L1.knee.rotation.x += 0.05 * b; }
    if (P.stp) H.legs.forEach((Lg, i) => { const lift = Math.max(0, Math.sin(P.sb + i * PI)) * k * P.stp * 0.28; Lg.hip.rotation.x -= lift; Lg.knee.rotation.x += 2 * lift; Lg.ank.rotation.x -= lift; });
    if (P.kn) { const b = P.kn * k; H.legs.forEach(Lg => { Lg.hip.rotation.x -= b; Lg.knee.rotation.x += 2 * b; Lg.ank.rotation.x -= b; }); H.root.position.y -= 0.85 * (1 - Math.cos(b)); }
    if (P.bob) H.root.position.y += P.bob * k;
  }
  // the speech bubble over his head: every so often wherever he is, and every 9 s while you watch him face to face.
  // The jokes come off one shuffled deck that's kept between visits, so none repeats until all have been told.
  const Q = { t: 0, next: 0, text: '', shown: false, el: null, amb: 20 + Math.random() * 15, up: 0 };
  let QBAG = null;
  function nextQuip() {
    const all = DOG.QUIPS || ['...'];
    if (!QBAG) { QBAG = []; try { const s = JSON.parse(localStorage.getItem('dog.jokes') || 'null'); if (s && s.n === all.length && Array.isArray(s.left)) QBAG = s.left.filter(i => Number.isInteger(i) && i >= 0 && i < all.length); } catch (e) { /* private mode: deck lives for this visit */ } }
    if (!QBAG.length) { QBAG = all.map((_, i) => i); for (let i = QBAG.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [QBAG[i], QBAG[j]] = [QBAG[j], QBAG[i]]; } }
    const i = QBAG.pop();
    try { localStorage.setItem('dog.jokes', JSON.stringify({ n: all.length, left: QBAG })); } catch (e) { /* fine */ }
    return all[i];
  }
  function quipHide() { Q.shown = false; if (Q.el) Q.el.hidden = true; }
  function stopWatch() { watch = false; quipHide(); Q.amb = 26 + Math.random() * 18; }
  Scene.quip = () => { if (!watch) return null; Q.text = nextQuip(); Q.t = 0; Q.next = 0; return Q.text; };
  // where his head is on screen, or null when he's off screen or behind the camera
  function leadOnScreen() {
    const H = MISC.insp; if (!H || !O) return null;
    H.head.updateMatrixWorld(true);
    const p = H.head.getWorldPosition(V3(0, 0, 0)).add(V3(0, 0.2, 0)).project(K.camera);
    return p.z < 1 && Math.abs(p.x) < 0.92 && Math.abs(p.y) < 0.92 ? p : null;
  }
  function quipShow(text, mini) {
    if (!Q.el) { Q.el = document.createElement('div'); Q.el.className = 'quip lblAvoid'; Q.el.setAttribute('role', 'status'); Q.el.hidden = true; O.stage.appendChild(Q.el); }
    Q.text = text; Q.shown = true; Q.since = 0; Q.el.innerHTML = '';
    const b = document.createElement('b'); b.textContent = 'Maintenance Group Lead'; const sp = document.createElement('span'); sp.textContent = DOG.nm(Q.text);
    Q.el.append(b, sp); Q.el.classList.toggle('mini', !!mini); Q.el.hidden = false; Q.el.classList.remove('pop'); void Q.el.offsetWidth; Q.el.classList.add('pop');
  }
  function quipStep(dt) {
    if (watch) {
      Q.t += dt;
      if (Q.t >= Q.next && !Q.shown) quipShow(Q.text, false);
      if (!Q.shown) return;
      Q.since += dt;
      if (Q.el.lastChild && Q.el.lastChild.textContent !== DOG.nm(Q.text)) Q.el.lastChild.textContent = DOG.nm(Q.text);
      // a new one every 9 seconds while you stay
      if (Q.since > 9) { Q.text = nextQuip(); Q.since = 0; Q.el.classList.remove('pop'); void Q.el.offsetWidth; Q.el.classList.add('pop'); }
    } else {
      // round 8: wherever he is, every half minute or so, if you can see him
      if (Q.shown) { Q.since += dt; if (Q.since > 8 || !leadOnScreen()) { quipHide(); Q.amb = 24 + Math.random() * 22; } }
      else if ((Q.amb -= dt) <= 0) { if (leadOnScreen() && !document.hidden) quipShow(nextQuip(), true); else Q.amb = 3; }
      if (!Q.shown) return;
    }
    const p = leadOnScreen() || MISC.insp.head.getWorldPosition(V3(0, 0, 0)).add(V3(0, 0.2, 0)).project(K.camera), r = O.stage.getBoundingClientRect();
    const W = Q.el.offsetWidth, Hh = Q.el.offsetHeight, sx = (p.x * 0.5 + 0.5) * r.width, sy = (-p.y * 0.5 + 0.5) * r.height;
    const left = clamp(sx + (watch ? 36 : -W / 2 + 18), 8, r.width - W - 8), top = clamp(sy - Hh - 6, 8, r.height - Hh - 8);
    Q.el.style.left = left + 'px'; Q.el.style.top = top + 'px';
    Q.el.style.setProperty('--tx', clamp(sx - left, 14, W - 14) + 'px');
  }

  // ---------- hover and pick ----------
  const ray = typeof THREE !== 'undefined' ? new THREE.Raycaster() : null;
  let hov = null, hovAt = 0, tipT = 0;
  function hit(cx, cy) {
    const r = O.canvas.getBoundingClientRect();
    ray.setFromCamera({ x: (cx - r.left) / r.width * 2 - 1, y: -(cy - r.top) / r.height * 2 + 1 }, K.camera);
    let see = null;
    for (const h of ray.intersectObjects(HOV, false)) {
      if (!shown(h.object)) continue;
      const o = lblOf(h.object); if (!o) continue;
      if (h.object.userData.see) { see = see || o; continue; }
      return o;
    }
    return see;
  }
  function showTip(o, cx, cy) {
    const tip = O.tip;
    if (!o) { tip.hidden = true; return; }
    tip.textContent = DOG.nm(o.userData.lbl);
    if (o.userData.sub) { const sm = document.createElement('small'); sm.textContent = DOG.nm(o.userData.sub); tip.appendChild(sm); }
    tip.hidden = false;
    const sr = O.stage.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = cx - sr.left + 14, y = cy - sr.top - th - 8;
    if (x + tw > sr.width - 6) x = cx - sr.left - 14 - tw; if (y < 6) y = cy - sr.top + 18;
    tip.style.left = Math.max(6, x) + 'px'; tip.style.top = y + 'px';
  }
  function doHover() {
    if (!hov || !hov.dirty) return; const now = performance.now(); if (now - hovAt < 70) return;
    hovAt = now; hov.dirty = false; showTip(hit(hov.x, hov.y), hov.x, hov.y);
  }

  // ---------- public ----------
  Scene.init = function (o) {
    if (!DOG.K3 || typeof THREE === 'undefined') return false;
    K = DOG.K3; if (!K.init(o.canvas)) return false;
    O = o; L = DOG.Line.L; Line = DOG.Line; IO = DOG.IO;
    ({ V3, mk, RB, CAP, C, SPH, BX, at, lb, grp, merged, clamp, ease } = K);
    scene = K.scene;
    try {
      hall(); floor(); dogArea(); turntable(); st10(); zoneA(); conveyor(); zoneB(); bodyConveyor();
      Object.keys(Line.ROB).forEach(robot); feeders(); st50(); panelBench(); people(); rd01(); arcSetup(); cables(); labels(o.world); bubbles(); aquaDecor();
    } catch (e) { console.error('DOG scene build failed', e); return false; }
    scene.traverse(m => { if (m.isMesh && lblOf(m) && HOV.indexOf(m) < 0) HOV.push(m); });
    K.controls({
      canvas: o.canvas, tip: o.tip, zhint: o.zhint,
      hover: (x, y) => { hov = { x, y, dirty: true }; },
      pick: (x, y, type) => { const h = hit(x, y); showTip(h, x, y); o.onPick && o.onPick(h ? h.userData.key : null); if (type === 'touch') { clearTimeout(tipT); tipT = setTimeout(() => { o.tip.hidden = true; }, 2500); } },
      onPan: () => { follow = false; stopWatch(); if (close) lookEnd(true); },
      onTurn: () => { if (!close) mine = true; },
      onUser: () => Scene.stopTour()
    });
    new ResizeObserver(() => Scene.resize()).observe(o.stage);
    Scene.resize();
    const c = CAMS.line; K.setGoal({ t: V3(c.t[0], c.t[1], c.t[2]), r: camR(c), th: c.th + (portrait(c) ? PI / 2 : 0), ph: c.ph }, true);
    Scene.ok = true;
    return true;
  };
  // ---------- vibe: soap bubbles drifting up under the windows ----------
  const BUB = [];
  let vibe = true;
  function bubbles() {
    const mat = new THREE.SpriteMaterial({ map: K.bubT, transparent: true, depthWrite: false, opacity: 0.85, toneMapped: false });
    for (let i = 0; i < 34; i++) {
      const sp = new THREE.Sprite(mat), r = 0.14 + Math.random() * 0.3;
      sp.scale.set(r, r, r); sp.userData = { x: -12 + Math.random() * 22, z: -6 + Math.random() * 12, y: 2.4 + Math.random() * 4.6, v: 0.1 + Math.random() * 0.14, ph: Math.random() * 7, r };
      sp.raycast = () => {}; scene.add(sp); BUB.push(sp);
    }
  }
  function updBubbles(dt) {
    BUB.forEach(b => {
      b.visible = vibe; if (!vibe) return;
      const u = b.userData; u.y += u.v * dt; u.ph += dt * 0.7;
      if (u.y > 7.1) { u.y = 2.4; u.x = -12 + Math.random() * 22; u.z = -6 + Math.random() * 12; }
      b.position.set(u.x + 0.25 * Math.sin(u.ph), u.y, u.z + 0.25 * Math.cos(u.ph * 0.8));
      const k = Math.min(1, (u.y - 2.4) / 0.6, (7.1 - u.y) / 0.6); b.scale.setScalar(u.r * Math.max(0.05, k));
    });
  }
  Scene.vibe = on => { vibe = !!on; };
  let frameErr = 0;
  Scene.frame = function (sdt, dt, w, plc) {
    if (!Scene.ok) return;
    try { draw(sdt, dt, w, plc); } catch (e) { if (frameErr++ < 3) console.error('DOG scene frame', e); }
  };
  function draw(sdt, dt, w, plc) {
    if (w !== curW) { clearPools(); curW = w; }
    T += dt; RDT = dt;
    // Follow Nic: over his shoulder from behind, so he and what he's working on are both in view and nothing
    // he's facing (bench, panel, a fence) ends up between him and the camera. Swings around slowly as he turns.
    // Once the player turns the camera (mine), it stays at their angle and only moves along with him.
    if (close) closeStep(w);
    else if (follow) { const g = K.cam.goal; g.t.set(w.tech.x, 1.0, w.tech.z); if (!mine) { g.th += K.angd(followTh(w.tech), g.th) * Math.min(1, dt * 1.6); g.ph += (followPh(w.tech) - g.ph) * Math.min(1, dt * 2); } }
    else if (watch && w.lead) { const g = K.cam.goal, G = w.lead; g.t.set(G.x, 1.6, G.z); if (!mine) g.th += K.angd(G.ry, g.th) * Math.min(1, dt * 3); }
    if (tour) tourStep(w, dt);
    if (MISC.waveT > 0) MISC.waveT = Math.max(0, MISC.waveT - dt);
    K.camUpdate(dt);
    K.cutaway();
    updFade(dt);
    K.shadowFollow(K.cam.cur.t, K.cam.cur.r);
    poseAll(sdt, w, plc);
    MISC.tech.g.visible = !(close && Math.hypot(K.camera.position.x - w.tech.x, K.camera.position.z - w.tech.z) < 1.1);
    updBubbles(dt);
    if (ping.visible) { ping.userData.t += dt; const u = ping.userData.t / 2.4; ping.material.opacity = Math.max(0, 1 - u) * (0.6 + 0.4 * Math.sin(T * 10)); const s = 0.25 + 0.15 * Math.sin(T * 6); ping.scale.set(s, s, s); if (u >= 1) ping.visible = false; }
    K.renderer.render(scene, K.camera);
    quipStep(dt);
    K.drawLabels(O.stage, showLbl);
    doHover();
  }
  // everything that moves, without drawing. The motion checks call this through Scene.pose.
  function poseAll(sdt, w, plc) {
    SDT = sdt;
    syncPools(w);
    Object.keys(ROB).forEach(id => robPose(ROB[id], w.rob[id]));
    Object.keys(ROB).forEach(id => { const r = w.rob[id], m = ROB[id].cab; setLed(m, r.st === 'fault' ? RED : GREEN, r.st === 'fault' || r.st === 'idle' || Math.sin(T * 6) > -0.2, 2); });
    hose('Arm6'); hose('Arm7');
    poseRD(w);
    updTech(w, sdt);
    updDevices(w, sdt);
    updZones(w, sdt);
    updTerminals(w);
    updMisc(w, plc, sdt, sdt);
    arcs(w, sdt);
  }
  // narrow screens need the camera further back to show the same stretch of line
  // a tall phone screen turns the whole-line views 90 degrees so the line runs up the screen
  const portrait = c => !!c.fit && (K.camera.aspect || 1.5) < 0.85;
  function camR(c) {
    const a = K.camera.aspect || 1.5, vf = K.camera.fov * PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * a);
    if (c.fit) { const f = portrait(c) ? [c.fit[1], c.fit[0]] : c.fit; return Math.max(c.r * (portrait(c) ? 0.6 : 1), f[0] / 2 / Math.tan(hf / 2), f[1] / 2 / Math.tan(vf / 2)) * 1.04; }
    return a < 1.3 ? c.r * Math.pow(1.3 / a, 0.7) : c.r;
  }
  // inside a fence the camera looks down steeper, over the fence rails, and in through the gate opening
  const inFence = t => !!Line.INSIDE[t.spot || ''] || (t.path && t.path.length && !!Line.INSIDE[t.path[t.path.length - 1].k]);
  const followTh = t => t.ry + PI + (inFence(t) ? 0.12 : 0.45);
  const followPh = t => inFence(t) ? 0.5 : CAMS.tech.ph;
  Scene.view = function (name, snap) {
    const c = CAMS[name]; if (!c) return;
    close = null; closeTell();
    // round 11: turn the camera yourself and it stays at that angle, through Follow Nic and the Group Lead too.
    // Picking the view you're already on, or one of the fixed views, puts it back to the usual angle
    if ((name === 'tech' && follow) || (name === 'lead' && watch) || (name !== 'tech' && name !== 'lead')) mine = false;
    const keep = mine && curW ? { th: K.cam.goal.th, ph: K.cam.goal.ph } : null;
    follow = name === 'tech'; tour = name === 'tour' ? { i: -1, t: 99 } : null; K.cam.rate = tour ? 1.4 : name === 'lead' ? 2.6 : 6;
    if (name === 'lead') { if (!watch) quipHide(); watch = true; Q.t = 0; Q.next = 0.9; Q.text = nextQuip(); } else stopWatch();
    if (follow) MISC.waveT = 2.6;
    // round 8: he walks around, so face to face goes to wherever he is, in front of his face
    const G = name === 'lead' && curW && curW.lead;
    const t = follow && curW ? V3(curW.tech.x, 1.0, curW.tech.z) : G ? V3(G.x, 1.6, G.z) : V3(c.t[0], c.t[1], c.t[2]);
    const th = follow && curW ? K.cam.cur.th + K.angd(followTh(curW.tech), K.cam.cur.th) : G ? K.cam.cur.th + K.angd(G.ry, K.cam.cur.th) : c.th + (portrait(c) ? PI / 2 : 0);
    K.setGoal({ t, r: keep && G ? Math.max(camR(c), 2.4) : camR(c), th, ph: follow && curW ? followPh(curW.tech) : c.ph }, snap);
    if (keep) Object.assign(K.cam.goal, keep);
    Scene.onView && Scene.onView(name);
  };
  // ---------- round 11: Look zooms the camera in on the part, from about where Nic stands ----------
  // It checks a ring of angles and takes the clear one nearest to Nic's own line of sight, so nothing sits in front of the part.
  // If the trouble is further along (a cut cable), it slides over to it once he's had his look. Walking off, Back, or any view button ends it.
  let mine = false, close = null;
  const closeTell = () => Scene.onLook && Scene.onLook(close ? close.arg : null);
  function lookSpot(w, arg) {
    const T = L.TT, wp = o => { o.updateMatrixWorld(true); return o.getWorldPosition(V3(0, 0, 0)); };
    const pal = s => { const p = Line.palletPos(s); return { t: V3(p.x, p.y + 0.08, p.z), r: 1.15, phs: [0.6, 0.8, 0.4, 1.0] }; };
    if (arg === 'nest' || arg === 'weldnest') return { t: V3(T.x, 0.86, T.z + (arg === 'nest' ? 1 : -1) * T.nestOff), r: 1.15, phs: [0.65, 0.85, 0.45] };
    if (arg === 'pal30') return pal(L.CV.s30);
    if (arg === 'pal40') return pal(L.CV.s40);
    const io = IO.byTag[arg];
    if (io || arg === 'ZA_IO' || arg === 'ZB_IO') { // a terminal, or the whole row of them
      const B = MISC['tb' + (io ? io.drop : arg.slice(0, 2))], n = V3(0, 0, 1).applyQuaternion(B.g.getWorldQuaternion(new THREE.Quaternion())), bad = B.pts.find(p => w.links[p.tag].looseSig);
      const see = tag => B.g.localToWorld(B.at(tag).clone()), th = Math.atan2(n.x, n.z);
      return io ? { t: see(arg), r: 0.3, th: th + 0.25, ph: 1.3 } : { t: B.g.localToWorld(V3(-0.02, 1.2, 0.05)), r: 0.95, th, ph: 1.4, then: bad ? { t: see(bad.tag), r: 0.3, th: th + 0.3, ph: 1.3 } : null };
    }
    const D = DEV[arg]; if (!D) return null;
    const t = arg === 'LC-101' ? V3(T.x, 1.0, L.LC_Z) : wp(D.g), lk = D.p && w.links[D.p.tag];
    const o = { t, r: arg === 'LC-101' ? 2.2 : 0.36, phs: [1.15, 1.35, 0.9, 1.5, 0.6], face: D.dirt ? V3(0, 0, 1).applyQuaternion(D.g.getWorldQuaternion(new THREE.Quaternion())) : null };
    if (lk && !lk.cable && D.cut) { const a = wp(D.cut.children[2]), b = wp(D.cut.children[3]); o.then = { t: a.add(b).multiplyScalar(0.5), r: 0.3, phs: [0.9, 0.6, 1.15, 1.35] }; }
    return o;
  }
  // the clear angle nearest to Nic's line of sight. o.th set means the angle is already known
  function clearAngle(w, o) {
    if (o.th != null) return o;
    const t = o.t, nic = Math.atan2(w.tech.x - t.x, w.tech.z - t.z), skip = [MISC.tech.g, MISC.insp.g], c = V3(0, 0, 0), dir = V3(0, 0, 0), u = V3(0, 1, 0), side = V3(0, 0, 0);
    const walls = HOV.filter(m => m.isMesh && !m.userData.see && shown(m) && !skip.some(g => { for (let x = m; x; x = x.parent) if (x === g) return true; return false; }));
    let best = null;
    o.phs.forEach((ph, pi) => { for (let i = 0; i < 16; i++) {
      const th = nic + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * PI / 8;
      dir.set(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)); c.copy(t).addScaledVector(dir, o.r);
      if (c.y < 0.12) continue;
      // looking right down the barrel or at its back shows less than a three quarter view of the face
      const f = o.face ? Math.abs(dir.dot(o.face) - 0.5) * 1.6 : 0, base = f + Math.ceil(i / 2) * 0.12 + pi * 0.12;
      if (best && base >= best.s) continue;
      side.crossVectors(dir, u).normalize();
      let hits = 0;
      for (const [sx, sy] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12]]) {
        ray.set(c.clone().addScaledVector(side, sx * o.r), dir.clone().negate()); ray.far = o.r - Math.min(0.1, o.r * 0.25);
        if (sy) ray.ray.origin.y += sy * o.r;
        if (ray.intersectObjects(walls, false).length) hits += sx || sy ? 1 : 3;
      }
      ray.far = Infinity;
      const s1 = base + hits * 0.8;
      if (!best || s1 < best.s) best = { s: s1, th, ph };
    } });
    return { t, r: o.r, th: best.th, ph: best.ph };
  }
  const closeGo = o => { K.cam.rate = 4.5; K.setGoal(o); };
  Scene.look = function (arg) {
    if (!Scene.ok || !curW) return false;
    const o = lookSpot(curW, arg); if (!o) return false;
    if (tour) Scene.stopTour();
    const g = K.cam.goal, back = close ? close.back : { t: g.t.clone(), r: g.r, th: g.th, ph: g.ph, rate: K.cam.rate };
    close = { arg, back, then: o.then, w: curW };
    closeGo(clearAngle(curW, o)); closeTell();
    return true;
  };
  function closeStep(w) {
    if (close.w !== w || w.tech.path.length) return lookEnd();
    if (close.then && !w.tech.act) { const n = close.then; close.then = null; closeGo(clearAngle(w, n)); }
  }
  function lookEnd(stay) {
    if (!close) return;
    const b = close.back; close = null; K.cam.rate = b.rate;
    if (!stay) K.setGoal(b);
    closeTell();
  }
  Scene.lookEnd = () => lookEnd();
  // tour: glides between the busy spots on its own, any drag or zoom hands the camera back
  let tour = null;
  const TOUR = [
    w => ({ t: V3(w.dog.x, 0.4, w.dog.z), r: 5.2, ph: 0.62, th: -0.3 }),
    () => ({ c: 'za' }), () => ({ c: 'cv' }), () => ({ c: 'zb' }),
    w => { const d = w.pdogs.find(x => x.st === 'test' || x.st === 'walk'); return d ? { t: V3(d.x, 0.4, d.z), r: 4.6, ph: 0.66, th: 0.2 } : { c: 'st50' }; },
    () => ({ t: V3(8.3, 0.3, 1.7), r: 5.4, ph: 0.7, th: 0.1 }),
    w => ({ t: V3(w.tech.x, 1.0, w.tech.z), r: 5.0, ph: 0.64, th: 0.35 }),
    () => ({ c: 'line' })
  ];
  function tourStep(w, dt) {
    tour.t += dt; const g = K.cam.goal;
    if (tour.t > 9) {
      tour.t = 0; tour.i = (tour.i + 1) % TOUR.length;
      const s = TOUR[tour.i](w), c = s.c ? CAMS[s.c] : null;
      K.setGoal(c ? { t: V3(c.t[0], c.t[1], c.t[2]), r: camR(c), th: c.th + (portrait(c) ? PI / 2 : 0), ph: c.ph } : s);
    } else g.th += dt * 0.035;
  }
  Scene.stopTour = () => { if (tour) { tour = null; K.cam.rate = 6; Scene.onView && Scene.onView(null); } };

  // ---------- anything static between the camera and what it looks at fades out ----------
  let OCC = null;
  const OB = new THREE.Box3(), OB2 = new THREE.Box3(), ORAY = new THREE.Ray(), OHP = new THREE.Vector3(), ODIR = new THREE.Vector3(), OT = [];
  function occUnits() {
    const skip = new Set([K.dome]); Object.values(ROB).forEach(R => [R.g, R.tool, R.wr].forEach(x => skip.add(x)));
    ['rd', 'tech', 'insp', 'agv'].forEach(k => MISC[k] && skip.add(MISC[k].g)); K.walls.forEach(x => skip.add(x)); POOL.pallets.forEach(m => skip.add(m.g)); (MISC.hangs || []).forEach(x => skip.add(x));
    const under = o => { for (let x = o; x; x = x.parent) if (skip.has(x)) return true; return false; }, units = new Map();
    scene.traverse(o => {
      if (!o.isMesh || under(o)) return;
      if (o.geometry.type === 'PlaneGeometry' && o.geometry.parameters.width > 14) return;
      const root = lblOf(o) || o; if (!units.has(root)) units.set(root, []); units.get(root).push(o);
    });
    OCC = [...units.values()].map(meshes => ({ meshes, f: 0 }));
    for (let i = 0; i < 9; i++) OT.push(new THREE.Vector3());
  }
  function fadeMat(m, f) {
    const mt = m.material, b = mt.userData.f0 || (mt.userData.f0 = { op: mt.opacity, tr: mt.transparent, dw: mt.depthWrite });
    if (f > 0.02) { mt.transparent = true; mt.depthWrite = false; mt.opacity = b.op * (1 - 0.88 * f); }
    else if (mt.opacity !== b.op || mt.transparent !== b.tr) { mt.transparent = b.tr; mt.depthWrite = b.dw; mt.opacity = b.op; }
  }
  function updFade(dt) {
    if (!OCC) occUnits();
    const cam = K.camera.position, T0 = K.cam.cur.t, sp = clamp(K.cam.cur.r * 0.15, 0.6, 2.4), k = Math.min(1, dt * 8);
    OT[0].copy(T0); for (let i = 1; i < 9; i++) { const a = i * PI / 4; OT[i].set(T0.x + Math.cos(a) * sp, Math.max(0.2, T0.y), T0.z + Math.sin(a) * sp); }
    OCC.forEach(u => {
      OB.makeEmpty(); u.meshes.forEach(m => { if (m.visible) { OB2.setFromObject(m); OB.union(OB2); } });
      let hit = false;
      if (!OB.isEmpty() && OB.max.y > 0.9 && !OB.containsPoint(T0)) {
        for (const T of OT) {
          ODIR.copy(T).sub(cam); const D = ODIR.length(); ORAY.set(cam, ODIR.divideScalar(D));
          if (ORAY.intersectBox(OB, OHP) && OHP.distanceTo(cam) < D - 0.8) { hit = true; break; }
        }
      }
      const f0 = u.f; u.f += ((hit ? 1 : 0) - u.f) * k; if (u.f < 0.01) u.f = 0;
      if (u.f || f0) u.meshes.forEach(m => fadeMat(m, u.f));
    });
    // hanging zone signs get out of the way when the camera comes in close to them
    (MISC.hangs || []).forEach(g => {
      const d = Math.hypot(cam.x - g.position.x, cam.y - 3.4, cam.z - g.position.z), f = clamp((6.5 - d) / 2.5, 0, 1), f0 = g.userData.f || 0;
      g.userData.f = f0 + (f - f0) * k; if (g.userData.f < 0.01) g.userData.f = 0;
      if (g.userData.f || f0) g.children.forEach(m => m.isMesh && fadeMat(m, g.userData.f));
    });
  }

  Scene.labels = on => { showLbl = !!on; if (!showLbl) K.hideLabels(); };
  Scene.zoom = k => K.zoomBy(k);
  Scene.focusDev = function (dev) {
    const D = DEV[dev]; if (!D) return false;
    D.g.updateMatrixWorld(true); const p = D.g.getWorldPosition(V3(0, 0, 0));
    follow = false; stopWatch(); close = null; closeTell();
    const g = K.cam.goal; K.setGoal({ t: p, r: 2.2, th: g.th, ph: clamp(g.ph, 0.85, 1.2) });
    ping.position.copy(p); ping.visible = true; ping.userData.t = 0;
    return true;
  };
  Scene.reset = function () { clearPools(); curW = null; lookEnd(); };
  Scene.resize = function () {
    if (!K || !K.renderer) return;
    const w = O.stage.clientWidth, h = O.stage.clientHeight; if (!w || !h) return;
    K.renderer.setSize(w, h, false); K.camera.aspect = w / h; K.camera.updateProjectionMatrix();
  };
  Scene.debug = () => ({ DEV, ROB, MISC, HOV, POOL, K, ZN, BITS, WORK, AQ, nextBit, LEAD, LEAD_BITS, Q, get watch() { return watch; }, get close() { return close; }, get mine() { return mine; }, get OCC() { return OCC; } });
  Scene.pose = function (sdt, w, plc) { if (w !== curW) { clearPools(); curW = w; } T += sdt; RDT = sdt; poseAll(sdt, w, plc); scene.updateMatrixWorld(true); };
})(typeof window !== 'undefined' ? window : globalThis);
