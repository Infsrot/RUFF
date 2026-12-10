// DOG line model: turntable, robots, production dog, pallet conveyor, body conveyor,
// test pad, zones and the tech walking around. No drawing here, scene.js reads this state.
(function (root) {
  const DOG = root.DOG = root.DOG || {};
  const IO = DOG.IO;
  const PI = Math.PI;
  const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  const lerp = (a, b, u) => a + (b - a) * u;
  const V = (x, y, z) => ({ x, y, z });
  const angd = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  // ---------- layout (meters; x right, z toward the viewer, y up) ----------
  const L = {
    TT: { x: -5.6, z: 1.0, r: 1.0, top: 0.8, nestOff: 0.5 },
    SLOT: [-0.195, -0.065, 0.065, 0.195],
    LEG_LEN: 0.54,
    NEST_Y: 0.865,
    RACK: { x: -10.75, z: 2.4 },
    DOG_SPOTS: { CHG: [-10.0, 3.8, PI], RACK: [-9.88, 2.4, -PI / 2], LOAD: [-5.6, 2.52, PI], PED: [-4.2, 2.74, PI], MID: [-7.8, 2.62, 0] },
    // RD-01 walks behind the ST1 spot (Nic stands there at z 2.35) on its way to and from the load side
    DOG_VIA: { W: [-7.6, 2.95], E: [-6.2, 2.95] },
    PED: { x: -4.2, z: 2.08 },
    LC_Z: 2.06,
    CV: { x0: -6.4, x1: 2.9, z: -1.8, top: 0.78, bot: 0.36, drop: 0.5 },
    ST3_X: -5.6, PE_X: -0.6, ST4_X: 2.2, BUMP_X: -0.2,
    BC: { x: 3.6, z0: -4.6, nest: -1.8, end: 0.75, y: 0.81 },
    BODY_Y: 1.5, HIP_Y: 1.42, HIP_DX: 0.2, HIP_DZ: 0.26,
    PAD: { x: 3.6, z: 1.75 },
    HIRE: { x: 10.25, z: 1.6, dx: -1.0, max: 3, aisle: 2.4, door: [11.6, 2.2], sq: [7.82, 0.42, 10.76, 3.36] }, // slot 0 sits by the door, so the oldest dog walks straight out. sq = the taped square [x0, z0, x1, z1] (round 5: one square, no slot boxes)
    FEEDER: { BF1: { x: 6.25, z: -1.0 }, BF2: { x: 6.25, z: -2.6 } },
    ZONE_A: { x0: -8.6, x1: -2.4, z0: -2.6, z1: 1.0 },
    ZONE_B: { x0: 1.2, x1: 5.6, z0: -3.4, z1: 0.0 }
  };
  L.CV.Ltop = L.CV.x1 - L.CV.x0;
  L.CV.loop = 2 * L.CV.Ltop + 2 * L.CV.drop;
  L.CV.s30 = L.ST3_X - L.CV.x0; L.CV.s40 = L.ST4_X - L.CV.x0; L.CV.sPE = L.PE_X - L.CV.x0; L.CV.sBump = L.BUMP_X - L.CV.x0;
  // hip index: 0 front-left, 1 front-right, 2 back-left, 3 back-right. Dog faces +z so its left is +x.
  const HIP = [[+1, +1], [-1, +1], [+1, -1], [-1, -1]];
  const hipPos = (cz, h) => V(L.BC.x + HIP[h][0] * L.HIP_DX, L.HIP_Y, cz + HIP[h][1] * L.HIP_DZ);

  const ROB = {
    R1: { zone: 'A', base: [-6.8, 0.3], home: [-6.65, 1.35, 0.2], tool: 'torch', kind: 'weld', name: 'R1 weld robot' },
    R2: { zone: 'A', base: [-4.4, 0.3], home: [-4.55, 1.35, 0.2], tool: 'torch', kind: 'weld', name: 'R2 weld robot' },
    G1: { zone: 'A', base: [-5.6, -0.6], home: [-5.6, 1.4, -0.1], tool: 'rake', kind: 'grip', name: 'G1 gripper robot' },
    G2: { zone: 'B', base: [2.7, -0.85], home: [2.55, 1.45, -1.25], tool: 'grip', kind: 'grip', name: 'G2 gripper robot' },
    G3: { zone: 'B', base: [2.7, -2.75], home: [2.55, 1.45, -2.35], tool: 'grip', kind: 'grip', name: 'G3 gripper robot' },
    B1: { zone: 'B', base: [4.45, -0.95], home: [4.15, 1.68, -1.25], tool: 'nut', kind: 'bolt', name: 'B1 bolt robot' },
    B2: { zone: 'B', base: [4.45, -2.65], home: [4.15, 1.68, -2.35], tool: 'nut', kind: 'bolt', name: 'B2 bolt robot' }
  };

  // ---------- tech walking graph ----------
  // the aisle runs at z 3.6 past RD-01's stops (its tail reaches 3.16 at the start pedestal), 2.95 by the panel and bench,
  // and 3.4 past zone B and the test pad (a new dog turning at the top of the pad swings out to z 2.9)
  const SPOTS = {
    BENCH: [0.8, 3.3, 0], PANEL: [-1.0, 3.3, 0], ST1: [-6.9, 2.35, PI], LOTO_A: [-2.65, 1.62, PI], GATE_A: [-3.45, 1.62, PI],
    ZA_IO: [-1.85, 0.3, -PI / 2], IN_A: [-3.45, 0.45, PI], ST2: [-4.9, -0.4, -PI / 2 - 0.5], ST3: [-4.6, -1.15, -PI / 2 - 0.4],
    PE: [-0.6, -1.0, PI], ZB_IO: [0.62, -0.6, PI / 2], LOTO_B: [2.75, 0.62, PI], GATE_B: [1.95, 0.62, PI], IN_B: [1.95, -0.4, PI],
    ST4: [1.75, -1.1, PI / 2], ST5: [4.95, 1.6, -PI / 2], BF: [6.9, -1.8, -PI / 2]
  };
  const NODES = Object.assign({}, SPOTS, {
    a_m9: [-8.0, 3.6], a_ST10: [-6.9, 3.6], a_GA: [-3.45, 3.6], a_LA: [-2.65, 2.95], a_P: [-1.0, 2.95], a_B: [0.8, 2.95],
    a_GB: [1.95, 3.4], a_LB: [2.75, 3.4], a_50: [4.95, 3.4], a_R: [5.4, 3.4], r_1: [5.4, 0.75], r_2: [7.4, 0.75], M: [-1.0, 1.3], W_A: [-3.9, -0.45],
    // round 4: corners just off the fence ends, so a neighbor is a short hop and not a trip out to the aisle and back
    c_A: [-1.95, 1.55], c_B: [0.85, 0.5], m_2: [-0.1, 2.2], b_E: [1.95, 3.1]
  });
  // edges with a third item are gates: only open to Nic while that zone is locked out and its gate is open
  const EDGES = [['a_m9', 'a_ST10'], ['a_ST10', 'a_GA'], ['a_GA', 'a_LA'], ['a_LA', 'a_P'], ['a_P', 'a_B'], ['a_B', 'a_GB'], ['a_GB', 'a_LB'], ['a_LB', 'a_50'], ['a_50', 'a_R'],
    ['ST1', 'a_ST10'], ['GATE_A', 'a_GA'], ['LOTO_A', 'a_LA'], ['PANEL', 'a_P'], ['BENCH', 'a_B'], ['GATE_B', 'a_GB'], ['LOTO_B', 'a_LB'], ['ST5', 'a_50'],
    ['a_P', 'M'], ['M', 'ZA_IO'], ['M', 'PE'], ['M', 'ZB_IO'], ['a_R', 'r_1'], ['r_1', 'r_2'], ['r_2', 'BF'],
    // round 4 short cuts and a middle lane between the zones and the panel and bench
    ['LOTO_A', 'GATE_A'], ['LOTO_B', 'GATE_B'], ['LOTO_A', 'c_A'], ['c_A', 'ZA_IO'], ['c_A', 'M'], ['GATE_B', 'c_B'], ['c_B', 'ZB_IO'], ['c_B', 'PE'], ['c_B', 'M'],
    ['M', 'm_2'], ['m_2', 'PANEL'], ['m_2', 'BENCH'], ['m_2', 'c_B'], ['BENCH', 'b_E'], ['b_E', 'a_GB'], ['b_E', 'GATE_B'], ['PANEL', 'a_LA'], ['a_LA', 'c_A'], ['ZA_IO', 'PE'], ['PE', 'ZB_IO'],
    ['GATE_A', 'IN_A', 'A'], ['IN_A', 'W_A'], ['W_A', 'ST2'], ['W_A', 'ST3'], ['GATE_B', 'IN_B', 'B'], ['IN_B', 'ST4']];
  const INSIDE = { IN_A: 'A', ST2: 'A', ST3: 'A', W_A: 'A', IN_B: 'B', ST4: 'B' };
  function dijkstra(from, to, gateOK, cost) {
    const dist = {}, prev = {}, Q = new Set(Object.keys(NODES));
    Q.forEach(k => { dist[k] = Infinity; }); dist[from] = 0;
    while (Q.size) {
      let u = null; Q.forEach(k => { if (u === null || dist[k] < dist[u]) u = k; });
      if (dist[u] === Infinity) break;
      Q.delete(u);
      if (u === to) break;
      EDGES.forEach((e, i) => {
        let v = null; if (e[0] === u) v = e[1]; else if (e[1] === u) v = e[0];
        if (!v || !Q.has(v)) return;
        if (e[2] && !gateOK(e[2])) return;
        const d = edgeLen(e) * (cost ? cost[i] || 1 : 1);
        if (dist[u] + d < dist[v]) { dist[v] = dist[u] + d; prev[v] = u; }
      });
    }
    if (dist[to] === Infinity) return null;
    const p = []; for (let k = to; k; k = prev[k]) p.unshift(k);
    return p;
  }
  const edgeLen = e => Math.hypot(NODES[e[0]][0] - NODES[e[1]][0], NODES[e[0]][1] - NODES[e[1]][1]);
  const pathLen = p => p.slice(1).reduce((a, k, i) => a + Math.hypot(NODES[k][0] - NODES[p[i]][0], NODES[k][1] - NODES[p[i]][1]), 0);
  const edgeIdx = (a, b) => EDGES.findIndex(e => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a));
  // the shortest way, or with rnd given, a random pick among ways that are nearly as short (within 20% or 1 m),
  // so the same trip doesn't always look the same. Alternatives come from making each leg of the best way dearer in turn.
  function route(from, to, gateOK, rnd) {
    const best = dijkstra(from, to, gateOK);
    if (!best || !rnd || best.length < 3) return best;
    const lim = Math.max(pathLen(best) * 1.2, pathLen(best) + 1.0), opts = [best], key = p => p.join(' ');
    for (let i = 0; i < best.length - 1; i++) {
      const cost = []; cost[edgeIdx(best[i], best[i + 1])] = 4;
      const alt = dijkstra(from, to, gateOK, cost);
      if (alt && pathLen(alt) <= lim && !opts.some(o => key(o) === key(alt))) opts.push(alt);
    }
    return opts[Math.floor(rnd() * opts.length) % opts.length];
  }

  // ---------- create ----------
  let ids = 1;
  function create(opts) {
    opts = opts || {};
    const w = {
      t: 0, L, links: {}, legs: [], pallets: [], carriers: [], pdogs: [], bolts: [], log: [],
      tt: { ang: 0, vel: 0, pin: 1, sides: [[null, null, null, null], [null, null, null, null]] },
      zones: { A: zone(), B: zone() },
      rob: {}, out: {}, press: {}, counters: { violations: 0, trySkips: 0, swaps: 0, built: 0 },
      feeders: { BF1: { level: 1, last: 0 }, BF2: { level: 1, last: 0 } },
      pending: {}, intrude: { ST1: 0 }, bodySeq: 0, hireCount: 0
    };
    IO.points.forEach(p => { if (p.dir === 'I') w.links[p.tag] = IO.newLink(); });
    w.fuses = {}; ['F1', 'F2', 'F3', 'F11', 'F12', 'F13'].forEach(f => { w.fuses[f] = 1; });
    Object.keys(ROB).forEach(k => {
      const d = ROB[k];
      w.rob[k] = { id: k, zone: d.zone, kind: d.kind, tool: d.tool, name: d.name, base: { x: d.base[0], z: d.base[1] },
        homeP: V(d.home[0], d.home[1], d.home[2]), tcp: V(d.home[0], d.home[1], d.home[2]), st: 'idle', prev: null, path: [], mv: null,
        grip: 0, gripT: 0, arc: 0, lp: 0, spin: 0, carry: [], code: 0, msg: '', lastStart: 0, lastRel: 0, nose: 0, prog: 0, cycles: 0 };
    });
    [L.CV.s30, L.CV.s40, L.CV.Ltop + L.CV.drop + 2.0, L.CV.Ltop + L.CV.drop + 6.0].forEach(s => w.pallets.push({ id: ids++, s, slots: [null, null, null, null], bump: 0 }));
    newCarrier(w, L.BC.nest); newCarrier(w, L.BC.nest - 1.4);
    w.dog = { x: L.DOG_SPOTS.CHG[0], z: L.DOG_SPOTS.CHG[1], ry: L.DOG_SPOTS.CHG[2], v: 0, phase: 0, q: [], cur: null, tray: [], held: null,
      arm: { tip: V(0, 0, 0), from: null, to: null, el: 0, d: 0, grip: 0, stow: 1 }, state: 'idle', battery: 100, pressL: 0, pressR: 0, waitMsg: '', look: 0 };
    stowTip(w.dog); w.dog.arm.tip = Object.assign({}, w.dog.arm.stowP);
    w.tech = { x: SPOTS.BENCH[0], z: SPOTS.BENCH[1], ry: SPOTS.BENCH[2], v: 0, phase: 0, spot: 'BENCH', path: [], dest: 'BENCH', busy: 0, act: null, work: null, reach: 0 };
    return w;
  }
  function zone() { return { disc: 1, lock: 0, tag: 0, air: 1, airP: 90, gate: 1, tried: 0, estop: 0, lockedAt: 0 }; }
  function newLeg(w) { const g = { id: ids++, where: 'rack', p: V(0, 0, 0), rx: PI / 2, ry: 0, rz: 0, welded: 0, weldP: 0, crooked: 0, shifted: 0 }; w.legs.push(g); return g; }
  function newCarrier(w, z) {
    const b = { id: ++w.bodySeq, legs: [null, null, null, null], bolts: [0, 0, 0, 0, 0, 0, 0, 0] };
    w.carriers.push({ id: ids++, z, y: L.BC.y, body: b, state: 'run', t: 0 });
  }

  // ---------- helpers ----------
  const zonePower = (w, z) => { const Z = w.zones[z]; return !!(Z.disc && Z.gate && !Z.estop); };
  const zoneAir = (w, z) => w.zones[z].airP > 60;
  const ttFront = w => ((Math.round(w.tt.ang / PI) % 2) + 2) % 2;
  const ttInPos = w => Math.abs(angd(w.tt.ang, Math.round(w.tt.ang / PI) * PI)) < 0.03;
  function nestCenter(w, side) {
    const th = w.tt.ang + side * PI;
    return { x: L.TT.x + L.TT.nestOff * Math.sin(th), z: L.TT.z + L.TT.nestOff * Math.cos(th), th };
  }
  function slotPos(w, side, k) {
    const c = nestCenter(w, side), dx = L.SLOT[k];
    return { x: c.x + dx * Math.cos(c.th), y: L.NEST_Y, z: c.z - dx * Math.sin(c.th), th: c.th };
  }
  // slot on a side nearest a world x (used for fixed sensors and robots)
  function slotAtX(w, side, x) {
    let best = 0, bd = 9;
    for (let k = 0; k < 4; k++) { const p = slotPos(w, side, k), d = Math.abs(p.x - x); if (d < bd) { bd = d; best = k; } }
    return best;
  }
  function palletPos(s) {
    const C = L.CV; s = ((s % C.loop) + C.loop) % C.loop;
    if (s <= C.Ltop) return V(C.x0 + s, C.top, C.z);
    if (s <= C.Ltop + C.drop) return V(C.x1, lerp(C.top, C.bot, (s - C.Ltop) / C.drop), C.z);
    if (s <= 2 * C.Ltop + C.drop) return V(C.x1 - (s - C.Ltop - C.drop), C.bot, C.z);
    return V(C.x0, lerp(C.bot, C.top, (s - 2 * C.Ltop - C.drop) / C.drop), C.z);
  }
  const palletAt = (w, s0) => w.pallets.find(p => Math.abs(p.s - s0) < 0.03);
  const padBusy = w => w.pdogs.some(d => d.st !== 'line' && d.st !== 'leave' && Math.hypot(d.x - L.PAD.x, d.z - (L.PAD.z - 0.5)) < 1.25);
  const carrierAt = (w, z0) => w.carriers.find(c => c.state === 'run' && Math.abs(c.z - z0) < 0.03);
  function say(w, who, msg) { w.log.push({ t: w.t, who, msg }); if (w.log.length > 300) w.log.shift(); }

  // ---------- sensor truth: what each input device physically sees ----------
  function truth(w, tag) {
    const Z = w.zones, P = w.press;
    let m;
    if ((m = /^ST1_Leg(\d)_Seated$/.exec(tag))) {
      if (!ttInPos(w)) return false;
      const f = ttFront(w), k = slotAtX(w, f, L.TT.x + L.SLOT[m[1] - 1]);
      const g = w.tt.sides[f][k];
      return !!(g && !g.crooked);
    }
    if ((m = /^ST4_Leg(\d)_OnPal$/.exec(tag))) {
      const p = palletAt(w, L.CV.s40); const g = p && p.slots[m[1] - 1];
      return !!(g && !g.shifted);
    }
    switch (tag) {
      case 'ST1_StartPB_L': return !!(w.dog.pressL || P.ST1_L);
      case 'ST1_StartPB_R': return !!(w.dog.pressR || P.ST1_R);
      case 'ST1_LC_Clear': return !(w.intrude.ST1 || (w.dog.arm.reachLC));
      case 'TT_InPos': return ttInPos(w);
      case 'TT_Pin_In': return w.tt.pin > 0.95;
      case 'TT_Pin_Out': return w.tt.pin < 0.05;
      case 'ST2_Nest_PX': return ttInPos(w) && w.tt.sides[1 - ttFront(w)].some(x => x);
      case 'ST3_Pal_Pres': return !!palletAt(w, L.CV.s30);
      case 'ZA_Gate_Closed': return !!Z.A.gate;
      case 'ZA_Disc_On': return !!Z.A.disc;
      case 'ZA_Air_OK': return Z.A.airP > 75;
      case 'ZA_Safety_OK': return !!(Z.A.gate && !Z.A.estop);
      case 'ZB_Gate_Closed': return !!Z.B.gate;
      case 'ZB_Disc_On': return !!Z.B.disc;
      case 'ZB_Air_OK': return Z.B.airP > 75;
      case 'ZB_Safety_OK': return !!(Z.B.gate && !Z.B.estop);
      case 'CV_PE_Mid': return w.pallets.some(p => p.s > L.CV.sPE - 0.3 && p.s < L.CV.sPE + 0.3);
      case 'CV_OL_OK': return !w.cvTripped;
      case 'ST4_Pal_Pres': return !!palletAt(w, L.CV.s40);
      case 'ST4_Body_Pres': { const c = carrierAt(w, L.BC.nest); return !!(c && c.body); }
      case 'ST4_Clamped': return (w.clamp || 0) > 0.95 && !!carrierAt(w, L.BC.nest);
      case 'ST4_Unclamped': return (w.clamp || 0) < 0.05;
      case 'B1_BoltAtNose': return !!w.rob.B1.nose;
      case 'B2_BoltAtNose': return !!w.rob.B2.nose;
      case 'BF1_Level_OK': return w.feeders.BF1.level > 0.1;
      case 'BF2_Level_OK': return w.feeders.BF2.level > 0.1;
      case 'ST5_Dog_Pres': {
        const c = carrierAt(w, L.BC.end);
        if (c && c.body) return true;
        // a released dog still blocks the beam until it has walked clear of the pad
        return padBusy(w);
      }
      case 'ST5_Test_OK': return w.pdogs.some(d => d.st === 'ready');
    }
    return false;
  }
  function inputs(w, plc) {
    w.chain = {};
    IO.points.forEach(p => {
      if (p.dir !== 'I') return;
      const tgt = truth(w, p.tag);
      const v = IO.chain(p, w.links[p.tag], tgt, w.fuses[p.fuse] !== 0);
      v.target = tgt;
      w.chain[p.tag] = v;
      plc.io[p.addr] = v.moduleIn;
    });
  }
  function outputs(w, plc) {
    IO.points.forEach(p => { if (p.dir === 'O') w.out[p.tag] = plc.get(p.addr) ? 1 : 0; });
  }

  // ---------- turntable ----------
  function turntable(w, dt) {
    const T = w.tt, o = w.out, pw = zonePower(w, 'A'), air = zoneAir(w, 'A');
    // lock pin: solenoid pulls it out, spring pushes it in. It only drops in at a stop.
    if (o.TT_Unlock_Sol && air) T.pin = Math.max(0, T.pin - dt / 0.35);
    else {
      const tgt = ttInPos(w) ? 1 : 0.3;
      T.pin = T.pin < tgt ? Math.min(tgt, T.pin + dt / 0.3) : Math.max(tgt, T.pin - dt / 0.3);
    }
    const run = o.TT_Run && pw && T.pin < 0.05;
    const k0 = Math.floor(T.ang / PI + 1e-6), u = T.ang / PI - k0;
    if (run) {
      const sp = 1.05 * (0.12 + 0.88 * Math.sin(PI * Math.min(1, Math.max(0, u))));
      T.vel += (sp - T.vel) * Math.min(1, dt * 8);
      T.ang += T.vel * dt;
    } else {
      // settles into the nearest stop if close, otherwise coasts down
      const near = Math.round(T.ang / PI) * PI, d = angd(near, T.ang);
      if (Math.abs(d) < 0.3) { T.vel = 0; T.ang += d * Math.min(1, dt * 6); }
      else { T.vel = Math.max(0, T.vel - dt * 3); T.ang += T.vel * dt; }
    }
    if (T.ang > 4 * PI) T.ang -= 4 * PI;
    // legs riding the table
    for (let s = 0; s < 2; s++) for (let k = 0; k < 4; k++) {
      const g = T.sides[s][k]; if (!g) continue;
      const p = slotPos(w, s, k);
      g.p.x = p.x; g.p.z = p.z; g.p.y = L.NEST_Y + (g.crooked ? 0.035 : 0);
      g.rx = PI / 2 - (g.crooked ? 0.22 : 0); g.ry = p.th; g.rz = g.crooked ? 0.12 : 0;
    }
  }

  // ---------- conveyors ----------
  function conveyor(w, dt) {
    const C = L.CV, run = w.out.CV_Run && !w.cvTripped;
    w.cvMove = run ? (w.cvMove || 0) + dt : w.cvMove || 0;
    const ord = w.pallets.slice().sort((a, b) => b.s - a.s);
    for (let pass = 0; pass < 2; pass++) ord.forEach(p => {
      if (!run || pass) return;
      const top = p.s < C.Ltop, vel = top ? 0.5 : (p.s < C.Ltop + C.drop || p.s > 2 * C.Ltop + C.drop ? 0.35 : 0.8);
      let ns = p.s + vel * dt;
      // pallet stops: block pallets arriving from behind
      if (p.s <= C.s30 + 1e-6 && ns > C.s30 && !w.out.ST3_Stop_Down) ns = C.s30;
      if (p.s <= C.s40 + 1e-6 && ns > C.s40 && !w.out.ST4_Stop_Down) ns = C.s40;
      // spacing to the pallet ahead (loop distance)
      w.pallets.forEach(q => {
        if (q === p) return;
        let gap = q.s - p.s; if (gap < 0) gap += C.loop;
        if (gap > 0 && gap < 2) { const lim = p.s + gap - 0.68; if (ns > lim) ns = Math.max(p.s, lim); }
      });
      // bump at the transfer plate between the zones
      if (p.s < C.sBump && ns >= C.sBump) {
        p.bump = 1;
        if (w.pending.bumpy && p.slots.some(x => x)) {
          const filled = [0, 1, 2, 3].filter(k => p.slots[k]);
          const k = filled[Math.floor(w.pending.bumpy.r * filled.length) % filled.length];
          p.slots[k].shifted = 1; w.pending.bumpy = null; w.faultHit && w.faultHit('bumpy', { pallet: p.id, slot: k });
        }
      }
      p.s = ns >= C.loop ? ns - C.loop : ns;
    });
    w.pallets.forEach(p => {
      p.bump = Math.max(0, p.bump - dt * 2.5);
      const P = palletPos(p.s); p.p = P;
      p.slots.forEach((g, k) => {
        if (!g) return;
        g.p.x = P.x + L.SLOT[k] + (g.shifted ? 0.045 : 0); g.p.y = P.y + 0.07 + (g.shifted ? 0.02 : 0) + p.bump * 0.01 * Math.sin(w.t * 40); g.p.z = P.z + (g.shifted ? 0.05 : 0);
        g.rx = PI / 2; g.ry = g.shifted ? 0.32 : 0; g.rz = 0;
      });
    });
    // body conveyor
    const brun = w.out.BC_Run && zonePower(w, 'B');
    const cs = w.carriers.slice().sort((a, b) => b.z - a.z);
    cs.forEach(c => {
      if (c.state === 'gone') { c.t += dt; c.y = L.BC.y - Math.min(0.5, c.t * 0.4); return; }
      if (!brun) return;
      let nz = c.z + 0.5 * dt;
      if (c.z <= L.BC.nest + 1e-6 && nz > L.BC.nest && !w.out.BC_Nest_Stop_Down) nz = L.BC.nest;
      if (nz > L.BC.end) nz = L.BC.end;
      // the end stop stays up while the test pad is busy, so the next body waits until the last dog has walked clear
      if (c.z < L.BC.end - 0.6 + 1e-6 && nz > L.BC.end - 0.6 && padBusy(w)) nz = Math.max(c.z, L.BC.end - 0.6);
      cs.forEach(q => { if (q !== c && q.state === 'run' && q.z > c.z && nz > q.z - 1.35) nz = Math.max(c.z, q.z - 1.35); });
      c.z = nz;
    });
    w.carriers = w.carriers.filter(c => !(c.state === 'gone' && c.t > 1.4));
    const back = w.carriers.filter(c => c.state === 'run').reduce((m, c) => Math.min(m, c.z), 9);
    if (brun && back > L.BC.z0 + 1.0 && w.carriers.length < 4) newCarrier(w, L.BC.z0);
    // legs on bodies follow their carrier
    w.carriers.forEach(c => c.body && c.body.legs.forEach((g, h) => {
      if (!g) return; const hp = hipPos(c.z, h);
      g.p.x = hp.x; g.p.y = hp.y - L.LEG_LEN / 2 + 0.0 + (c.y - L.BC.y); g.p.z = hp.z; g.rx = 0; g.ry = 0; g.rz = 0;
    }));
    // clamp
    const air = zoneAir(w, 'B');
    w.clamp = w.clamp || 0;
    if (w.out.ST4_Clamp_Sol && air) w.clamp = Math.min(1, w.clamp + dt / 0.4); else if (!w.out.ST4_Clamp_Sol && air) w.clamp = Math.max(0, w.clamp - dt / 0.4);
    // bowl feeders: one bolt per rising edge of the feed output
    ['BF1', 'BF2'].forEach((f, i) => {
      const F = w.feeders[f], on = w.out[f + '_Feed'] && zoneAir(w, 'B');
      if (on && !F.last && F.level > 0.1) w.bolts.push({ id: ids++, f, rob: i ? 'B2' : 'B1', t: 0, where: 'tube' });
      F.last = on ? 1 : 0;
    });
    w.bolts.forEach(b => {
      if (b.where !== 'tube') return;
      b.t += dt / 0.9;
      if (b.t >= 1) { b.where = 'nose'; w.rob[b.rob].nose = 1; w.rob[b.rob].noseBolt = b; }
    });
    w.bolts = w.bolts.filter(b => b.where !== 'gone');
  }

  // ---------- robots ----------
  const DUMMY = { Cmd_Start: 0, Cmd_Prog: 0, Cmd_Release: 0, Cmd_Reset: 0 };
  function refuse(w, r, code, msg) { r.st = 'fault'; r.prev = 'idle'; r.path = []; r.mv = null; r.code = code; r.msg = msg; say(w, r.id, msg); }
  function buildProg(w, r, prog) {
    const M = (x, y, z, d, o) => Object.assign({ p: V(x, y, z), d }, o || {});
    const H = r.homeP, path = [];
    const locked = ttInPos(w) && w.tt.pin > 0.95 && Math.abs(w.tt.vel) < 0.01;
    if (r.kind === 'weld') {
      if (prog !== 1) return refuse(w, r, 19, `Program ${prog} is not taught on ${r.id}. Only program 1 (weld 2 knee brackets).`);
      if (!locked) return refuse(w, r, 11, `${r.id} will not weld: turntable is not locked at a stop.`);
      const back = 1 - ttFront(w), left = r.id === 'R1';
      const ks = [0, 1, 2, 3].filter(k => { const p = slotPos(w, back, k); return left ? p.x < L.TT.x : p.x > L.TT.x; })
        .sort((a, b) => left ? slotPos(w, back, a).x - slotPos(w, back, b).x : slotPos(w, back, b).x - slotPos(w, back, a).x);
      const legs = ks.map(k => w.tt.sides[back][k]).filter(Boolean);
      if (!legs.length) return refuse(w, r, 12, `${r.id} will not weld: no legs at the weld nest.`);
      const sl = left ? 1 : 1.12;
      legs.forEach(g => {
        const x = g.p.x, z = g.p.z, y = g.p.y + 0.06;
        path.push(M(x, y + 0.24, z - 0.05, 1.1 * sl), M(x, y, z - 0.045, 0.6 * sl),
          M(x, y, z + 0.045, 2.2, { arc: 1, leg: g, on: () => { g.welded = 1; g.weldP = 1; } }), M(x, y + 0.2, z + 0.05, 0.5));
      });
      path.push(M(H.x, H.y, H.z, 1.3 * sl));
    } else if (r.id === 'G1') {
      if (prog !== 1) return refuse(w, r, 29, `Program ${prog} is not taught on G1. Only program 1 (nest to pallet).`);
      if (!locked) return refuse(w, r, 21, 'G1 will not pick: turntable is not locked at a stop.');
      const back = 1 - ttFront(w), nc = nestCenter(w, back);
      if (!w.tt.sides[back].some(x => x)) return refuse(w, r, 22, 'G1 will not pick: nothing in the weld side nest.');
      const pal = palletAt(w, L.CV.s30);
      if (!pal) return refuse(w, r, 23, 'G1 will not place: no pallet at the ST3 stop.');
      if (pal.slots.some(x => x)) return refuse(w, r, 24, 'G1 will not place: the pallet at ST3 already has legs on it.');
      const pp = palletPos(L.CV.s30), gy = L.NEST_Y + 0.07, py = pp.y + 0.14;
      path.push(M(nc.x, 1.2, nc.z, 1.3), M(nc.x, gy, nc.z, 0.6),
        M(nc.x, gy, nc.z, 0.4, { g: 1, on: () => {
          const side = w.tt.sides[back];
          r.carry = [];
          for (let k = 0; k < 4; k++) {
            const g = side[k]; if (!g) continue;
            const sp = slotPos(w, back, k);
            g.where = 'rob'; g.off = { x: sp.x - nc.x, y: g.p.y - gy, z: sp.z - nc.z }; g.rx = PI / 2; g.ry = 0; r.carry.push(g); side[k] = null;
          }
        } }),
        M(nc.x, 1.25, nc.z, 0.6), M(pp.x, 1.25, pp.z, 1.6), M(pp.x, py, pp.z, 0.6),
        M(pp.x, py, pp.z, 0.4, { g: 0, on: () => {
          const pal2 = palletAt(w, L.CV.s30);
          r.carry.forEach(g => {
            let k = 0, bd = 9; L.SLOT.forEach((dx, j) => { const d = Math.abs(dx - g.off.x); if (d < bd && !(pal2 && pal2.slots[j])) { bd = d; k = j; } });
            if (pal2) { pal2.slots[k] = g; g.where = 'pal'; } else { g.where = 'floor'; g.p.y = 0.03; }
          });
          r.carry = [];
        } }), M(pp.x, 1.2, pp.z, 0.5), M(H.x, H.y, H.z, 1.2));
    } else if (r.id === 'G2' || r.id === 'G3') {
      if (prog !== 1 && prog !== 2) return refuse(w, r, 43, `Program ${prog} is not taught on ${r.id}. Program 1 = left leg, 2 = right leg.`);
      const c = carrierAt(w, L.BC.nest);
      if (!c || !c.body) return refuse(w, r, 44, `${r.id} will not present: no body at the nest.`);
      if (w.clamp < 0.95) return refuse(w, r, 42, `${r.id} will not present: body is not clamped.`);
      const slot = (r.id === 'G2' ? 0 : 2) + (prog - 1), hip = slot;
      const pal = palletAt(w, L.CV.s40), g = pal && pal.slots[slot];
      if (!g) return refuse(w, r, 41, `${r.id} will not pick: no leg in pallet slot ${slot + 1}.`);
      if (c.body.legs[hip]) return refuse(w, r, 45, `${r.id} will not present: hip ${hip + 1} already has a leg.`);
      const pp = palletPos(L.CV.s40), lx = pp.x + L.SLOT[slot], hp = hipPos(c.z, hip), gy = pp.y + 0.14;
      const ty = hp.y - L.LEG_LEN / 2 + 0.06;
      // the leg hangs almost to the rollers under the hip, so it comes in from the robot's side of the body, not from below
      const side = Math.sign(r.base.z - c.z) || 1;
      path.push(M(lx, 1.15, pp.z, 1.2), M(lx, gy, pp.z, 0.5),
        M(lx, gy, pp.z, 0.35, { g: 1, on: () => { pal.slots[slot] = null; g.where = 'rob'; g.off = { x: 0, y: -0.07, z: 0 }; r.carry = [g]; r.hip = hip; } }),
        M(lx, 1.3, pp.z, 0.6), M(hp.x, 1.5, hp.z + side * 0.24, 1.5, { lp: 1 }), M(hp.x, ty - 0.02, hp.z + side * 0.24, 0.6, { lp: 1 }), M(hp.x, ty, hp.z, 0.6, { lp: 1 }));
      r.hipP = hp; r.hold = 1;
    } else if (r.kind === 'bolt') {
      if (prog < 1 || prog > 4) return refuse(w, r, 39, `Program ${prog} is not taught on ${r.id}. Programs 1 to 4, one per bolt.`);
      if (!r.nose) return refuse(w, r, 31, `${r.id} will not drive: no bolt in the nose.`);
      const pair = Math.ceil(prog / 2), bolt = (prog - 1) % 2, hip = (r.id === 'B1' ? 0 : 2) + (pair - 1);
      const gr = w.rob[r.id === 'B1' ? 'G2' : 'G3'];
      const c = carrierAt(w, L.BC.nest);
      if (!c || gr.st !== 'done' || gr.hip !== hip) return refuse(w, r, 32, `${r.id} will not drive: no leg held at hip ${hip + 1}.`);
      const hp = hipPos(c.z, hip), bz = hp.z + (bolt ? 0.035 : -0.035), by = hp.y + 0.02;
      path.push(M(hp.x, by + 0.2, bz, 1.0), M(hp.x, by + 0.045, bz, 0.4),
        M(hp.x, by + 0.02, bz, 1.1, { spin: 1, start: () => { r.nose = 0; if (r.noseBolt) { r.noseBolt.where = 'gone'; r.noseBolt = null; } c.body.bolts[hip * 2 + bolt] = 1; },
          on: () => { c.body.bolts[hip * 2 + bolt] = 2; } }),
        M(hp.x, by + 0.2, bz, 0.4), M(H.x, H.y, H.z, 0.9));
    }
    r.path = path; r.st = 'run'; r.prog = prog; r.code = 0; r.msg = '';
  }
  function releaseProg(w, r) {
    const M = (x, y, z, d, o) => Object.assign({ p: V(x, y, z), d }, o || {});
    const t = r.tcp, H = r.homeP, side = Math.sign(r.base.z - t.z) || 1;
    r.path = [M(t.x, t.y, t.z, 0.35, { g: 0, on: () => {
      const c = carrierAt(w, L.BC.nest);
      r.carry.forEach(g => { if (c && c.body && !c.body.legs[r.hip]) { c.body.legs[r.hip] = g; g.where = 'body'; } else { g.where = 'floor'; g.p.y = 0.03; } });
      r.carry = []; r.hold = 0; r.hip = null;
    } }), M(t.x, t.y - 0.02, t.z + side * 0.26, 0.6), M(t.x, 1.3, t.z + side * 0.3, 0.6, { lp: 0 }), M(H.x, H.y, H.z, 0.9, { lp: 0 })];
    r.st = 'ret';
  }
  function robot(w, r, dt, plc) {
    const io = (plc && plc.v[r.id]) || DUMMY, pw = zonePower(w, r.zone);
    if (!pw && r.st !== 'fault') { r.prev = r.st; r.st = 'fault'; r.code = 1; r.msg = `Servo power off. Zone ${r.zone} safety circuit open or disconnect off.`; }
    if (io.Cmd_Reset && r.st === 'fault' && pw) { r.st = r.prev || 'idle'; r.prev = null; r.code = 0; r.msg = ''; if (r.st === 'idle' && !near(r.tcp, r.homeP)) r.path = [{ p: Object.assign({}, r.homeP), d: 1.5 }], r.st = 'ret'; }
    const start = io.Cmd_Start ? 1 : 0, rel = io.Cmd_Release ? 1 : 0;
    if (r.st === 'idle' && start && !r.lastStart) buildProg(w, r, io.Cmd_Prog | 0);
    else if (r.st === 'done' && r.kind !== 'grip' && !start) r.st = 'idle';
    else if (r.st === 'done' && r.hold && rel && !r.lastRel) releaseProg(w, r);
    else if (r.st === 'done' && r.id === 'G1' && !start) r.st = 'idle';
    r.lastStart = start; r.lastRel = rel;
    const moving = (r.st === 'run' && start) || r.st === 'ret';
    if (moving) {
      if (!r.mv && r.path.length) { r.mv = r.path.shift(); r.el = 0; r.from = Object.assign({}, r.tcp); r.lpFrom = r.lp; if (r.mv.g != null) r.gripT = r.mv.g; if (r.mv.start) r.mv.start(); }
      if (r.mv) {
        r.el += dt;
        const u = ease(r.el / r.mv.d);
        r.tcp.x = lerp(r.from.x, r.mv.p.x, u); r.tcp.y = lerp(r.from.y, r.mv.p.y, u); r.tcp.z = lerp(r.from.z, r.mv.p.z, u);
        if (r.mv.lp != null) r.lp = lerp(r.lpFrom, r.mv.lp, u);
        r.arc = r.mv.arc ? 1 : 0; r.spinning = r.mv.spin ? 1 : 0;
        if (r.mv.arc && r.mv.leg) r.mv.leg.weldP = Math.max(r.mv.leg.weldP, r.el / r.mv.d);
        if (r.el >= r.mv.d) { const f = r.mv.on; r.mv = null; if (f) f(); }
      }
      if (!r.mv && !r.path.length) {
        r.arc = 0; r.spinning = 0;
        if (r.st === 'ret') r.st = 'idle';
        else { r.st = 'done'; r.cycles++; }
      }
    } else { r.arc = 0; r.spinning = 0; }
    if (r.spinning) r.spin += dt * 30;
    r.grip += Math.sign(r.gripT - r.grip) * Math.min(Math.abs(r.gripT - r.grip), dt / 0.3);
    r.carry.forEach(g => {
      g.p.x = r.tcp.x + g.off.x; g.p.y = r.tcp.y + g.off.y; g.p.z = r.tcp.z + g.off.z;
      g.rx = PI / 2 * (1 - r.lp); g.ry = 0; g.rz = 0;
    });
    if (plc && plc.v[r.id]) {
      const s = plc.v[r.id];
      s.Sts_Home = r.st === 'idle' && near(r.tcp, r.homeP) ? 1 : 0;
      s.Sts_Busy = r.st === 'run' || r.st === 'ret' ? 1 : 0;
      s.Sts_Done = r.st === 'done' ? 1 : 0;
      s.Sts_Fault = r.st === 'fault' ? 1 : 0;
      s.Sts_Code = r.code;
    }
  }
  const near = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 0.02;

  // ---------- RD-01, the production dog ----------
  function stowTip(d) {
    const c = Math.cos(d.ry), s = Math.sin(d.ry), lx = 0, lz = 0.40;
    d.arm.stowP = V(d.x + lx * c + lz * s, 0.86, d.z - lx * s + lz * c);
  }
  function trayPos(d, i) {
    const c = Math.cos(d.ry), s = Math.sin(d.ry), lx = -0.09 + i * 0.06, lz = -0.06;
    return V(d.x + lx * c + lz * s, 0.69, d.z - lx * s + lz * c);
  }
  function dogPlan(w) {
    const d = w.dog, S = L.DOG_SPOTS, q = d.q;
    const walk = k => q.push({ t: 'walk', to: S[k] });
    const via = k => q.push({ t: 'walk', to: L.DOG_VIA[k].concat([null]), via: 1 });
    if (d.tray.length === 0) {
      walk('RACK');
      for (let i = 0; i < 4; i++) {
        q.push({ t: 'arm', tip: () => V(L.RACK.x + 0.32, 0.62 + (i % 2) * 0.14, L.RACK.z - 0.18 + i * 0.12), d: 0.7 });
        q.push({ t: 'do', fn: () => { const g = newLeg(w); g.where = 'dogarm'; d.held = g; } });
        q.push({ t: 'arm', tip: () => trayPos(d, i), d: 0.7 });
        q.push({ t: 'do', fn: () => { d.held.where = 'tray'; d.tray.push(d.held); d.held = null; } });
      }
      q.push({ t: 'stow' });
    }
    if (d.x < L.DOG_VIA.W[0]) { via('W'); via('E'); }
    walk('LOAD');
    const frontFull = () => w.tt.sides[ttFront(w)].every(x => x), frontEmpty = () => w.tt.sides[ttFront(w)].every(x => !x);
    q.push({ t: 'wait', why: 'waiting for the green load lamp', until: () => w.out.ST1_LoadOK_Lamp && ttInPos(w) && w.tt.pin > 0.95 && (frontEmpty() || frontFull()) });
    // nest already full (start got missed while the line was stopped): skip loading, just press start again
    q.push({ t: 'do', fn: () => { if (frontFull()) d.q = d.q.filter(x => !x.load); } });
    for (let i = 0; i < 4; i++) {
      q.push({ t: 'arm', load: 1, tip: () => trayPos(d, 3 - i), d: 0.55 });
      q.push({ t: 'do', load: 1, fn: () => { d.held = d.tray.pop(); d.held.where = 'dogarm'; } });
      q.push({ t: 'arm', load: 1, tip: () => { const sp = slotPos(w, ttFront(w), i); return V(sp.x, L.NEST_Y + 0.09, sp.z); }, d: 0.8, lc: 1 });
      q.push({ t: 'arm', load: 1, tip: () => { const sp = slotPos(w, ttFront(w), i); return V(sp.x, L.NEST_Y + 0.02, sp.z); }, d: 0.3, lc: 1 });
      q.push({ t: 'do', load: 1, fn: () => {
        const f = ttFront(w), g = d.held; d.held = null;
        g.where = 'nest'; w.tt.sides[f][i] = g;
        if (w.pending.misload && w.pending.misload.slot === i) { g.crooked = 1; w.pending.misload = null; w.faultHit && w.faultHit('misload', { slot: i }); }
      } });
    }
    q.push({ t: 'stow' });
    walk('PED');
    q.push({ t: 'arm', tip: () => V(L.PED.x - 0.12, 0.5, L.PED.z + 0.06), d: 0.6 });
    q.push({ t: 'press', d: 0.6 });
    q.push({ t: 'stow' });
    via('E'); via('W'); walk('CHG');
    q.push({ t: 'wait', why: 'charging', until: () => true, d: 1.5 });
  }
  function dogStep(w, dt, plc) {
    const d = w.dog, hold = plc && plc.v.HMI_DogHold;
    if (!d.cur && !d.q.length) dogPlan(w);
    if (!d.cur) {
      if (hold) { d.state = 'held'; d.v = Math.max(0, d.v - dt * 2); return dogPose(w, dt); }
      d.cur = d.q.shift(); d.el = 0;
      const a = d.cur;
      if (a.t === 'arm') { d.arm.from = Object.assign({}, d.arm.tip); d.arm.to = a.tip(); d.arm.stow = 0; }
      if (a.t === 'stow') { d.arm.from = Object.assign({}, d.arm.tip); stowTip(d); d.arm.to = Object.assign({}, d.arm.stowP); a.d = 0.5; }
    }
    // HOLD DOG also stops it while it stands waiting, so a dog parked at the nest can't lock the tech out
    if (hold && d.cur.t === 'wait') { d.state = 'held'; d.waitMsg = ''; d.v = Math.max(0, d.v - dt * 2); return dogPose(w, dt); }
    const a = d.cur; d.el += dt; d.state = a.t;
    d.arm.reachLC = 0;
    switch (a.t) {
      case 'walk': {
        const [tx, tz, try_] = a.to, dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz);
        if (dist > (a.via ? 0.15 : 0.03)) {
          const head = Math.atan2(dx, dz), turn = angd(head, d.ry), near = Math.hypot(w.tech.x - d.x, w.tech.z - d.z) < SWING, ry0 = d.ry;
          // round 5 softlock fix: it used to wait forever for Nic to move if he stood close while it had to turn.
          // Now it waits 3 s, then turns anyway (same rule the finished dogs use).
          const swingWait = near && Math.abs(turn) > 0.3 && (d.nw || 0) < 3;
          d.nw = near && Math.abs(turn) > 0.3 ? (d.nw || 0) + dt : 0;
          if (!swingWait) d.ry += Math.sign(turn) * Math.min(Math.abs(turn), dt * 2.6);
          // stops for Nic in its way, about 0.24 m short of him, and won't swing its tail into him
          const room = techAhead(d, w.tech) - 0.66;
          const vmax = room <= 0 || (near && Math.abs(turn) > 0.3) ? 0 : Math.min(Math.abs(turn) > 0.7 ? 0.15 : Math.min(0.9, (a.via ? 1 : dist) * 1.4 + 0.1), room * 1.6 + 0.04);
          d.v += (vmax - d.v) * Math.min(1, dt * 4);
          let st = Math.min(dist, d.v * dt);
          if (!dogMay(w, d.x, d.z, ry0, d.x + Math.sin(d.ry) * st, d.z + Math.cos(d.ry) * st, d.ry)) { d.ry = ry0; d.v = 0; st = 0; }
          d.x += Math.sin(d.ry) * st; d.z += Math.cos(d.ry) * st;
        } else if (a.via) d.cur = null;
        else {
          const turn = angd(try_, d.ry);
          const nry = d.ry + Math.sign(turn) * Math.min(Math.abs(turn), dt * 2.6);
          if (Math.hypot(w.tech.x - d.x, w.tech.z - d.z) >= SWING && dogMay(w, d.x, d.z, d.ry, d.x, d.z, nry)) d.ry = nry;
          d.v *= 0.8;
          if (Math.abs(turn) < 0.02) { d.v = 0; d.cur = null; }
        }
        stowTip(d); d.arm.tip = Object.assign({}, d.arm.stowP);
        break;
      }
      case 'arm': case 'stow': {
        const u = ease(d.el / a.d);
        d.arm.tip.x = lerp(d.arm.from.x, d.arm.to.x, u); d.arm.tip.y = lerp(d.arm.from.y, d.arm.to.y, u); d.arm.tip.z = lerp(d.arm.from.z, d.arm.to.z, u);
        if (a.lc || d.arm.tip.z < L.LC_Z + 0.02 && Math.abs(d.x - L.TT.x) < 1.1) d.arm.reachLC = d.arm.tip.z < L.LC_Z ? 1 : 0;
        if (d.el >= a.d) { if (a.t === 'stow') d.arm.stow = 1; d.cur = null; }
        break;
      }
      case 'do': a.fn(); d.cur = null; break;
      case 'press': d.pressL = d.pressR = d.el < a.d * 0.8 ? 1 : 0; if (d.el >= a.d) { d.pressL = d.pressR = 0; d.cur = null; } break;
      case 'wait': d.waitMsg = a.why; if (a.until() && d.el >= (a.d || 0)) { d.cur = null; d.waitMsg = ''; } break;
    }
    if (d.held) { d.held.p.x = d.arm.tip.x; d.held.p.y = d.arm.tip.y - 0.05; d.held.p.z = d.arm.tip.z; d.held.rx = PI / 2; d.held.ry = d.ry + (d.state === 'arm' && d.arm.to && d.arm.to.y < 0.95 && Math.abs(d.x - L.TT.x) < 1.2 ? 0 : 0); }
    dogPose(w, dt);
  }
  function dogPose(w, dt) {
    const d = w.dog;
    d.phase += (d.v * 9 + (d.state === 'walk' ? 2 : 0)) * dt;
    d.tray.forEach((g, i) => { const p = trayPos(d, i); g.p.x = p.x; g.p.y = p.y; g.p.z = p.z; g.rx = PI / 2; g.ry = d.ry; g.rz = 0; });
    d.battery = Math.max(5, Math.min(100, d.battery + (Math.hypot(d.x - L.DOG_SPOTS.CHG[0], d.z - L.DOG_SPOTS.CHG[1]) < 0.2 ? 4 : -0.25) * dt));
  }

  // ---------- finished dogs ----------
  const hireLine = w => w.pdogs.filter(x => x.st === 'walk' || x.st === 'line').sort((a, b) => a.slot - b.slot);
  const slotX = idx => L.HIRE.x + Math.min(L.HIRE.max - 1, Math.max(0, idx)) * L.HIRE.dx;
  // free distance in front of a walking dog: other dogs, the tech, RD-01 (a dog stops rather than walk into someone)
  // gap from a point to a dog's footprint (0.42 m half length along its heading, 0.25 m half width)
  function rectGap(o, x, z) {
    const c = Math.cos(o.ry), s = Math.sin(o.ry), rx = x - o.x, rz = z - o.z;
    return Math.hypot(Math.max(0, Math.abs(rx * s + rz * c) - 0.42), Math.max(0, Math.abs(rx * c - rz * s) - 0.25));
  }
  const TECH_R = 0.24;
  // a dog turning in place swings its corners out 0.49 m: it holds the turn while Nic is closer than that plus his body and a little room
  const SWING = 0.85;
  // how far Nic's body is from the nearest dog on the floor (finished dogs and RD-01)
  function techGap(w, x, z) { let m = 9; w.pdogs.forEach(o => { if (o.y < 0.8) m = Math.min(m, rectGap(o, x, z)); }); return Math.min(m, rectGap(w.dog, x, z)) - TECH_R; }
  // spots where Nic's walkways cross dog walkways: whoever is in first goes, the other waits at the edge (no one waits inside)
  const XING = [
    { x0: 4.3, x1: 5.8, z0: 1.9, z1: 2.95 },   // ST5 and BF walkways across the new-hire aisle (stops short of a dog turning in the last slot)
    { x0: -7.5, x1: -6.25, z0: 2.62, z1: 3.35 }, // Nic's ST1 walkway across RD-01's path behind the spot
    { x0: -3.9, x1: -3.0, z0: 2.1, z1: 3.3 }   // gate A walkway next to the start pedestal
  ];
  const dogBox = (x, z, ry) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)), ex = s * 0.42 + c * 0.25, ez = c * 0.42 + s * 0.25; return [x - ex, x + ex, z - ez, z + ez]; };
  const techBox = (x, z) => [x - TECH_R, x + TECH_R, z - TECH_R, z + TECH_R];
  const inX = (Z, b) => b[1] > Z.x0 && b[0] < Z.x1 && b[3] > Z.z0 && b[2] < Z.z1;
  const floorDogs = w => w.pdogs.filter(o => o.y < 0.8 && o.st !== 'wake' && o.st !== 'hop').concat([w.dog]);
  // may a dog go from (x, z, ry) to (nx, nz, nry)? Not into a crossing Nic is in.
  function dogMay(w, x, z, ry, nx, nz, nry) { const a = dogBox(x, z, ry), b = dogBox(nx, nz, nry), t = techBox(w.tech.x, w.tech.z); return !XING.some(Z => inX(Z, b) && !inX(Z, a) && inX(Z, t)); }
  // may Nic step to (nx, nz)? Not into a crossing a dog is in.
  function techMay(w, nx, nz) { const a = techBox(w.tech.x, w.tech.z), b = techBox(nx, nz), ds = floorDogs(w); return !XING.some(Z => inX(Z, b) && !inX(Z, a) && ds.some(o => inX(Z, dogBox(o.x, o.z, o.ry)))); }
  // free distance in front of a dog to Nic (RD-01 uses it too)
  function techAhead(d, t) { const hx = Math.sin(d.ry), hz = Math.cos(d.ry), rx = t.x - d.x, rz = t.z - d.z, f = rx * hx + rz * hz; return f > 0 && Math.abs(rx * hz - rz * hx) < 0.3 + TECH_R ? f - TECH_R : 9; }
  function clearAhead(w, d) {
    const hx = Math.sin(d.ry), hz = Math.cos(d.ry); let m = 9;
    const look = (x, z, r) => { const rx = x - d.x, rz = z - d.z, f = rx * hx + rz * hz, side = Math.abs(rx * hz - rz * hx); if (f > 0 && side < 0.3 + r) m = Math.min(m, f - r); };
    w.pdogs.forEach(o => { if (o !== d && o.st !== 'wake' && o.st !== 'hop') look(o.x, o.z, 0.3); });
    look(w.dog.x, w.dog.z, 0.3);
    return Math.min(m, techAhead(d, w.tech));
  }
  // a dog turning in place swings its corners out to about 0.5 m, so it holds the turn until that circle is clear
  function sweepFree(w, d) {
    const near = o => rectGap(o, d.x, d.z) < 0.5;
    if (Math.hypot(w.tech.x - d.x, w.tech.z - d.z) < 0.9) return false;
    return !w.pdogs.some(o => o !== d && o.y < 0.8 && o.st !== 'wake' && o.st !== 'hop' && !(o.turnWait && o.id > d.id) && near(o));
  }
  function pdogs(w, dt) {
    const end = carrierAt(w, L.BC.end);
    if (w.out.ST5_Test_Start && end && end.body && !w.pdogs.some(d => d.carrier === end.id)) {
      const b = end.body;
      if (b.legs.every(x => x)) {
        b.legs.forEach(g => { g.where = 'gone'; });
        w.legs = w.legs.filter(g => g.where !== 'gone');
        w.pdogs.push({ id: b.id, carrier: end.id, x: L.BC.x, z: L.BC.end, y: L.BODY_Y, ry: 0, v: 0, phase: 0, st: 'wake', t: 0, crouch: 0, eyes: 0, bolts: b.bolts.slice() });
        end.body = null; end.state = 'gone'; end.t = 0;
      }
    }
    w.pdogs.forEach(d => {
      d.t += dt;
      const rel = w.out.ST5_Release;
      if (d.st === 'wake') { d.eyes = Math.min(1, d.t / 1.2); if (d.t > 1.4) { d.st = 'hop'; d.t = 0; } }
      else if (d.st === 'hop') {
        const u = Math.min(1, d.t / 0.9);
        d.z = lerp(L.BC.end, L.PAD.z, ease(u)); d.y = lerp(L.BODY_Y, 0.52, u) + Math.sin(PI * u) * 0.25; d.crouch = Math.sin(PI * u) * 0.4;
        if (u >= 1) { d.st = 'test'; d.t = 0; d.y = 0.52; }
      } else if (d.st === 'test') {
        d.v = 0.25; d.phase += dt * 9; d.ry = Math.sin(d.t * 1.6) * 0.5;
        if (d.t > 3.6) { d.st = 'ready'; d.t = 0; d.v = 0; d.ry = 0; }
      } else if (d.st === 'ready') { if (rel) { d.st = 'walk'; d.t = 0; d.slot = w.hireCount++; d.route = null; } }
      else if (d.st === 'walk' || d.st === 'leave') {
        const H = L.HIRE, line = hireLine(w), idx = Math.min(H.max - 1, Math.max(0, line.indexOf(d)));
        if (!d.route) {
          // new dogs and the leaving dog use the aisle behind the line, so nobody walks through it
          const tx = slotX(idx), x0 = Math.min(slotX(0), slotX(H.max - 1)) - 0.6, x1 = Math.max(slotX(0), slotX(H.max - 1)) + 0.6;
          const inRow = Math.abs(d.z - H.z) < 0.2 && d.x > x0 && d.x < x1;
          d.route = d.st === 'leave' ? [H.door, [H.door[0] + 1.5, H.door[1]]]
            : inRow ? [[tx, H.z]] : [[d.x, H.aisle], [tx, H.aisle], [tx, H.z]];
          d.tx = tx;
        }
        const [tx, tz] = d.route[0], dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz);
        if (dist > 0.04) {
          const head = Math.atan2(dx, dz), turn = angd(head, d.ry);
          // waits for room to turn; after 4 s it turns anyway so two dogs can never lock each other up
          if (Math.abs(turn) <= 0.6) d.tw = 0;
          d.turnWait = Math.abs(turn) > 0.6 && (d.tw || 0) < 4 && !sweepFree(w, d);
          const ry0 = d.ry;
          if (d.turnWait) d.tw = (d.tw || 0) + dt; else d.ry += Math.sign(turn) * Math.min(Math.abs(turn), dt * 3);
          // brake on the dog ahead and stop about 0.96 m center to center (slots are 1 m apart, a turning dog swings 0.5 m)
          const room = clearAhead(w, d) - 0.66;
          let blocked = room <= 0;
          const vmax = blocked || Math.abs(turn) > 0.6 ? 0 : Math.min(0.8, dist * 1.2 + 0.12, room * 1.6 + 0.04);
          d.v += (vmax - d.v) * Math.min(1, dt * 5);
          let st = Math.min(dist, Math.max(0, d.v) * dt);
          if (!dogMay(w, d.x, d.z, ry0, d.x + Math.sin(d.ry) * st, d.z + Math.cos(d.ry) * st, d.ry)) { d.ry = ry0; d.v = 0; st = 0; blocked = true; }
          d.x += Math.sin(d.ry) * st; d.z += Math.cos(d.ry) * st; d.phase += (d.v * 9 + (Math.abs(turn) > 0.05 && !blocked && !d.turnWait ? 3 : 0)) * dt;
        } else if (d.route.length > 1) d.route.shift();
        else if (d.st === 'walk') { d.st = 'line'; d.v = 0; d.route = null; }
        else d.st = 'gone';
      } else if (d.st === 'line') {
        const turn = angd(0, d.ry); if (Math.abs(turn) <= 0.3) d.tw = 0;
        d.turnWait = Math.abs(turn) > 0.3 && (d.tw || 0) < 4 && !sweepFree(w, d);
        if (d.turnWait) d.tw = (d.tw || 0) + dt; else { d.ry += Math.sign(turn) * Math.min(Math.abs(turn), dt * 2.5); if (Math.abs(turn) > 0.02) d.phase += dt * 4; }
        const line = hireLine(w), idx = line.indexOf(d);
        if (line.length > L.HIRE.max && idx === 0) { d.st = 'leave'; d.route = null; }
        else if (Math.abs(d.x - slotX(idx)) > 0.1) { d.st = 'walk'; d.route = null; }
      }
    });
    w.pdogs = w.pdogs.filter(d => d.st !== 'gone');
  }

  // ---------- zones (air bleed) ----------
  function zones(w, dt) {
    ['A', 'B'].forEach(k => {
      const Z = w.zones[k];
      Z.airP += ((Z.air ? 90 : 0) - Z.airP) * Math.min(1, dt * (Z.air ? 1.2 : 1.8));
    });
  }

  // ---------- tech ----------
  const techInside = t => INSIDE[t.spot] || null;
  // corners next to a dog crossing are walked square, so Nic lines up with the crossing the way the dogs expect
  const SHARP = { a_ST10: 1, a_GA: 1, a_50: 1, a_R: 1, r_1: 1 };
  const WALK_V = 1.5, JOG_V = 2.3, CORNER = 0.32; // m/s walking, m/s jogging, how far before a corner he starts the turn
  function techGo(w, dest) {
    const t = w.tech;
    if (t.busy > 0) return { ok: false, why: 'Busy, finish this first.' };
    const z = INSIDE[dest];
    if (z) {
      const Z = w.zones[z];
      if (!(Z.lock && Z.tag && !Z.disc && Z.airP < 5)) return { ok: false, why: `Zone ${z} is not locked out. Disconnect off, lock, tag and air dumped first.` };
      if (Z.gate) return { ok: false, why: `Zone ${z} gate is shut. Open it at the gate.` };
    }
    if (t.spot === dest) return { ok: true };
    const from = t.spot || nearestNode(t);
    const p = route(from, dest, zn => !w.zones[zn].gate && w.zones[zn].lock, w.rand || Math.random);
    if (!p) return { ok: false, why: 'No way to get there right now.' };
    if (p.length < 2) { t.spot = dest; t.path = []; return { ok: true }; }
    t.path = p.slice(1).map(k => ({ k, x: NODES[k][0], z: NODES[k][1] }));
    t.dest = dest; t.spot = null;
    return { ok: true };
  }
  function nearestNode(t) {
    let best = null, bd = 1e9;
    Object.keys(NODES).forEach(k => { const d = Math.hypot(NODES[k][0] - t.x, NODES[k][1] - t.z); if (d < bd) { bd = d; best = k; } });
    return best;
  }
  function techDo(w, label, dur, fn, opts) {
    const t = w.tech;
    t.busy = dur; t.act = { label, dur, fn, el: 0, reach: opts && opts.reach, anim: (opts && opts.anim) || 'reach', arg: opts && opts.arg };
  }
  function techStep(w, dt) {
    const t = w.tech;
    w.intrude.ST1 = 0;
    if (t.path.length) {
      const n = t.path[0], dx = n.x - t.x, dz = n.z - t.z, dist = Math.hypot(dx, dz);
      // round the corner: close to a waypoint with more to come, start heading for the next one (never at a gate)
      const nx2 = t.path[1], gateNext = nx2 && EDGES.some(e => e[2] && ((e[0] === n.k && e[1] === nx2.k) || (e[1] === n.k && e[0] === nx2.k)));
      if (dist < 0.04 || (nx2 && !gateNext && !SHARP[n.k] && dist < CORNER)) { t.path.shift(); if (!t.path.length) { t.spot = n.k; t.x = n.x; t.z = n.z; } }
      else {
        const head = Math.atan2(dx, dz), turn = angd(head, t.ry);
        t.ry += Math.sign(turn) * Math.min(Math.abs(turn), dt * 7);
        // left to walk: jog on long trips, ease in to the last spot
        let left = dist; for (let i = 1; i < t.path.length; i++) left += Math.hypot(t.path[i].x - t.path[i - 1].x, t.path[i].z - t.path[i - 1].z);
        t.jog = left > 8 || (t.jog && left > 3) ? 1 : 0;
        const top = t.jog ? JOG_V : WALK_V, a = Math.abs(turn);
        const vmax = Math.min(top * Math.max(0.2, 1 - Math.max(0, a - 0.5) / 1.9), t.path.length === 1 ? Math.max(0.35, dist * 2.2) : 9);
        t.v += (vmax - t.v) * Math.min(1, dt * 5);
        const st = Math.min(dist, t.v * dt), nx = t.x + Math.sin(t.ry) * st, nz = t.z + Math.cos(t.ry) * st, g = techGap(w, nx, nz);
        if ((!techMay(w, nx, nz) || (g < 0.11 && g < techGap(w, t.x, t.z) - 1e-6)) && (t.wait || 0) < 6) { t.wait = (t.wait || 0) + dt; t.v = 0; }
        else { t.wait = 0; t.x = nx; t.z = nz; t.phase += st / 0.6 * PI; }
      }
    } else {
      t.v *= Math.max(0, 1 - dt * 8);
      if (t.spot && SPOTS[t.spot]) { const turn = angd(SPOTS[t.spot][2], t.ry); t.ry += Math.sign(turn) * Math.min(Math.abs(turn), dt * 4); }
    }
    if (t.act) {
      t.act.el += dt; t.busy = Math.max(0, t.act.dur - t.act.el);
      t.reach = Math.min(1, t.reach + dt * 3);
      if (t.spot === 'ST1' && t.act.reach) w.intrude.ST1 = 1;
      if (t.act.el >= t.act.dur) { const f = t.act.fn; t.act = null; t.busy = 0; if (f) f(); }
    } else t.reach = Math.max(0, t.reach - dt * 3);
  }

  // ---------- one sim step ----------
  function step(w, plc, dt) {
    w.t += dt;
    zones(w, dt);
    inputs(w, plc);
    plc.scan(dt * 1000);
    outputs(w, plc);
    // HMI buttons are held for a few scans then released
    Object.keys(w.press).forEach(k => { if (w.press[k] > 0) { w.press[k] -= 1; if (w.press[k] <= 0) { delete w.press[k]; if (plc.v[k] !== undefined && typeof plc.v[k] === 'number') plc.v[k] = 0; } } });
    turntable(w, dt);
    conveyor(w, dt);
    Object.keys(w.rob).forEach(k => robot(w, w.rob[k], dt, plc));
    dogStep(w, dt, plc);
    pdogs(w, dt);
    techStep(w, dt);
    if (plc.v.Dogs_Built) w.counters.built = plc.v.Dogs_Built.ACC;
  }
  function press(w, plc, tag, scans) {
    if (plc.v[tag] === undefined) return false;
    plc.v[tag] = 1; w.press[tag] = scans || 3; return true;
  }

  DOG.Line = { L, ROB, SPOTS, NODES, EDGES, INSIDE, create, step, press, truth, route, techGo, techDo, techInside, zonePower, ttFront, ttInPos, slotPos, slotAtX, nestCenter, palletPos, palletAt, carrierAt, hipPos, say, ease };
})(typeof window !== 'undefined' ? window : globalThis);
