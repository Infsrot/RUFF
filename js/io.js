// DOG I/O map and signal chains. Every input runs PS1 +24V -> branch fuse -> TB supply
// -> cable -> sensor -> signal cable -> TB signal -> module point. Faults break one link.
(function (root) {
  const DOG = root.DOG = root.DOG || {};
  const pad = n => String(n).padStart(2, '0');

  // [drop, slot, dir, pt, tag, device, kind, loc, desc]
  // loc = where the device physically sits (tech spot). kind: px prox, pe photo eye, lc light curtain,
  // pb push button, sw switch, ps pressure switch, aux contact, sol solenoid, mot motor, lamp
  const RAW = [
    ['ZA', 1, 'I', 0, 'ST1_Leg1_Seated', 'PX-101', 'px', 'ST1', 'Leg 1 down in the load nest (left end, from the dog side)'],
    ['ZA', 1, 'I', 1, 'ST1_Leg2_Seated', 'PX-102', 'px', 'ST1', 'Leg 2 down in the load nest'],
    ['ZA', 1, 'I', 2, 'ST1_Leg3_Seated', 'PX-103', 'px', 'ST1', 'Leg 3 down in the load nest'],
    ['ZA', 1, 'I', 3, 'ST1_Leg4_Seated', 'PX-104', 'px', 'ST1', 'Leg 4 down in the load nest (right end)'],
    ['ZA', 1, 'I', 4, 'ST1_StartPB_L', 'PB-101', 'pb', 'ST1', 'Two-hand start, left button'],
    ['ZA', 1, 'I', 5, 'ST1_StartPB_R', 'PB-102', 'pb', 'ST1', 'Two-hand start, right button'],
    ['ZA', 1, 'I', 6, 'ST1_LC_Clear', 'LC-101', 'lc', 'ST1', 'Load side light curtain clear (nothing reaching in)'],
    ['ZA', 1, 'I', 7, 'TT_InPos', 'PX-111', 'px', 'ST2', 'Turntable sitting at a stop (either side facing the dog)'],
    ['ZA', 2, 'I', 0, 'TT_Pin_In', 'PX-112', 'px', 'ST2', 'Turntable lock pin in (table locked)'],
    ['ZA', 2, 'I', 1, 'TT_Pin_Out', 'PX-113', 'px', 'ST2', 'Turntable lock pin pulled out'],
    ['ZA', 2, 'I', 2, 'ST2_Nest_PX', 'PX-201', 'px', 'ST2', 'Weld side nest: any leg present'],
    ['ZA', 2, 'I', 3, 'ST3_Pal_Pres', 'PX-301', 'px', 'ST3', 'Pallet sitting at the ST3 stop'],
    ['ZA', 2, 'I', 4, 'ZA_Gate_Closed', 'SW-A1', 'sw', 'GATE_A', 'Zone A gate closed (safety switch, monitor contact)'],
    ['ZA', 2, 'I', 5, 'ZA_Disc_On', 'DS-A1', 'aux', 'LOTO_A', 'Zone A disconnect handle ON (aux contact)'],
    ['ZA', 2, 'I', 6, 'ZA_Air_OK', 'PS-A1', 'ps', 'LOTO_A', 'Zone A air above 75 psi'],
    ['ZA', 2, 'I', 7, 'ZA_Safety_OK', 'SR-A', 'aux', 'LOTO_A', 'Zone A safety relay made (gate shut, e-stops in)'],
    ['ZA', 3, 'O', 0, 'TT_Unlock_Sol', 'SOL-111', 'sol', 'ST2', 'Pull the turntable lock pin'],
    ['ZA', 3, 'O', 1, 'TT_Run', 'M-111', 'mot', 'ST2', 'Turntable drive run'],
    ['ZA', 3, 'O', 2, 'ST3_Stop_Down', 'SOL-301', 'sol', 'ST3', 'Drop the ST3 pallet stop (let the pallet go)'],
    ['ZA', 3, 'O', 3, 'ST1_LoadOK_Lamp', 'LT-101', 'lamp', 'ST1', 'Green lamp: dog may load the nest'],
    ['ZA', 3, 'O', 4, 'ZA_Stack_Red', 'LT-A1R', 'lamp', 'GATE_A', 'Zone A stack light red'],
    ['ZA', 3, 'O', 5, 'ZA_Stack_Amber', 'LT-A1A', 'lamp', 'GATE_A', 'Zone A stack light amber'],
    ['ZA', 3, 'O', 6, 'ZA_Stack_Green', 'LT-A1G', 'lamp', 'GATE_A', 'Zone A stack light green'],
    // round 10: a spare blue lamp on top of the zone A stack. No stock rung drives it, so it's free for the PLC Try it guide
    ['ZA', 3, 'O', 7, 'ZA_Stack_Blue', 'LT-A1B', 'lamp', 'GATE_A', 'Zone A stack light blue (spare, free for your own rung)'],
    ['ZA', 4, 'I', 0, 'CV_PE_Mid', 'PE-351', 'pe', 'PE', 'Conveyor photo eye between zones (on = beam blocked)'],
    ['ZA', 4, 'I', 1, 'CV_OL_OK', 'OL-351', 'aux', 'PANEL', 'Conveyor motor overload not tripped'],
    ['ZA', 5, 'O', 0, 'CV_Run', 'M-351', 'mot', 'PE', 'Pallet conveyor run'],
    ['ZB', 1, 'I', 0, 'ST4_Leg1_OnPal', 'PX-401', 'px', 'ST4', 'Pallet leg 1 in place (front-left leg)'],
    ['ZB', 1, 'I', 1, 'ST4_Leg2_OnPal', 'PX-402', 'px', 'ST4', 'Pallet leg 2 in place (front-right leg)'],
    ['ZB', 1, 'I', 2, 'ST4_Leg3_OnPal', 'PX-403', 'px', 'ST4', 'Pallet leg 3 in place (back-left leg)'],
    ['ZB', 1, 'I', 3, 'ST4_Leg4_OnPal', 'PX-404', 'px', 'ST4', 'Pallet leg 4 in place (back-right leg)'],
    ['ZB', 1, 'I', 4, 'ST4_Pal_Pres', 'PX-405', 'px', 'ST4', 'Pallet sitting at the ST4 stop'],
    ['ZB', 1, 'I', 5, 'ST4_Body_Pres', 'PX-406', 'px', 'ST4', 'Dog body on its carrier at the marriage nest'],
    ['ZB', 1, 'I', 6, 'ST4_Clamped', 'PX-407', 'px', 'ST4', 'Body clamp closed'],
    ['ZB', 1, 'I', 7, 'ST4_Unclamped', 'PX-408', 'px', 'ST4', 'Body clamp open'],
    ['ZB', 2, 'I', 0, 'Arm6_BoltAtNose', 'PX-411', 'px', 'ST4', 'Bolt sitting in the nose of Robot arm 6'],
    ['ZB', 2, 'I', 1, 'Arm7_BoltAtNose', 'PX-412', 'px', 'ST4', 'Bolt sitting in the nose of Robot arm 7'],
    ['ZB', 2, 'I', 2, 'BF1_Level_OK', 'LS-421', 'px', 'BF', 'Bowl feeder 1 has bolts'],
    ['ZB', 2, 'I', 3, 'BF2_Level_OK', 'LS-422', 'px', 'BF', 'Bowl feeder 2 has bolts'],
    ['ZB', 2, 'I', 4, 'ZB_Gate_Closed', 'SW-B1', 'sw', 'GATE_B', 'Zone B gate closed (safety switch, monitor contact)'],
    ['ZB', 2, 'I', 5, 'ZB_Disc_On', 'DS-B1', 'aux', 'LOTO_B', 'Zone B disconnect handle ON (aux contact)'],
    ['ZB', 2, 'I', 6, 'ZB_Air_OK', 'PS-B1', 'ps', 'LOTO_B', 'Zone B air above 75 psi'],
    ['ZB', 2, 'I', 7, 'ZB_Safety_OK', 'SR-B', 'aux', 'LOTO_B', 'Zone B safety relay made (gate shut, e-stops in)'],
    ['ZB', 3, 'I', 0, 'ST5_Dog_Pres', 'PE-501', 'pe', 'ST5', 'Finished dog at the test pad (beam blocked)'],
    ['ZB', 3, 'I', 1, 'ST5_Test_OK', 'RX-502', 'aux', 'ST5', 'Finished dog says its self test passed (radio relay)'],
    ['ZB', 4, 'O', 0, 'ST4_Stop_Down', 'SOL-401', 'sol', 'ST4', 'Drop the ST4 pallet stop'],
    ['ZB', 4, 'O', 1, 'ST4_Clamp_Sol', 'SOL-402', 'sol', 'ST4', 'Close the body clamp'],
    ['ZB', 4, 'O', 2, 'BF1_Feed', 'SOL-421', 'sol', 'BF', 'Blow one bolt from feeder 1 up to Robot arm 6'],
    ['ZB', 4, 'O', 3, 'BF2_Feed', 'SOL-422', 'sol', 'BF', 'Blow one bolt from feeder 2 up to Robot arm 7'],
    ['ZB', 4, 'O', 4, 'BC_Run', 'M-451', 'mot', 'ST4', 'Body conveyor run'],
    ['ZB', 4, 'O', 5, 'BC_Nest_Stop_Down', 'SOL-451', 'sol', 'ST4', 'Drop the body stop at the nest'],
    ['ZB', 4, 'O', 6, 'ST5_Test_Start', 'TX-501', 'aux', 'ST5', 'Tell the finished dog to power up and self test'],
    ['ZB', 4, 'O', 7, 'ST5_Release', 'TX-502', 'aux', 'ST5', 'Tell the finished dog to walk off'],
    ['ZB', 5, 'O', 0, 'ZB_Stack_Red', 'LT-B1R', 'lamp', 'GATE_B', 'Zone B stack light red'],
    ['ZB', 5, 'O', 1, 'ZB_Stack_Amber', 'LT-B1A', 'lamp', 'GATE_B', 'Zone B stack light amber'],
    ['ZB', 5, 'O', 2, 'ZB_Stack_Green', 'LT-B1G', 'lamp', 'GATE_B', 'Zone B stack light green']
  ];
  // round 6: plain short names for everything a player reads. Drawing tags (PX-201 and so on) and PLC tags stay as they were.
  const NAMES = {
    'PX-101': 'Load sensor 1', 'PX-102': 'Load sensor 2', 'PX-103': 'Load sensor 3', 'PX-104': 'Load sensor 4',
    'PB-101': 'Left start button', 'PB-102': 'Right start button', 'LC-101': 'Light curtain',
    'PX-111': 'Table stop sensor', 'PX-112': 'Pin in sensor', 'PX-113': 'Pin out sensor', 'PX-201': 'Weld nest sensor', 'PX-301': 'ST3 pallet sensor',
    'SW-A1': 'Gate A switch', 'DS-A1': 'Disconnect A', 'PS-A1': 'Air switch A', 'SR-A': 'Safety relay A',
    'SOL-111': 'Pin valve', 'M-111': 'Table motor', 'SOL-301': 'ST3 stop valve', 'LT-101': 'Load lamp',
    'LT-A1R': 'Zone A red light', 'LT-A1A': 'Zone A amber light', 'LT-A1G': 'Zone A green light', 'LT-A1B': 'Zone A blue light',
    'PE-351': 'Conveyor eye', 'OL-351': 'Conveyor overload', 'M-351': 'Conveyor motor',
    'PX-401': 'Pallet leg sensor 1', 'PX-402': 'Pallet leg sensor 2', 'PX-403': 'Pallet leg sensor 3', 'PX-404': 'Pallet leg sensor 4',
    'PX-405': 'ST4 pallet sensor', 'PX-406': 'Body sensor', 'PX-407': 'Clamp closed sensor', 'PX-408': 'Clamp open sensor',
    'PX-411': 'Arm 6 bolt sensor', 'PX-412': 'Arm 7 bolt sensor', 'LS-421': 'Feeder 1 level', 'LS-422': 'Feeder 2 level',
    'SW-B1': 'Gate B switch', 'DS-B1': 'Disconnect B', 'PS-B1': 'Air switch B', 'SR-B': 'Safety relay B',
    'PE-501': 'Test pad eye', 'RX-502': 'Test pass radio', 'SOL-401': 'ST4 stop valve', 'SOL-402': 'Clamp valve',
    'SOL-421': 'Bolt feed valve 1', 'SOL-422': 'Bolt feed valve 2', 'M-451': 'Body conveyor motor', 'SOL-451': 'Body stop valve',
    'TX-501': 'Test start radio', 'TX-502': 'Release radio', 'LT-B1R': 'Zone B red light', 'LT-B1A': 'Zone B amber light', 'LT-B1G': 'Zone B green light',
    'RD-01': 'Robot dog', 'ZA_IO': 'I/O box A', 'ZB_IO': 'I/O box B', 'BF1': 'Bolt feeder 1', 'BF2': 'Bolt feeder 2'
  };
  // the seven arms, numbered down the line: welders, the leg lifter, the two leg placers, the two bolters
  const ROBOT_NAMES = { Arm1: 'Robot arm 1', Arm2: 'Robot arm 2', Arm3: 'Robot arm 3', Arm4: 'Robot arm 4', Arm5: 'Robot arm 5', Arm6: 'Robot arm 6', Arm7: 'Robot arm 7' };
  const NM_RE = new RegExp('(^|[^\\w.:-])(' + Object.keys(NAMES).sort((a, b) => b.length - a.length).map(k => k.replace(/[-]/g, '\\-')).join('|') + ')(?![\\w-])', 'g');
  const RB_RE = /(^|[^\w.:-])(Arm1|Arm2|Arm3|Arm4|Arm5|Arm6|Arm7)(?![\w:-]|\.\w)/g;
  // plain names in a line of text: "Clean PX-201" reads "Clean Weld nest sensor", "Arm3 fault" reads "Robot arm 3 fault"
  DOG.nm = t => t == null ? t : String(t).replace(NM_RE, (m, a, k) => a + NAMES[k]).replace(RB_RE, (m, a, k) => a + ROBOT_NAMES[k])
    .replace(/\b([A-Z][a-z]+) \1\b/g, '$1'); // "Conveyor PE-351" would read "Conveyor Conveyor eye"
  DOG.NAMES = NAMES; DOG.ROBOT_NAMES = ROBOT_NAMES;
  // round 11: abbreviations spelled out. The first one of a kind in a list shows its full name next to it.
  const KIND = { PX: 'proximity sensor', PE: 'photo eye', PB: 'push button', LC: 'light curtain', SW: 'switch', DS: 'disconnect switch', PS: 'pressure switch', SR: 'safety relay', OL: 'motor overload',
    LS: 'level switch', RX: 'radio receiver', TX: 'radio transmitter', SOL: 'solenoid valve', M: 'motor', LT: 'light' };
  const AREA = { ZA: 'zone A', ZB: 'zone B', ST1: 'station 1', ST2: 'station 2', ST3: 'station 3', ST4: 'station 4', ST5: 'station 5', TT: 'turntable', CV: 'conveyor', BC: 'body conveyor', BF1: 'bolt feeder 1', BF2: 'bolt feeder 2' };
  DOG.FULL = {
    KIND, AREA,
    card: (drop, slot) => `${AREA[drop].replace('z', 'Z')} I/O card #${slot}`,
    addr: p => `${AREA[p.drop].replace('z', 'Z')} I/O card #${p.slot}, ${p.dir === 'I' ? 'input' : 'output'} point ${p.pt}`,
    // what's new in this I/O point's tag and device name, given the prefixes already explained
    point(p, seen) {
      const a = p.tag.split('_')[0], d = p.dev.split('-')[0], out = [];
      if (AREA[a] && !seen.has(a)) { seen.add(a); out.push(`${a} = ${AREA[a]}`); }
      if (KIND[d] && !seen.has(d)) { seen.add(d); out.push(`${d} = ${KIND[d]}`); }
      return out.join(', ');
    }
  };
  const DROPS = {
    ZA: { name: 'ZA_IO', box: 'ZA_IO', desc: 'Zone A remote I/O drop (turntable, weld, transfer, conveyor)', zone: 'A' },
    ZB: { name: 'ZB_IO', box: 'ZB_IO', desc: 'Zone B remote I/O drop (marriage, bolt feed, test pad)', zone: 'B' }
  };
  // field power fuse per input module: drop+slot
  const FUSE = { ZA1: 'F1', ZA2: 'F2', ZA4: 'F3', ZB1: 'F11', ZB2: 'F12', ZB3: 'F13' };
  // Where a device sits: inside a fence (needs the gate open and locked) or outside
  const LOC = {
    ST1: { name: 'ST1 load side', zone: null }, ST2: { name: 'Inside zone A by the weld nest', zone: 'A' },
    ST3: { name: 'Inside zone A by the ST3 stop', zone: 'A' }, PE: { name: 'Conveyor between the zones', zone: null },
    ST4: { name: 'Inside zone B at the marriage nest', zone: 'B' }, ST5: { name: 'ST5 test pad', zone: null },
    BF: { name: 'Bolt feeders', zone: null }, GATE_A: { name: 'Zone A gate', zone: null }, GATE_B: { name: 'Zone B gate', zone: null },
    LOTO_A: { name: 'Zone A power post', zone: null }, LOTO_B: { name: 'Zone B power post', zone: null }, PANEL: { name: 'Main panel', zone: null }
  };

  const points = RAW.map(r => {
    const [drop, slot, dir, pt, tag, dev, kind, loc, desc] = r;
    const addr = `${DROPS[drop].name}:${slot}:${dir}.Pt${pad(pt)}.Data`;
    const wire = drop[1] + slot + pad(pt);
    return {
      addr, tag, dir, drop, slot, pt, dev, kind, loc, desc, wire,
      tb: 'TB-' + drop[1] + ':' + wire, fuse: dir === 'I' ? FUSE[drop + slot] : null,
      zone: LOC[loc] ? LOC[loc].zone : null, box: DROPS[drop].box
    };
  });
  const byTag = {}, byAddr = {}, byDev = {};
  points.forEach(p => { byTag[p.tag] = p; byAddr[p.addr] = p; byDev[p.dev] = p; });
  const modules = [];
  points.forEach(p => {
    let m = modules.find(x => x.drop === p.drop && x.slot === p.slot);
    if (!m) { m = { drop: p.drop, slot: p.slot, dir: p.dir, name: DROPS[p.drop].name + ':' + p.slot, type: p.dir === 'I' ? '8 pt 24V DC sink input' : '8 pt 24V DC source output', fuse: p.fuse, pts: new Array(8).fill(null) }; modules.push(m); }
    m.pts[p.pt] = p;
  });
  // devices a fault can break by "not made" (they must come on during a normal cycle)
  const NOT_MADE = ['ST1_Leg1_Seated', 'ST1_Leg2_Seated', 'ST1_Leg3_Seated', 'ST1_Leg4_Seated', 'TT_Pin_In', 'ST3_Pal_Pres',
    'ST4_Leg1_OnPal', 'ST4_Leg2_OnPal', 'ST4_Leg3_OnPal', 'ST4_Leg4_OnPal', 'ST4_Pal_Pres', 'ST4_Body_Pres', 'ST4_Clamped',
    'Arm6_BoltAtNose', 'Arm7_BoltAtNose', 'ST5_Dog_Pres'];

  function newLink() { return { cable: 1, sensor: 1, dirty: 0, looseSig: 0 }; }
  // V at each test point for an input. target = what the sensor should see; fuseOK = branch fuse good.
  function chain(p, link, target, fuseOK) {
    link = link || newLink();
    const v = { tbSupply: 0, plugBrown: 0, plugBlack: 0, power: false, sensorOut: false, tbSignal: 0, moduleIn: 0 };
    v.tbSupply = fuseOK === false ? 0 : 24;
    v.plugBrown = link.cable ? v.tbSupply : 0;
    v.power = v.plugBrown > 12;
    const sees = link.dirty ? true : !!target;
    v.sensorOut = v.power && !!link.sensor && sees;
    v.plugBlack = v.sensorOut ? v.plugBrown - 0.8 : 0;
    v.tbWire = link.cable ? v.plugBlack : 0;            // voltage on the field wire end
    v.tbSignal = link.looseSig ? 0 : v.tbWire;           // voltage at the module side of the terminal
    v.moduleIn = v.tbSignal > 12 ? 1 : 0;
    return v;
  }

  DOG.IO = { points, byTag, byAddr, byDev, modules, DROPS, LOC, NOT_MADE, newLink, chain, addrs: points.map(p => p.addr) };
})(typeof window !== 'undefined' ? window : globalThis);
