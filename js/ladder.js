// RUFF ladder editor (round 13): the PLC tab, laid out like the software nic uses at work.
// Menus, online bar, instruction toolbar with tabs, Controller Organizer, routine tabs, tag monitor, cross reference, errors.
// ui.js owns the controller and hands it over through X. This file owns the program being edited:
//   base = the program as last assembled, edits = online edits on top of it (see P.editRows), testing = accepted edits are running.
(function () {
  const DOG = window.DOG, P = DOG.PLC, IO = DOG.IO;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const NAME = { XIC: 'Examine If Closed', XIO: 'Examine If Open', OTE: 'Output Energize', OTL: 'Output Latch', OTU: 'Output Unlatch', ONS: 'One Shot', OSR: 'One Shot Rising', OSF: 'One Shot Falling',
    TON: 'Timer On Delay', TOF: 'Timer Off Delay', RTO: 'Retentive Timer On', CTU: 'Count Up', CTD: 'Count Down', RES: 'Reset', MOV: 'Move', CLR: 'Clear', ADD: 'Add', SUB: 'Subtract', MUL: 'Multiply', DIV: 'Divide',
    MOD: 'Modulo', SQR: 'Square Root', NEG: 'Negate', ABS: 'Absolute Value', AND: 'Bitwise AND', OR: 'Bitwise OR', XOR: 'Bitwise Exclusive OR', NOT: 'Bitwise NOT', BTD: 'Bit Field Distribute',
    EQU: 'Equal', NEQ: 'Not Equal', LES: 'Less Than', LEQ: 'Less Than or Equal', GRT: 'Greater Than', GEQ: 'Greater Than or Equal', LIM: 'Limit Test', JSR: 'Jump To Subroutine', AFI: 'Always False Instruction', NOP: 'No Operation',
    // on the toolbar at work, greyed out here
    ALMD: 'Digital Alarm', ALMA: 'Analog Alarm', MSG: 'Message', GSV: 'Get System Value', SSV: 'Set System Value', IOT: 'Immediate Output', CMP: 'Compare', MEQ: 'Masked Equal', CPT: 'Compute', MVM: 'Masked Move',
    FAL: 'File Arithmetic and Logic', FSC: 'File Search and Compare', COP: 'Copy File', FLL: 'File Fill', JMP: 'Jump To Label', LBL: 'Label', TND: 'Temporary End', MCR: 'Master Control Reset' };
  const PARTS = { RUNG: ['Rung', 'Adds a rung under the one you picked'], BRANCH: ['Branch', 'Puts a branch around the instruction you picked'], LEVEL: ['Branch Level', 'Adds another leg to the branch you picked'] };
  const TABS = [['Favorites', 'XIC XIO OTE OTU OTL'], ['Add-On', ''], ['Alarms', 'ALMD ALMA'], ['Bit', 'XIC XIO OTE OTL OTU ONS OSR OSF'], ['Timer/Counter', 'TON TOF RTO CTU CTD RES'], ['Input/Output', 'MSG GSV SSV IOT'],
    ['Compare', 'CMP LIM MEQ EQU NEQ LES GRT LEQ GEQ'], ['Compute/Math', 'CPT ADD SUB MUL DIV MOD SQR NEG ABS'], ['Move/Logical', 'MOV MVM AND OR XOR NOT BTD CLR'], ['File/Misc.', 'FAL FSC COP FLL'], ['Program Control', 'JSR JMP LBL TND MCR AFI NOP']];
  const LAB = { TON: ['Timer', 'Preset', 'Accum'], CTU: ['Counter', 'Preset', 'Accum'], OSR: ['Storage Bit', 'Output Bit'], LIM: ['Low Limit', 'Test', 'High Limit'], JSR: ['Routine Name'], CLR: ['Dest'], BTD: ['Source', 'Source Bit', 'Dest', 'Dest Bit', 'Length'] };
  LAB.TOF = LAB.RTO = LAB.TON; LAB.CTD = LAB.CTU; LAB.OSF = LAB.OSR;
  ['MOV', 'SQR', 'NEG', 'ABS', 'NOT'].forEach(k => { LAB[k] = ['Source', 'Dest']; });
  ['ADD', 'SUB', 'MUL', 'DIV', 'MOD', 'AND', 'OR', 'XOR'].forEach(k => { LAB[k] = ['Source A', 'Source B', 'Dest']; });
  ['EQU', 'NEQ', 'LES', 'LEQ', 'GRT', 'GEQ'].forEach(k => { LAB[k] = ['Source A', 'Source B']; });
  const PINS = { TON: ['EN', 'DN'], TOF: ['EN', 'DN'], RTO: ['EN', 'DN'], CTU: ['CU', 'DN'], CTD: ['CD', 'DN'] };
  const WANT = { b: 'BOOL', bw: 'BOOL', n: 'DINT', d: 'DINT', t: 'TIMER', c: 'COUNTER', tc: 'TIMER' };
  const NEWER = {}; Object.keys(P.NEWER).forEach(k => { NEWER[P.NEWER[k]] = k; });
  const BIT = { XIC: 1, XIO: 1, OTE: 1, OTL: 1, OTU: 1 };

  // ---------- symbols ----------
  function sym(op) {
    const w = { ONS: 54, AFI: 54, NOP: 54, RES: 54 }[op] || 40, m = w / 2, g = w > 40 ? 16 : 6;
    const l = m - g, r = m + g, coil = /^(OTE|OTL|OTU|RES)$/.test(op);
    const side = coil ? `M${l + 1} 3Q${l - 4} 10 ${l + 1} 17M${r - 1} 3Q${r + 4} 10 ${r - 1} 17M0 10H${l - 1.5}M${r + 1.5} 10H${w}`
      : `M${l - 4} 3H${l}V17H${l - 4}M${r + 4} 3H${r}V17H${r + 4}M0 10H${l}M${r} 10H${w}`;
    const txt = { OTL: 'L', OTU: 'U', ONS: 'ONS', AFI: 'AFI', NOP: 'NOP', RES: 'RES' }[op];
    return `<svg class="sym" viewBox="0 0 ${w} 20" width="${w}" height="20" aria-hidden="true"><path class="pw" d="M0 6H${l - 1.5}V14H0ZM${r + 1.5} 6H${w}V14H${r + 1.5}Z"/><path class="ln" d="${side}${op === 'XIO' ? `M${m - 4} 18L${m + 4} 2` : ''}"/>${txt ? `<text x="${m}" y="14" text-anchor="middle">${txt}</text>` : ''}</svg>`;
  }
  const PICO = {
    RUNG: '<path d="M2 2V18M28 2V18M2 10H28"/>', BRANCH: '<path d="M0 5H30M6 5V15H24V5"/>', LEVEL: '<path d="M6 1V9H24V1M6 9V17H24V9"/>',
    undo: '<path d="M4 8H11A4 4 0 0 1 11 16H7M4 8L8 4M4 8L8 12"/>', redo: '<path d="M16 8H9A4 4 0 0 0 9 16H13M16 8L12 4M16 8L12 12"/>', tree: '<path d="M4 3H9V7H4ZM11 9H16V13H11ZM11 14H16V18H11ZM6 7V16H11M6 11H11"/>',
    verify: '<path d="M4 3H16V17H4ZM7 10L9 13L13 7"/>', start: '<path d="M3 16L4 12L13 3L17 7L8 16ZM11 5L15 9"/>', accept: '<path d="M3 10L8 15L17 4"/>', cancel: '<path d="M4 4L16 16M16 4L4 16"/>',
    test: '<path d="M5 3L16 10L5 17Z"/>', untest: '<path d="M5 4H15V16H5Z"/>', assemble: '<path d="M4 14V17H16V14M10 3V12M6 8L10 12L14 8"/>', finalize: '<path d="M2 10L6 14L13 5M8 13L10 15L18 6"/>',
    del: '<path d="M5 6H15L14 17H6ZM3 6H17M8 6V3H12V6"/>', text: '<path d="M3 5H17M3 10H17M3 15H11"/>', max: '<path d="M4 4H16V16H4ZM4 7H16"/>', more: '<path d="M5 10H5.1M10 10H10.1M15 10H15.1" stroke-width="3"/>' };
  const ico = (k, w) => `<svg class="ico" viewBox="0 0 ${w || 20} 20" width="${w || 18}" height="${w ? 20 : 18}" aria-hidden="true">${PICO[k]}</svg>`;

  DOG.Ladder = function (X) {
    const STOCK = X.stock, nm = X.nm, toast = X.toast;
    let base = null, edits = [], testing = false, undo = [], redo = [], eid = 0, chg = new Set(), nchg = 0, idle = [];
    let docs = [{ k: 'r', pi: 0, ri: 0 }], doc = docs[0], sel = null, marks = null, flash = null, ed = null, clip = null, itab = 0, log = [], pane = '', hits = null;
    let showDesc = !matchMedia('(max-width:700px)').matches, organizer = null, tagTab = 'mon', tagQ = '', open = new Set(), treeShut = new Set(), LIVE = [], cache = new Map();
    const plc = () => X.plc();
    // an I/O point's stored description starts with its drawing tag. The plain one reads better over a contact
    const descOf = k => { const t = base.tags[k], io = IO.byTag[k]; return t ? nm(io && (t.desc || '').endsWith(io.desc) ? io.desc : t.desc || '') : ''; };
    const stockOTE = new Set(); STOCK.programs.forEach(p => p.routines.forEach(r => r.rungs.forEach(g => P.eachIns(g.ast, i => { if (i.op === 'OTE') stockOTE.add(i.args[0]); }))));

    // ---------- program state ----------
    const prog = pi => base.programs[pi], rout = (pi, ri) => base.programs[pi] && base.programs[pi].routines[ri];
    const here = () => (doc.k === 'r' ? doc : null);
    const rowsOf = (pi, ri) => P.editRows(rout(pi, ri).rungs, edits.filter(e => e.pi === pi && e.ri === ri), testing).map(r => {
      r.key = r.edit ? 'e' + r.edit.id : 'b' + r.base; r.num = r.live ? r.run : null; return r;
    });
    const rows = () => (here() ? rowsOf(doc.pi, doc.ri) : []);
    function snap() { undo.push(state()); if (undo.length > 60) undo.shift(); redo = []; }
    const state = () => ({ t: P.serialize(base), e: JSON.stringify(edits.map(({ ast, bad, warn, to, ...e }) => e)), testing });
    function restore(s) {
      base = P.parseProgram(s.t); testing = s.testing; edits = JSON.parse(s.e).map(e => Object.assign(e, { ast: P.parseRung(e.text) }));
      run(); edits.forEach(check);
    }
    // hand the controller the program it should be running, keeping every live value
    function run() {
      X.install(testing ? P.applyEdits(base, edits, true) : base);
      cache.clear(); recount();
      const now = P.notCalled(plc().prog).map(x => x.name);
      now.filter(x => !idle.includes(x)).forEach(x => say('w', `Warning: nothing jumps to ${x} now, so it stopped running. Its outputs stay the way they were. Put its JSR back to run it.`));
      idle = now;
    }
    function recount() {
      chg = new Set(); const d = P.compare(STOCK, plc().prog); nchg = d.length;
      d.forEach(x => chg.add(x.prog + '/' + x.routine + '/' + (x.n >= 0 && x.kind !== 'deleted' ? x.n : '*')));
    }
    function reset() { // a new controller came in from ui.js (page load or a shift start)
      if (edits.length) toast('A new run started, so your unfinished rung edits were dropped.');
      base = plc().prog; edits = []; testing = false; undo = []; redo = []; sel = null; ed = null; cache.clear(); recount(); idle = P.notCalled(base).map(x => x.name);
      docs = docs.filter(d => d.k !== 'r' || rout(d.pi, d.ri)); if (!docs.length) docs = [{ k: 'r', pi: 0, ri: 0 }];
      if (!docs.includes(doc)) doc = docs[0];
      if ($('ld')) draw();
    }
    function replaceAll(p, msg) { snap(); base = p; edits = []; testing = false; sel = null; ed = null; run(); if (!rout(doc.pi, doc.ri) && doc.k === 'r') { docs = [{ k: 'r', pi: 0, ri: 0 }]; doc = docs[0]; } docs = docs.filter(d => d.k !== 'r' || rout(d.pi, d.ri)); say('m', msg); draw(); toast(msg); }
    function doUndo(from, to) { const s = from.pop(); if (!s) return toast(from === undo ? 'Nothing to undo.' : 'Nothing to redo.'); to.push(state()); restore(s); sel = null; ed = null; draw(); }

    // verify one pending rung. bad = won't go in, warn = goes in but look at it
    function check(e) {
      const v = plc().verifyRung(e.text, e.pi); e.bad = v.errors.slice(); e.unknown = v.unknown; e.warn = [];
      const walk = n => { if (n.type === 'br') { if (n.branches.some(b => !b.items.length)) e.warn.push('Shorted branch. One leg is empty, so power always gets past it'); n.branches.forEach(walk); } else if (n.type === 'seq') n.items.forEach(walk); };
      walk(e.ast);
      P.eachIns(e.ast, i => { if (i.op !== 'OTE' || i.args[0] === '?') return;
        let n = 0; plc().prog.programs.forEach((p, pi) => p.routines.forEach((r, ri) => r.rungs.forEach((g, k) => { if (pi === e.pi && ri === e.ri && (testing ? e.acc : e.kind === 'edit' && k === e.n)) return; P.eachIns(g.ast, x => { if (x.op === 'OTE' && x.args[0] === i.args[0]) n++; }); })));
        if (n) e.warn.push(`Another rung already has an OTE on ${i.args[0]}. The last one in the scan wins`);
      });
      return !e.bad.length;
    }
    const where = e => `${prog(e.pi).name} - ${rout(e.pi, e.ri).name}, Rung ${e.n}`;
    function say(kind, text, go) { log.push({ kind, text, go }); if (log.length > 60) log.shift(); if (kind !== 'm') pane = 'err'; drawErr(); }
    const pend = e => e.kind !== 'del' && !e.acc;

    // the row's pending edit, made on the spot if the rung doesn't have one yet
    function editFor(row) {
      if (testing && ((row.edit && row.edit.acc) || (row.old && row.old.acc))) { toast('That rung is under test. Untest or Assemble first.'); return null; }
      if (row.edit) { row.edit.acc = false; return row.edit; }
      if (row.old && row.old.kind === 'edit') { row.old.acc = false; return row.old; }
      if (row.old) edits = edits.filter(e => e !== row.old);
      const e = { id: ++eid, pi: doc.pi, ri: doc.ri, n: row.base, kind: 'edit', acc: false, text: row.g.text, comment: row.g.comment || '', ast: P.parseRung(row.g.text) };
      edits.push(e); check(e); return e;
    }
    // every change to a rung goes through here: f changes the rung and returns the path to leave picked
    function change(row, f) {
      if (testing && ((row.edit && row.edit.acc) || (row.old && row.old.acc))) { toast('That rung is under test. Untest or Assemble first.'); return null; }
      snap();
      const e = editFor(row), was = e.text, path = f(e.ast, e);
      e.text = P.rungText(e.ast); if (path !== undefined) sel = { key: 'e' + e.id, path };
      else sel = { key: 'e' + e.id, path: null };
      check(e); if (was === e.text && path === false) undo.pop();
      drawLad(); drawOnline(); return e;
    }
    const selRow = () => sel && rows().find(r => r.key === sel.key);
    const selNode = () => { const r = selRow(); return r && sel.path && sel.path.length ? P.nodeAt(r.g.ast, sel.path) : null; };

    function addRung(at) {
      if (!here()) return toast('Open a routine first.');
      snap();
      const R = rows(), r = at || selRow(), e = { id: ++eid, pi: doc.pi, ri: doc.ri, kind: 'new', acc: false, text: ';', comment: '', ast: P.parseRung(''), n: rout(doc.pi, doc.ri).rungs.length };
      if (r && r.edit && r.edit.kind === 'new') { e.n = r.edit.n; edits.splice(edits.indexOf(r.edit) + 1, 0, e); }
      else {
        if (r) e.n = (r.edit ? r.edit.n : r.base) + 1;
        const first = edits.findIndex(x => x.kind === 'new' && x.pi === e.pi && x.ri === e.ri && x.n === e.n);
        if (r && first >= 0) edits.splice(first, 0, e); else edits.push(e);
      }
      check(e); sel = { key: 'e' + e.id, path: null }; ed = null; draw(); reveal(); return R.length;
    }
    // where a new instruction lands: right after what's picked. On a bare rung, contacts go first and coils go last
    function spot(ast, op) {
      const p = sel && sel.path, out = P.INS[op] && P.INS[op].k === 'out';
      if (!p || !p.length) return [[], out ? ast.items.length : 0];
      if (p.length % 2) return [p.slice(0, -1), p[p.length - 1] + 1];
      return [p, P.nodeAt(ast, p).items.length];
    }
    function add(op, target) {
      if (!here()) return toast('Open a routine first.');
      if (op === 'RUNG') return addRung(target && target.row);
      const row = target ? target.row : selRow();
      if (!row) return toast(`Click a rung first, then ${op in PARTS ? PARTS[op][0] : op}.`);
      if (op === 'LEVEL') {
        const p = sel && sel.path || [], n = selNode(), at = n && n.type === 'br' ? p : p.length % 2 ? p.slice(0, -2) : p.slice(0, -1);
        if (!at.length) return toast('Click something inside a branch first.');
        return change(row, ast => { const br = P.nodeAt(ast, at), k = at === p ? br.branches.length : p[at.length] + 1; br.branches.splice(k, 0, { type: 'seq', items: [] }); return at.concat(k); });
      }
      change(row, ast => {
        const node = op === 'BRANCH' ? { type: 'br', branches: [{ type: 'seq', items: [] }, { type: 'seq', items: [] }] } : P.newIns(op);
        if (target) { const p = P.insertAt(ast, target.seq, target.idx, node); return op === 'BRANCH' ? p.concat(0) : p; }
        const cur = sel.path && sel.path.length % 2 ? P.nodeAt(ast, sel.path) : null;
        if (op === 'BRANCH' && cur) { // wrap it, and leave the empty leg picked so the next instruction lands there
          const par = P.nodeAt(ast, sel.path.slice(0, -1)); node.branches[0].items.push(cur); par.items.splice(sel.path[sel.path.length - 1], 1, node);
          return sel.path.concat(1);
        }
        const [sq, i] = spot(ast, op), p = P.insertAt(ast, sq, i, node);
        return op === 'BRANCH' ? p.concat(0) : p;
      });
      reveal();
    }
    function del() {
      const row = selRow(); if (!row) return toast('Click a rung or an instruction first.');
      if (sel.path && sel.path.length) return change(row, ast => { P.removeAt(ast, sel.path); return null; });
      if (testing && ((row.edit && row.edit.acc) || (row.old && row.old.acc))) return toast('That rung is under test. Untest or Assemble first.');
      snap();
      if (row.edit) edits = edits.filter(e => e !== row.edit);
      else { edits = edits.filter(e => e !== row.old); if (!row.old || row.old.kind !== 'del') edits.push({ id: ++eid, pi: doc.pi, ri: doc.ri, n: row.base, kind: 'del', acc: true, text: row.g.text, comment: '', ast: P.parseRung(row.g.text) }); }
      sel = row.edit && row.edit.kind === 'new' ? null : { key: 'b' + (row.edit ? row.edit.n : row.base), path: null }; ed = null;
      if (testing) run(); draw();
    }
    function copy(cut) { const row = selRow(), n = selNode(); if (!row) return toast('Click a rung or an instruction first.'); clip = n && n.type !== 'seq' ? { ins: P.fmt(n) } : { rung: row.g.text, comment: row.g.comment || '' }; if (cut) del(); else toast(clip.rung ? 'Rung copied.' : 'Copied.'); }
    function paste() {
      if (!clip) return toast('Nothing copied yet.');
      if (clip.rung) { addRung(); const r = selRow(); Object.assign(r.edit, { text: clip.rung, comment: clip.comment, ast: P.parseRung(clip.rung) }); check(r.edit); return draw(); }
      const row = selRow(); if (!row) return toast('Click a rung first.');
      const node = P.parseRung(clip.ins).items[0];
      change(row, ast => { const [sq, i] = spot(ast, node.op); return P.insertAt(ast, sq, i, node); });
    }

    // ---------- start, accept, test, assemble ----------
    const mineHere = () => edits.filter(e => here() && e.pi === doc.pi && e.ri === doc.ri);
    const E = {
      start() { const row = selRow(); if (!row) return toast('Click a rung first.'); if (row.edit) return; snap(); const e = editFor(row); if (!e) return; sel = { key: 'e' + e.id, path: null }; draw(); },
      cancel() {
        const row = selRow(), one = row && (row.edit || row.old), L = one && !(testing && one.acc) ? [one] : mineHere().filter(pend);
        if (!L.length) return toast('No pending edits here to cancel.');
        snap(); edits = edits.filter(e => !L.includes(e)); sel = null; ed = null; draw(); say('m', `Cancelled ${L.length} pending edit${L.length > 1 ? 's' : ''}.`);
      },
      accept(all) {
        const L = (all === true ? edits : mineHere()).filter(pend); if (!L.length) { if (all !== true) toast('No pending edits here to accept.'); return true; }
        const bad = L.filter(e => !check(e));
        if (bad.length) { bad.forEach(tell); toast('That didn\'t verify. The Errors pane says why.'); drawLad(); return false; }
        if (testing && all !== true) { toast('Untest or Assemble the edits you\'re testing first.'); return false; }
        if (all !== true) snap();
        L.forEach(e => { e.acc = true; e.warn.forEach(x => say('w', `Warning: ${where(e)}: ${x}.`, () => goEdit(e))); });
        if (all !== true) { say('m', `Accepted ${L.length} rung edit${L.length > 1 ? 's' : ''}. The original still runs until you press Test.`); draw(); }
        return true;
      },
      test() { if (testing) return toast('Already testing.'); if (!edits.some(e => e.acc)) return toast('Accept an edit first.'); snap(); testing = true; run(); say('m', 'Testing accepted edits. Your rungs are running now. Untest puts the originals back.'); draw(); },
      untest() { if (!testing) return toast('Nothing is under test.'); snap(); testing = false; run(); say('m', 'Untested. The original rungs are running again.'); draw(); },
      assemble(q) {
        const A = edits.filter(e => e.acc); if (!A.length) return toast('Accept an edit first.');
        if (q !== true) snap();
        base.programs.forEach((p, pi) => p.routines.forEach((r, ri) => { P.editRows(r.rungs, edits.filter(e => e.pi === pi && e.ri === ri), true); })); // fills in where each leftover edit lands
        const next = P.applyEdits(base, edits, true);
        edits = edits.filter(e => !e.acc); edits.forEach(e => { e.n = e.to; });
        base = next; testing = false; sel = null; ed = null; run(); edits.forEach(check);
        say('m', `Assembled ${A.length} edit${A.length > 1 ? 's' : ''}. They're part of the program now.`); draw(); return true;
      },
      finalize() {
        if (!edits.length) return toast('No edits to finalize.');
        const s = state(); if (!E.accept(true)) return;
        undo.push(s); redo = []; E.assemble(true); toast('Edits are in and running.');
      }
    };
    const tell = e => e.bad.forEach(x => say('e', `Error: ${where(e)}: ${x}.`, () => goEdit(e)));
    function goEdit(e) { if (!edits.includes(e)) return; openDoc({ k: 'r', pi: e.pi, ri: e.ri }); sel = { key: 'e' + e.id, path: null }; drawLad(); reveal(); }
    function verify(all) {
      const L = all ? edits : mineHere(); let n = 0;
      L.filter(e => e.kind !== 'del').forEach(e => { if (!check(e)) { n += e.bad.length; tell(e); } e.warn.forEach(x => { n++; say('w', `Warning: ${where(e)}: ${x}.`, () => goEdit(e)); }); });
      plc().prog.programs.forEach((p, pi) => { if (!all && (!here() || pi !== doc.pi)) return; p.routines.forEach(r => r.rungs.forEach((g, k) => { if (g.err) { n++; say('e', `Error: ${p.name} - ${r.name}, Rung ${k}: ${g.err}.`, () => jump(pi, r.name, k)); } })); });
      if (!n) { say('m', `Verified ${all ? 'the whole controller' : here() ? prog(doc.pi).name + ' - ' + rout(doc.pi, doc.ri).name : 'the routine'}. 0 errors, 0 warnings.`); pane = 'err'; drawErr(); }
      drawLad();
    }
    function newTag(name, type, desc) {
      if (!/^[A-Za-z_]\w*$/.test(name)) { toast('Tag names use letters, numbers and _ and can\'t start with a number.'); return false; }
      if (Object.keys(base.tags).some(k => k.toLowerCase() === name.toLowerCase())) { toast(name + ' already exists.'); return false; }
      snap(); base.tags[name] = { type, desc: desc || '', init: 0 }; base.tagOrder.push(name); run(); edits.forEach(check); say('m', `Made tag ${name}, ${type}.`); return true;
    }
    // flip a bit by hand. Bits the station sequences keep track of stay off limits: flip one of those and the line loses its place for good
    function toggle(tag) {
      const r = plc().resolve(tag), b = String(tag).split('.')[0], t = plc().prog.tags[b];
      if (!r || r.kind !== 'bool') return toast('Only a BOOL can be toggled.');
      if (r.input) return toast(`${tag} is a real input. The card writes it every scan, so go fix the sensor.`);
      if (/^HMI_/.test(b)) return toast('That one belongs to the Line HMI tab. Use the button there.');
      if (STOCK.tags[b] && !stockOTE.has(tag)) return toast(`${tag} is a bit the sequence remembers. Toggling it would lose the line's place, so it's locked.`);
      r.set(r.get() ? 0 : 1); say('m', `Toggled ${tag} to ${r.get()}.${stockOTE.has(tag) ? ' A rung writes it, so the next scan may put it right back.' : ''}`); paint();
    }

    // ---------- docs ----------
    const same = (a, b) => a.k === b.k && a.pi === b.pi && a.ri === b.ri;
    function openDoc(d) { const o = docs.find(x => same(x, d)); if (o) { Object.assign(o, d); doc = o; } else { docs.push(d); doc = d; if (docs.length > 8) docs.splice(docs.findIndex(x => x !== doc), 1); } sel = null; ed = null; closePop(); draw(); }
    function closeDoc(d) { const i = docs.indexOf(d); docs.splice(i, 1); if (!docs.length) docs.push({ k: 'r', pi: 0, ri: 0 }); if (doc === d) doc = docs[Math.max(0, i - 1)]; sel = null; ed = null; draw(); }
    const docName = d => (d.k === 'r' ? `${prog(d.pi).name} - ${rout(d.pi, d.ri).name}${edits.some(e => e.pi === d.pi && e.ri === d.ri) ? '*' : ''}` : { tags: 'Controller Tags - RUFF_Line', xref: 'Cross Reference', help: 'Instruction Help', rack: 'Main Panel' }[d.k]);
    function jump(pi, routine, n, m) {
      const p = plc().prog.programs[pi], ri = Math.max(0, p.routines.findIndex(r => r.name === routine));
      openDoc({ k: 'r', pi, ri }); marks = m || null;
      const r = rows().find(x => x.live && x.run === n); sel = r ? { key: r.key, path: null } : null; flash = r && r.key; drawLad(); reveal('center');
    }
    function reveal(block) { const L = $('lad'), el = L && (L.querySelector('.el.sel') || L.querySelector('.rung.sel .el.fnd') || L.querySelector('.rung.sel')); if (el) el.scrollIntoView({ block: block || 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }

    // ---------- the window ----------
    const btn = (id, ic, label, extra) => `<button type="button" class="tb" id="${id}" title="${label}" aria-label="${label}"${extra || ''}>${ico(ic)}</button>`;
    function build(host) {
      if (organizer == null) organizer = !matchMedia('(max-width:700px)').matches;
      host.innerHTML = `<div class="ld" id="ld">
        <div class="ld-title"><i class="ld-logo"></i><span>RUFF Logic Designer - RUFF_Line</span><button type="button" id="ldMax" aria-pressed="false" aria-label="Full window" title="Full window">${ico('max')}</button></div>
        <div class="ld-menu" role="toolbar" aria-label="Menus">${['File', 'Edit', 'View', 'Search', 'Logic', 'Communications', 'Tools', 'Window', 'Help'].map(m => `<button type="button" data-menu="${m}" aria-haspopup="menu">${m.toUpperCase()}</button>`).join('')}</div>
        <div class="ld-bar">${btn('pOrg', 'tree', 'Controller Organizer')}${btn('pUndo', 'undo', 'Undo (Ctrl+Z)')}${btn('pRedo', 'redo', 'Redo (Ctrl+Y)')}${btn('pVer', 'verify', 'Verify Controller')}
          <span class="ld-find"><input type="search" id="pq" placeholder="Find a tag, address or part" aria-label="Search the PLC"><button type="button" class="tbt" id="pFind">Find</button><button type="button" class="tbt" id="pXref">Cross Ref</button></span>
          <button type="button" class="tbt" id="pRestore" title="Puts the whole original program back">Restore stock</button><button type="button" class="tbt tryt" id="pTry" aria-controls="tryit">Try it guide</button></div>
        <div class="ld-top"><div class="ld-online" id="ldOn"></div>
          <div class="ld-ins"><div class="ld-els" id="ldEls" role="toolbar" aria-label="Instructions"></div><div class="ld-etabs" id="ldTabs" role="tablist" aria-label="Instruction groups"></div></div></div>
        <div class="ld-body" id="ldBody"><div class="ld-org" id="ldOrg"><div class="ld-orgh">Controller Organizer<button type="button" id="orgX" aria-label="Close Controller Organizer">${ico('cancel')}</button></div><div class="ld-tree" id="pTree" role="tree" aria-label="Controller Organizer"></div></div>
          <div class="ld-main"><div class="ld-docs" id="ldDocs" role="tablist" aria-label="Open windows"></div><div class="ld-doc" id="ldDoc"></div></div></div>
        <div class="ld-err" id="ldErr"></div>
        <div class="ld-stat" id="pStat" role="status"></div>
        <div class="ld-pop" id="ldPop" hidden></div><div class="ld-tip" id="ldTip" role="tooltip" hidden></div>
      </div>`;
      $('pq').onkeydown = e => { if (e.key === 'Enter') find($('pq').value); };
      $('pFind').onclick = () => find($('pq').value); $('pXref').onclick = () => xref($('pq').value.trim());
      $('pUndo').onclick = () => doUndo(undo, redo); $('pRedo').onclick = () => doUndo(redo, undo);
      $('pVer').onclick = () => verify(true); $('pTry').onclick = () => X.tryShow(true);
      $('pRestore').onclick = () => replaceAll(P.clone(STOCK), 'Stock program restored.');
      $('pOrg').onclick = $('orgX').onclick = () => { organizer = !organizer; $('ld').classList.toggle('noorg', !organizer); };
      $('ld').classList.toggle('noorg', !organizer);
      $('ldMax').onclick = () => maximize(!$('ld').classList.contains('max'));
      host.querySelectorAll('[data-menu]').forEach(b => { b.onclick = () => (pop && pop.by === b ? closePop() : menu(MENUS[b.dataset.menu](), b)); b.onpointerenter = e => { if (e.pointerType === 'mouse' && pop && pop.menu && pop.by !== b && pop.by.dataset && pop.by.dataset.menu) menu(MENUS[b.dataset.menu](), b); }; });
      $('ld').addEventListener('keydown', keys);
      $('ldErr').onclick = e => {
        const t = e.target.closest('[data-pane]'), k = e.target.closest('[data-log]'), h = e.target.closest('[data-k]');
        if (t) { pane = pane === t.dataset.pane ? '' : t.dataset.pane; drawErr(); } else if (k) { const g = log[+k.dataset.log].go; if (g) g(); } else if (h) hits.items[+h.dataset.k].go();
      };
      document.addEventListener('pointerdown', e => { if (pop && !$('ld').contains(e.target)) closePop(); });
      wireDrag(); draw();
    }
    function maximize(on) { const L = $('ld'); L.classList.toggle('max', on); $('ldMax').setAttribute('aria-pressed', on); document.documentElement.classList.toggle('ldmax', on); closePop(); }
    function draw() { if (!$('ld')) return; drawOnline(); drawEls(); drawTree(); drawDocs(); drawDoc(); drawErr(); }

    function drawOnline() {
      const pe = edits.length ? (testing ? 'Test Edits' : 'Edits') : 'No Edits', ok = !plc().prog.programs.some(p => p.routines.some(r => r.rungs.some(g => g.err)));
      $('ldOn').innerHTML = `<div class="leds">${[['Run Mode', 1], ['Controller OK', ok], ['Battery OK', 1], ['I/O OK', 1]].map(([t, v]) => `<span><i class="${v ? 'on' : 'bad'}"></i>${t}</span>`).join('')}</div>
        <div class="sts"><span class="run">Rem Run</span><span>${Object.keys(plc().forces).length ? 'Forces' : 'No Forces'}</span><button type="button" id="ldEd" class="${testing ? 'tst' : edits.length ? 'has' : ''}" aria-haspopup="menu">${pe} ▾</button></div>`;
      $('ldEd').onclick = e => menu(MENUS.Edits(), e.currentTarget);
      $('pStat').innerHTML = nchg ? `<span class="amb">Running your program, ${nchg} change${nchg > 1 ? 's' : ''} from stock.</span> <span>Saved in this browser.</span>` : '<span>Running the stock program.</span>';
      $('pUndo').disabled = !undo.length; $('pRedo').disabled = !redo.length;
    }
    function drawEls() {
      const T = TABS[itab][1].split(' ').filter(Boolean);
      $('ldEls').innerHTML = Object.keys(PARTS).map(k => `<button type="button" class="ie part" data-op="${k}" aria-label="${PARTS[k][0]}">${ico(k, 30)}</button>`).join('') + '<i class="sep"></i>' +
        T.map(k => `<button type="button" class="ie" data-op="${k}" aria-label="${k}, ${NAME[k]}"${P.INS[k] ? '' : ' aria-disabled="true"'}>${BIT[k] || k === 'ONS' ? sym(k) : k}</button>`).join('') + (T.length ? '' : '<span class="none">No Add-On Instructions in this project</span>');
      $('ldTabs').innerHTML = TABS.map(([t], i) => `<button type="button" role="tab" data-it="${i}" aria-selected="${i === itab}">${t}</button>`).join('');
      $('ldTabs').querySelectorAll('[data-it]').forEach(b => { b.onclick = () => { itab = +b.dataset.it; const x = $('ldTabs').scrollLeft; drawEls(); $('ldTabs').scrollLeft = x; X.mark(); }; });
    }

    // ---------- Controller Organizer ----------
    function drawTree() {
      const dot = k0 => ([...chg].some(k => k.startsWith(k0 + '/')) ? '<b class="chd" title="Changed from stock">*</b>' : '');
      const node = (d, id, txt, ic, kids, attr, cls) => { const shut = treeShut.has(id); return `<div class="tn${cls || ''}" role="treeitem" style="--d:${d}"${kids ? ` aria-expanded="${!shut}"` : ''}><button type="button" class="tw" ${kids ? `data-tw="${id}" aria-label="${shut ? 'Open' : 'Close'} ${esc(txt)}"` : 'tabindex="-1" aria-hidden="true"'}>${kids ? (shut ? '▷' : '◢') : ''}</button><button type="button" class="tl" ${attr || (kids ? `data-tw="${id}"` : 'disabled')}><i class="ti ${ic}"></i>${txt}</button></div>${kids && !shut ? kids : ''}`; };
      const on = (k, pi, ri) => (doc.k === k && doc.pi === pi && doc.ri === ri ? ' on' : '');
      const P1 = base.programs.map((p, pi) => node(3, 'p' + pi, esc(p.name) + dot(p.name), 'prg', p.routines.map((r, ri) => node(4, '', esc(r.name) + dot(p.name + '/' + r.name), 'rou', '', `data-p="${pi}" data-r="${ri}"`, on('r', pi, ri))).join(''))).join('');
      const drops = Object.keys(IO.DROPS).map(D => node(2, 'io' + D, D + ' remote I/O', 'net', IO.modules.map((m, i) => (m.drop === D ? node(3, '', `[${m.slot}] ${esc(m.name)} ${m.dir === 'O' ? 'Output' : 'Input'}`, 'card', '', `data-card="${i}"`) : '')).join(''))).join('');
      $('pTree').innerHTML = node(0, 'c', 'Controller RUFF_Line', 'fld', node(1, '', 'Controller Tags', 'tag', '', 'data-tags="1"', on('tags')) + node(1, '', 'Controller Fault Handler', 'fld') + node(1, '', 'Power-Up Handler', 'fld')) +
        node(0, 't', 'Tasks', 'fld', node(1, 'mt', 'MainTask', 'tsk', P1) + node(1, '', 'Unscheduled', 'fld')) +
        node(0, 'mg', 'Motion Groups', 'fld', node(1, '', 'Ungrouped Axes', 'fld')) +
        node(0, 'as', 'Assets', 'fld', node(1, '', 'Add-On Instructions', 'fld') + node(1, 'dt', 'Data Types', 'fld', ['BOOL', 'COUNTER', 'DINT', 'REAL', 'ROBOT', 'TIMER'].map(t => node(2, '', t, 'typ')).join(''))) +
        node(0, 'ioc', 'I/O Configuration', 'fld', node(1, '', 'Main panel', 'net', '', 'data-rack="1"', on('rack')) + drops);
      const T = $('pTree');
      T.querySelectorAll('[data-tw]').forEach(b => { b.onclick = () => { const k = b.dataset.tw; if (!treeShut.delete(k)) treeShut.add(k); drawTree(); X.mark(); }; });
      const shutSmall = () => { if (matchMedia('(max-width:700px)').matches) { organizer = false; $('ld').classList.add('noorg'); } };
      T.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { marks = null; shutSmall(); openDoc({ k: 'r', pi: +b.dataset.p, ri: +b.dataset.r }); }; });
      T.querySelectorAll('[data-tags]').forEach(b => { b.onclick = () => { shutSmall(); openDoc({ k: 'tags' }); }; });
      T.querySelectorAll('[data-rack]').forEach(b => { b.onclick = () => { shutSmall(); openDoc({ k: 'rack' }); }; });
      T.querySelectorAll('[data-card]').forEach(b => { b.onclick = () => X.ioCard(+b.dataset.card); });
    }
    function drawDocs() {
      $('ldDocs').innerHTML = docs.map((d, i) => `<span class="dt${d === doc ? ' on' : ''}"><button type="button" role="tab" data-d="${i}" aria-selected="${d === doc}"><i class="ti ${{ r: 'rou', tags: 'tag', xref: 'net', help: 'typ', rack: 'net' }[d.k]}"></i>${esc(docName(d))}</button><button type="button" class="dx" data-dx="${i}" aria-label="Close ${esc(docName(d))}">×</button></span>`).join('');
      $('ldDocs').querySelectorAll('[data-d]').forEach(b => { b.onclick = () => { doc = docs[+b.dataset.d]; sel = null; ed = null; draw(); }; });
      $('ldDocs').querySelectorAll('[data-dx]').forEach(b => { b.onclick = () => closeDoc(docs[+b.dataset.dx]); });
      const a = $('ldDocs').querySelector('.on'); if (a) $('ldDocs').scrollLeft = Math.max(0, a.offsetLeft - 20);
    }
    function drawDoc() {
      const D = $('ldDoc'); D.className = 'ld-doc k-' + doc.k;
      if (doc.k === 'r') {
        D.innerHTML = `<div class="ld-ltb" role="toolbar" aria-label="Online edits">${btn('leS', 'start', 'Start Pending Rung Edits')}${btn('leA', 'accept', 'Accept Pending Rung Edits')}${btn('leC', 'cancel', 'Cancel Pending Rung Edits')}<i class="sep"></i>${btn('leT', 'test', 'Test Accepted Edits')}${btn('leU', 'untest', 'Untest Accepted Edits')}${btn('leM', 'assemble', 'Assemble Accepted Edits')}<i class="sep"></i>${btn('leF', 'finalize', 'Finalize All Edits')}<i class="sep"></i>${btn('leX', 'text', 'Edit Rung as Text')}${btn('leD', 'del', 'Delete')}<button type="button" class="tb abcd" id="leN" title="Tag descriptions" aria-label="Tag descriptions" aria-pressed="${showDesc}">abcd</button>${btn('leO', 'more', 'More', ' aria-haspopup="menu"')}</div><div class="lad" id="lad" tabindex="0" aria-label="Ladder"></div>`;
        $('leS').onclick = E.start; $('leA').onclick = () => E.accept(); $('leC').onclick = E.cancel; $('leT').onclick = E.test; $('leU').onclick = E.untest; $('leM').onclick = () => E.assemble(); $('leF').onclick = E.finalize;
        $('leX').onclick = () => textEdit('T'); $('leD').onclick = del; $('leO').onclick = e => menu(ctx(), e.currentTarget);
        $('leN').onclick = () => { showDesc = !showDesc; $('leN').setAttribute('aria-pressed', showDesc); drawLad(); };
        wireLad(); drawLad();
      } else if (doc.k === 'tags') drawTags();
      else if (doc.k === 'xref') drawXref();
      else if (doc.k === 'rack') { D.innerHTML = '<div class="pad"><div id="plcRack"></div><p class="help">The controller sits in the main panel and talks to the two remote I/O drops over the network. Open a drop in the Controller Organizer and click a card to see its lights and wiring.</p></div>'; X.rack(); }
      else D.innerHTML = `<div class="pad"><table class="grid"><tr><th></th><th>Instruction</th><th>What it does</th></tr>${Object.keys(P.INS).map(k => `<tr><td class="c">${BIT[k] || /ONS|RES|AFI|NOP/.test(k) ? sym(k) : `<b>${k}</b>`}</td><td>${k}<br>${NAME[k]}</td><td>${esc(P.INS[k].h.replace(/^[^:]*: (?=true|bit|sets|clears|pulses)/, ''))}</td></tr>`).join('')}</table></div>`;
      X.mark();
    }

    // ---------- the ladder ----------
    const tagDesc = a => descOf(String(a).split('.')[0]);
    function insHTML(n, path) {
      const id = LIVE.length; LIVE.push(n);
      const mk = marks && n.args.some(a => marks.test(a)) ? ' fnd' : '', at = `data-i="${id}" data-path="${path.join('.')}"`;
      const opd = (j, cls) => `<span class="op${cls || ''}${n.args[j] === '?' ? ' q' : ''}" data-j="${j}">${esc(n.args[j])}</span>`;
      if (BIT[n.op] || /^(ONS|RES|AFI|NOP)$/.test(n.op)) {
        const d = showDesc && n.args.length ? tagDesc(n.args[0]) : '', io = n.args.length && IO.byTag[n.args[0]];
        return `<span class="el${mk}" ${at}>${d ? `<span class="ds" title="${esc(d)}">${esc(d)}</span>` : ''}${n.args.length ? `<span class="tg">${opd(0)}</span>${io && showDesc ? `<span class="al">&lt;${esc(io.addr)}&gt;</span>` : ''}` : ''}<span class="sy">${sym(n.op)}</span></span>`;
      }
      const L = LAB[n.op] || [], pins = PINS[n.op];
      return `<span class="el blk${mk}" ${at}><span class="bx"><b>${n.op}</b><i>${NAME[n.op] || ''}</i>${n.args.map((a, j) => `<span class="ar"><em>${L[j] || ''}</em>${opd(j)}<u data-v="${j}"></u></span>`).join('')}</span>${pins ? `<span class="pins">${pins.map(p => `<span data-pin="${p}">(${p})</span>`).join('')}</span>` : ''}</span>`;
    }
    function seqHTML(seq, path, key, top) {
      let gi = seq.items.findIndex(isOut); if (gi < 0) gi = seq.items.length;
      const wire = i => `<span class="wire${i === gi ? ' grow' : ''}" data-dp="${key}|${path.join('.')}|${i}"></span>`;
      return seq.items.map((n, i) => { const p = path.concat(i); return wire(i) + (n.type === 'br' ? `<span class="br" data-path="${p.join('.')}">${n.branches.map((b, k) => `<span class="leg" data-path="${p.concat(k).join('.')}">${seqHTML(b, p.concat(k), key)}</span>`).join('')}</span>` : insHTML(n, p)); }).join('') + wire(seq.items.length) + (top ? '' : '');
    }
    const isOut = n => (n.type === 'ins' ? !!P.INS[n.op] && P.INS[n.op].k === 'out' : n.type === 'br' && n.branches.some(b => b.items.length && isOut(b.items[b.items.length - 1])));
    // a rung that isn't running still shows its tags live, so it needs its own compiled copy
    function astOf(r) {
      if (r.live) { const g = testing ? plc().prog.programs[doc.pi].routines[doc.ri].rungs[r.run] : r.g; return g.ast; }
      const k = doc.pi + '|' + r.g.text; let a = cache.get(k);
      if (!a) { a = P.parseRung(r.g.text); plc().compileRung(a, doc.pi); cache.set(k, a); }
      return a;
    }
    function drawLad() {
      const lad = $('lad'); if (!lad || !here()) return;
      const p = prog(doc.pi), r = rout(doc.pi, doc.ri), R = rows(), top = lad.scrollTop, left = lad.scrollLeft; LIVE = [];
      const pd = r.desc || p.desc; let h = pd ? `<p class="pdesc" id="pDesc">${esc(nm(pd))}</p>` : '';
      R.forEach(x => {
        const bad = x.edit ? x.edit.bad && x.edit.bad[0] : x.live && x.g.err, mk = bad && !x.edit?.acc ? 'e' : x.mark, c = x.live && chg.has(p.name + '/' + r.name + '/' + x.run);
        h += `<div class="rung${x.live ? '' : ' dead'}${x.edit ? ' mine' : ''}${sel && sel.key === x.key && !(sel.path && sel.path.length) ? ' sel' : ''}${c ? ' chg' : ''}${flash === x.key ? ' flash' : ''}" data-key="${x.key}"${x.live ? ` data-n="${x.run}"` : ''}>
          <button type="button" class="rn" aria-label="Rung ${x.live ? x.run : x.edit ? x.edit.n : x.base}"><span class="mk">${mk}</span>${x.live ? x.run : x.edit ? x.edit.n : x.base}</button><div class="rb">${x.g.comment ? `<div class="rc">${esc(nm(x.g.comment))}</div>` : ''}<div class="rl">${seqHTML(astOf(x), [], x.key, 1)}</div>${bad ? `<div class="rerr">${esc(bad)}${(x.edit && x.edit.unknown || []).map(u => ` <button type="button" class="tbt" data-mk="${esc(u.name)}:${u.want}">New Tag "${esc(u.name)}" ${u.want}</button>`).join('')}</div>` : ''}${ed && ed.key === x.key ? edHTML() : ''}</div></div>`;
      });
      h += `<div class="rung end${sel && sel.key === 'end' ? ' sel' : ''}" data-key="end" id="pAddEnd"><button type="button" class="rn" aria-label="End of the routine">(End)</button><div class="rb"><div class="rl"><span class="wire grow"></span></div></div></div>`;
      lad.innerHTML = h; flash = null; lad.scrollTop = top; lad.scrollLeft = left;
      markSel(); if (ed) wireEd(); paint(); X.mark();
      ['leS', 'leA', 'leC', 'leT', 'leU', 'leM', 'leF'].forEach(k => { if ($(k)) $(k).classList.toggle('off', { leS: !sel || sel.key === 'end', leA: !mineHere().some(pend), leC: !mineHere().some(e => !(testing && e.acc)), leT: testing || !edits.some(e => e.acc), leU: !testing, leM: !edits.some(e => e.acc), leF: !edits.length }[k]); });
      const D = $('ldDocs'); if (D && /\*/.test(D.textContent) !== !!edits.length) drawDocs();
    }
    function markSel() {
      const lad = $('lad'); if (!lad) return;
      lad.querySelectorAll('.sel').forEach(e => e.classList.remove('sel')); if (!sel) return;
      const row = lad.querySelector(`.rung[data-key="${sel.key}"]`); if (!row) return;
      const t = sel.path && sel.path.length ? row.querySelector(`[data-path="${sel.path.join('.')}"]`) : null; (t || row).classList.add('sel');
    }
    function paint() {
      const lad = $('lad'); if (!lad) return;
      lad.querySelectorAll('.el').forEach(el => {
        const n = LIVE[+el.dataset.i]; if (!n) return; const r = n.r || [];
        let hi = false;
        if (BIT[n.op] && r[0] && r[0].get) hi = n.op === 'XIO' ? !r[0].get() : !!r[0].get();
        else if (!BIT[n.op]) hi = !!n.hi && !!P.INS[n.op] && P.INS[n.op].k === 'in';
        el.classList.toggle('hi', hi);
        if (!el.classList.contains('blk')) return;
        const o = r[0] && r[0].obj && r[0].obj();
        el.querySelectorAll('[data-v]').forEach(u => { const j = +u.dataset.v, v = o ? (j === 1 && n.args[1] === '?' ? o.PRE : j === 2 ? Math.round(o.ACC) : '') : r[j] && r[j].get && r[j].kind !== 'lit' ? r[j].get() : '', t = v === '' || v == null ? '' : String(Math.round(v * 1000) / 1000); if (u.textContent !== t) u.textContent = t; });
        if (o) el.querySelectorAll('[data-pin]').forEach(s => s.classList.toggle('on', !!o[s.dataset.pin]));
      });
    }

    // rung as text, with its comment. The green check keeps it, same as at work
    function edHTML() {
      return `<div class="ed" id="ed"><label for="edC">Rung comment</label><textarea id="edC" rows="2" spellcheck="false">${esc(ed.comment)}</textarea><label for="edT">Rung text</label><textarea id="edT" rows="2" spellcheck="false" autocapitalize="off" autocorrect="off">${esc(ed.text)}</textarea>
        <div class="row"><button type="button" class="tbt ok" id="edA">${ico('accept')}Keep it</button><button type="button" class="tbt" id="edV">Verify</button><button type="button" class="tbt" id="edX">${ico('cancel')}Cancel</button></div><div id="edM" class="vmsg" role="status"></div></div>`;
    }
    function textEdit(f) { const row = selRow(); if (!row) return toast('Click a rung first.'); ed = { key: row.key, text: row.g.text, comment: row.g.comment || '' }; sel = { key: row.key, path: null }; drawLad(); const t = $(f === 'C' ? 'edC' : 'edT'); if (t) { t.focus({ preventScroll: true }); $('ed').scrollIntoView({ block: 'nearest' }); } }
    function wireEd() {
      const keep = () => { ed.text = $('edT').value; ed.comment = $('edC').value; };
      $('edT').oninput = $('edC').oninput = keep;
      const ver = () => { const v = plc().verifyRung($('edT').value, doc.pi), m = $('edM'); m.className = 'vmsg ' + (v.ok ? 'ok' : 'bad'); m.textContent = v.ok ? 'Verified. No errors.' : v.errors.join('. '); return v; };
      $('edV').onclick = ver; $('edX').onclick = () => { ed = null; drawLad(); };
      const ok = () => {
        let ast; try { ast = P.parseRung($('edT').value); } catch (e) { ver(); return; }
        const row = rows().find(r => r.key === ed.key), c = $('edC').value.replace(/\s*\n\s*/g, ' ').trim(); if (!row) return;
        if (P.rungText(ast) === row.g.text && c === (row.g.comment || '')) { ed = null; return drawLad(); }
        const k = ed; ed = null; if (!change(row, (a, e) => { a.items = ast.items; e.comment = c; return null; })) { ed = k; drawLad(); }
      };
      $('edA').onclick = ok;
      $('ed').onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { ed = null; drawLad(); $('lad').focus(); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || e.target.id === 'edT')) { e.preventDefault(); ok(); if ($('lad')) $('lad').focus({ preventScroll: true }); } };
    }

    // ---------- clicks on the ladder ----------
    let lastRn = null, lastSub = null;
    function pick(key, path) { sel = { key, path: path || null }; markSel(); if ($('leS')) $('leS').classList.toggle('off', key === 'end'); }
    function hit(e) {
      const rg = e.target.closest('.rung'); if (!rg) return null;
      const p = e.target.closest('.el, .leg, .br'), rn = e.target.closest('.rn');
      return { key: rg.dataset.key, path: !rn && p && rg.contains(p) ? p.dataset.path.split('.').map(Number) : null, rn, op: e.target.closest('.op') };
    }
    function wireLad() {
      const lad = $('lad');
      lad.onclick = e => {
        if (dragged || e.target.closest('.ed')) return;
        const mk = e.target.closest('[data-mk]'); if (mk) { const [n, t] = mk.dataset.mk.split(':'); if (newTag(n, t)) draw(); return; }
        const h = hit(e); if (!h) return; closePop();
        const was = sel && sel.key === h.key && String(sel.path || '') === String(h.path || ''), t = performance.now();
        pick(h.key, h.path);
        const sub = h.path ? subOf(selNode()) : -1;
        if (sub >= 0) { if (lastSub && lastSub.k === was + h.key && t - lastSub.t < 450) { lastSub = null; return openSub(sub); } lastSub = { k: 'true' + h.key, t }; lad.focus({ preventScroll: true }); return; }
        if (h.op && (was || h.op.classList.contains('q'))) return picker(h.key, h.path, +h.op.dataset.j);
        if (h.rn && h.key !== 'end') { if (lastRn && lastRn.k === h.key && t - lastRn.t < 450) { lastRn = null; return textEdit('T'); } lastRn = { k: h.key, t }; }
        lad.focus({ preventScroll: true });
      };
      lad.oncontextmenu = e => { if (e.target.closest('.ed')) return; const h = hit(e); if (!h) return; e.preventDefault(); pick(h.key, h.path); menu(ctx(), { x: e.clientX, y: e.clientY }); };
    }

    // ---------- press or drag an instruction ----------
    let drag = null, dragged = false, tipT = 0;
    function wireDrag() {
      const L = $('ld'), els = $('ldEls');
      els.onclick = e => { const b = e.target.closest('[data-op]'); if (!b || dragged) return; const op = b.dataset.op; if (b.getAttribute('aria-disabled')) return toast(`${op}, ${NAME[op]}. This line doesn't use it.`); tip(null); add(op); };
      const showTip = e => { const b = e.target.closest('[data-op]'); if (b) tip(b); };
      els.onpointerover = e => { if (e.pointerType === 'mouse' && !drag) showTip(e); }; els.onpointerout = e => { if (e.pointerType === 'mouse') tip(null); };
      els.onfocusin = e => { if (e.target.matches(':focus-visible')) showTip(e); }; els.onfocusout = () => tip(null);
      els.oncontextmenu = e => e.preventDefault();
      L.addEventListener('pointerdown', e => {
        dragged = false; if (e.button) return;
        if (pop && !e.target.closest('.ld-pop') && !e.target.closest('[aria-haspopup]')) closePop();
        const b = e.target.closest('.ie'), s = e.target.closest('.el');
        if (b) { // hold a finger on it to read what it is
          if (e.pointerType !== 'mouse') { clearTimeout(tipT); tipT = setTimeout(() => { if (drag && !drag.on) { tip(b); dragged = true; } }, 420); }
          if (!b.getAttribute('aria-disabled')) drag = { op: b.dataset.op, x: e.clientX, y: e.clientY, id: e.pointerId };
        } else if (s && !e.target.closest('.ed') && (e.pointerType === 'mouse' || s.classList.contains('sel'))) drag = { from: { key: s.closest('.rung').dataset.key, path: s.dataset.path.split('.').map(Number) }, label: LIVE[+s.dataset.i].op, x: e.clientX, y: e.clientY, id: e.pointerId };
      });
      L.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.on) {
          if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6 || !$('lad')) return;
          drag.on = dragged = true; clearTimeout(tipT); tip(null); L.classList.add('dragging'); try { L.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ }
          drag.g = document.createElement('div'); drag.g.className = 'ld-ghost'; const o = drag.op || drag.label; drag.g.innerHTML = o in PARTS ? ico(o, 30) : BIT[o] ? sym(o) : o; L.appendChild(drag.g);
        }
        e.preventDefault(); drag.g.style.left = e.clientX + 12 + 'px'; drag.g.style.top = e.clientY - 30 + 'px';
        const lad = $('lad'), b = lad.getBoundingClientRect(); if (e.clientY > b.bottom - 30 && e.clientY < b.bottom + 20) lad.scrollTop += 12; else if (e.clientY < b.top + 30 && e.clientY > b.top - 10) lad.scrollTop -= 12;
        lad.querySelectorAll('.hot').forEach(x => x.classList.remove('hot')); drag.to = null;
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return;
        if (drag.op === 'RUNG') { const r = [...lad.querySelectorAll('.rung')].find(x => { const q = x.getBoundingClientRect(); return e.clientY >= q.top && e.clientY < q.bottom; }); if (r) { r.classList.add('hot'); drag.to = { el: r, key: r.dataset.key }; } return; }
        let best = null, bd = 46;
        lad.querySelectorAll('.wire[data-dp]').forEach(w => { const q = w.getBoundingClientRect(), x = Math.max(q.left, Math.min(q.right, e.clientX)), d = Math.hypot(x - e.clientX, (q.top + q.bottom) / 2 - e.clientY); if (d < bd && !(drag.from && !w.dataset.dp.startsWith(drag.from.key + '|'))) { bd = d; best = w; } });
        if (best) { best.classList.add('hot'); drag.to = { dp: best.dataset.dp }; }
      });
      const end = e => {
        clearTimeout(tipT); if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null; L.classList.remove('dragging'); if (d.g) d.g.remove(); if ($('lad')) $('lad').querySelectorAll('.hot').forEach(x => x.classList.remove('hot'));
        if (!d.on) { if (dragged) setTimeout(() => { tip(null); dragged = false; }, 1600); return; }
        setTimeout(() => { dragged = false; }, 0); // the click that follows a drag doesn't count
        if (e.type === 'pointercancel' || !d.to) return;
        if (d.op === 'RUNG') return addRung(rows().find(r => r.key === d.to.key));
        const [key, sq, i] = d.to.dp.split('|'), row = rows().find(r => r.key === key), seq = sq ? sq.split('.').map(Number) : []; if (!row) return;
        if (d.op) { if (d.op === 'LEVEL' && seq.length) { sel = { key, path: seq }; add('LEVEL'); } else if (d.op === 'LEVEL') toast('Drop a branch level inside a branch.'); else add(d.op, { row, seq, idx: +i }); return; }
        const f = d.from.path, at = f[f.length - 1]; if (String(f.slice(0, -1)) === String(seq) && (+i === at || +i === at + 1)) return;
        change(row, ast => P.moveTo(ast, f, seq, +i));
      };
      L.addEventListener('pointerup', end); L.addEventListener('pointercancel', end);
    }
    function tip(b) {
      const T = $('ldTip'); if (!b) { T.hidden = true; return; }
      const cap = x => x[0].toUpperCase() + x.slice(1), op = b.dataset.op, p = PARTS[op]; T.innerHTML = p ? `<b>${p[0]}</b><span>${p[1]}</span>` : `<b>${NAME[op]} (${op}${NEWER[op] ? ', ' + NEWER[op] + ' on newer versions' : ''})</b><span>${P.INS[op] ? esc(cap(P.INS[op].h.replace(/^[^:]*: /, ''))) : 'This line doesn\'t use it'}</span>`;
      T.hidden = false; const r = b.getBoundingClientRect(), w = T.offsetWidth; T.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left)) + 'px'; T.style.top = r.bottom + 6 + 'px';
    }

    // ---------- menus ----------
    let pop = null;
    function closePop() { if (!pop) return; const o = pop; pop = null; const el = $('ldPop'); el.hidden = true; el.innerHTML = ''; el.onkeydown = null; if (o.by && o.by.setAttribute) o.by.setAttribute('aria-expanded', 'false'); }
    function place(el, by) {
      el.hidden = false; const r = by.getBoundingClientRect ? by.getBoundingClientRect() : { left: by.x, bottom: by.y, top: by.y }, w = el.offsetWidth, h = el.offsetHeight;
      el.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left)) + 'px';
      el.style.top = (r.bottom + h + 6 > innerHeight && r.top - h - 4 > 0 ? r.top - h - 4 : Math.max(6, Math.min(innerHeight - h - 6, r.bottom + 2))) + 'px';
    }
    function menu(items, by) {
      closePop(); const el = $('ldPop'); pop = { by, menu: 1 }; el.className = 'ld-pop mn'; el.setAttribute('role', 'menu');
      el.innerHTML = items.map((it, i) => (it === '-' ? '<hr>' : `<button type="button" role="menuitem" data-m="${i}"${it[2] === false ? ' disabled' : ''}><span>${esc(it[0])}</span><kbd>${it[3] || ''}</kbd></button>`)).join('');
      el.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { const f = items[+b.dataset.m][1]; closePop(); f(); }; });
      el.onkeydown = e => { const L = [...el.querySelectorAll('button:not([disabled])')], i = L.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); L[(i + (e.key === 'ArrowDown' ? 1 : L.length - 1)) % L.length].focus(); } else if (e.key === 'Escape') { e.stopPropagation(); closePop(); if (by.focus) by.focus(); } };
      if (by.setAttribute) by.setAttribute('aria-expanded', 'true');
      place(el, by); const f = el.querySelector('button:not([disabled])'); if (f) f.focus({ preventScroll: true });
    }
    const has = () => !!selRow();
    const MENUS = {
      File: () => [['Open .txt file', X.importFile], ['Save as .txt file', X.exportFile], ['Copy whole program', X.copyProgram]],
      Edit: () => [['Undo', () => doUndo(undo, redo), !!undo.length, 'Ctrl+Z'], ['Redo', () => doUndo(redo, undo), !!redo.length, 'Ctrl+Y'], '-', ['Cut', () => copy(true), has(), 'Ctrl+X'], ['Copy', () => copy(), has(), 'Ctrl+C'], ['Paste', paste, !!clip, 'Ctrl+V'], ['Delete', del, has(), 'Del'], '-', ['Edit Rung as Text', () => textEdit('T'), has()], ['Edit Rung Comment', () => textEdit('C'), has(), 'Ctrl+D']],
      View: () => [['Controller Organizer', () => $('pOrg').click()], ['Errors', () => { pane = pane === 'err' ? '' : 'err'; drawErr(); }], ['Tag descriptions', () => { showDesc = !showDesc; drawDoc(); }], ['Main Panel', () => openDoc({ k: 'rack' })], ['Full window', () => $('ldMax').click()]],
      Search: () => [['Find', () => $('pq').focus()], ['Cross Reference', () => { const t = selTag(); if (t) xref(t); else $('pq').focus(); }, true, 'Ctrl+E']],
      Logic: () => [['Verify Routine', () => verify(false), !!here()], ['Verify Controller', () => verify(true)], '-', ...MENUS.Edits()],
      Edits: () => [['Start Pending Rung Edits', E.start, has()], ['Accept Pending Rung Edits', () => E.accept(), mineHere().some(pend)], ['Cancel Pending Rung Edits', E.cancel, mineHere().length > 0], '-', ['Test Accepted Edits', E.test, !testing && edits.some(e => e.acc)], ['Untest Accepted Edits', E.untest, testing], ['Assemble Accepted Edits', () => E.assemble(), edits.some(e => e.acc)], '-', ['Finalize All Edits', E.finalize, edits.length > 0]],
      Communications: () => [['Show the I/O cards', () => X.showTab('io')], ['Main Panel', () => openDoc({ k: 'rack' })]],
      Tools: () => [['Compare to stock', compare], ['Restore stock', () => $('pRestore').click()]],
      Window: () => docs.map(d => [docName(d), () => { doc = d; sel = null; ed = null; draw(); }]).concat(['-', ['Close the others', () => { docs = [doc]; draw(); }, docs.length > 1]]),
      Help: () => [['Instruction Help', () => openDoc({ k: 'help' })], ['Try it guide', () => { maximize(false); X.tryShow(true); }]]
    };
    const selTag = () => { const n = selNode(); return n && n.type === 'ins' && n.op !== 'JSR' && n.args.length && n.args[0] !== '?' && !/^-?\d/.test(n.args[0]) ? n.args[0] : null; };
    // the routine a JSR jumps to: double-click it, or right-click and open it
    const subOf = n => (n && n.type === 'ins' && n.op === 'JSR' ? prog(doc.pi).routines.findIndex(r => r.name === n.args[0]) : -1);
    const openSub = ri => { marks = null; openDoc({ k: 'r', pi: doc.pi, ri }); };
    function ctx() {
      const n = selNode(), sub = subOf(n), t = selTag(), b = t && t.split('.')[0], io = b && IO.byTag[b];
      if (n && n.type === 'ins') return [...(sub >= 0 ? [[`Open Routine "${n.args[0]}"`, () => openSub(sub)]] : []), ...(n.args.length ? [['Edit Operand', () => picker(sel.key, sel.path, 0)]] : []), ...(t ? [['Toggle Bit', () => toggle(t), !!BIT[n.op]], [`Go To Cross Reference for "${b}"`, () => xref(b), true, 'Ctrl+E'], [`Monitor "${b}"`, () => { tagQ = b; tagTab = 'mon'; open.add(b); openDoc({ k: 'tags' }); }], [`Find All "${b}"`, () => find(b)]] : []), ...(io ? [['Show it in the 3D view', () => { maximize(false); X.show3D(io.dev); }]] : []), '-', ['Cut Instruction', () => copy(true)], ['Copy Instruction', () => copy()], ['Paste', paste, !!clip], ['Delete Instruction', del, true, 'Del']];
      if (n) return [['Add Branch Level', () => add('LEVEL')], ['Paste', paste, !!clip], ['Delete Branch' + (n.type === 'seq' ? ' Level' : ''), del, true, 'Del']];
      const r = selRow();
      return [...MENUS.Edits().slice(0, 3), '-', ['Add Rung', () => addRung()], ['Edit Rung as Text', () => textEdit('T'), !!r], ['Edit Rung Comment', () => textEdit('C'), !!r, 'Ctrl+D'], '-', ['Cut Rung', () => copy(true), !!r], ['Copy Rung', () => copy(), !!r], ['Paste', paste, !!clip], ['Delete Rung', del, !!r, 'Del']];
    }

    // ---------- operand picker: type or pick a tag ----------
    function cands(k) {
      if (k === 'r') return prog(doc.pi).routines.filter((r, i) => i !== doc.ri).map(r => ({ v: r.name, t: 'Routine', d: nm(r.desc || '') }));
      if (k === 'p') return [];
      const out = [], T = base.tags, bool = k === 'b' || k === 'bw', num = k === 'n' || k === 'd';
      base.tagOrder.forEach(v => { const t = T[v], io = IO.byTag[v], d = descOf(v), M = P.MEMBERS[t.type];
        if (M) { if ((k === 't' && t.type === 'TIMER') || (k === 'c' && t.type === 'COUNTER') || (k === 'tc' && t.type !== 'ROBOT')) out.push({ v, t: t.type, d }); if (bool || num) Object.keys(M).forEach(m => { if ((M[m] === 'bool') === bool) out.push({ v: v + '.' + m, t: bool ? 'BOOL' : 'DINT', d }); }); return; }
        if (t.type === 'BOOL' ? bool && !(k === 'bw' && io && io.dir === 'I') : num) out.push({ v, t: t.type, d, x: io ? nm(io.dev) + ' ' + io.dev + ' ' + io.addr : '' });
      });
      return out;
    }
    function picker(key, path, j) {
      const row = rows().find(r => r.key === key), n = row && P.nodeAt(row.g.ast, path); if (!n || n.type !== 'ins' || !n.args.length) return;
      const k = P.INS[n.op].a[j]; if (k === 'p' && j === 2) return toast('The timer or counter writes its own accum.');
      closePop(); const el = $('ldPop'), C = cands(k), old = n.args[j] === '?' ? '' : n.args[j]; let L = [], at = -1;
      const by = $('lad').querySelector(`.rung[data-key="${key}"] [data-path="${path.join('.')}"] .op[data-j="${j}"]`); if (!by) return;
      pop = { by }; el.className = 'ld-pop pk'; el.removeAttribute('role');
      el.innerHTML = `<label for="pkI">${n.op}, ${NAME[n.op]}. ${(LAB[n.op] || ['Tag'])[j] || 'Tag'}${k === 'p' ? (/^T|^R/.test(n.op) ? ' in ms' : '') : ''}</label><div class="pkr"><input id="pkI" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ${k === 'p' ? 'inputmode="numeric"' : ''} value="${esc(old)}" aria-controls="pkL"><button type="button" class="tbt ok" id="pkOk" aria-label="Keep it">${ico('accept')}</button></div><div class="pkl" id="pkL"></div>`;
      const I = $('pkI');
      const list = all => {
        const q = all ? '' : I.value.trim().toLowerCase(), s = c => (c.v.toLowerCase().startsWith(q) ? 0 : c.v.toLowerCase().includes(q) ? 1 : (c.d + ' ' + (c.x || '')).toLowerCase().includes(q) ? 2 : 9);
        L = C.map(c => [s(c), c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 80); at = -1;
        const v = I.value.trim(), fresh = WANT[k] && /^[A-Za-z_]\w*$/.test(v) && !Object.keys(base.tags).some(x => x.toLowerCase() === v.toLowerCase());
        $('pkL').innerHTML = L.map((c, i) => `<button type="button" tabindex="-1" data-c="${i}"><b>${esc(c.v)}</b><i>${c.t}</i><span>${esc(c.d)}</span></button>`).join('') + (fresh ? `<button type="button" class="nt" data-new="1">New Tag "${esc(v)}" <i>${WANT[k]}</i></button>` : '') || (k === 'p' || k === 'n' ? '' : '<p>No tag like that.</p>');
      };
      const put = v => {
        v = v.trim(); if (!v) return closePop();
        const real = Object.keys(base.tags).find(x => x.toLowerCase() === v.split('.')[0].toLowerCase()); if (real) v = real + v.slice(real.length); // tag names don't care about caps
        if (/[\[\]();,\s]/.test(v)) return toast('That can\'t go in a tag name.');
        closePop(); if (v === old) return;
        const e = change(rows().find(r => r.key === key), ast => { P.nodeAt(ast, path).args[j] = v; return path; }); if (!e) return;
        const nx = P.nodeAt(e.ast, path).args.indexOf('?', j + 1); if (nx > 0) picker('e' + e.id, path, nx); else if ($('lad')) $('lad').focus({ preventScroll: true });
      };
      $('pkL').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.new) { const v = I.value.trim(); if (newTag(v, WANT[k])) put(v); } else put(L[+b.dataset.c].v); };
      $('pkOk').onclick = () => put(I.value);
      I.oninput = () => list();
      el.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Escape') { closePop(); $('lad').focus({ preventScroll: true }); } else if (ev.key === 'Enter' && ev.target === I) { ev.preventDefault(); put(at >= 0 ? L[at].v : I.value); } else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); at = Math.max(0, Math.min(L.length - 1, at + (ev.key === 'ArrowDown' ? 1 : -1))); $('pkL').querySelectorAll('[data-c]').forEach((b, i) => { b.classList.toggle('on', i === at); if (i === at) b.scrollIntoView({ block: 'nearest' }); }); } };
      list(true); place(el, by); I.focus({ preventScroll: true }); I.select();
    }

    // ---------- keys ----------
    const QUICK = { x: 'XIC', f: 'XIO', o: 'OTE', l: 'OTL', u: 'OTU', t: 'TON', c: 'CTU', b: 'BRANCH' };
    function keys(e) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const c = e.ctrlKey || e.metaKey, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const go = f => { e.preventDefault(); f(); };
      if (e.key === 'Escape') { if (pop) return go(closePop); if ($('ld').classList.contains('max')) return go(() => maximize(false)); return; }
      if (c && k === 'z') return go(() => doUndo(undo, redo)); if (c && k === 'y') return go(() => doUndo(redo, undo));
      const lad = $('lad'); if (!lad || !lad.contains(e.target)) return;
      if (c) { const f = { x: () => copy(true), c: () => copy(), v: paste, d: () => textEdit('C'), e: () => { const t = selTag(); if (t) xref(t); } }[k]; if (f) go(f); return; }
      if (e.altKey) return;
      if (k === 'Delete' || k === 'Backspace') return go(del);
      if (k === 'Enter') return go(() => { const n = selNode(); if (n && n.type === 'ins' && n.args.length) picker(sel.key, sel.path, 0); else textEdit('T'); });
      if (k === 'ArrowDown' || k === 'ArrowUp') return go(() => { const R = rows().map(r => r.key).concat('end'), i = sel ? R.indexOf(sel.key) : -1; pick(R[Math.max(0, Math.min(R.length - 1, i + (k === 'ArrowDown' ? 1 : -1)))]); reveal(); });
      if ((k === 'ArrowLeft' || k === 'ArrowRight') && sel) return go(() => { const L = [...lad.querySelectorAll(`.rung[data-key="${sel.key}"] .el`)].map(x => x.dataset.path); if (!L.length) return; const i = L.indexOf((sel.path || []).join('.')), n = i < 0 ? 0 : Math.max(0, Math.min(L.length - 1, i + (k === 'ArrowRight' ? 1 : -1))); pick(sel.key, L[n].split('.').map(Number)); lad.querySelector('.sel').scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
      if (QUICK[k] && has()) go(() => { add(QUICK[k]); $('lad').focus({ preventScroll: true }); });
    }

    // ---------- tags ----------
    function drawTags() {
      $('ldDoc').innerHTML = `<div class="ld-scope"><span>Scope: <b>RUFF_Line</b></span><input type="search" id="tgQ" placeholder="Name filter" aria-label="Name filter" value="${esc(tagQ)}"></div><div class="tgw" id="tgW"></div><div class="ld-sheet" role="tablist">${[['mon', 'Monitor Tags'], ['edit', 'Edit Tags']].map(([k, t]) => `<button type="button" role="tab" data-tt="${k}" aria-selected="${tagTab === k}">${t}</button>`).join('')}</div>`;
      $('tgQ').oninput = () => { tagQ = $('tgQ').value; tagRows(); };
      $('ldDoc').querySelectorAll('[data-tt]').forEach(b => { b.onclick = () => { tagTab = b.dataset.tt; drawTags(); }; });
      tagRows();
    }
    function tagRows() {
      const q = tagQ.trim().toLowerCase(), mon = tagTab === 'mon', T = base.tags, L = base.tagOrder.filter(k => !q || k.toLowerCase().includes(q) || descOf(k).toLowerCase().includes(q)).sort((a, b) => a.localeCompare(b));
      const row = (name, type, desc, alias, kids, sub) => `<tr class="${sub ? 'sub' : ''}" data-tag="${esc(name)}"><td>${kids ? `<button type="button" class="tw" data-op1="${esc(name)}" aria-label="Members of ${esc(name)}">${open.has(name) ? '◢' : '▷'}</button>` : '<i class="tw"></i>'}<button type="button" class="tl" data-x="${esc(name)}">${esc(name)}</button></td>${mon ? `<td class="v" data-val="${esc(name)}"></td><td>Decimal</td>` : `<td>${esc(alias || '')}</td>`}<td>${type}</td><td class="dsc">${esc(desc)}</td></tr>`;
      $('tgW').innerHTML = `<table class="grid"><tr><th>Name</th>${mon ? '<th>Value</th><th>Style</th>' : '<th>Alias For</th>'}<th>Data Type</th><th>Description</th></tr>${L.map(k => { const t = T[k], M = P.MEMBERS[t.type]; return row(k, t.type, descOf(k), t.alias, !!M) + (M && open.has(k) ? Object.keys(M).map(m => row(k + '.' + m, M[m] === 'bool' ? 'BOOL' : 'DINT', '', '', false, true)).join('') : ''); }).join('')}
        ${mon ? '' : `<tr class="nw"><td><input id="ntN" placeholder="New tag name" aria-label="New tag name" autocapitalize="off" spellcheck="false"></td><td></td><td><select id="ntT" aria-label="Data type">${['BOOL', 'DINT', 'REAL', 'TIMER', 'COUNTER'].map(x => `<option>${x}</option>`).join('')}</select></td><td><input id="ntD" placeholder="Description" aria-label="Description"><button type="button" class="tbt ok" id="ntA">Add</button></td></tr>`}</table>`;
      $('tgW').querySelectorAll('[data-op1]').forEach(b => { b.onclick = () => { const k = b.dataset.op1; if (!open.delete(k)) open.add(k); tagRows(); }; });
      $('tgW').querySelectorAll('[data-x]').forEach(b => { b.onclick = () => { const k = b.dataset.x, bd = k.split('.')[0]; menu([[`Go To Cross Reference for "${bd}"`, () => xref(bd)], [`Find All "${bd}"`, () => find(bd)], ['Toggle Bit', () => toggle(k), (plc().resolve(k) || {}).kind === 'bool'], ...(IO.byTag[bd] ? [['Show it in the 3D view', () => { maximize(false); X.show3D(IO.byTag[bd].dev); }]] : [])], b); }; });
      if ($('ntA')) $('ntA').onclick = () => { if (newTag($('ntN').value.trim(), $('ntT').value, $('ntD').value.trim().replace(/"/g, "'"))) { tagQ = ''; draw(); } };
      paintTags();
    }
    function paintTags() { const W = $('tgW'); if (!W) return; W.querySelectorAll('[data-val]').forEach(d => { const v = plc().get(d.dataset.val), t = v == null ? '' : typeof v === 'object' ? '{...}' : String(Math.round(v * 1000) / 1000); if (d.textContent !== t) { d.textContent = t; d.classList.toggle('one', t === '1'); } }); }

    // ---------- cross reference, find, compare ----------
    function resolveTerm(q) {
      q = q.trim(); if (!q) return null;
      if (IO.byDev[q.toUpperCase()]) return IO.byDev[q.toUpperCase()].tag;
      if (IO.byAddr[q]) return IO.byAddr[q].tag;
      const b = q.split('.')[0].toLowerCase(), t = Object.keys(plc().prog.tags).find(k => k.toLowerCase() === b); if (t) return t;
      const N = DOG.NAMES || {}, dv = Object.keys(N).find(k => String(N[k]).toLowerCase() === q.toLowerCase());
      return dv && IO.byDev[dv] ? IO.byDev[dv].tag : null;
    }
    const reOf = tag => new RegExp('^' + tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\.|$)');
    function xref(q) {
      const tag = resolveTerm(q || ''); if (!tag) return toast(q ? 'No tag called ' + q : 'Type a tag name first.');
      X.toPLC(); openDoc({ k: 'xref', tag });
    }
    function drawXref() {
      const tag = doc.tag, t = plc().prog.tags[tag]; if (!t) { $('ldDoc').innerHTML = '<p class="pad">That tag is gone.</p>'; return; }
      const io = IO.byTag[tag], L = plc().xref(tag), re = reOf(tag);
      $('ldDoc').innerHTML = `<div class="ld-scope"><span>Type: <b>Tag</b></span><span>Name: <b>${esc(tag)}</b></span><span>Now: <b class="v" id="xrV"></b></span><span class="dsc">${esc(t.type)}${io ? `, ${esc(nm(io.dev))} ${esc(io.dev)}, ${esc(io.addr)}, wire ${esc(io.wire)} on ${esc(io.tb)}` : ''}. ${esc(descOf(tag))}</span></div>
        <div class="tgw"><table class="grid xr"><tr><th>Element</th><th>Container</th><th>Routine</th><th>Location</th><th>Reference</th><th>Base Tag</th><th>Destructive</th></tr>${L.map((x, i) => `<tr data-g="${i}" tabindex="0"><td>${BIT[x.op] ? sym(x.op) : ''} ${esc(x.op)}</td><td>${esc(x.prog)}</td><td>${esc(x.routine)}</td><td>Rung ${x.n}</td><td>${esc(x.arg)}</td><td>${esc(tag)}</td><td class="${x.write ? 'amb' : ''}">${x.write ? 'Y' : 'N'}</td></tr>`).join('') || '<tr><td colspan="7">No rung uses it.</td></tr>'}</table></div>`;
      $('ldDoc').querySelectorAll('[data-g]').forEach(r => { const f = () => { const x = L[+r.dataset.g]; jump(x.pi, x.routine, x.n, re); }; r.onclick = f; r.onkeydown = e => { if (e.key === 'Enter') f(); }; });
      paintXref();
    }
    function paintXref() { const e = $('xrV'); if (!e || doc.k !== 'xref') return; const v = plc().get(doc.tag); e.textContent = v && typeof v === 'object' ? Object.keys(v).map(k => k + ' ' + Math.round(v[k])).join(', ') : v; }
    function found(items, title) { hits = { items, title }; pane = 'hit'; drawErr(); }
    function find(q) {
      q = (q || '').trim(); if (!q) return toast('Type what you\'re looking for first.');
      const tag = resolveTerm(q), lq = q.toLowerCase(), re = tag ? reOf(tag) : null, out = [];
      plc().prog.programs.forEach((p, pi) => p.routines.forEach(r => r.rungs.forEach((g, n) => {
        let h = false; if (tag) P.eachIns(g.ast, i => { if (i.args.some(a => re.test(a))) h = true; });
        if (h || g.text.toLowerCase().includes(lq) || nm(g.comment || '').toLowerCase().includes(lq)) out.push({ html: `<b>${esc(p.name)}</b> - ${esc(r.name)}, Rung ${n}. ${esc(nm(g.comment || '') || g.text.slice(0, 90))}`, go: () => jump(pi, r.name, n, re) });
      })));
      if (!tag) Object.keys(plc().prog.tags).forEach(k => { const t = plc().prog.tags[k]; if (k.toLowerCase().includes(lq) || nm(t.desc || '').toLowerCase().includes(lq)) out.push({ html: `Tag <b>${esc(k)}</b> ${esc(t.type)}. ${esc(nm(t.desc))}`, go: () => xref(k) }); });
      found(out.slice(0, 120), `${out.length} found for "${q}"${tag && tag !== q ? ' (' + tag + ')' : ''}`);
    }
    function compare() {
      const d = P.compare(STOCK, plc().prog);
      found(d.map(x => ({ html: `<b>${esc(x.kind)}</b> ${x.tag ? esc(x.tag) : `${esc(x.prog)} - ${esc(x.routine)}${x.n >= 0 ? ', Rung ' + x.n : ''}`}${x.was ? `<br>was ${esc(x.was)}` : ''}${x.now ? `<br>now ${esc(x.now)}` : ''}`, go: () => { if (x.n >= 0 && x.kind !== 'deleted') { const pi = plc().prog.programs.findIndex(p => p.name === x.prog); if (pi >= 0) jump(pi, x.routine, x.n); } } })), d.length ? `${d.length} difference${d.length > 1 ? 's' : ''} from the stock program` : 'Same as the stock program');
    }
    function drawErr() {
      const E1 = $('ldErr'); if (!E1) return; const c = k => log.filter(x => x.kind === k).length, B = [['e', 'Errors'], ['w', 'Warnings'], ['m', 'Messages']];
      E1.innerHTML = `<div class="eh"><button type="button" data-pane="err" aria-expanded="${pane === 'err'}">${B.map(([k, t]) => `<span class="${k}${c(k) ? ' any' : ''}">${c(k)} ${t}</span>`).join('')}</button><button type="button" data-pane="hit" aria-expanded="${pane === 'hit'}">Search Results</button></div>` +
        (pane === 'err' ? `<div class="eb">${log.length ? log.map((x, i) => `<div class="${x.kind}"${x.go ? ` data-log="${i}" role="button" tabindex="0"` : ''}>${esc(nm(x.text))}</div>`).join('') : '<div>Nothing to report.</div>'}</div>` : pane === 'hit' ? `<div class="eb" id="pRef"><div class="hd">${hits ? esc(hits.title) : 'Use the Find box to search.'}</div>${hits ? hits.items.map((x, i) => `<div data-k="${i}" role="button" tabindex="0">${x.html}</div>`).join('') : ''}</div>` : '');
      const b = E1.querySelector('.eb'); if (b && pane === 'err') b.scrollTop = 1e6;
    }

    return {
      build, reset, jump, xref, find, compare, add, E,
      live() { if (!$('ld')) return; paint(); paintTags(); paintXref(); },
      importProg(p, msg) { replaceAll(p, msg); },
      max: maximize,
      get st() { return { doc, sel, edits, testing, base, ed, itab }; },
      openRoutine(pi, ri) { openDoc({ k: 'r', pi, ri: ri || 0 }); },
      showOrg() { organizer = true; $('ld').classList.remove('noorg'); }
    };
  };
})();
