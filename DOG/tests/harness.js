// Builds a line + stock PLC for tests and steps it.
const load = require('./load');
module.exports = function harness(extra) {
  const DOG = load(['plc.js', 'io.js', 'program.js', 'line.js'].concat(extra || []));
  const plc = new DOG.PLC.Controller(DOG.PLC.parseProgram(DOG.PROGRAM_TEXT), { ioAddrs: DOG.IO.addrs });
  const w = DOG.Line.create();
  const h = { DOG, plc, w,
    run(sec, stopIf) { const n = Math.round(sec / 0.05); for (let i = 0; i < n; i++) { DOG.Line.step(w, plc, 0.05); if (stopIf && stopIf()) return true; } return false; },
    press(tag) { DOG.Line.press(w, plc, tag); },
    alarms() { return Object.keys(plc.v).filter(k => k.startsWith('ALM_') && plc.v[k]); },
    built() { return plc.v.Dogs_Built.ACC; },
    start() { h.press('HMI_Start'); h.run(0.3); }
  };
  return h;
};
