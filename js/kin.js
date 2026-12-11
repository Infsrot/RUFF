// DOG arm kinematics, shared by the 3D scene and the motion checks.
// Each robot: base on the floor, pedestal, turret (yaw), shoulder and elbow (pitch), wrist, tool.
(function (root) {
  const DOG = root.DOG = root.DOG || {};
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // ped = pedestal height, L1 upper arm, L2 forearm, lt wrist to tool tip
  const RSPEC = {
    Arm1: { ped: 0.42, L1: 0.72, L2: 0.74, lt: 0.3 }, Arm2: { ped: 0.42, L1: 0.72, L2: 0.74, lt: 0.3 },
    Arm3: { ped: 0.42, L1: 0.8, L2: 0.78, lt: 0.2 },
    Arm4: { ped: 0.3, L1: 0.72, L2: 0.72, lt: 0.22 }, Arm5: { ped: 0.3, L1: 0.72, L2: 0.72, lt: 0.22 },
    Arm6: { ped: 0.55, L1: 0.8, L2: 0.78, lt: 0.24 }, Arm7: { ped: 0.55, L1: 0.8, L2: 0.78, lt: 0.24 }
  };
  const shY = id => 0.03 + RSPEC[id].ped + 0.4;
  // Tool direction for a robot at its TCP. a = tilt from straight down, yaw = heading of the tilt.
  function toolDir(tool, base, P, lp) {
    if (tool === 'torch') return { yaw: Math.atan2(P.x - base.x, P.z - base.z), a: 0.55 };
    if (tool === 'grip') return { yaw: (lp || 0) * PI / 2, a: (lp || 0) * PI / 2 };
    return { yaw: 0, a: 0 };
  }
  // Solve the arm. base {x,z}, P = TCP {x,y,z}. Elbow is always up.
  function arm(id, base, P, tool, lp) {
    const S0 = RSPEC[id], sy = shY(id), td = toolDir(tool, base, P, lp);
    const sa = Math.sin(td.a), TD = { x: Math.sin(td.yaw) * sa, y: -Math.cos(td.a), z: Math.cos(td.yaw) * sa };
    const W = { x: P.x - TD.x * S0.lt, y: P.y - TD.y * S0.lt, z: P.z - TD.z * S0.lt };
    const dx = W.x - base.x, dz = W.z - base.z, turret = Math.atan2(dx, dz);
    const rr = Math.hypot(dx, dz), h = W.y - sy, Dr = Math.hypot(rr, h), D = Math.min(Dr, S0.L1 + S0.L2 - 0.001);
    const aa = Math.atan2(h, rr), cb = clamp((S0.L1 * S0.L1 + D * D - S0.L2 * S0.L2) / (2 * S0.L1 * D), -1, 1), s = aa + Math.acos(cb);
    const ex = S0.L1 * Math.cos(s), ey = S0.L1 * Math.sin(s), f = Math.atan2(h - ey, rr - ex);
    const ux = Math.sin(turret), uz = Math.cos(turret);
    const S = { x: base.x, y: sy, z: base.z }, E = { x: base.x + ux * ex, y: sy + ey, z: base.z + uz * ex };
    // interior angle at the elbow: 180 = straight arm, small = folded back on itself
    const fold = PI - Math.abs(f - s);
    return { S, E, W, T: { x: P.x, y: P.y, z: P.z }, TD, turret, sh: s, el: f - s, a: td.a, tyaw: td.yaw, fold, reach: Dr <= S0.L1 + S0.L2 };
  }
  // distance from point p to segment ab
  function ptSeg(p, a, b) {
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, L2 = abx * abx + aby * aby + abz * abz;
    const t = L2 ? clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / L2, 0, 1) : 0;
    return Math.hypot(a.x + abx * t - p.x, a.y + aby * t - p.y, a.z + abz * t - p.z);
  }
  // closest distance between segments, sampled (good to about 1 cm for our arm lengths)
  function segSeg(a, b, c, d) {
    let m = Infinity;
    for (let i = 0; i <= 24; i++) { const t = i / 24, p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }; m = Math.min(m, ptSeg(p, c, d)); }
    for (let i = 0; i <= 24; i++) { const t = i / 24, p = { x: c.x + (d.x - c.x) * t, y: c.y + (d.y - c.y) * t, z: c.z + (d.z - c.z) * t }; m = Math.min(m, ptSeg(p, a, b)); }
    return m;
  }
  // distance from a point to an axis-aligned box {min:[..], max:[..]}
  function ptBox(p, B) {
    const dx = Math.max(B.min[0] - p.x, 0, p.x - B.max[0]), dy = Math.max(B.min[1] - p.y, 0, p.y - B.max[1]), dz = Math.max(B.min[2] - p.z, 0, p.z - B.max[2]);
    return Math.hypot(dx, dy, dz);
  }
  // does a capsule (segment ab, radius r) touch the box? sampled every 2 cm
  function segBox(a, b, B, r) {
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.02));
    for (let i = 0; i <= n; i++) { const t = i / n; if (ptBox({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }, B) < r) return true; }
    return false;
  }
  // distance from a point to an upright cylinder {cyl:[x, y0, z, y1, r]}
  function ptCyl(p, Cy) {
    const c = Cy.cyl, dxz = Math.max(0, Math.hypot(p.x - c[0], p.z - c[2]) - c[4]), dy = Math.max(c[1] - p.y, 0, p.y - c[3]);
    return Math.hypot(dxz, dy);
  }
  // capsule vs a shape (box or upright cylinder)
  function segShape(a, b, S, r) {
    const f = S.cyl ? ptCyl : ptBox, n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.02));
    for (let i = 0; i <= n; i++) { const t = i / n; if (f({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }, S) < r) return true; }
    return false;
  }
  // capsule radii of the drawn arm, from the scene's meshes
  const RAD = { up: 0.085, fore: 0.065, tool: 0.04 };
  DOG.Kin = { RSPEC, shY, toolDir, arm, ptSeg, segSeg, ptBox, segBox, ptCyl, segShape, RAD };
})(typeof window !== 'undefined' ? window : globalThis);
