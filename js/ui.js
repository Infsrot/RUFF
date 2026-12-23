// DOG page: sim loop, HMI, alarms, sequence, I/O, tech pad, shift. The PLC tab's editor is ladder.js.
(function () {
  const DOG = window.DOG, P = DOG.PLC, Line = DOG.Line, IO = DOG.IO;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtT = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const TEST = /[?&]test\b/.test(location.search);
  const SAVE = 'dog.program.v1';
  const STOCK_TEXT = DOG.PROGRAM_TEXT;
  const STOCK = P.parseProgram(STOCK_TEXT);

  // ---------- state ----------
  let w, plc, game, speed = 1, paused = false, tab = 'hmi', acc = 0, last = performance.now(), uiAt = 0;
  const ui = { ioSel: null };

  function newPLC(prog, keep) {
    const c = new P.Controller(prog, { ioAddrs: IO.addrs });
    if (keep) {
      Object.keys(c.v).forEach(k => {
        const a = keep.v[k], d1 = c.prog.tags[k], d0 = keep.prog.tags[k];
        if (a === undefined || !d0 || d0.type !== d1.type) return;
        c.v[k] = typeof a === 'object' ? Object.assign({}, a) : a;
      });
      Object.assign(c.io, keep.io); Object.assign(c.forces, keep.forces); // copied in, not swapped: the compiled rungs already hold on to c.io
    }
    return c;
  }
  function loadSaved() {
    try { const t = localStorage.getItem(SAVE); if (t) return P.parseProgram(t); } catch (e) { /* bad save, ignore */ }
    return null;
  }
  function save() { try { const t = P.serialize(plc.prog); if (t === P.serialize(STOCK)) localStorage.removeItem(SAVE); else localStorage.setItem(SAVE, t); } catch (e) { /* storage off */ } }
  const nm = x => (DOG.nm ? DOG.nm(x) : x); // round 6: plain names for devices and robots in anything a player reads
  function toast(msg) { const t = $('toast'); t.textContent = nm(msg); t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3200); }

  function boot(opts) {
    opts = opts || {};
    w = Line.create();
    const mine = opts.program === 'mine' ? loadSaved() : (opts.program === 'stock' ? null : loadSaved());
    plc = newPLC(mine || P.clone(STOCK));
    game = new DOG.Game(w, plc, opts.game || { mode: 'free' });
    lad.reset();
    Line.press(w, plc, 'HMI_Start', 6);
    if (TEST) { const old = window.__dog || {}; window.__dog = { get w() { return w; }, get plc() { return plc; }, get game() { return game; }, Line, DOG, step: n => { for (let i = 0; i < n; i++) { Line.step(w, plc, 0.05); game.step(0.05); } }, boot }; ['lad', 'showTab', 'importText', 'xref', 'find', 'card', 'techGo', 'refresh'].forEach(k => { if (old[k]) window.__dog[k] = old[k]; }); }
  }

  // ---------- main loop ----------
  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000); last = now;
    if (!paused) {
      // the sim follows the screen: each frame runs all the time that passed, cut into equal steps of 50 ms or less,
      // so dogs and arms move every frame instead of hopping 20 times a second
      acc += dt * speed;
      const n = Math.min(50, Math.ceil(acc / 0.05 - 1e-9));
      if (n > 0) { const h = Math.min(0.05, acc / n); for (let i = 0; i < n; i++) { Line.step(w, plc, h); game.step(h, dt / n); } acc = Math.max(0, acc - n * h); if (acc > 0.05) acc = 0; }
    }
    if (DOG.Scene && DOG.Scene.ok) DOG.Scene.frame(paused ? 0 : dt * speed, dt, w, plc);
    if (now - uiAt > 200) { uiAt = now; refresh(); }
    requestAnimationFrame(frame);
  }

  // quick start balloon under the Shift difficulty tab; it fades on its own after a few seconds, or at the first click
  function guide() {
    const g = $('guide'), tb = document.querySelector('[data-tab="shift"]');
    if (!g || !tb) return;
    const place = () => {
      const r = tb.getBoundingClientRect(), W = g.offsetWidth || 300;
      if (r.width && r.bottom > 0 && r.bottom < innerHeight - 140) {
        const mid = r.left + r.width / 2, left = Math.max(12, Math.min(innerWidth - W - 12, mid - W + 46));
        g.classList.remove('mid'); g.style.left = left + 'px'; g.style.top = (r.bottom + 10) + 'px';
        g.style.setProperty('--tail', Math.max(12, Math.min(W - 30, mid - left - 9)) + 'px');
      } else { g.classList.add('mid'); g.style.left = ''; g.style.top = ''; }
    };
    let gone = false;
    const hide = () => {
      if (gone) return; gone = true;
      document.removeEventListener('pointerdown', hide, true); removeEventListener('resize', place);
      g.classList.add('out'); setTimeout(() => { g.hidden = true; }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 850);
    };
    g.hidden = false; place();
    document.addEventListener('pointerdown', hide, true); addEventListener('resize', place);
    // count from when the page is really on screen: the first 3D frames can take a while on a slow device
    let n = 0; const f = () => { if (gone) return; if (++n < 3) requestAnimationFrame(f); else setTimeout(hide, 4200); };
    requestAnimationFrame(f);
  }

  // ---------- tabs ----------
  function showTab(t) {
    if (tab === 'plc' && t !== 'plc') lad.max(false);
    tab = t;
    const pw = t === 'plc'; if ($('app').classList.contains('plcw') !== pw) { $('app').classList.toggle('plcw', pw); setTimeout(() => DOG.Scene && DOG.Scene.ok && DOG.Scene.resize(), 50); }
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
    document.querySelectorAll('.pane').forEach(p => { p.hidden = p.id !== 'p-' + t; });
    tabsInView();
    build[t] && build[t]();
    refresh();
  }
  const build = {}, live = {};
  function refresh() {
    foot(); strip(); lookText();
    // the Maintenance Group Lead reacts to each fix once the line is back up: thumbs up with a bonus, thumbs down if it took too long
    if (game.reacts && game.reacts.length) {
      const R = game.reacts.splice(0), r = R[R.length - 1];
      R.forEach(x => { if (DOG.Scene && DOG.Scene.leadReact) DOG.Scene.leadReact(x.good); });
      toast(r.good ? `${r.tier}! Line back up ${fmtT(r.solve)} after the alarm.${r.pts ? ` +${r.pts} bonus.` : ''} The Maintenance Group Lead gives you a thumbs up.`
        : `Line back up after ${fmtT(r.solve)}. Too slow for a bonus, and the Maintenance Group Lead gives you a thumbs down.`);
    }
    if (DOG.Music && DOG.Music.alarm) DOG.Music.alarm(!!plc.v.Any_Alarm); // the fault song plays while an alarm is up
    $('almCnt').textContent = Object.keys(game.active).length || '';
    live[tab] && live[tab]();
    glow();
  }

  // ---------- footer + 3D chips ----------
  function foot() {
    const v = plc.v, auto = v.Line_Auto, alm = v.Any_Alarm;
    $('cLine').className = 'chip' + (alm ? ' bad' : '');
    $('cLine').innerHTML = 'LINE <b>' + (alm ? 'ALARM' : auto ? 'AUTO' : 'STOPPED') + '</b>';
    const o = w.out;
    [['lAr', 'ZA_Stack_Red'], ['lAa', 'ZA_Stack_Amber'], ['lAg', 'ZA_Stack_Green'], ['lBr', 'ZB_Stack_Red'], ['lBa', 'ZB_Stack_Amber'], ['lBg', 'ZB_Stack_Green']].forEach(([id, t]) => $(id).classList.toggle('on', !!o[t]));
    $('cBuilt').textContent = w.counters.built;
    const t = w.tech;
    $('cTech').innerHTML = 'Nic <b>' + esc(nm(t.act ? t.act.label + ' ' + Math.ceil(t.busy) + 's' : t.path.length ? 'walking to ' + spotName(t.dest) : 'at ' + spotName(t.spot))) + '</b>';
    $('forcedBar').classList.toggle('on', Object.keys(plc.forces).length > 0);
  }
  const SPOT_NAMES = { BENCH: 'the bench', PANEL: 'the main panel', ST1: 'ST1 load side', LOTO_A: 'the zone A power post', GATE_A: 'zone A gate', ZA_IO: 'I/O box A', IN_A: 'inside zone A', ST2: 'the weld nest (inside A)', ST3: 'the ST3 stop (inside A)', PE: 'the conveyor eye', ZB_IO: 'I/O box B', LOTO_B: 'the zone B power post', GATE_B: 'zone B gate', IN_B: 'inside zone B', ST4: 'the marriage nest (inside B)', ST5: 'the ST5 test pad', BF: 'the bolt feeders' };
  const spotName = s => SPOT_NAMES[s] || s || '...';

  // ---------- step text from the program ----------
  function stepInfo(st, step) {
    let txt = '';
    st.routines.forEach(r => r.rungs.forEach(g => {
      if (txt || !g.comment) return;
      let a = false, b = false;
      P.eachIns(g.ast, i => { if (i.op === 'EQU' && i.args[0] === st.tag && Number(i.args[1]) === step) a = true; if ((i.op === 'MOV' && i.args[1] === st.tag) || i.op === 'OTE' || i.op === 'OTL') b = true; });
      if (a && b) txt = g.comment;
    }));
    return txt || (step === 0 ? 'Idle, waiting to start' : 'Step ' + step);
  }
  function stationAlarm(pre) { return Object.keys(game.active).some(k => k.split('_')[1] === pre); }

  // ---------- HMI ----------
  build.hmi = () => {
    $('p-hmi').innerHTML = `
      <div class="row"><button class="pb go" id="hStart">START</button><button class="pb st" id="hStop">STOP</button><button class="pb rs" id="hReset">RESET</button><button class="pb dh" id="hHold" aria-pressed="false">HOLD DOG</button></div>
      <div id="hBanner"></div>
      <div class="card"><h4>Stations</h4><div class="grid2" id="hSt"></div></div>
      <div class="card"><h4>Robots</h4><div class="grid2" id="hRob"></div></div>
      <div class="card"><h4>Line</h4><div class="grid2" id="hLine"></div></div>
      <p class="help">START puts the line in auto, but both gates have to be shut first. RESET clears alarms and robot faults once whatever caused them is fixed. HOLD DOG parks the robot dog after its current move so you can get at the load nest.</p>`;
    $('hStart').onclick = () => Line.press(w, plc, 'HMI_Start');
    $('hStop').onclick = () => Line.press(w, plc, 'HMI_Stop');
    $('hReset').onclick = () => Line.press(w, plc, 'HMI_Reset');
    $('hHold').onclick = () => { plc.v.HMI_DogHold = plc.v.HMI_DogHold ? 0 : 1; };
  };
  // alarm message with its area in front, unless the message already starts with it (no "ST1 ST1 start pressed...")
  const areaFull = a => DOG.FULL.AREA[a] ? `<span class="full">(${DOG.FULL.AREA[a]})</span> ` : ''; // the first one in a list shows its full name
  const almText = a => { const t = nm(a.text) || ''; return t.indexOf(a.station + ' ') === 0 || t === a.station ? t : a.station + ' ' + t; };
  const ROB_ST = { idle: 'Home', run: 'Busy', ret: 'Going home', done: 'Done', fault: 'FAULT' };
  const DOG_ST = { arm: 'Loading', do: 'Busy', idle: 'Charging', press: 'Pressing start', stow: 'Stowing arm', wait: 'Waiting', wake: 'Waking up', walk: 'Walking', held: 'Held' };
  live.hmi = () => {
    if (!$('hSt')) return;
    $('hHold').setAttribute('aria-pressed', !!plc.v.HMI_DogHold);
    $('hHold').textContent = plc.v.HMI_DogHold ? 'RELEASE DOG' : 'HOLD DOG';
    const fo = game.firstOut;
    $('hBanner').innerHTML = fo ? `<div class="banner"><b>${esc(fo.station)}</b> ${esc(almText(fo).slice(fo.station.length + 1) || almText(fo))}${fo.step != null ? ' <span class="muted">(step ' + fo.step + ')</span>' : ''}${fo.robot ? '<br><span class="small">' + esc(nm(fo.robot)) + '</span>' : ''}</div>` : '';
    $('hSt').innerHTML = DOG.Diag.stations(plc).map((st, i) => {
      const step = plc.get(st.tag), flt = stationAlarm(st.pre), run = plc.get(st.pre + '_Run');
      const cls = flt ? 'flt' : !plc.v.Line_Auto ? 'off' : step ? 'run' : 'wait';
      return `<div class="tile ${cls}"><b>${esc(st.prog)}</b> ${i ? '' : areaFull(st.pre)}<span class="muted">step ${step}</span><span class="s">${esc(stepInfo(st, step))}${run === 0 && plc.v.Line_Auto && !flt ? ' (not allowed to run)' : ''}</span></div>`;
    }).join('') + `<div class="tile ${plc.v.ALM_CV_PE || plc.v.ALM_CV_OL ? 'flt' : w.out.CV_Run ? 'run' : 'off'}"><b>CV_Conveyor</b><span class="s">${w.out.CV_Run ? 'Running' : 'Stopped'}. Conveyor eye ${plc.get('CV_PE_Mid') ? 'blocked' : 'clear'}</span></div>`;
    $('hRob').innerHTML = Object.values(w.rob).map(r => `<div class="tile ${r.st === 'fault' ? 'flt' : r.st === 'idle' ? 'wait' : 'run'}"><b>${esc(nm(r.id))}</b> ${ROB_ST[r.st] || r.st}${r.st === 'done' && r.hold ? ' (holding)' : ''}${r.prog ? ' <span class="muted">prog ' + r.prog + '</span>' : ''}<span class="s">${esc(nm(r.msg || (w.halt ? 'Stopped, a gate is open' : DOG.DESC[r.id].t)))}</span></div>`).join('') +
      `<div class="tile ${plc.v.HMI_DogHold ? 'wait' : 'run'}"><b>Robot dog</b> ${esc(DOG_ST[w.dog.state] || w.dog.state)}<span class="s">${esc(nm(w.dog.waitMsg) || (plc.v.HMI_DogHold ? 'held from the HMI' : 'working'))}. Battery ${Math.round(w.dog.battery)}%</span></div>`;
    const Z = w.zones, zt = z => `Zone ${z}: gate ${Z[z].gate ? 'shut' : 'OPEN'}${Z[z].lock ? ', LOCKED' : ''}, air ${Math.round(Z[z].airP)} psi`;
    $('hLine').innerHTML = `<div class="tile"><b>Mode</b><span class="s">${plc.v.Line_Auto ? 'Auto' : 'Stopped'}${plc.v.Any_Alarm ? ', alarm active' : ''}</span></div><div class="tile"><b>Dogs built</b><span class="s">${w.counters.built} in ${fmtT(w.t)}</span></div><div class="tile ${Line.zonePower(w, 'A') ? '' : 'flt'}"><span class="s">${zt('A')}</span></div><div class="tile ${Line.zonePower(w, 'B') ? '' : 'flt'}"><span class="s">${zt('B')}</span></div>`;
  };

  // ---------- Alarms ----------
  build.alm = () => {
    $('p-alm').innerHTML = `<div class="row"><button class="btn" id="aAck">ACK all</button><button class="btn rs" id="aReset">RESET</button><span class="muted small">First out is the alarm that came on first. Start there.</span></div>
      <div class="card"><h4>Active</h4><div id="aAct"></div></div><div class="card"><h4>History</h4><div id="aHist"></div></div>`;
    $('aAck').onclick = () => { game.alarmLog.forEach(a => { a.ack = true; }); live.alm(); };
    $('aReset').onclick = () => Line.press(w, plc, 'HMI_Reset');
  };
  live.alm = () => {
    if (!$('aAct')) return;
    const act = Object.values(game.active).sort((a, b) => a.t - b.t), seen = new Set(), area = a => { const f = seen.has(a) ? '' : areaFull(a); seen.add(a); return esc(a) + (f ? '<br>' + f : ''); };
    $('aAct').innerHTML = act.length ? `<table><tr><th>Time</th><th>Area</th><th>Message</th><th>Step</th><th></th></tr>${act.map(a => `<tr class="act${a.ack ? ' ack' : ''}${game.firstOut === a ? ' first' : ''}"><td>${fmtT(a.t)}</td><td>${area(a.station)}</td><td>${esc(nm(a.text))}${a.robot ? '<br><span class="small">' + esc(nm(a.robot)) + '</span>' : ''}</td><td>${a.step == null ? '' : a.step}</td><td><button class="btn small" data-seq="${esc(a.station)}">Sequence</button></td></tr>`).join('')}</table>` : '<p class="muted">No active alarms.</p>';
    const h = game.alarmLog.slice(-40).reverse();
    $('aHist').innerHTML = h.length ? `<table><tr><th>On</th><th>Off</th><th>Message</th></tr>${h.map(a => `<tr><td>${fmtT(a.t)}</td><td>${a.cleared ? fmtT(a.cleared) : '<span class="red">active</span>'}</td><td>${esc(almText(a))}</td></tr>`).join('')}</table>` : '<p class="muted">Nothing yet.</p>';
    $('aAct').querySelectorAll('[data-seq]').forEach(b => { b.onclick = () => showTab('seq'); });
  };

  // ---------- Sequence ----------
  // round 4: each station is a step track (where it is), one plain "waiting on" line (what it needs next),
  // and the full rung by rung list folded up underneath for when you want to dig
  build.seq = () => {
    ui.seqHTML = null;
    $('p-seq').innerHTML = '<p class="help">Each station runs through numbered steps. The track shows where it is, and the line under it says what it\'s waiting for, read live from the program. Open Full rung list to see every condition.</p><div id="sqList"></div>';
    $('sqList').addEventListener('toggle', e => { const c = e.target.closest('[data-st]'); if (c && e.target.tagName === 'DETAILS') { if (e.target.open) ui.seqOpen.add(c.dataset.st); else ui.seqOpen.delete(c.dataset.st); } }, true);
  };
  ui.seqOpen = new Set();
  function condHTML(c) {
    if (c.any) return `<div class="cond ${c.ok ? 'ok' : ''}"><i class="d"></i><span>${esc(nm(DOG.Diag.condText(plc, c)))}</span></div>`;
    const io = IO.byTag[c.args[0]];
    let h = `<div class="cond ${c.ok ? 'ok' : ''}"><i class="d"></i><span>${esc(nm(DOG.Diag.condText(plc, c)))}${io ? ` <span class="muted small">${esc(nm(io.dev))} ${io.addr}</span>` : ''}</span></div>`;
    if (c.sub) h += '<div class="sub">' + c.sub.map(condHTML).join('') + '</div>';
    return h;
  }
  // every step number a station uses, from its EQU and MOV instructions
  function stepList(st) {
    const k = st.pi + '|' + P.serialize(plc.prog).length; if (ui.stepsKey && ui.stepsKey[st.prog] === k) return ui.steps[st.prog];
    const set = new Set([0]);
    st.routines.forEach(r => r.rungs.forEach(g => { if (!g.err) P.eachIns(g.ast, i => { if (i.op === 'EQU' && i.args[0] === st.tag && !isNaN(+i.args[1])) set.add(+i.args[1]); if (i.op === 'MOV' && i.args[1] === st.tag && !isNaN(+i.args[0])) set.add(+i.args[0]); }); }));
    ui.steps = ui.steps || {}; ui.stepsKey = ui.stepsKey || {};
    ui.steps[st.prog] = [...set].sort((a, b) => a - b); ui.stepsKey[st.prog] = k;
    return ui.steps[st.prog];
  }
  // one condition in plain words: what it is, then the device and tag so you can go find it
  function plainCond(c) {
    const tag = c.args[0], io = IO.byTag[tag], td = plc.prog.tags[tag] && plc.prog.tags[tag].desc;
    const name = io ? io.desc : td || (/\.DN$/.test(tag) ? 'timer ' + tag.replace(/\.DN$/, '') + ' to finish' : null);
    if (!name || (c.op !== 'XIC' && c.op !== 'XIO')) return `<b>${esc(nm(DOG.Diag.condText(plc, c)))}</b>`;
    return `<b>${esc(c.op === 'XIO' ? 'not: ' + name : name)}</b> <span class="muted small">${io ? esc(nm(io.dev)) + ', ' : ''}${esc(tag)}</span>`;
  }
  live.seq = () => {
    if (!$('sqList')) return;
    const idle = P.notCalled(plc.prog);
    const html = DOG.Diag.stations(plc).map((st, i) => {
      const wf = DOG.Diag.waitingFor(plc, st), flt = stationAlarm(st.pre), steps = stepList(st).slice();
      if (steps.indexOf(wf.step) < 0) steps.push(wf.step);
      const open = []; wf.rungs.forEach(g => g.conds.forEach(c => { if (!c.ok) open.push(c); }));
      const waitTxt = idle.some(x => x.pi === st.pi && x.name === st.prog) ? `Nothing jumps to ${esc(st.prog)}, so it isn't running. Put its JSR back in MainRoutine.` : !wf.rungs.length ? 'Nothing moves this step on. Check the program.' : open.length ? 'Waiting on: ' + open.map(c => c.any ? `<b>any of ${c.any.map(x => esc(x.args[0])).join(' / ')}</b>` : plainCond(c)).join('<span class="sep">, </span>') : 'All set. It moves on next scan.';
      return `<div class="card sq${flt ? ' flt' : ''}" data-st="${esc(st.prog)}"><h4>${esc(st.prog)} ${i ? '' : areaFull(st.pre)}<span class="stp">step ${wf.step}</span>${flt ? ' <span class="almtag">ALARM</span>' : ''}</h4>
        <div class="track">${steps.map(n => `<span class="${n === wf.step ? 'now' : n < wf.step ? 'past' : ''}">${n}</span>`).join('')}</div>
        <div class="doing">${esc(stepInfo(st, wf.step))}</div>
        <div class="wait${open.length ? ' stuck' : ''}">${waitTxt}</div>
        <details${ui.seqOpen.has(st.prog) ? ' open' : ''}><summary>Full rung list</summary>
        ${wf.rungs.length ? wf.rungs.map(r => `<div style="margin-top:6px"><button class="btn small" data-jump="${st.pi}:${esc(r.routine)}:${r.n}">Rung ${r.n}</button> <span class="muted small">${esc(r.comment)}</span>${r.conds.map(condHTML).join('')}</div>`).join('') : '<div class="muted small">No rung moves this step on.</div>'}</details></div>`;
    }).join('');
    // only touch the page when something changed, so a click never lands on a card that just got replaced
    if (html === ui.seqHTML) return;
    ui.seqHTML = html; $('sqList').innerHTML = html;
    $('sqList').querySelectorAll('[data-jump]').forEach(b => { b.onclick = () => { const [pi, r, n] = b.dataset.jump.split(':'); jump(+pi, r, +n); }; });
  };

  // ---------- PLC ----------
  // the editor itself lives in ladder.js. This side owns the controller and swaps in whatever program the editor hands over
  const lad = DOG.Ladder({ stock: STOCK, plc: () => plc, nm, toast, showTab: t => showTab(t), toPLC: () => { if (tab !== 'plc') showTab('plc'); },
    install(prog) { const scans = plc.scans; plc = newPLC(prog, plc); plc.scans = scans; game.plc = plc; save(); },
    importFile: () => $('importFile').click(),
    exportFile() {
      const b = new Blob([P.serialize(plc.prog)], { type: 'text/plain' }), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = 'DOG_program.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Exporting DOG_program.txt. If no file shows up (some shared links block downloads), use Copy whole program and paste it into a .txt file.');
    },
    copyProgram() {
      const fail = () => toast('Copy was blocked here. Use Save as .txt file instead.');
      try { navigator.clipboard.writeText(P.serialize(plc.prog)).then(() => toast('Program copied. Paste it into a .txt file to keep it, and use Open .txt file to load it back.'), fail); } catch (e) { fail(); }
    },
    ioCard(i) { showTab('io'); const m = document.querySelectorAll('#ioM .mod')[i]; document.querySelectorAll('#ioM .mod.sel').forEach(x => x.classList.remove('sel')); if (m) { m.classList.add('sel'); m.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } },
    show3D(dev) { if (DOG.Scene && DOG.Scene.ok) { DOG.Scene.focusDev(dev); const v = $('stage').getBoundingClientRect(); if (v.top < 0 || v.top > innerHeight * 0.6) $('stage').scrollIntoView({ block: 'start' }); } },
    rack: () => rackLive(), mark: () => tryMark(), tryShow: v => tryShow(v) });
  const jump = (pi, routine, n, marks) => { showTab('plc'); lad.jump(pi, routine, n, marks); };
  const xref = q => lad.xref(q);
  const find = q => { if (tab !== 'plc') showTab('plc'); lad.find(q); };
  build.plc = () => {
    if ($('ld')) return; // stays put between visits, so half-done edits and open windows are still there
    $('p-plc').innerHTML = '<div id="plcHost"></div><section class="tryit" id="tryit" aria-label="Try it guide"></section>';
    lad.build($('plcHost')); tryDraw();
  };
  // ---------- round 10: the PLC Try it guide ----------
  // A small glass box at the bottom of the PLC tab that walks a player through one safe rung: the spare blue lamp on
  // top of the zone A stack light (ZA_Stack_Blue, a spare output nothing else drives) comes on while the line is in auto.
  // Each step lights up the part of the screen it talks about. "Hide guide" is remembered; the Try it guide button brings it back.
  const TRY_KEY = 'dog.tryit', TRY_RUNG = 'XIC(Line_Auto)OTE(ZA_Stack_Blue);';
  let tryI = 0, tryHidden = (() => { try { return localStorage.getItem(TRY_KEY) === 'off'; } catch (e) { return false; } })();
  const mainIdx = () => Math.max(0, plc.prog.programs.findIndex(p => p.name === 'MainProgram'));
  // the lamp rung goes in Line_Control, with the other stack lights. An imported program without one uses its first routine
  const tryRi = () => Math.max(0, plc.prog.programs[mainIdx()].routines.findIndex(r => r.name === 'Line_Control'));
  const tryRt = () => plc.prog.programs[mainIdx()].routines[tryRi()].name;
  const myRung = () => { const r = plc.prog.programs[mainIdx()].routines[tryRi()]; return r ? r.rungs.findIndex(g => /OTE\(\s*ZA_Stack_Blue\s*\)/.test(g.text || '')) : -1; };
  const flat = t => String(t || '').replace(/\s+/g, '');
  const mine = () => lad.st.edits.filter(e => e.pi === mainIdx() && e.ri === tryRi());
  const newest = () => { const L = mine().filter(e => e.kind === 'new'); return L[L.length - 1]; };
  const inMain = () => { const d = lad.st.doc; return d.k === 'r' && d.pi === mainIdx() && d.ri === tryRi(); };
  const ie = op => document.querySelector(`#ldEls [data-op="${op}"]`);
  const TRY = [
    { t: 'Try it: your first rung', p: ['Add one rung that turns on the blue lamp on top of the zone A stack light while the line runs in auto.',
      'That lamp is a spare. Nothing else uses it, so this can\'t hurt the line or your score.', 'Open Line_Control in the Controller Organizer. That\'s the routine with the stack light rungs.', 'You can also double-click its JSR in MainRoutine.'],
      go: ['Open Line_Control', () => lad.openRoutine(mainIdx(), tryRi())],
      spot: () => [$('pTree') && $('pTree').querySelector(`[data-p="${mainIdx()}"][data-r="${tryRi()}"]`)],
      done: () => inMain(), get ok() { return tryRt() + ' is open. Press Next.'; } },
    { t: 'Add a rung', p: ['Click the (End) rung at the bottom, then press the Rung button on the instruction toolbar.', 'A new rung shows up with an i next to it. That means it\'s a pending edit, so the controller doesn\'t have it yet.'],
      go: ['Scroll to it', () => { lad.openRoutine(mainIdx(), tryRi()); const b = $('pAddEnd'); if (b) b.scrollIntoView({ block: 'center', behavior: 'smooth' }); }],
      spot: () => [$('pAddEnd'), ie('RUNG')],
      done: () => inMain() && !!newest(), ok: 'There\'s your rung. Press Next.' },
    { t: 'Drop in the instructions', p: ['Press ⊣ ⊢ (Examine If Closed) on the toolbar, then ( ) (Output Energize). You can also drag them onto the rung and let go on a green dot.', 'Hover over a button to see what it is. On a phone, hold your finger on it.'],
      spot: () => [ie('XIC'), ie('OTE')],
      done: () => { const e = newest(); return !!e && /XIC\(.*OTE\(/.test(e.text) || myRung() >= 0; }, ok: 'Both are on the rung. Press Next.' },
    { t: 'Give them tags', p: ['Click the ? over the contact and pick Line_Auto. Then click the ? over the coil and pick ZA_Stack_Blue.', 'Start typing and the list narrows down.'],
      spot: () => [...document.querySelectorAll('#lad .rung.mine .op.q')],
      done: () => mine().some(e => flat(e.text) === TRY_RUNG) || myRung() >= 0, ok: 'Tags are in. Press Next.' },
    { t: 'Accept, test, assemble', p: ['Press Accept, then Test. Your rung starts running, and Untest would take it back out.', 'Happy with it? Press Assemble and it\'s part of the program. Finalize All Edits does all three at once.'],
      spot: () => lad.st.testing ? [$('leM')] : mine().some(e => e.acc) ? [$('leT')] : [$('leA'), $('leF')],
      done: () => myRung() >= 0 && !lad.st.testing, ok: 'Your rung is in and running. Press Next.' },
    { t: 'See it work', p: ['The blue lamp on the zone A stack light is lit while the line is in auto, and your contact and coil are green.',
      'Press STOP and the lamp goes out. Press START and it comes back. Point 7 on slot 3 of I/O box A lights up with it on the I/O tab.'],
      go: ['Show the stack light', () => { lad.max(false); if (DOG.Scene.ok && !DOG.Scene.focusDev('LT-A1B')) DOG.Scene.view('za'); const v = document.querySelector('.view'); if (v) v.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }],
      spot: () => { const n = myRung(); return [n >= 0 && inMain() && $('lad') ? $('lad').querySelector(`.rung[data-n="${n}"]`) : null]; },
      done: () => !!(w.out && w.out.ZA_Stack_Blue), ok: 'The blue lamp is on.', wait: 'The lamp is off right now. Is the line in auto? Press START.' },
    { t: 'Put it back', p: ['To take your rung out, click its number, press Delete, then Finalize All Edits. Undo works too.', 'Restore stock puts the whole original program back any time.'],
      spot: () => [$('pUndo'), $('pRestore')],
      done: () => myRung() < 0, ok: 'Back to stock.' }
  ];
  function tryShow(v) {
    tryHidden = !v; try { if (v) localStorage.removeItem(TRY_KEY); else localStorage.setItem(TRY_KEY, 'off'); } catch (e) { /* storage off: it just shows again next visit */ }
    tryDraw();
    if (v && $('tryit')) $('tryit').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function tryDraw() {
    const box = $('tryit'); if (!box) return;
    if ($('pTry')) $('pTry').hidden = !tryHidden;
    box.hidden = tryHidden;
    if (tryHidden) { tryMark(); return; }
    const S = TRY[tryI], last = tryI === TRY.length - 1, par = a => (a || []).map(x => `<p>${esc(x)}</p>`).join('');
    box.innerHTML = `<div class="tuth"><b>Try it guide</b><span class="cnt">Step ${tryI + 1} of ${TRY.length}</span><button type="button" class="hideg" id="tryHide">Hide guide</button></div>
      <div class="tryb"><h3>${esc(S.t)}</h3>${par(S.p)}
      ${S.go ? `<button type="button" class="tbtn go" id="tryGo">${esc(S.go[0])}</button>` : ''}<div class="tryok" id="tryOk" role="status"></div></div>
      <div class="tryf"><button type="button" class="tbtn" id="tryBack"${tryI ? '' : ' disabled'}>Back</button>
        <div class="tutdots" role="group" aria-label="Steps">${TRY.map((x, k) => `<button type="button" data-k="${k}" aria-label="Step ${k + 1}: ${esc(x.t)}"${k === tryI ? ' aria-current="step"' : ''}><i></i></button>`).join('')}</div>
        <button type="button" class="tbtn nx" id="tryNext">${last ? 'Start over' : 'Next'}</button></div>`;
    $('tryHide').onclick = () => { tryShow(false); toast('Guide hidden. The Try it guide button at the top of the PLC window brings it back.'); };
    $('tryBack').onclick = () => tryGo(tryI - 1);
    $('tryNext').onclick = () => tryGo(last ? 0 : tryI + 1);
    box.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => tryGo(+b.dataset.k); });
    if (S.go) $('tryGo').onclick = () => { S.go[1](); tryMark(); };
    tryMark(); tryCheck();
  }
  function tryGo(k) { tryI = Math.max(0, Math.min(TRY.length - 1, k)); tryDraw(); const h = $('tryit') && $('tryit').querySelector('h3'); if (h) h.scrollIntoView({ block: 'nearest' }); }
  // light up what the current step talks about, and only that. Called again whenever the ladder redraws
  function tryMark() {
    document.querySelectorAll('.tryspot').forEach(e => e.classList.remove('tryspot'));
    if (tryHidden || tab !== 'plc' || !$('tryit')) return;
    (TRY[tryI].spot() || []).filter(Boolean).forEach(e => e.classList.add('tryspot'));
  }
  let tryOkKey = '';
  function tryCheck() {
    const el = $('tryOk'); if (!el || tryHidden) return;
    const S = TRY[tryI], d = !!S.done(), k = tryI + ':' + d;
    if (k === tryOkKey && el.textContent) return; tryOkKey = k;
    el.className = 'tryok' + (d ? '' : ' wait');
    el.textContent = d ? '✓ ' + S.ok : (S.wait || '');
    if (tryI > 0 && tryI < 5) tryMark();
  }

  function importText(text) {
    let prog;
    try { prog = P.parseProgram(text); } catch (e) { toast('Import refused: ' + e.message + '. Kept the program you had.'); return false; }
    lad.importProg(prog, 'Imported and running.');
    const bad = plc.compileErrors.length; if (bad) toast(`Imported. ${bad} rung${bad > 1 ? 's' : ''} failed verify and will not run.`);
    return true;
  }
  $('importFile').onchange = e => { const f = e.target.files[0]; if (!f) return; f.text().then(importText); e.target.value = ''; };
  live.plc = () => { lad.live(); rackLive(); tryCheck(); };
  // small drawing of the main panel: 24V supply, controller, and the two remote drops it talks to
  function rackSVG() {
    const led = (id, x, y, lbl) => `<circle data-led="${id}" class="rl-led" cx="${x}" cy="${y}" r="3.2"/><text x="${x + 6}" y="${y + 3}" class="rl-t">${lbl}</text>`;
    const drop = (x, name) => `<g><rect x="${x}" y="58" width="74" height="40" rx="4" class="rl-box"/><rect x="${x + 4}" y="62" width="14" height="32" rx="2" class="rl-adp"/>${[0, 1, 2, 3, 4].map(i => `<rect x="${x + 21 + i * 10}" y="62" width="8" height="32" rx="1.5" class="rl-card"/>`).join('')}<text x="${x + 37}" y="110" text-anchor="middle" class="rl-n">${name}</text></g>`;
    return `<svg viewBox="0 0 340 116" width="340" height="116" role="img" aria-label="Main panel: power supply, controller and the two remote I/O drops">
      <rect x="2" y="4" width="150" height="88" rx="6" class="rl-pan"/><text x="10" y="17" class="rl-n">Main panel</text>
      <rect x="10" y="24" width="30" height="60" rx="3" class="rl-ps"/><text x="25" y="58" text-anchor="middle" class="rl-t">24V</text><text x="25" y="68" text-anchor="middle" class="rl-t">PS1</text>
      <rect x="46" y="24" width="98" height="60" rx="3" class="rl-cpu"/><text x="52" y="36" class="rl-n">Controller</text>
      ${led('run', 54, 46, 'RUN')}${led('ok', 54, 58, 'OK')}${led('io', 98, 46, 'I/O')}${led('force', 98, 58, 'FORCE')}
      <rect x="52" y="66" width="12" height="12" rx="2" class="rl-port"/><text x="68" y="76" class="rl-t">ENET</text>
      <path d="M64 78 C 150 100, 150 60, 178 70" class="rl-net"/><path d="M178 78 L 264 78" class="rl-net"/>
      ${drop(178, 'ZA_IO')}${drop(264, 'ZB_IO')}
    </svg>`;
  }
  function rackLive() {
    const r = $('plcRack'); if (!r) return;
    if (!r.firstChild) r.innerHTML = rackSVG();
    const on = { run: true, ok: !plc.prog.programs.some(p => p.routines.some(q => q.rungs.some(g => g.err))), io: true, force: Object.keys(plc.forces).length > 0 };
    r.querySelectorAll('[data-led]').forEach(e => e.setAttribute('class', 'rl-led' + (on[e.dataset.led] ? ' on ' + e.dataset.led : '')));
  }
  // ---------- I/O ----------
  build.io = () => {
    $('p-io').innerHTML = '<div id="ioArt"></div><p class="help">These are the two remote I/O drops. A lit amber LED is an input the card sees on, and a lit green one is an output the PLC is turning on. The sensor\'s own LED isn\'t shown here, so send Nic out to look at it. Tap a card to jump to its points, and tap a point to see its wiring.</p><div id="ioD"></div><div class="mods" id="ioM"></div>';
    $('ioArt').innerHTML = ['ZA', 'ZB'].map(dropSVG).join('');
    $('ioArt').querySelectorAll('[data-mod]').forEach(g => { g.onclick = () => { const i = +g.dataset.mod, m = document.querySelectorAll('#ioM .mod')[i]; document.querySelectorAll('#ioM .mod.sel').forEach(x => x.classList.remove('sel')); if (m) { m.classList.add('sel'); m.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }; });
    const seen = new Set(), fullOf = p => { const t = DOG.FULL.point(p, seen); return t ? `<small class="full">${esc(t)}</small>` : ''; };
    $('ioM').innerHTML = IO.modules.map(m => `<div class="mod"><h5>${esc(m.name)}${m.slot === 1 ? ` <span class="full">(${esc(DOG.FULL.card(m.drop, m.slot))})</span>` : ''}</h5><div class="small muted">${esc(m.type)}${m.fuse ? ', fuse ' + m.fuse : ''}</div>${m.pts.map((p, i) => p ? `<div class="pt${p.dir === 'O' ? ' out' : ''}" data-a="${esc(p.addr)}"><span class="n">${String(i).padStart(2, '0')}</span><span class="led" id="io_${p.tag}"></span><span>${esc(p.tag)} <span class="muted">${esc(p.dev)}</span>${fullOf(p)}</span></div>` : `<div class="pt"><span class="n">${String(i).padStart(2, '0')}</span><span class="led"></span><span class="muted">spare</span></div>`).join('')}</div>`).join('');
    $('ioM').querySelectorAll('[data-a]').forEach(d => { d.onclick = () => { ui.ioSel = d.dataset.a; ioDetail(); }; });
    ioDetail();
  };
  function ioDetail() {
    const p = ui.ioSel && IO.byAddr[ui.ioSel]; const el = $('ioD'); if (!el) return;
    if (!p) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="card"><h4>${esc(nm(p.dev))} <span class="muted small">${esc(p.dev)}, ${esc(p.tag)}</span></h4><div class="small wh">${esc(p.desc)}</div><table style="margin-top:6px"><tr><td class="muted">Address</td><td>${esc(p.addr)} <span class="full">(${esc(DOG.FULL.addr(p))})</span></td></tr><tr><td class="muted">Wire / terminal</td><td>${esc(p.wire)} on ${esc(p.tb)} <span class="full">(terminal block ${esc(p.drop[1])})</span> in ${esc(p.box)}</td></tr>${p.fuse ? `<tr><td class="muted">Field power</td><td>${esc(p.fuse)} <span class="full">(fuse ${esc(p.fuse.slice(1))})</span></td></tr>` : ''}<tr><td class="muted">Device sits at</td><td>${esc((IO.LOC[p.loc] || {}).name || p.loc)}${p.zone ? ' (open and lock gate ' + p.zone + ' first)' : ''}</td></tr></table>
      <div class="row" style="margin-top:6px"><button class="btn" id="ioX">Cross ref in PLC</button><button class="btn" id="io3">Show in 3D</button><button class="btn" id="ioGo">Send the tech there</button></div></div>`;
    $('ioX').onclick = () => xref(p.tag);
    $('io3').onclick = () => DOG.Scene && DOG.Scene.ok && DOG.Scene.focusDev(p.dev);
    $('ioGo').onclick = () => techGo(p.zone ? 'GATE_' + p.zone : p.loc === 'PANEL' ? 'PANEL' : p.loc);
  }
  // one remote drop drawn small: adapter with its status LEDs, then each 8 point card with live LEDs
  function dropSVG(drop) {
    const D = IO.DROPS[drop], mods = IO.modules.map((m, i) => ({ m, i })).filter(x => x.m.drop === drop), W = 46 + mods.length * 44;
    const card = ({ m, i }, k) => { const x = 46 + k * 44, out = m.dir === 'O';
      return `<g data-mod="${i}" class="io-card${out ? ' out' : ''}" tabindex="0" role="button" aria-label="${esc(m.name)} ${esc(m.type)}"><title>${esc(m.name)}: ${esc(m.type)}</title>
        <rect x="${x}" y="6" width="40" height="88" rx="3" class="io-body"/><rect x="${x}" y="6" width="40" height="11" rx="3" class="io-head"/><text x="${x + 20}" y="14.5" text-anchor="middle" class="io-t">${out ? 'OUT' : 'IN'} ${m.slot}</text>
        ${m.pts.map((p, n) => `<rect x="${x + 6 + (n % 2) * 16}" y="${22 + Math.floor(n / 2) * 11}" width="12" height="7" rx="1.5" class="io-led" ${p ? `data-led="${esc(p.tag)}"` : ''}/>`).join('')}
        <rect x="${x + 3}" y="68" width="34" height="22" rx="2" class="io-tb"/>${[0, 1, 2, 3].map(n => `<circle cx="${x + 8 + n * 8}" cy="79" r="2.4" class="io-screw"/>`).join('')}</g>`; };
    return `<svg viewBox="0 0 ${W + 4} 112" width="${W + 4}" height="112" class="io-drop" role="img" aria-label="${esc(D.desc)}">
      <rect x="2" y="6" width="40" height="88" rx="3" class="io-adp"/><text x="22" y="20" text-anchor="middle" class="io-t">ADPT</text>
      <circle cx="12" cy="32" r="3" class="io-st on"/><text x="18" y="35" class="io-s">PWR</text><circle cx="12" cy="44" r="3" class="io-st on"/><text x="18" y="47" class="io-s">NET</text>
      <rect x="9" y="58" width="26" height="12" rx="2" class="io-port"/><circle cx="22" cy="82" r="5" class="io-port"/>
      ${mods.map(card).join('')}
      <text x="4" y="108" class="io-n">${esc(D.name)}</text><text x="${W}" y="108" text-anchor="end" class="io-s">${esc(D.desc.replace(/^Zone . remote I\/O drop /, ''))}</text></svg>`;
  }
  live.io = () => {
    IO.points.forEach(p => {
      const on = !!(p.dir === 'I' ? plc.io[p.addr] : w.out[p.tag]), e = $('io_' + p.tag); if (e) e.classList.toggle('on', on);
      const d = document.querySelector(`#ioArt [data-led="${p.tag}"]`); if (d) d.setAttribute('class', 'io-led' + (on ? ' on' : ''));
    });
  };

  // ---------- Tech ----------
  const GO = [['Outside', ['BENCH', 'PANEL', 'ST1', 'PE', 'ST5', 'ZA_IO', 'ZB_IO', 'GATE_A', 'GATE_B']], ['Inside zone A (open and lock gate A)', ['ST2', 'ST3']], ['Inside zone B (open and lock gate B)', ['ST4']]];
  const GO_NAMES = { BENCH: 'Bench', PANEL: 'Main panel', ST1: 'ST1 load side', PE: 'Conveyor eye', ST5: 'Test pad', ZA_IO: 'I/O box A', ZB_IO: 'I/O box B', GATE_A: 'Gate A', GATE_B: 'Gate B', ST2: 'Weld nest', ST3: 'ST3 stop', ST4: 'Marriage nest' };
  function techGo(spot, stay) {
    const r = Line.techGo(w, spot);
    if (!r.ok) toast(r.why); else if (!stay && tab !== 'tech') showTab('tech');
    return r.ok;
  }

  // round 11: Look (and the meter) zooms the 3D view in on the part. What he finds shows under it, with a way back out
  const LOOKS = { look: 1, meter: 1, metertb: 1 }, STAY = { clean: 1, tighten: 1, cable: 1, sensor: 1, reseat10: 1, reseat40: 1 };
  function techAct(id) {
    const r = DOG.Tech.do(w, plc, id), [verb, arg] = id.split(':'), S = DOG.Scene;
    if (!r.ok) return toast(r.msg);
    if (!S || !S.ok) return;
    if (LOOKS[verb]) {
      S.look(arg);
      const st = $('stage').getBoundingClientRect(); // on a phone the buttons can sit below the 3D view: bring it back on screen
      if (st.top < 0 || st.top > innerHeight * 0.6) $('stage').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } else if (!STAY[verb]) S.lookEnd();
  }
  function lookBar(arg) {
    const b = $('lookBar'); ui.look = arg; b.hidden = !arg;
    if (arg) { ui.lookN = (w.notes || []).length; lookText(); }
  }
  function lookText() {
    if (!ui.look) return;
    const t = w.tech, n = w.notes || [], txt = t.act ? nm(t.act.label) + '...' : n.length > ui.lookN ? nm(n[n.length - 1].text) : '';
    if ($('lookTxt').textContent !== txt) $('lookTxt').textContent = txt;
  }
  $('lookBack').onclick = () => DOG.Scene.lookEnd();

  // ---------- control strip under the 3D: run the line and Nic without leaving the view ----------
  function stripInit() {
    $('xStart').onclick = () => Line.press(w, plc, 'HMI_Start');
    $('xStop').onclick = () => Line.press(w, plc, 'HMI_Stop');
    $('xReset').onclick = () => Line.press(w, plc, 'HMI_Reset');
    $('xHold').onclick = () => { plc.v.HMI_DogHold = plc.v.HMI_DogHold ? 0 : 1; };
    $('xAlm').onclick = () => showTab('alm');
    $('xCol').onclick = e => { const open = e.currentTarget.getAttribute('aria-expanded') !== 'true'; e.currentTarget.setAttribute('aria-expanded', open); $('xMore').hidden = !open; e.currentTarget.innerHTML = 'Nic ' + (open ? '&#9662;' : '&#9652;'); setTimeout(() => DOG.Scene && DOG.Scene.ok && DOG.Scene.resize(), 30); };
    $('xGo').innerHTML = '<option value="">Go to...</option>' + GO.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(s => `<option value="${s}">${GO_NAMES[s]}</option>`).join('')}</optgroup>`).join('');
    $('xGo').onchange = e => { const v = e.target.value; e.target.value = ''; if (v) techGo(v, true); };
  }
  function strip() {
    const v = plc.v, act = Object.values(game.active).sort((a, b) => b.t - a.t)[0];
    $('xAlm').classList.toggle('on', !!act);
    const at = act ? almText(act) : v.Line_Auto ? 'No alarms. Line running.' : 'No alarms. Line stopped, hit START.';
    if ($('xAlm').textContent !== at) $('xAlm').textContent = at;
    $('xHold').setAttribute('aria-pressed', !!v.HMI_DogHold); $('xHold').textContent = v.HMI_DogHold ? 'RELEASE DOG' : 'HOLD DOG';
    const t = w.tech, wh = t.act ? t.act.label + ' ' + Math.ceil(t.busy) + 's' : t.path.length ? 'walking to ' + spotName(t.dest) : 'at ' + spotName(t.spot);
    if ($('xWhere').textContent !== nm(wh)) $('xWhere').textContent = nm(wh);
    if ($('xMore').hidden) return;
    // with the hint glow on and Nic's next move being a walk, the strip gets a plain "Go to ..." button for it,
    // so the glow always sits on a button that does the next step (round 6: it used to land on the Go to list)
    const hs = glowOn && game.mode !== 'free' && !t.path.length && !t.act ? DOG.Faults.nextStep(w, plc, game) : null, sug = hs && hs.spot && hs.spot !== t.spot ? hs.spot : '';
    const acts = DOG.Tech.actions(w, plc), key = (t.spot || '') + '|' + (t.act ? 1 : 0) + '|' + sug + '|' + acts.map(a => a.id + (a.ok ? 1 : 0)).join(',');
    if (key === ui.stripKey) return;
    ui.stripKey = key;
    const ok = acts.filter(a => a.ok), shown = ok.slice(0, 8);
    $('xActs').innerHTML = (sug ? `<button class="sug" data-go="${esc(sug)}" title="Send Nic there">Go to ${esc(GO_NAMES[sug] || sug)}</button>` : '') +
      shown.map(a => `<button data-act="${esc(a.id)}" title="${esc(nm(a.why || a.group))}">${esc(nm(a.label))}</button>`).join('') +
      (acts.length > shown.length ? `<button class="more" data-more="1">${shown.length ? 'More' : 'Actions'} in the Nic tab</button>` : '');
    $('xActs').querySelectorAll('[data-act]').forEach(b => { b.onclick = () => techAct(b.dataset.act); });
    $('xActs').querySelectorAll('[data-go]').forEach(b => { b.onclick = () => techGo(b.dataset.go, true); });
    const m = $('xActs').querySelector('[data-more]'); if (m) m.onclick = () => showTab('tech');
  }
  build.tech = () => {
    $('p-tech').innerHTML = `<div class="card" style="margin-top:0"><h4>Nic <span class="muted small" id="tWhere"></span></h4><div id="tBusy" class="small busy"></div></div>
      <div class="card"><h4>Go to</h4>${GO.map(([g, l]) => `<div class="agrp"><span>${g}</span><div class="spots">${l.map(s => `<button class="btn" data-go="${s}">${GO_NAMES[s]}</button>`).join('')}</div></div>`).join('')}</div>
      <div class="card"><h4>Do</h4><div id="tActs"></div></div>
      <div class="card"><h4>Lockout</h4><div id="tLoto"></div></div>
      <div class="card"><h4>Notes <button class="btn small" id="tHint" style="float:right">Hint</button></h4><div class="notes" id="tNotes"></div></div>`;
    $('p-tech').querySelectorAll('[data-go]').forEach(b => { b.onclick = () => techGo(b.dataset.go); });
    $('tHint').onclick = () => {
      if (game.mode === 'free') return toast('Hints are for shifts and practice. In free run nothing breaks unless you break it.');
      DOG.Tech.note(w, 'Hint: ' + game.hint());
    };
    ui.actKey = '';
  };
  live.tech = () => {
    if (!$('tActs')) return;
    const t = w.tech;
    $('tWhere').textContent = t.path.length ? 'walking to ' + spotName(t.dest) : 'at ' + spotName(t.spot);
    $('tBusy').textContent = t.act ? nm(t.act.label) + '... ' + Math.ceil(t.busy) + ' s' : '';
    $('p-tech').querySelectorAll('[data-go]').forEach(b => b.classList.toggle('here', b.dataset.go === t.spot));
    const acts = DOG.Tech.actions(w, plc);
    const key = (t.spot || '') + '|' + acts.map(a => a.id + (a.ok ? 1 : 0)).join(',');
    if (key !== ui.actKey) {
      ui.actKey = key;
      const groups = {}, firstTB = acts.find(a => a.id.startsWith('metertb:')), tbOf = a => IO.byTag[a.id.split(':')[1]];
      acts.forEach(a => { (groups[a.group] = groups[a.group] || []).push(a); });
      $('tActs').innerHTML = acts.length ? Object.keys(groups).map(g => `<div class="agrp"><span>${esc(nm(g))}</span><div class="acts">${groups[g].map(a => `<button class="btn" data-act="${esc(a.id)}" ${a.ok ? '' : 'disabled'} title="${esc(nm(a.why))}">${esc(nm(a.label))}${a === firstTB ? ` <span class="full">(terminal block ${tbOf(a).drop[1]}, wire ${tbOf(a).wire})</span>` : ''}</button>`).join('')}</div></div>`).join('') : `<p class="muted small">${t.spot ? 'Nothing to work on here. Send Nic somewhere.' : 'Walking...'}</p>`;
      $('tActs').querySelectorAll('[data-act]').forEach(b => { b.onclick = () => techAct(b.dataset.act); });
    }
    const Z = w.zones, row = z => { const q = Z[z]; return `<div class="small wh" style="margin-top:4px">Zone ${z}</div><div class="loto"><span class="${q.gate ? '' : 'y'}">Gate ${q.gate ? 'shut' : 'OPEN'}</span><span class="${q.lock ? 'y' : ''}">My lock ${q.lock ? 'ON' : 'off'}</span></div>`; };
    $('tLoto').innerHTML = row('A') + row('B') + '<p class="help">Going in: open the gate, the whole line stops, put your lock on the gate. Coming out: lock off, shut the gate, then RESET and START.</p>';
    const notes = (w.notes || []).slice(-60).reverse();
    const nk = notes.length + ':' + (notes[0] ? notes[0].t : 0);
    if (nk !== ui.noteKey) { ui.noteKey = nk; $('tNotes').innerHTML = notes.length ? notes.map(n => `<div><i>${fmtT(n.t)}</i>${esc(nm(n.text))}</div>`).join('') : '<div class="muted">What you see and measure shows up here.</div>'; }
  };

  // ---------- hint glow: a slow pulse on the next button that gets you closer to fixing the fault ----------
  let glowOn = (() => { try { return localStorage.getItem('dog.glow') !== '0'; } catch (e) { return true; } })();
  const HMI_BTN = { hold: ['hHold', 'xHold'], reset: ['hReset', 'xReset', 'aReset'], start: ['hStart', 'xStart'] };
  function glowTargets() {
    if (!glowOn || game.mode === 'free') return [];
    const s = DOG.Faults.nextStep(w, plc, game), t = w.tech; if (!s) return [];
    if (s.hmi) return HMI_BTN[s.hmi].map($).filter(Boolean);
    if (t.act) return [];
    if (s.spot) {
      if (t.path.length && t.dest === s.spot) return [];
      const l = [...document.querySelectorAll(`[data-go="${s.spot}"]`)];
      if ($('xMore').hidden) l.push($('xCol'));
      return l;
    }
    if (s.act) {
      if (t.path.length) return [];
      const l = [...document.querySelectorAll(`[data-act="${s.act}"]`)];
      // the Nic tab shows every action, so only point at the strip's way in when that tab isn't open
      if (tab !== 'tech') {
        if ($('xMore').hidden) l.push($('xCol'));
        else if (!$('xActs').querySelector(`[data-act="${s.act}"]`)) { const m = $('xActs').querySelector('[data-more]'); if (m) l.push(m); }
      }
      return l;
    }
    return [];
  }
  function glow() {
    const now = new Set(glowTargets().filter(Boolean));
    document.querySelectorAll('.glow').forEach(e => { if (!now.has(e)) e.classList.remove('glow'); });
    now.forEach(e => e.classList.add('glow'));
  }

  // ---------- Shift difficulty ----------
  const DIFFS = [
    ['easy', 'Easy', 'The easy ones: misloaded legs and dirty sensors. One every 1.5 to 3 minutes.'],
    ['hard', 'Hard', 'More kinds of faults, like loose wires and rough rides, and never the same one twice in a row. One every 1 to 2 minutes.'],
    ['legendary', 'Legendary', 'Every kind of fault, one every 40 to 80 seconds. Now and then a second one hits while you\'re on the first.']
  ];
  const diffName = k => (DIFFS.find(d => d[0] === k) || [k, k])[1];
  build.shift = () => {
    const ft = Object.keys(DOG.Faults.TYPES), MIN = DOG.Faults.SHIFT_MIN;
    $('p-shift').innerHTML = `
      <div class="card" style="margin-top:0"><h4>Shift difficulty</h4>
        <p class="small" style="margin:0 0 8px">Pick one to start a shift. It runs ${MIN} minutes, and things break at random. Getting the line back up is on you.</p>
        <div class="diffs">${DIFFS.map(([k, n, d]) => `<button class="diff" data-diff="${k}"><b>${n}</b><span>${esc(d)}</span></button>`).join('')}</div>
        <div class="row" style="margin-top:10px"><label class="f">Shift code<input class="in" type="text" id="sCode" value="${Math.floor(Math.random() * 90000) + 10000}" size="8"></label>
        <label class="f">Program<select id="sProg"><option value="stock">Stock</option><option value="mine">Mine (saved edits)</option></select></label></div>
        <p class="muted small" style="margin:6px 0 0">Starting resets the line. Same shift code and difficulty, same faults at the same times.</p></div>
      <div class="card"><h4>Other ways to play</h4>
        <div class="row"><button class="btn" id="sFree">Free run</button><span class="muted small">No faults. Nothing breaks unless you break it.</span></div>
        <div class="row" style="margin-top:8px"><label class="f">Practice one fault<select id="sFault">${ft.map(k => `<option value="${k}">${esc(DOG.Faults.TYPES[k].name)}</option>`).join('')}</select></label><button class="btn" id="sPractice">Practice</button></div></div>
      <div class="card"><h4>Hints</h4><label class="tog"><input type="checkbox" id="glowT"${glowOn ? ' checked' : ''}> <span><b>Hint glow</b> The next button that gets you closer to the fix pulses softly. Turn it off for a real test.</span></label></div>
      <div class="card"><h4>Now</h4><div id="sNow"></div></div>
      <div class="card"><h4>Score</h4><div id="sScore"></div></div>
      <div class="card"><h4>Report</h4><div id="sRep"></div></div>
      <p class="help">Shifts are ${MIN} minutes. 2x, 5x and 10x only make the shop move faster: the shift, your fix times and the downtime all count normal seconds. Points: +100 a dog. Fast fix bonus, counted from the alarm to the line back in auto: +150 under 30 s, +100 under 60 s, +50 under 90 s. Slower than 90 s gets no bonus. Then -1 a second of downtime, -40 for swapping a part that was fine, -50 for each force left on, -15 a hint.</p>`;
    const go = (g, msg) => {
      boot({ program: $('sProg').value, game: Object.assign({ code: $('sCode').value.trim() || '1' }, g) });
      if (DOG.Scene && DOG.Scene.ok) DOG.Scene.reset();
      toast(msg);
      showTab('hmi');
    };
    document.querySelectorAll('[data-diff]').forEach(b => { b.onclick = () => go({ mode: 'shift', diff: b.dataset.diff }, `${diffName(b.dataset.diff)} shift started. ${MIN} minutes on the clock.`); });
    $('sFree').onclick = () => go({ mode: 'free' }, 'Free run. Nothing breaks unless you break it.');
    $('glowT').onchange = e => { glowOn = e.target.checked; try { localStorage.setItem('dog.glow', glowOn ? '1' : '0'); } catch (x) { /* storage off */ } ui.stripKey = ''; strip(); glow(); };
    $('sPractice').onclick = () => go({ mode: 'practice', fault: $('sFault').value }, 'Practice fault is in. Watch for the alarm.');
  };
  live.shift = () => {
    if (!$('sNow')) return;
    const el = w.clock - game.t0;
    $('sNow').innerHTML = `<div class="small wh">${game.mode === 'free' ? 'Free run' : game.mode === 'shift' ? `${diffName(game.diff)} shift ${esc(game.code)}, ${fmtT(Math.max(0, game.lengthS - el))} left${game.over ? ' <span class="amb">SHIFT OVER</span>' : ''}` : 'Practice'}. Faults so far: ${game.causes.length}, still open: ${game.openCauses().length}. Downtime ${fmtT(game.downtime)}.</div>`;
    const s = game.score();
    $('sScore').innerHTML = `<table class="score">${s.rows.map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td></td><td>${s.total}</td></tr></table>`;
    const rep = game.report();
    $('sRep').innerHTML = game.over || game.mode === 'practice' ? (rep.length ? `<table><tr><th>Fault</th><th>Where</th><th>Fix time</th><th>Back up</th><th>Bonus</th></tr>${rep.map(r => `<tr><td>${r.fixedAt || game.over ? esc(r.name) : '???'}</td><td>${r.fixedAt || game.over ? esc(nm(r.dev || '')) : ''}</td><td>${r.fixTime != null ? fmtT(r.fixTime) : '<span class="red">not fixed</span>'}</td><td>${r.solve != null ? fmtT(r.solve) : ''}</td><td>${r.solve != null ? (r.bonus ? '+' + r.bonus : '0') : ''}</td></tr>`).join('')}</table>` : '<p class="muted">No faults.</p>') : '<p class="muted">Once the shift is over, this lists what broke and how long each fix took. No peeking.</p>';
  };

  // ---------- 3D part cards ----------
  function card(key) {
    const pi = $('pinfo');
    let o = null;
    const io = IO.byDev[key];
    if (io) {
      const v = io.dir === 'I' ? plc.io[io.addr] : w.out[io.tag];
      o = { t: nm(io.dev), d: io.desc, rows: [['Drawing tag', io.dev + ', PLC tag ' + io.tag], ['Address', io.addr + ' (' + DOG.FULL.addr(io) + ')'], ['Wire', io.wire + ' on ' + io.tb + ' (' + io.box + ')'], io.fuse ? ['Field power', io.fuse] : null, ['PLC sees', v ? '1 (24V)' : '0'], ['Sits at', (IO.LOC[io.loc] || {}).name + (io.zone ? ', open and lock gate ' + io.zone + ' first' : '')]].filter(Boolean), tag: io.tag, spot: io.zone ? 'GATE_' + io.zone : io.loc };
    } else if (DOG.DESC[key]) o = DOG.DESC[key];
    if (!o) { pi.hidden = true; return; }
    $('piT').textContent = nm(o.t);
    $('piB').innerHTML = `${o.d ? `<p>${esc(nm(o.d))}</p>` : ''}${o.rows ? `<dl>${o.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(k === 'Drawing tag' || k === 'PLC tag' ? v : nm(v))}</dd>`).join('')}</dl>` : ''}<div class="acts">${o.tag ? `<button class="btn" id="piXr">Cross ref</button>` : ''}${o.spot && GO_NAMES[o.spot] !== undefined ? `<button class="btn" id="piGo">Send the tech</button>` : ''}</div>`;
    if (o.tag) $('piXr').onclick = () => xref(o.tag);
    if (o.spot && $('piGo')) $('piGo').onclick = () => techGo(o.spot);
    pi.hidden = false;
  }
  $('piX').onclick = () => { $('pinfo').hidden = true; };

  // ---------- round 9: tabs on one line, More views, How to play ----------
  // the tab row never wraps. If it's wider than the panel it scrolls sideways, with a soft fade on the side that has more
  function tabFade() {
    const T = document.querySelector('.tabs'); if (!T) return;
    T.classList.toggle('fl', T.scrollLeft > 2);
    T.classList.toggle('fr', T.scrollLeft + T.clientWidth < T.scrollWidth - 2);
  }
  function tabsInView() {
    const T = document.querySelector('.tabs'), b = T && T.querySelector('[aria-selected=true]');
    if (b && T.scrollWidth > T.clientWidth + 2) {
      const l = b.offsetLeft - T.offsetLeft, r = l + b.offsetWidth;
      if (l < T.scrollLeft + 20) T.scrollLeft = Math.max(0, l - 30); else if (r > T.scrollLeft + T.clientWidth - 20) T.scrollLeft = r - T.clientWidth + 30;
    }
    tabFade();
  }
  (() => {
    const T = document.querySelector('.tabs');
    T.addEventListener('scroll', tabFade, { passive: true });
    // a mouse wheel scrolls the row sideways when there's more to see
    T.addEventListener('wheel', e => { if (T.scrollWidth > T.clientWidth + 2 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { T.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    addEventListener('resize', tabFade);
    setTimeout(tabFade, 300);
  })();

  // More views: opens on a tap or click, big rows, closes when you pick one, press Esc or tap anywhere else
  const MV = { btn: $('moreBtn'), menu: $('moreMenu') };
  function moreOpen(v) {
    if (!MV.btn) return;
    if (v === undefined) v = MV.menu.hidden;
    MV.menu.hidden = !v; MV.btn.setAttribute('aria-expanded', v);
    if (!v) return;
    const r = MV.btn.getBoundingClientRect(), W = MV.menu.offsetWidth, H = MV.menu.offsetHeight;
    const left = Math.max(8, Math.min(innerWidth - W - 8, r.left));
    const top = r.bottom + 6 + H < innerHeight - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - H);
    MV.menu.style.left = left + 'px'; MV.menu.style.top = top + 'px';
    (MV.menu.querySelector('.on') || MV.menu.querySelector('button')).focus({ preventScroll: true });
  }
  if (MV.btn) {
    MV.btn.onclick = () => moreOpen();
    MV.menu.addEventListener('keydown', e => {
      const items = [...MV.menu.querySelectorAll('button')], k = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); moreOpen(false); MV.btn.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(k + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(k - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Tab') moreOpen(false);
    });
    document.addEventListener('pointerdown', e => { if (!MV.menu.hidden && !MV.menu.contains(e.target) && !MV.btn.contains(e.target)) moreOpen(false); }, true);
    addEventListener('resize', () => moreOpen(false));
    addEventListener('scroll', () => { if (!MV.menu.hidden) moreOpen(false); }, { passive: true });
  }
  // the More views button names the view it's on, so you can tell where you are
  function camShown(name) {
    document.querySelectorAll('[data-cam]').forEach(x => x.classList.toggle('on', x.dataset.cam === name));
    const m = MV.menu && MV.menu.querySelector(`[data-cam="${name}"]`);
    if (MV.btn) { MV.btn.classList.toggle('on', !!m); $('moreLab').textContent = m ? m.dataset.short : 'More views'; }
  }

  // "Take me there" from the tutorial: open the place and make it glow for a few seconds (not the hint glow)
  let spotT = 0;
  function spot(els, scrollTo) {
    document.querySelectorAll('.tutspot').forEach(e => e.classList.remove('tutspot'));
    els = els.filter(Boolean);
    els.forEach(e => e.classList.add('tutspot'));
    clearTimeout(spotT); spotT = setTimeout(() => els.forEach(e => e.classList.remove('tutspot')), 3400);
    const t = scrollTo || els[0];
    if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  const tabBtn = t => document.querySelector(`[data-tab="${t}"]`);
  function tutGo(to) {
    if (to === 'shift') { showTab('shift'); spot([tabBtn('shift'), document.querySelector('#p-shift .diffs')], document.querySelector('.panel')); }
    else if (to === 'sound') spot([$('musicBtn'), $('musicVol'), $('musicNext')]);
    else if (to === 'alarm') spot([$('xAlm'), $('lAr') && $('lAr').closest('.chip'), $('cLine')]);
    else if (to === 'nic') { if ($('xMore').hidden) $('xCol').click(); spot([$('xMore')], $('strip')); }
    else if (to.startsWith('tab:')) { const t = to.slice(4); showTab(t); spot([tabBtn(t), $('p-' + t)], document.querySelector('.panel')); }
  }
  let toldReopen = false;
  if (DOG.Tut) DOG.Tut.bind({
    go: tutGo,
    closed() { if (!toldReopen) { toldReopen = true; setTimeout(() => toast('You can reopen the tutorial any time with How to play at the top.'), 120); } }
  });
  if ($('howBtn')) $('howBtn').onclick = () => DOG.Tut && DOG.Tut.open(0);

  // ---------- wiring ----------
  document.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => showTab(b.dataset.tab); });
  document.querySelectorAll('[data-spd]').forEach(b => { b.onclick = () => { speed = +b.dataset.spd; document.querySelectorAll('[data-spd]').forEach(x => x.classList.toggle('on', x === b)); }; });
  $('pauseBtn').onclick = e => { paused = !paused; e.currentTarget.setAttribute('aria-pressed', paused); e.currentTarget.classList.toggle('on', paused); e.currentTarget.textContent = paused ? 'Paused' : 'Pause'; };
  $('wideBtn').onclick = e => { const on = $('app').classList.toggle('wide'); e.currentTarget.setAttribute('aria-pressed', on); setTimeout(() => DOG.Scene && DOG.Scene.ok && DOG.Scene.resize(), 50); };

  stripInit();
  boot();
  if (DOG.Scene) {
    const ok = DOG.Scene.init({ canvas: $('cv'), stage: $('stage'), tip: $('tip'), lbls: $('lbls'), zhint: $('zhint'), onPick: card, world: w });
    if (!ok) $('nogl').style.display = 'grid';
    document.querySelectorAll('[data-cam]').forEach(b => { b.onclick = () => { if (b.closest('.vmenu')) { moreOpen(false); MV.btn.focus({ preventScroll: true }); } DOG.Scene.ok && DOG.Scene.view(b.dataset.cam); }; });
    // the highlighted camera button follows the view, and clears when a drag ends the tour
    DOG.Scene.onView = camShown; DOG.Scene.onLook = lookBar;
    if (DOG.Music) DOG.Music.bind($('musicBtn'), $('musicVol'), $('musicNext'));
    $('vibeBtn').onclick = e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); DOG.Scene.ok && DOG.Scene.vibe(on); };
    $('lblBtn').onclick = e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', on); DOG.Scene.ok && DOG.Scene.labels(on); };
    $('zIn').onclick = () => DOG.Scene.ok && DOG.Scene.zoom(1 / 1.25);
    $('zOut').onclick = () => DOG.Scene.ok && DOG.Scene.zoom(1.25);
  }
  showTab('hmi');
  // the tutorial opens on every visit until the player ticks "Don't show this again". The quick start balloon is for visits without it
  if (!(DOG.Tut && DOG.Tut.auto())) guide();
  if (loadSaved()) setTimeout(() => toast('Running your saved program. To go back, open the PLC tab and press Restore stock.'), 800);
  requestAnimationFrame(frame);
  if (TEST) Object.assign(window.__dog, { lad, showTab, importText, xref, find, card, techGo, refresh });
})();
