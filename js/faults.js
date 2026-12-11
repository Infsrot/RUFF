// DOG faults, tech actions, LOTO, diagnostics and the shift game (score, difficulty, hints).
// Faults only ever change the physical world. The PLC finds out the same way a real one would.
(function (root) {
  const DOG = root.DOG = root.DOG || {};
  const IO = DOG.IO, Line = DOG.Line, PLC = DOG.PLC;
  const f1 = v => (Math.round(v * 10) / 10).toFixed(1);

  // ---------- seeded dice ----------
  function rngFrom(code) {
    let h = 1779033703 ^ String(code).length;
    for (let i = 0; i < String(code).length; i++) { h = Math.imul(h ^ String(code).charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    let a = h >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // ---------- diagnostics: read the program the way a tech would ----------
  const Diag = {
    // station sequences: programs that have a <prefix>_Step DINT tag
    stations(plc) {
      return plc.prog.programs.map((p, pi) => {
        const pre = p.name.split('_')[0], tag = pre + '_Step';
        return plc.prog.tags[tag] && plc.prog.tags[tag].type === 'DINT' ? { pi, prog: p.name, pre, tag, desc: p.desc } : null;
      }).filter(Boolean);
    },
    // what the current step is waiting for: transition rungs for this step and their open conditions
    waitingFor(plc, st) {
      const step = plc.get(st.tag), p = plc.prog.programs[st.pi], out = [];
      const isStepCmp = (ins, n) => ins.op === 'EQU' && ins.args[0] === st.tag && Number(ins.args[1]) === n;
      p.routines.forEach(r => r.rungs.forEach((g, n) => {
        if (g.err) return;
        let hasStep = false, moves = false; const conds = [];
        const walk = (node, inBr) => {
          if (node.type === 'seq') node.items.forEach(x => walk(x, inBr));
          else if (node.type === 'br') {
            const ins = []; node.branches.forEach(b => PLC.eachIns(b, i => ins.push(i)));
            if (ins.every(i => PLC.INS[i.op] && PLC.INS[i.op].k === 'in')) {
              if (ins.some(i => isStepCmp(i, step))) hasStep = true;
              else conds.push({ any: ins.map(i => ({ op: i.op, args: i.args, ok: !!i.hi })) , ok: ins.some(i => i.hi) });
            } else node.branches.forEach(b => walk(b, true));
          } else {
            const spec = PLC.INS[node.op];
            if (isStepCmp(node, step)) hasStep = true;
            else if ((node.op === 'MOV' && node.args[1] === st.tag)) moves = true;
            else if (spec && spec.k === 'in' && node.op !== 'ONS' && !inBr) conds.push({ op: node.op, args: node.args, ok: !!node.hi });
          }
        };
        walk(g.ast, false);
        if (hasStep && moves) {
          // a timer .DN condition: show what runs that timer too
          conds.slice().forEach(c => {
            if (c.op === 'XIC' && /\.DN$/.test(c.args[0])) {
              const tm = c.args[0].replace(/\.DN$/, '');
              r.rungs.forEach(g2 => {
                let runs = false; PLC.eachIns(g2.ast, i => { if ((i.op === 'TON' || i.op === 'RTO') && i.args[0] === tm) runs = true; });
                if (runs) PLC.eachIns(g2.ast, i => { if (PLC.INS[i.op] && PLC.INS[i.op].k === 'in' && !isStepCmp(i, step) && i.op !== 'ONS') c.sub = (c.sub || []).concat([{ op: i.op, args: i.args, ok: !!i.hi }]); });
              });
            }
          });
          out.push({ routine: r.name, n, comment: g.comment, conds, ok: conds.every(c => c.ok) });
        }
      }));
      return { step, rungs: out };
    },
    // human text for a condition
    condText(plc, c) {
      if (c.any) return 'any of: ' + c.any.map(x => Diag.condText(plc, x)).join(' / ');
      const a = c.args;
      const val = x => { const v = plc.get(x); return v === undefined ? '?' : (typeof v === 'object' ? '{}' : v); };
      switch (c.op) {
        case 'XIC': return `${a[0]} = 1 (now ${val(a[0])})`;
        case 'XIO': return `${a[0]} = 0 (now ${val(a[0])})`;
        case 'EQU': return `${a[0]} = ${a[1]} (now ${val(a[0])})`;
        case 'NEQ': return `${a[0]} not ${a[1]}`;
        case 'GEQ': case 'GRT': case 'LES': case 'LEQ': return `${c.op} ${a.join(', ')}`;
        default: return `${c.op}(${a.join(',')})`;
      }
    }
  };

  // ---------- what the tech sees and measures ----------
  const ST1_SLOT_NAMES = ['leg 1 (left end)', 'leg 2', 'leg 3', 'leg 4 (right end)'];
  function lookDevice(w, dev) {
    const p = IO.byDev[dev]; if (!p) return 'Nothing there.';
    if (p.dir === 'O') return `${p.dev}: ${p.desc}. Output is ${w.out[p.tag] ? 'ON' : 'off'} right now.`;
    const v = w.chain[p.tag], L = w.links[p.tag];
    const leds = !L.sensor ? 'No LEDs lit at all, not even the power LED.' :
      (v.power ? 'Green power LED on. ' : 'No power LED. ') + (v.sensorOut ? 'Amber output LED ON.' : 'Amber output LED off.');
    let face = '';
    if (p.kind === 'pe') face = L.dirty ? ' Lens has a thick film of grinding dust on it.' : ' Lens is clean.';
    else if (p.kind === 'px') face = L.dirty ? ' Face is crusted with weld spatter.' : ' Face is clean.';
    let tgt = '';
    if (p.kind === 'px' || p.kind === 'pe') tgt = ' ' + targetText(w, p);
    const plug = L.cable ? ' Cable plugged in and locked, no visible damage at the plug.' : ' Cable jacket is crushed flat about 30 cm back from the plug, near the bracket edge.';
    return `${p.dev} (${p.tag}). ${leds}${face}${tgt}${p.kind === 'px' || p.kind === 'pe' ? plug : ''}`;
  }
  function targetText(w, p) {
    const t = w.chain[p.tag].target;
    let m;
    if ((m = /^ST1_Leg(\d)_Seated$/.exec(p.tag))) {
      if (!Line.ttInPos(w)) return 'The table is moving.';
      const f = Line.ttFront(w), k = Line.slotAtX(w, f, w.L.TT.x + w.L.SLOT[m[1] - 1]), g = w.tt.sides[f][k];
      if (!g) return 'No leg in that slot.';
      return g.crooked ? 'There\'s a leg in that slot, but one end is sitting high, about 8 mm off the sensor.' : 'Leg is down flat on the locator, right on the sensor face.';
    }
    if ((m = /^ST4_Leg(\d)_OnPal$/.exec(p.tag))) {
      const pal = Line.palletAt(w, w.L.CV.s40); const g = pal && pal.slots[m[1] - 1];
      if (!pal) return 'No pallet at the stop.';
      if (!g) return 'That pallet slot is empty.';
      return g.shifted ? 'The leg in that slot has slid off its V-block and sits cocked, well off the sensor.' : 'Leg is sitting in its V-block over the sensor.';
    }
    return t ? 'Target is right in front of it.' : 'Nothing in front of it.';
  }
  function meterPlug(w, dev) {
    const p = IO.byDev[dev], v = w.chain[p.tag];
    return [`${p.dev} plug, brown to blue (supply): ${f1(v.plugBrown)} V`, `${p.dev} plug, black to blue (signal): ${f1(v.plugBlack)} V`];
  }
  function meterTB(w, tag) {
    const p = IO.byTag[tag], v = w.chain[p.tag], L = w.links[p.tag];
    const lines = [`${p.tb} (${p.tag}) terminal to 0V: ${f1(v.tbSignal)} V`, `${p.fuse} load side, +24V terminal for slot ${p.slot}: ${f1(v.tbSupply)} V`];
    if (L.looseSig) lines.push(`Probe right on the bare end of wire ${p.wire}: ${f1(v.tbWire)} V. The wire pulls out of the terminal with a light tug.`);
    return lines;
  }
  function lookNest(w, plc) {
    if (!Line.ttInPos(w)) return 'The turntable is moving.';
    const f = Line.ttFront(w), parts = [];
    let high = false;
    for (let i = 0; i < 4; i++) {
      const k = Line.slotAtX(w, f, w.L.TT.x + w.L.SLOT[i]), g = w.tt.sides[f][k];
      if (g && g.crooked) high = true;
      parts.push(`${ST1_SLOT_NAMES[i]}: ${!g ? 'empty' : g.crooked ? 'sitting high at one end, not down on the locator' : 'down flat'}`);
    }
    const warn = high && plc && !dogClear(w, plc) ? ' The robot dog is still working this nest, so hold the dog before reaching in.' : '';
    return 'Load nest. ' + parts.join('. ') + '.' + warn;
  }
  function lookWeldNest(w) {
    const b = 1 - Line.ttFront(w), n = w.tt.sides[b].filter(Boolean).length;
    return `Weld side nest: ${n ? n + ' legs in it' : 'empty'}. Spatter on the nest plate and the sensor bracket.`;
  }
  function lookPallet(w, s, name) {
    const pal = Line.palletAt(w, s);
    if (!pal) return `No pallet at ${name}.`;
    return `Pallet at ${name}. ` + pal.slots.map((g, k) => `slot ${k + 1}: ${!g ? 'empty' : g.shifted ? 'leg slid off its V-block, cocked across the pallet' : 'leg in place'}`).join('. ') + '.';
  }

  // ---------- fault types ----------
  const pick = (arr, r) => arr[Math.floor(r() * arr.length) % arr.length];
  const TYPES = {
    misload: { name: 'Misloaded leg', where: 'ST1', apply(w, r) { const slot = Math.floor(r() * 4); w.pending.misload = { slot }; return { slot }; },
      fixed: w => !w.pending.misload && !w.tt.sides.some(s => s.some(g => g && g.crooked)),
      hints: ['Start was pressed, but the table never turned. Look at the load nest.', 'Check which seated sensor is off on the Sequence or I/O tab, then look at the nest from the load side.', 'Hold the dog, reseat the leg that\'s sitting high, then reset.'] },
    bumpy: { name: 'Leg shifted on the conveyor', where: 'ST4', apply(w, r) { w.pending.bumpy = { r: r() }; return {}; },
      fixed: w => !w.pending.bumpy && !w.pallets.some(p => p.slots.some(g => g && g.shifted)),
      hints: ['ST4 didn\'t like that pallet. Something\'s off with the legs on it.', 'Find which pallet leg sensor is off, then go look at the pallet. It\'s inside zone B.', 'Lock out zone B, reseat the leg on its V-block, come out, reset and start.'] },
    spatter: { name: 'Spatter on the weld nest sensor', where: 'ST2', apply(w) { w.links.ST2_Nest_PX.dirty = 1; return { tag: 'ST2_Nest_PX' }; },
      fixed: w => !w.links.ST2_Nest_PX.dirty,
      hints: ['The weld nest says it still has a part, but Robot arm 3 took them all.', 'The weld nest sensor is on with nothing there. Go look at it. It\'s inside zone A.', 'Lock out zone A and clean the weld nest sensor.'] },
    dustPE: { name: 'Dusty photo eye', where: 'PE', apply(w) { w.links.CV_PE_Mid.dirty = 1; return { tag: 'CV_PE_Mid' }; },
      fixed: w => !w.links.CV_PE_Mid.dirty,
      hints: ['The conveyor stopped on a jam but nothing looks jammed.', 'The conveyor eye reads blocked. You can look at it from between the zones, no lockout needed.', 'Clean the conveyor eye\'s lens, then reset and start.'] },
    looseTerm: { name: 'Loose terminal', where: 'IO', apply(w, r) { const tag = pick(IO.NOT_MADE, r); w.links[tag].looseSig = 1; return { tag }; },
      fixed: (w, c) => !w.links[c.tag].looseSig,
      hints: ['An input never came on. The sensor might be fine.', 'Compare the sensor LED with the module LED on the I/O tab. If the sensor is on and the module is off, the problem is between them.', 'Meter the terminal at the I/O box and tighten the loose one.'] },
    brokenCable: { name: 'Broken sensor cable', where: 'field', apply(w, r) { const tag = pick(IO.NOT_MADE, r); w.links[tag].cable = 0; return { tag }; },
      fixed: (w, c) => !!w.links[c.tag].cable,
      hints: ['An input never came on and the sensor shows no LEDs.', 'Meter the sensor plug. If the supply is there at the terminal but missing at the plug, it\'s the cable.', 'Replace the cable. Lock out first if the sensor is inside a fence.'] },
    deadSensor: { name: 'Dead sensor', where: 'field', apply(w, r) { const tag = pick(IO.NOT_MADE, r); w.links[tag].sensor = 0; return { tag }; },
      fixed: (w, c) => !!w.links[c.tag].sensor,
      hints: ['An input never came on even though the part is right there.', 'Look at the sensor, then meter its plug. If the plug has good supply and the sensor still has no LEDs, the sensor is dead.', 'Replace the sensor. Lock out first if it\'s inside a fence.'] }
  };

  // ---------- tech actions ----------
  const NEST_DEVS = ['PX-101', 'PX-102', 'PX-103', 'PX-104', 'LC-101', 'PB-101', 'PB-102'];
  function spotDevices(spot) {
    return IO.points.filter(p => p.loc === spot && p.dir === 'I' && (p.kind === 'px' || p.kind === 'pe' || p.kind === 'lc'));
  }
  function dogClear(w, plc) {
    const d = w.dog;
    // held between moves, or held while it stands waiting (a wait is not a move, its arm is stowed)
    if (plc.v.HMI_DogHold && (!d.cur || d.cur.t === 'wait')) return true;
    return d.x < -8.4; // at the rack or the charger
  }
  function actions(w, plc) {
    const t = w.tech, s = t.spot, A = [], Z = w.zones;
    const add = (id, label, group, ok, why) => A.push({ id, label, group, ok: !!ok, why: ok ? '' : why });
    if (!s) return A;
    const busy = t.busy > 0;
    const devs = spotDevices(s);
    if (s === 'ST1') {
      add('look:nest', 'Look at the load nest', 'Look', !busy, 'Busy');
      if (!plc.v.HMI_DogHold) add('holddog', 'Hold the robot dog so I can reach in', 'Fix', !busy, 'Busy');
      else add('releasedog', 'Let the robot dog go back to work', 'Run', !busy, 'Busy');
      for (let i = 0; i < 4; i++) add('reseat10:' + i, `Reseat ${ST1_SLOT_NAMES[i]}`, 'Fix', !busy && dogClear(w, plc), 'The robot dog is working the nest. Hold the dog from the HMI first.');
      add('press10', 'Press both start buttons', 'Run', !busy, 'Busy');
    }
    if (s === 'ST2') add('look:weldnest', 'Look at the weld nest', 'Look', !busy, 'Busy');
    if (s === 'ST3') add('look:pal30', 'Look at the pallet at ST3', 'Look', !busy, 'Busy');
    if (s === 'ST4') {
      add('look:pal40', 'Look at the pallet at ST4', 'Look', !busy, 'Busy');
      for (let k = 0; k < 4; k++) add('reseat40:' + k, `Reseat the leg in pallet slot ${k + 1}`, 'Fix', !busy, 'Busy');
    }
    devs.forEach(p => {
      add('look:' + p.dev, `Look at ${p.dev}`, p.dev, !busy, 'Busy');
      if (p.kind !== 'lc') add('meter:' + p.dev, `Meter ${p.dev} plug`, p.dev, !busy, 'Busy');
      if (p.kind === 'px' || p.kind === 'pe') add('clean:' + p.dev, `Clean ${p.dev}`, p.dev, !busy, 'Busy');
      if (p.kind !== 'lc') add('cable:' + p.dev, `Replace ${p.dev} cable`, p.dev, !busy, 'Busy');
      if (p.kind !== 'lc') add('sensor:' + p.dev, `Replace ${p.dev}`, p.dev, !busy, 'Busy');
    });
    if (s === 'ZA_IO' || s === 'ZB_IO') {
      const drop = s.slice(0, 2);
      IO.points.filter(p => p.drop === drop && p.dir === 'I').forEach(p => {
        add('metertb:' + p.tag, `Meter ${p.tb}`, p.dev + ' ' + p.tag, !busy, 'Busy');
        add('tighten:' + p.tag, `Tighten ${p.tb}`, p.dev + ' ' + p.tag, !busy, 'Busy');
      });
    }
    ['A', 'B'].forEach(z => {
      const Zz = Z[z];
      if (s === 'LOTO_' + z) {
        add(`loto:${z}:disc_off`, 'Turn the disconnect OFF', 'Lock out', Zz.disc && !busy, Zz.disc ? 'Busy' : 'Already off');
        add(`loto:${z}:lock_on`, 'Put my lock on', 'Lock out', !Zz.disc && !Zz.lock && !busy, Zz.disc ? 'Disconnect has to be off first' : 'Lock already on');
        add(`loto:${z}:tag_on`, 'Hang my tag', 'Lock out', Zz.lock && !Zz.tag && !busy, !Zz.lock ? 'Lock goes on first' : 'Tag already on');
        add(`loto:${z}:air_dump`, 'Dump the air', 'Lock out', !Zz.disc && Zz.air && !busy, Zz.disc ? 'Disconnect off first' : 'Air already dumped');
        add(`loto:${z}:try`, 'Try start (prove nothing moves)', 'Lock out', !Zz.disc && Zz.lock && Zz.tag && !Zz.air && !busy, 'Lock, tag and dump the air first');
        add(`loto:${z}:tag_off`, 'Take my tag off', 'Restore', Zz.tag && Zz.gate && !busy, !Zz.gate ? 'Shut the gate first' : 'No tag on');
        add(`loto:${z}:lock_off`, 'Take my lock off', 'Restore', Zz.lock && !Zz.tag && Zz.gate && !busy, !Zz.gate ? 'Shut the gate first' : Zz.tag ? 'Tag comes off first' : 'No lock on');
        add(`loto:${z}:air_on`, 'Turn the air back on', 'Restore', !Zz.air && !Zz.lock && !busy, Zz.lock ? 'Lock comes off first' : 'Air is on');
        add(`loto:${z}:disc_on`, 'Turn the disconnect ON', 'Restore', !Zz.disc && !Zz.lock && Zz.gate && !busy, Zz.lock ? 'Lock comes off first' : 'Already on');
      }
      if (s === 'GATE_' + z) {
        add(`gate:${z}:open`, 'Open the gate', 'Gate', Zz.gate && !busy, 'Gate is open');
        add(`gate:${z}:close`, 'Shut the gate', 'Gate', !Zz.gate && !busy, 'Gate is shut');
      }
    });
    return A;
  }
  function note(w, text) { (w.notes = w.notes || []).push({ t: w.t, text }); if (w.notes.length > 200) w.notes.shift(); return text; }
  function swap(w, what) { w.counters.swaps++; note(w, `${what} swapped, but the old one was fine.`); }
  // how long each job takes Nic (sim seconds). Round 4 cut these about in half and gave each its own moves.
  const TIMES = { look: 1.5, meter: 3, metertb: 3, clean: 4, tighten: 3, reseat10: 3, reseat40: 3, cable: 12, sensor: 10, loto: 1.5, gate: 1.2, holddog: 1, releasedog: 1, press10: 1 };
  // which set of moves scene.js plays for each job
  const ANIM = { look: 'look', meter: 'meter', metertb: 'meter', clean: 'clean', tighten: 'tighten', reseat10: 'reseat', reseat40: 'reseat', cable: 'cable', sensor: 'sensor', holddog: 'press', releasedog: 'press', press10: 'press', loto: 'loto', gate: 'gate' };
  function doAction(w, plc, id) {
    const a = actions(w, plc).find(x => x.id === id);
    if (!a) return { ok: false, msg: 'Not here.' };
    if (!a.ok) return { ok: false, msg: a.why };
    const [verb, arg, arg2] = id.split(':');
    const T = (dur, fn, o) => { Line.techDo(w, a.label, dur, fn, Object.assign({ anim: ANIM[verb] || verb, arg: arg2 || arg }, o)); return { ok: true, msg: a.label }; };
    const TM = TIMES;
    const P = arg && IO.byDev[arg];
    switch (verb) {
      case 'look':
        return T(TM.look, () => {
          let txt;
          if (arg === 'nest') txt = lookNest(w, plc);
          else if (arg === 'weldnest') txt = lookWeldNest(w);
          else if (arg === 'pal30') txt = lookPallet(w, w.L.CV.s30, 'the ST3 stop');
          else if (arg === 'pal40') txt = lookPallet(w, w.L.CV.s40, 'the ST4 stop');
          else txt = lookDevice(w, arg);
          note(w, txt);
        });
      case 'meter': return T(TM.meter, () => note(w, meterPlug(w, arg).join('. ') + '.'));
      case 'metertb': return T(TM.metertb, () => note(w, meterTB(w, arg).join('. ') + '.'));
      case 'clean': return T(TM.clean, () => { const L = w.links[P.tag]; note(w, L.dirty ? `Cleaned ${arg}. It was caked up.` : `Wiped ${arg}. It was already clean.`); L.dirty = 0; });
      case 'tighten': return T(TM.tighten, () => { const L = w.links[arg]; note(w, L.looseSig ? `Tightened ${IO.byTag[arg].tb}. The wire was loose, and it\'s tight now.` : `Checked ${IO.byTag[arg].tb}. Already tight.`); L.looseSig = 0; });
      case 'cable': return T(TM.cable, () => { const L = w.links[P.tag]; if (L.cable) swap(w, `${arg} cable`); else note(w, `Replaced the ${arg} cable. The old one was crushed.`); L.cable = 1; });
      case 'sensor': return T(TM.sensor, () => { const L = w.links[P.tag]; if (L.sensor && !L.dirty) swap(w, arg); else note(w, `Replaced ${arg} and set the gap.`); L.sensor = 1; L.dirty = 0; });
      case 'reseat10': return T(TM.reseat10, () => {
        const f = Line.ttFront(w), k = Line.slotAtX(w, f, w.L.TT.x + w.L.SLOT[+arg]), g = w.tt.sides[f][k];
        note(w, !g ? 'No leg in that slot.' : g.crooked ? `Reseated ${ST1_SLOT_NAMES[arg]}. It\'s down flat now.` : `${ST1_SLOT_NAMES[arg]} was already seated.`);
        if (g) g.crooked = 0;
      }, { reach: 1 });
      case 'reseat40': return T(TM.reseat40, () => {
        const pal = Line.palletAt(w, w.L.CV.s40), g = pal && pal.slots[+arg];
        note(w, !g ? 'Nothing in that slot.' : g.shifted ? `Set the leg in slot ${+arg + 1} back on its V-block.` : `Leg in slot ${+arg + 1} was already in place.`);
        if (g) g.shifted = 0;
      });
      case 'holddog': return T(TM.holddog, () => { plc.v.HMI_DogHold = 1; note(w, 'Hit HOLD DOG. The robot dog stops once it finishes what it\'s doing.'); });
      case 'releasedog': return T(TM.releasedog, () => { plc.v.HMI_DogHold = 0; note(w, 'Released the robot dog. It goes back to work.'); });
      case 'press10': return T(TM.press10, () => { w.press.ST1_L = 1; w.press.ST1_R = 1; setTimeoutSim(w, 0.6, () => { delete w.press.ST1_L; delete w.press.ST1_R; }); });
      case 'loto': return T(TM.loto, () => lotoStep(w, plc, arg, arg2));
      case 'gate': return T(TM.gate, () => gateStep(w, plc, arg, arg2));
    }
    return { ok: false, msg: 'Unknown action' };
  }
  function setTimeoutSim(w, d, fn) { (w.timers = w.timers || []).push({ at: w.t + d, fn }); }
  function lotoStep(w, plc, z, s) {
    const Z = w.zones[z];
    switch (s) {
      case 'disc_off': Z.disc = 0; Z.tried = 0; note(w, `Zone ${z} disconnect OFF.`); break;
      case 'lock_on': Z.lock = 1; Z.lockedAt = w.t; note(w, `My lock is on zone ${z}.`); break;
      case 'tag_on': Z.tag = 1; note(w, `Tag hung on zone ${z}.`); break;
      case 'air_dump': Z.air = 0; note(w, `Zone ${z} air dumped. Gauge bleeding down.`); break;
      case 'try': Z.tried = 1; Line.press(w, plc, 'HMI_Start'); note(w, `Tried to start zone ${z}. Nothing moved, the stack light stayed dark. Good.`); break;
      case 'tag_off': Z.tag = 0; note(w, `Tag off zone ${z}.`); break;
      case 'lock_off': Z.lock = 0; note(w, `Lock off zone ${z}.`); break;
      case 'air_on': Z.air = 1; note(w, `Zone ${z} air back on.`); break;
      case 'disc_on': Z.disc = 1; note(w, `Zone ${z} disconnect ON. Reset and start from the HMI.`); break;
    }
  }
  function gateStep(w, plc, z, s) {
    const Z = w.zones[z];
    if (s === 'open') {
      const safe = !Z.disc && Z.lock && Z.tag && Z.airP < 5;
      if (!safe) {
        w.counters.violations++;
        note(w, `Opened the zone ${z} gate without a full lockout. The safety relay dropped the zone. That\'s a LOTO violation.`);
      } else if (!Z.tried && !Z.triedCounted) { w.counters.trySkips++; Z.triedCounted = 1; note(w, `Went in without trying to start zone ${z} first.`); }
      Z.gate = 0;
    } else {
      if (Line.INSIDE[w.tech.spot] === z) return note(w, 'Can\'t shut the gate from inside.');
      Z.gate = 1; Z.triedCounted = 0; note(w, `Zone ${z} gate shut.`);
    }
  }
  function tick(w) {
    if (!w.timers) return;
    const due = w.timers.filter(x => x.at <= w.t); w.timers = w.timers.filter(x => x.at > w.t); due.forEach(x => x.fn());
  }

  // ---------- the next right step (drives the hint glow) ----------
  // Works the oldest fault whose alarm is up, then puts everything back: zones restored, dog released, reset, start.
  // Returns null when there is nothing to do, or one of {spot}, {act}, {hmi: 'stop'|'hold'|'reset'|'start'}, {wait}.
  function fixFor(w, plc, c) {
    const P = c.tag && IO.byTag[c.tag];
    switch (c.type) {
      case 'misload': {
        const f = Line.ttFront(w);
        for (let i = 0; i < 4; i++) { const k = Line.slotAtX(w, f, w.L.TT.x + w.L.SLOT[i]), g = w.tt.sides[f][k]; if (g && g.crooked) return { spot: 'ST1', act: 'reseat10:' + i, dog: 1 }; }
        return { spot: 'ST1', act: null, dog: 1 };
      }
      case 'bumpy': {
        const pal = Line.palletAt(w, w.L.CV.s40);
        const k = pal ? pal.slots.findIndex(g => g && g.shifted) : -1;
        return { spot: 'ST4', act: k >= 0 ? 'reseat40:' + k : null, zone: 'B' };
      }
      case 'spatter': return { spot: IO.byTag.ST2_Nest_PX.loc, act: 'clean:' + IO.byTag.ST2_Nest_PX.dev, zone: IO.byTag.ST2_Nest_PX.zone };
      case 'dustPE': return { spot: IO.byTag.CV_PE_Mid.loc, act: 'clean:' + IO.byTag.CV_PE_Mid.dev, zone: Line.INSIDE[IO.byTag.CV_PE_Mid.loc] };
      case 'looseTerm': return { spot: P.drop + '_IO', act: 'tighten:' + c.tag };
      case 'brokenCable': return { spot: P.loc, act: 'cable:' + P.dev, zone: P.zone };
      case 'deadSensor': return { spot: P.loc, act: 'sensor:' + P.dev, zone: P.zone };
    }
    return null;
  }
  function lockoutStep(w, plc, z) {
    const Z = w.zones[z], t = w.tech;
    const ready = !Z.disc && Z.lock && Z.tag && !Z.air && Z.tried;
    if (!ready) {
      if (plc.v.Line_Auto) return { hmi: 'stop' };
      if (t.spot !== 'LOTO_' + z) return { spot: 'LOTO_' + z };
      if (Z.disc) return { act: `loto:${z}:disc_off` };
      if (!Z.lock) return { act: `loto:${z}:lock_on` };
      if (!Z.tag) return { act: `loto:${z}:tag_on` };
      if (Z.air) return { act: `loto:${z}:air_dump` };
      return { act: `loto:${z}:try` };
    }
    if (Z.gate) {
      if (t.spot !== 'GATE_' + z) return { spot: 'GATE_' + z };
      if (Z.airP >= 5) return { wait: 'air' };
      return { act: `gate:${z}:open` };
    }
    return null;
  }
  function restoreStep(w, plc, z) {
    const Z = w.zones[z], t = w.tech;
    if (!Z.gate) { if (t.spot !== 'GATE_' + z) return { spot: 'GATE_' + z }; return { act: `gate:${z}:close` }; }
    if (Z.tag || Z.lock || !Z.air || !Z.disc) {
      if (t.spot !== 'LOTO_' + z) return { spot: 'LOTO_' + z };
      if (Z.tag) return { act: `loto:${z}:tag_off` };
      if (Z.lock) return { act: `loto:${z}:lock_off` };
      if (!Z.air) return { act: `loto:${z}:air_on` };
      return { act: `loto:${z}:disc_on` };
    }
    return null;
  }
  function nextStep(w, plc, game) {
    if (!game) return null;
    const t = w.tech;
    const c = game.causes.find(x => !x.fixedAt && x.alarmAt && !TYPES[x.type].fixed(w, x));
    if (c) {
      const f = fixFor(w, plc, c); if (!f) return null;
      // round 8: the part with the problem is not at its spot yet (two faults at once can leave it parked up the line).
      // Locking out would only freeze it where it is, so get the line moving and let it come around first.
      if (!f.act && !f.dog) {
        for (const z of ['A', 'B']) { const s = restoreStep(w, plc, z); if (s) return s; }
        if (plc.v.HMI_DogHold) return { hmi: 'hold' };
        if (plc.v.Any_Alarm) return { hmi: 'reset' };
        if (!plc.v.Line_Auto) return { hmi: 'start' };
        return { wait: 'part' };
      }
      if (f.zone) { const s = lockoutStep(w, plc, f.zone); if (s) return s; }
      if (f.dog) {
        if (!plc.v.HMI_DogHold) return t.spot === 'ST1' ? { act: 'holddog' } : { spot: 'ST1' };
        if (t.spot !== 'ST1') return { spot: 'ST1' };
        if (!dogClear(w, plc)) return { wait: 'dog' };
      }
      if (t.spot !== f.spot) return { spot: f.spot };
      return f.act ? { act: f.act } : { wait: 'part' };
    }
    // a fault that is fixed but not yet counted, or one whose alarm is not up yet: nothing to point at
    if (game.causes.some(x => !x.fixedAt && x.alarmAt)) return { wait: 'check' };
    for (const z of ['A', 'B']) { const s = restoreStep(w, plc, z); if (s) return s; }
    if (plc.v.HMI_DogHold) return { hmi: 'hold' };
    if (plc.v.Any_Alarm) return { hmi: 'reset' };
    if (!plc.v.Line_Auto && game.causes.length) return { hmi: 'start' };
    return null;
  }

  // ---------- the shift game ----------
  // Shift difficulty. lo to hi: seconds between faults. stack: how many can be open at once.
  // pool: which faults can show up (null = all of them). Every shift is 15 sim minutes.
  const SHIFT_MIN = 15;
  const DIFF = {
    easy: { lo: 90, hi: 180, stack: 1, pool: ['misload', 'spatter', 'dustPE'] },
    hard: { lo: 60, hi: 120, stack: 1, pool: ['misload', 'bumpy', 'spatter', 'dustPE', 'looseTerm'], noRepeat: true },
    legendary: { lo: 40, hi: 80, stack: 2, pool: null, spread: true }
  };
  const OLD_DIFF = { normal: 'hard', rough: 'legendary' };
  // fast-fix bonus, best first. Solve time is alarm to line back in auto.
  const BONUS = [{ s: 30, pts: 150, name: 'Lightning fix' }, { s: 60, pts: 100, name: 'Quick fix' }, { s: 90, pts: 50, name: 'Solid fix' }];
  class Game {
    constructor(w, plc, o) {
      o = o || {};
      this.w = w; this.plc = plc;
      this.mode = o.mode || 'free';
      this.diff = DIFF[o.diff] ? o.diff : OLD_DIFF[o.diff] || 'hard';
      this.code = o.code || String(Math.floor(Math.random() * 90000) + 10000);
      this.lengthS = SHIFT_MIN * 60;
      this.picked = [];
      this.r = rngFrom(this.code);
      this.causes = []; this.reacts = []; this.alarmLog = []; this.active = {}; this.firstOut = null;
      this.downtime = 0; this.hints = 0; this.t0 = w.t; this.over = false; this.builtAt0 = w.counters.built;
      this.next = this.mode === 'shift' ? w.t + 45 + this.r() * 30 : Infinity;
      w.faultHit = (type) => { const c = this.causes.find(x => x.type === type && !x.hitAt); if (c) c.hitAt = w.t; };
      if (this.mode === 'practice' && o.fault) this.inject(o.fault);
    }
    inject(type) {
      const T = TYPES[type]; if (!T) return null;
      const info = T.apply(this.w, this.r);
      const c = Object.assign({ type, name: T.name, at: this.w.t, fixedAt: null, alarmAt: null, hint: 0 }, info);
      this.causes.push(c);
      return c;
    }
    openCauses() { return this.causes.filter(c => !c.fixedAt); }
    nextGap() { const D = DIFF[this.diff]; return D.lo + (D.hi - D.lo) * this.r(); }
    // the next fault for this difficulty
    pickType() {
      const D = DIFF[this.diff];
      let keys = (D.pool || Object.keys(TYPES)).filter(k => TYPES[k]);
      const last = this.picked[this.picked.length - 1];
      if (D.noRepeat && keys.length > 1) keys = keys.filter(k => k !== last);
      if (D.spread) {
        // the kinds used least so far go first, so a shift sees every fault before any repeats
        const used = k => this.picked.filter(x => x === k).length, low = Math.min(...keys.map(used));
        keys = keys.filter(k => used(k) === low);
        if (keys.length > 1) keys = keys.filter(k => k !== last);
      }
      const k = keys[Math.floor(this.r() * keys.length) % keys.length];
      this.picked.push(k);
      return k;
    }
    step(dt) {
      const w = this.w, plc = this.plc;
      tick(w);
      // alarms: rising edges into the log, first out
      const tags = Object.keys(plc.v).filter(k => k.startsWith('ALM_') && plc.prog.tags[k] && plc.prog.tags[k].type === 'BOOL');
      tags.forEach(k => {
        const on = !!plc.v[k], was = !!this.active[k];
        if (on && !was) {
          const st = k.split('_')[1];
          const stepTag = plc.prog.tags[st + '_Step'] ? st + '_Step' : null;
          const rb = /^ALM_([RGB]\d)$/.exec(k);
          const e = { id: this.alarmLog.length + 1, tag: k, text: plc.prog.tags[k].desc || k, station: st, t: w.t, step: stepTag ? plc.v[stepTag] : null,
            robot: rb && w.rob[rb[1]] ? w.rob[rb[1]].msg : '', ack: false, cleared: null, first: !Object.keys(this.active).length };
          if (e.first) this.firstOut = e;
          this.alarmLog.push(e); this.active[k] = e;
          this.causes.forEach(c => { if (!c.fixedAt && !c.alarmAt) c.alarmAt = w.t; });
        } else if (!on && was) { this.active[k].cleared = w.t; delete this.active[k]; if (!Object.keys(this.active).length) this.firstOut = null; }
      });
      // causes fixed?
      this.causes.forEach(c => { if (!c.fixedAt && TYPES[c.type].fixed(w, c)) c.fixedAt = w.t; });
      // solve time: from the alarm (or the fault, if it never alarmed) to the line back in auto with no alarms.
      // Under 30, 60 or 90 s earns a bonus and a thumbs up from the Maintenance Group Lead. Slower than that is a thumbs down.
      if (plc.v.Line_Auto && !plc.v.Any_Alarm && !this.over) this.causes.forEach(c => {
        if (!c.fixedAt || c.solve != null) return;
        c.solve = w.t - (c.alarmAt != null ? c.alarmAt : c.at);
        const B = BONUS.find(b => c.solve < b.s);
        c.bonus = B ? B.pts : 0; c.tier = B ? B.name : '';
        this.reacts.push({ good: !!B, solve: c.solve, pts: this.mode === 'shift' ? c.bonus : 0, tier: c.tier, name: c.name });
      });
      if (this.mode !== 'shift' || this.over) return;
      const el = w.t - this.t0;
      if (el > 10 && (!plc.v.Line_Auto || plc.v.Any_Alarm)) this.downtime += dt;
      if (w.t >= this.next) {
        const open = this.openCauses().length, D = DIFF[this.diff];
        if (open < D.stack && plc.v.Line_Auto) this.inject(this.pickType());
        this.next = w.t + this.nextGap();
      }
      if (el >= this.lengthS) this.over = true;
    }
    hint() {
      const c = this.openCauses()[0];
      if (!c) return 'Nothing\'s wrong that I know of. If the line is stopped, check the Alarms and Sequence tabs.';
      const h = TYPES[c.type].hints[Math.min(c.hint, 2)];
      if (c.hint < 3) { c.hint++; this.hints++; }
      return h;
    }
    ack(id) { const e = this.alarmLog.find(x => x.id === id); if (e) e.ack = true; }
    score() {
      const w = this.w, C = w.counters, built = C.built - this.builtAt0;
      const forces = Object.keys(this.plc.forces).length;
      const rows = [
        ['Dogs built', built, built * 100],
        ['Downtime (s)', Math.round(this.downtime), -Math.round(this.downtime)],
        ...BONUS.map(b => { const n = this.causes.filter(c => c.tier === b.name).length; return [b.name + 'es (under ' + b.s + ' s)', n, n * b.pts]; }),
        ['Good parts swapped', C.swaps, -40 * C.swaps],
        ['Went in without a try start', C.trySkips, -50 * C.trySkips],
        ['LOTO violations', C.violations, -150 * C.violations],
        ['Forces on', forces, -50 * forces],
        ['Hints used', this.hints, -15 * this.hints]
      ];
      return { rows, total: rows.reduce((a, r) => a + r[2], 0) };
    }
    report() {
      return this.causes.map(c => ({ name: c.name, tag: c.tag || '', dev: c.tag ? IO.byTag[c.tag].dev : '', at: c.at, alarmAt: c.alarmAt, fixedAt: c.fixedAt,
        fixTime: c.fixedAt && (c.alarmAt || c.at) ? c.fixedAt - (c.alarmAt || c.at) : null, solve: c.solve != null ? c.solve : null, bonus: c.bonus || 0, tier: c.tier || '', hints: c.hint }));
    }
  }

  DOG.Faults = { TYPES, DIFF, BONUS, SHIFT_MIN, rngFrom, nextStep };
  DOG.Diag = Diag;
  DOG.Tech = { TIMES, actions, do: doAction, lookDevice, meterPlug, meterTB, lookNest, lookPallet, note, spotDevices, tick };
  DOG.Game = Game;
})(typeof window !== 'undefined' ? window : globalThis);
