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
    ['ZB', 2, 'I', 0, 'B1_BoltAtNose', 'PX-411', 'px', 'ST4', 'Bolt sitting in the B1 nose'],
    ['ZB', 2, 'I', 1, 'B2_BoltAtNose', 'PX-412', 'px', 'ST4', 'Bolt sitting in the B2 nose'],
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
    ['ZB', 4, 'O', 2, 'BF1_Feed', 'SOL-421', 'sol', 'BF', 'Blow one bolt from feeder 1 up to B1'],
    ['ZB', 4, 'O', 3, 'BF2_Feed', 'SOL-422', 'sol', 'BF', 'Blow one bolt from feeder 2 up to B2'],
    ['ZB', 4, 'O', 4, 'BC_Run', 'M-451', 'mot', 'ST4', 'Body conveyor run'],
    ['ZB', 4, 'O', 5, 'BC_Nest_Stop_Down', 'SOL-451', 'sol', 'ST4', 'Drop the body stop at the nest'],
    ['ZB', 4, 'O', 6, 'ST5_Test_Start', 'TX-501', 'aux', 'ST5', 'Tell the finished dog to power up and self test'],
    ['ZB', 4, 'O', 7, 'ST5_Release', 'TX-502', 'aux', 'ST5', 'Tell the finished dog to walk off'],
    ['ZB', 5, 'O', 0, 'ZB_Stack_Red', 'LT-B1R', 'lamp', 'GATE_B', 'Zone B stack light red'],
    ['ZB', 5, 'O', 1, 'ZB_Stack_Amber', 'LT-B1A', 'lamp', 'GATE_B', 'Zone B stack light amber'],
    ['ZB', 5, 'O', 2, 'ZB_Stack_Green', 'LT-B1G', 'lamp', 'GATE_B', 'Zone B stack light green']
  ];
  const DROPS = {
    ZA: { name: 'ZA_IO', box: 'ZA_IO', desc: 'Zone A remote I/O drop (turntable, weld, transfer, conveyor)', zone: 'A' },
    ZB: { name: 'ZB_IO', box: 'ZB_IO', desc: 'Zone B remote I/O drop (marriage, bolt feed, test pad)', zone: 'B' }
  };
  // field power fuse per input module: drop+slot
  const FUSE = { ZA1: 'F1', ZA2: 'F2', ZA4: 'F3', ZB1: 'F11', ZB2: 'F12', ZB3: 'F13' };
  // Where a device sits: inside a fence (needs LOTO) or outside
  const LOC = {
    ST1: { name: 'ST1 load side', zone: null }, ST2: { name: 'Inside zone A by the weld nest', zone: 'A' },
    ST3: { name: 'Inside zone A by the ST3 stop', zone: 'A' }, PE: { name: 'Conveyor between the zones', zone: null },
    ST4: { name: 'Inside zone B at the marriage nest', zone: 'B' }, ST5: { name: 'ST5 test pad', zone: null },
    BF: { name: 'Bolt feeders', zone: null }, GATE_A: { name: 'Zone A gate', zone: null }, GATE_B: { name: 'Zone B gate', zone: null },
    LOTO_A: { name: 'Zone A LOTO point', zone: null }, LOTO_B: { name: 'Zone B LOTO point', zone: null }, PANEL: { name: 'Main panel', zone: null }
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
    'B1_BoltAtNose', 'B2_BoltAtNose', 'ST5_Dog_Pres'];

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
