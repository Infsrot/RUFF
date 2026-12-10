// Measures the best possible solve time per fault: follows the hint path with no thinking time.
// Solve time = alarm up to the line back in auto with no alarms. Run: node tests/solvetime.js
const harness = require('./harness');
const types = Object.keys(require('./load')(['plc.js', 'kin.js', 'io.js', 'line.js', 'faults.js']).Faults.TYPES);
for (const type of types) for (const code of ['s1', 's2', 's3']) {
  const h = harness(['faults.js']), { DOG, w, plc } = h;
  h.start(); h.run(70);
  const g = new DOG.Game(w, plc, { mode: 'practice', fault: type, code });
  const tick = (sec, stop) => { const n = Math.round(sec / 0.05); for (let i = 0; i < n; i++) { DOG.Line.step(w, plc, 0.05); g.step(0.05); if (stop && stop()) return true; } return false; };
  tick(400, () => g.alarmLog.length > 0);
  for (let n = 0; n < 120; n++) {
    const s = DOG.Faults.nextStep(w, plc, g); if (!s) break;
    if (s.spot) { DOG.Line.techGo(w, s.spot); tick(60, () => w.tech.spot === s.spot); }
    else if (s.act) { DOG.Tech.do(w, plc, s.act); tick(60, () => !w.tech.act); }
    else if (s.hmi === 'hold') { plc.v.HMI_DogHold = plc.v.HMI_DogHold ? 0 : 1; tick(0.5); }
    else if (s.hmi) { DOG.Line.press(w, plc, s.hmi === 'reset' ? 'HMI_Reset' : s.hmi === 'start' ? 'HMI_Start' : 'HMI_Stop'); tick(0.6); }
    else tick(1);
  }
  tick(5, () => plc.v.Line_Auto && !plc.v.Any_Alarm);
  const c = g.causes[0];
  console.log(type.padEnd(12), code, 'fix', (c.fixedAt - c.alarmAt).toFixed(1), 'up', (w.t - c.alarmAt).toFixed(1), c.solve != null ? 'solve ' + c.solve.toFixed(1) + ' bonus ' + c.bonus : '');
}
