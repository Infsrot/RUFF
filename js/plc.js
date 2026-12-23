// DOG PLC engine: program text format, rung parser, live scan, verify, compare.
// Pure logic, no DOM. Runs in the page and in Node tests.
(function (root) {
  const DOG = root.DOG = root.DOG || {};

  const TYPES = {
    BOOL: () => 0, DINT: () => 0, REAL: () => 0,
    TIMER: pre => ({ PRE: pre || 0, ACC: 0, EN: 0, TT: 0, DN: 0 }),
    COUNTER: pre => ({ PRE: pre || 0, ACC: 0, CU: 0, CD: 0, DN: 0 }),
    ROBOT: () => ({ Cmd_Start: 0, Cmd_Prog: 0, Cmd_Release: 0, Cmd_Reset: 0, Sts_Home: 0, Sts_Busy: 0, Sts_Done: 0, Sts_Fault: 0, Sts_Code: 0 })
  };
  const MEMBERS = {
    TIMER: { PRE: 'num', ACC: 'num', EN: 'bool', TT: 'bool', DN: 'bool' },
    COUNTER: { PRE: 'num', ACC: 'num', CU: 'bool', CD: 'bool', DN: 'bool' },
    ROBOT: { Cmd_Start: 'bool', Cmd_Prog: 'num', Cmd_Release: 'bool', Cmd_Reset: 'bool', Sts_Home: 'bool', Sts_Busy: 'bool', Sts_Done: 'bool', Sts_Fault: 'bool', Sts_Code: 'num' }
  };
  // arg kinds: b bit, bw writable bit, n number or literal, d number dest, t timer, c counter, tc either, p preset, r routine
  const INS = {
    XIC: { a: ['b'], k: 'in', h: 'Examine if closed: true when the bit is 1' },
    XIO: { a: ['b'], k: 'in', h: 'Examine if open: true when the bit is 0' },
    OTE: { a: ['bw'], k: 'out', h: 'Output energize: bit follows the rung' },
    OTL: { a: ['bw'], k: 'out', h: 'Output latch: sets the bit, stays set' },
    OTU: { a: ['bw'], k: 'out', h: 'Output unlatch: clears the bit' },
    ONS: { a: ['bw'], k: 'in', h: 'One shot: true for one scan when the rung goes true' },
    OSR: { a: ['bw', 'bw'], k: 'out', h: 'One shot rising: pulses the output bit' },
    OSF: { a: ['bw', 'bw'], k: 'out', h: 'One shot falling: pulses on the falling edge' },
    TON: { a: ['t', 'p', 'p'], k: 'out', h: 'Timer on delay (ms)' },
    TOF: { a: ['t', 'p', 'p'], k: 'out', h: 'Timer off delay (ms)' },
    RTO: { a: ['t', 'p', 'p'], k: 'out', h: 'Retentive timer (ms)' },
    CTU: { a: ['c', 'p', 'p'], k: 'out', h: 'Count up' },
    CTD: { a: ['c', 'p', 'p'], k: 'out', h: 'Count down' },
    RES: { a: ['tc'], k: 'out', h: 'Reset a timer or counter' },
    MOV: { a: ['n', 'd'], k: 'out', h: 'Move source into dest' },
    CLR: { a: ['d'], k: 'out', h: 'Clear dest to 0' },
    ADD: { a: ['n', 'n', 'd'], k: 'out', h: 'A + B into dest' },
    SUB: { a: ['n', 'n', 'd'], k: 'out', h: 'A - B into dest' },
    MUL: { a: ['n', 'n', 'd'], k: 'out', h: 'A x B into dest' },
    DIV: { a: ['n', 'n', 'd'], k: 'out', h: 'A / B into dest' },
    MOD: { a: ['n', 'n', 'd'], k: 'out', h: 'Remainder of A / B into dest' },
    SQR: { a: ['n', 'd'], k: 'out', h: 'Square root of source into dest' },
    NEG: { a: ['n', 'd'], k: 'out', h: 'Flips the sign of source into dest' },
    ABS: { a: ['n', 'd'], k: 'out', h: 'Drops the minus sign, source into dest' },
    AND: { a: ['n', 'n', 'd'], k: 'out', h: 'Bit by bit AND of A and B into dest' },
    OR: { a: ['n', 'n', 'd'], k: 'out', h: 'Bit by bit OR of A and B into dest' },
    XOR: { a: ['n', 'n', 'd'], k: 'out', h: 'Bit by bit exclusive OR of A and B into dest' },
    NOT: { a: ['n', 'd'], k: 'out', h: 'Flips every bit of source into dest' },
    BTD: { a: ['n', 'n', 'd', 'n', 'n'], k: 'out', h: 'Bit field distribute: copies a group of bits from source into dest' },
    EQU: { a: ['n', 'n'], k: 'in', h: 'Equal' },
    NEQ: { a: ['n', 'n'], k: 'in', h: 'Not equal' },
    LES: { a: ['n', 'n'], k: 'in', h: 'A less than B' },
    LEQ: { a: ['n', 'n'], k: 'in', h: 'A less or equal B' },
    GRT: { a: ['n', 'n'], k: 'in', h: 'A greater than B' },
    GEQ: { a: ['n', 'n'], k: 'in', h: 'A greater or equal B' },
    LIM: { a: ['n', 'n', 'n'], k: 'in', h: 'Limit test: low, test, high' },
    JSR: { a: ['r'], k: 'out', opt: 1, h: 'Jump to subroutine' },
    AFI: { a: [], k: 'in', h: 'Always false' },
    NOP: { a: [], k: 'out', h: 'No operation' }
  };
  // newer releases of the real software shortened these names. Both spellings work in rung text
  const NEWER = { EQ: 'EQU', NE: 'NEQ', LT: 'LES', LE: 'LEQ', GT: 'GRT', GE: 'GEQ', LIMIT: 'LIM', MOVE: 'MOV', SQRT: 'SQR' };
  const IOADDR = /^[A-Za-z_]\w*:\d+:[IO]\.Pt\d\d\.Data$/;
  const NAME = /^[A-Za-z_]\w*$/;

  // ---------- rung text parser ----------
  function parseRung(src) {
    const s = String(src).trim();
    let i = 0;
    const err = m => { const e = new Error(m + ' (at char ' + (i + 1) + ')'); e.pos = i; throw e; };
    const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
    function seq(stop) {
      const items = [];
      for (;;) {
        ws();
        if (i >= s.length || s[i] === ';') break;
        if (stop.includes(s[i])) break;
        if (s[i] === '[') {
          i++; const branches = [seq(',]')];
          ws();
          while (s[i] === ',') { i++; branches.push(seq(',]')); ws(); }
          if (s[i] !== ']') err('Branch is missing its closing ]');
          i++;
          if (branches.length < 2) err('A branch needs at least two legs split by a comma');
          items.push({ type: 'br', branches });
          continue;
        }
        const m = /^[A-Za-z]+/.exec(s.slice(i));
        if (!m) err('Unexpected "' + s[i] + '"');
        let op = m[0].toUpperCase(); op = NEWER[op] || op; i += m[0].length; ws();
        if (s[i] !== '(') err(op + ' needs ( ) after it');
        const close = s.indexOf(')', i);
        if (close < 0) err(op + ' is missing its closing )');
        const inner = s.slice(i + 1, close).trim();
        if (/[\[\]();]/.test(inner)) err('Bad operand in ' + op);
        i = close + 1;
        items.push({ type: 'ins', op, args: inner === '' ? [] : inner.split(',').map(x => x.trim()) });
      }
      return { type: 'seq', items };
    }
    const ast = seq('');
    ws();
    if (s[i] === ';') { i++; ws(); }
    if (i < s.length) err('Extra text after the rung end');
    return ast;
  }
  function fmt(n) {
    if (n.type === 'seq') return n.items.map(fmt).join('');
    if (n.type === 'br') return '[' + n.branches.map(fmt).join(',') + ']';
    return n.op + '(' + n.args.join(',') + ')';
  }
  const rungText = ast => fmt(ast) + ';';
  function eachIns(n, f) {
    if (n.type === 'ins') f(n);
    else if (n.type === 'seq') n.items.forEach(x => eachIns(x, f));
    else n.branches.forEach(x => eachIns(x, f));
  }

  // ---------- picking a rung apart (the ladder editor builds rungs with these) ----------
  // A path walks down from the rung: item number, then branch leg, then item in that leg, and so on.
  // Odd length = an instruction or a whole branch. Even length = a run of instructions (the rung itself, or one leg).
  function nodeAt(ast, path) {
    let n = ast;
    for (let i = 0; i < path.length && n; i++) n = n.type === 'br' ? n.branches[path[i]] : n.items && n.items[path[i]];
    return n || null;
  }
  const newIns = op => ({ type: 'ins', op, args: INS[op].a.map((k, j) => (k === 'p' && j === 2 ? '0' : '?')) });
  function insertAt(ast, seqPath, idx, node) {
    const s = nodeAt(ast, seqPath); if (!s || s.type !== 'seq') return null;
    idx = Math.max(0, Math.min(s.items.length, idx)); s.items.splice(idx, 0, node);
    return seqPath.concat(idx);
  }
  // take out an instruction, a whole branch or one leg. A branch left with one leg melts back into the wire
  function removeAt(ast, path) {
    const par = nodeAt(ast, path.slice(0, -1)), i = path[path.length - 1];
    if (!path.length || !par) return false;
    if (par.type === 'seq') { par.items.splice(i, 1); return true; }
    par.branches.splice(i, 1);
    if (par.branches.length < 2) { const up = nodeAt(ast, path.slice(0, -2)); up.items.splice(path[path.length - 2], 1, ...par.branches[0].items); }
    return true;
  }
  // slide an instruction or branch to another spot on the same rung. Returns its new path
  function moveTo(ast, from, seqPath, idx) {
    if (from.every((x, i) => seqPath[i] === x)) return null; // a branch can't go inside itself
    const node = nodeAt(ast, from), src = nodeAt(ast, from.slice(0, -1)), dst = nodeAt(ast, seqPath);
    if (!node || !src || !dst || src.type !== 'seq' || dst.type !== 'seq') return null;
    const at = from[from.length - 1];
    dst.items.splice(idx, 0, node);
    src.items.splice(src === dst && idx <= at ? at + 1 : at, 1);
    return pathOf(ast, node);
  }
  function pathOf(root, node, base) {
    base = base || [];
    if (root === node) return base;
    const kids = root.type === 'seq' ? root.items : root.type === 'br' ? root.branches : [];
    for (let i = 0; i < kids.length; i++) { const p = pathOf(kids[i], node, base.concat(i)); if (p) return p; }
    return null;
  }

  // ---------- online edits ----------
  // base = the program as last assembled. edits = [{pi, ri, n, kind: 'edit'|'new'|'del', acc, text, comment}], n counts rungs in base,
  // 'new' goes in front of rung n. Accepted edits (acc) only run while testing. Gives every row the editor shows, and which ones run.
  // to = where that spot lands once the accepted edits are assembled.
  function editRows(rungs, edits, testing) {
    const rows = []; let run = 0, to = 0;
    const row = (g, edit, live, mark) => rows.push({ g, edit, live, mark, run: live ? run++ : null });
    for (let k = 0; k <= rungs.length; k++) {
      edits.forEach(e => { if (e.kind === 'new' && e.n === k) { e.to = to; row(e, e, !!(testing && e.acc), e.acc ? 'I' : 'i'); if (e.acc) to++; } });
      if (k === rungs.length) break;
      const e = edits.find(x => x.kind !== 'new' && x.n === k);
      if (!e) { row(rungs[k], null, true, ''); rows[rows.length - 1].base = k; to++; continue; }
      const on = !!(testing && e.acc); e.to = to;
      if (e.kind === 'edit') row(e, e, on, e.acc ? 'I' : 'i');
      row(rungs[k], null, !on, e.kind === 'del' ? 'D' : e.acc ? 'R' : 'r');
      rows[rows.length - 1].old = e; rows[rows.length - 1].base = k;
      if (e.kind !== 'del' || !e.acc) to++;
    }
    return rows;
  }
  // the program the controller should run right now
  function applyEdits(base, edits, testing) {
    const p = { tags: base.tags, tagOrder: base.tagOrder, programs: base.programs.map((pr, pi) => ({ name: pr.name, desc: pr.desc,
      routines: pr.routines.map((r, ri) => ({ name: r.name, desc: r.desc, rungs: editRows(r.rungs, edits.filter(e => e.pi === pi && e.ri === ri), testing).filter(x => x.live).map(x => ({ text: x.g.text, comment: x.g.comment || '' })) })) })) };
    return clone(p);
  }

  // ---------- program text ----------
  const q = s => '"' + String(s || '').replace(/"/g, "'").replace(/\n/g, ' ') + '"';
  // Old saves and exports get renamed on the way in, so a program someone saved in their browser keeps working.
  // Round 4: stations were ST10..ST50, now ST1..ST5 (step numbers like MOV(10,...) stay as they are).
  // Round 10: the robot tags were R1, R2, G1, G2, G3, B1, B2, now Arm1..Arm7, numbered down the line.
  const ARMS = { R1: 'Arm1', R2: 'Arm2', G1: 'Arm3', G2: 'Arm4', G3: 'Arm5', B1: 'Arm6', B2: 'Arm7' };
  const migrate = text => String(text).replace(/(^|[^A-Za-z0-9])ST([1-5])0(?=_|\b)/g, '$1ST$2')
    .replace(/(^|[^\w-])(R1|R2|G1|G2|G3|B1|B2)(?=_BoltAtNose\b|[^\w-]|$)/gm, (m, a, k) => a + ARMS[k])
    .replace(/\bALM_(R1|R2|G1|G2|G3|B1|B2)\b/g, (m, k) => 'ALM_' + ARMS[k]);
  // Round 14: every section used to be its own program with its own MainRoutine. Now they're routines under one
  // MainProgram, and its MainRoutine calls them with JSRs in the same order, so an old save scans exactly the same.
  const SECTIONS = ['Safety', 'ST1_Load', 'ST2_Weld', 'ST3_Transfer', 'CV_Conveyor', 'ST4_Marry', 'ST5_Outfeed', 'Alarms'];
  function foldPrograms(prog) {
    const L = prog.programs;
    if (L.length < 2 || L[0].name !== 'MainProgram' || !L.slice(1).every(p => SECTIONS.includes(p.name)) || !L.every(p => p.routines.length === 1 && p.routines[0].name === 'MainRoutine')) return prog;
    const subs = L.map((p, i) => ({ name: i ? p.name : 'Line_Control', desc: p.desc, rungs: p.routines[0].rungs }));
    const main = { name: 'MainRoutine', desc: 'The controller only scans this one by itself. Every other routine runs because a JSR here calls it.',
      rungs: subs.map(r => { const ast = parseRung('JSR(' + r.name + ');'); return { text: rungText(ast), comment: r.desc.split('. ')[0].replace(/\.$/, '') + '.', ast }; }) };
    prog.programs = [{ name: 'MainProgram', desc: 'Runs the whole line. MainRoutine jumps to each section with a JSR, top to bottom, every scan.', routines: [main].concat(subs) }];
    return prog;
  }
  // routines nothing jumps to. They never get scanned, so their outputs freeze the way they were
  function notCalled(prog) {
    const out = [];
    prog.programs.forEach((p, pi) => {
      const seen = new Set(), go = r => { if (!r || seen.has(r)) return; seen.add(r); r.rungs.forEach(g => { if (!g.err) eachIns(g.ast, i => { if (i.op === 'JSR') go(p.routines.find(x => x.name === i.args[0])); }); }); };
      go(p.routines.find(x => x.name === 'MainRoutine') || p.routines[0]);
      p.routines.forEach(r => { if (!seen.has(r)) out.push({ pi, name: r.name }); });
    });
    return out;
  }
  function parseProgram(text) {
    const lines = migrate(text).replace(/\r/g, '').split('\n');
    const prog = { tags: {}, tagOrder: [], programs: [] };
    let cur = null, rout = null, pend = [], seen = false;
    const fail = (n, m) => { throw new Error('Line ' + (n + 1) + ': ' + m); };
    lines.forEach((raw, n) => {
      const L = raw.trim();
      if (!L || L.startsWith('#')) return;
      if (!seen) { if (!/^DOG PROGRAM\b/.test(L)) fail(n, 'not a DOG program file (first line must be "DOG PROGRAM v1")'); seen = true; return; }
      let m;
      if ((m = /^TAG\s+(\w+)\s+(\w+)(?:\s+(-?[\d.]+))?(?:\s+"(.*)")?$/.exec(L))) {
        const type = m[2].toUpperCase();
        if (!TYPES[type]) fail(n, 'unknown type ' + m[2]);
        if (prog.tags[m[1]]) fail(n, 'tag ' + m[1] + ' is defined twice');
        prog.tags[m[1]] = { type, desc: m[4] || '', init: m[3] != null ? Number(m[3]) : 0 };
        prog.tagOrder.push(m[1]);
      } else if ((m = /^ALIAS\s+(\w+)\s+(\S+)(?:\s+"(.*)")?$/.exec(L))) {
        if (!IOADDR.test(m[2])) fail(n, 'alias ' + m[1] + ' points at a bad address ' + m[2]);
        if (prog.tags[m[1]]) fail(n, 'tag ' + m[1] + ' is defined twice');
        prog.tags[m[1]] = { type: 'BOOL', alias: m[2], desc: m[3] || '' };
        prog.tagOrder.push(m[1]);
      } else if ((m = /^PROGRAM\s+(\w+)(?:\s+"(.*)")?$/.exec(L))) {
        cur = { name: m[1], desc: m[2] || '', routines: [] }; prog.programs.push(cur); rout = null;
      } else if ((m = /^ROUTINE\s+(\w+)(?:\s+"(.*)")?$/.exec(L))) {
        if (!cur) fail(n, 'ROUTINE before any PROGRAM');
        rout = { name: m[1], desc: m[2] || '', rungs: [] }; cur.routines.push(rout);
      } else if ((m = /^RC:\s?(.*)$/.exec(L))) {
        pend.push(m[1]);
      } else if ((m = /^(\d+)\s*:\s*(.*)$/.exec(L))) {
        if (!rout) fail(n, 'rung before any ROUTINE');
        let ast;
        try { ast = parseRung(m[2]); } catch (e) { fail(n, e.message); }
        rout.rungs.push({ text: rungText(ast), comment: pend.join(' '), ast });
        pend = [];
      } else fail(n, 'cannot read "' + L.slice(0, 40) + '"');
    });
    if (!seen) throw new Error('Line 1: file is empty');
    if (!prog.programs.length) throw new Error('No PROGRAM found in the file');
    return foldPrograms(prog);
  }
  function serialize(prog) {
    const o = ['DOG PROGRAM v1'];
    prog.tagOrder.forEach(k => {
      const t = prog.tags[k];
      if (t.alias) o.push('ALIAS ' + k + ' ' + t.alias + ' ' + q(t.desc));
      else o.push('TAG ' + k + ' ' + t.type + (t.init ? ' ' + t.init : '') + ' ' + q(t.desc));
    });
    prog.programs.forEach(p => {
      o.push('', 'PROGRAM ' + p.name + ' ' + q(p.desc));
      p.routines.forEach(r => {
        o.push('ROUTINE ' + r.name + (r.desc ? ' ' + q(r.desc) : ''));
        r.rungs.forEach((g, n) => { if (g.comment) o.push('RC: ' + g.comment.replace(/\n/g, ' ')); o.push(n + ': ' + g.text); });
      });
    });
    return o.join('\n') + '\n';
  }
  function clone(prog) { return parseProgram(serialize(prog)); }

  // ---------- compare ----------
  function diffRungs(A, B, base) {
    // LCS on rung text, then pair gaps as changed
    const n = A.length, m = B.length, L = [];
    for (let i = 0; i <= n; i++) { L.push(new Array(m + 1).fill(0)); }
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      L[i][j] = A[i].text === B[j].text ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = []; let i = 0, j = 0, del = [], add = [];
    const flush = () => {
      const k = Math.min(del.length, add.length);
      for (let x = 0; x < k; x++) out.push(Object.assign({ kind: 'changed', n: add[x], was: A[del[x]].text, now: B[add[x]].text }, base));
      del.slice(k).forEach(x => out.push(Object.assign({ kind: 'deleted', n: x, was: A[x].text }, base)));
      add.slice(k).forEach(x => out.push(Object.assign({ kind: 'added', n: x, now: B[x].text }, base)));
      del = []; add = [];
    };
    while (i < n || j < m) {
      if (i < n && j < m && A[i].text === B[j].text) {
        flush();
        if ((A[i].comment || '') !== (B[j].comment || '')) out.push(Object.assign({ kind: 'comment', n: j }, base));
        i++; j++;
      } else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) add.push(j++);
      else del.push(i++);
    }
    flush();
    return out;
  }
  function compare(a, b) {
    const out = [];
    a.programs.forEach(pa => {
      const pb = b.programs.find(x => x.name === pa.name);
      if (!pb) { out.push({ kind: 'deleted', prog: pa.name, routine: '*', n: -1 }); return; }
      pa.routines.forEach(ra => {
        const rb = pb.routines.find(x => x.name === ra.name);
        if (!rb) { out.push({ kind: 'deleted', prog: pa.name, routine: ra.name, n: -1 }); return; }
        out.push(...diffRungs(ra.rungs, rb.rungs, { prog: pa.name, routine: ra.name }));
      });
      pb.routines.forEach(rb => { if (!pa.routines.find(x => x.name === rb.name)) out.push({ kind: 'added', prog: pa.name, routine: rb.name, n: -1 }); });
    });
    b.programs.forEach(pb => { if (!a.programs.find(x => x.name === pb.name)) out.push({ kind: 'added', prog: pb.name, routine: '*', n: -1 }); });
    const ta = Object.keys(a.tags), tb = Object.keys(b.tags);
    tb.filter(k => !a.tags[k]).forEach(k => out.push({ kind: 'tag added', tag: k, prog: '', routine: '', n: -1 }));
    ta.filter(k => !b.tags[k]).forEach(k => out.push({ kind: 'tag deleted', tag: k, prog: '', routine: '', n: -1 }));
    return out;
  }

  // ---------- controller ----------
  class Controller {
    constructor(prog, opts) {
      this.prog = prog;
      this.opts = opts || {};
      this.ioAddrs = this.opts.ioAddrs ? new Set(this.opts.ioAddrs) : null;
      this.io = {}; this.forces = {}; this.v = {};
      this.scans = 0; this.lastScanMs = 0; this.fault = null;
      Object.keys(prog.tags).forEach(k => this._initTag(k));
      this.compileAll();
    }
    _initTag(k) {
      const t = this.prog.tags[k];
      if (t.alias) return;
      this.v[k] = t.type === 'TIMER' || t.type === 'COUNTER' ? TYPES[t.type](t.init) : TYPES[t.type](t.init);
      if (t.type === 'DINT' || t.type === 'REAL' || t.type === 'BOOL') this.v[k] = t.init || 0;
    }
    // resolve a path to {kind, get, set, obj?}
    resolve(path) {
      path = String(path).trim();
      if (/^-?\d+(\.\d+)?$/.test(path)) { const n = Number(path); return { kind: 'lit', get: () => n }; }
      if (IOADDR.test(path)) return this._io(path);
      const parts = path.split('.');
      const base = parts[0];
      const def = this.prog.tags[base];
      if (!def) return null;
      if (def.alias) return parts.length === 1 ? this._io(def.alias) : null;
      if (parts.length === 1) {
        const v = this.v;
        if (def.type === 'BOOL') return { kind: 'bool', get: () => v[base], set: x => { v[base] = x ? 1 : 0; } };
        if (def.type === 'DINT') return { kind: 'num', get: () => v[base], set: x => { v[base] = Math.trunc(x) | 0; } };
        if (def.type === 'REAL') return { kind: 'num', get: () => v[base], set: x => { v[base] = +x; } };
        return { kind: def.type.toLowerCase(), obj: () => v[base] };
      }
      if (parts.length !== 2) return null;
      const mt = MEMBERS[def.type] && MEMBERS[def.type][parts[1]];
      if (!mt) return null;
      const o = () => this.v[base], key = parts[1];
      return mt === 'bool'
        ? { kind: 'bool', get: () => o()[key], set: x => { o()[key] = x ? 1 : 0; } }
        : { kind: 'num', get: () => o()[key], set: x => { o()[key] = Math.trunc(x); } };
    }
    _io(addr) {
      const io = this.io, f = this.forces, isIn = /:I\./.test(addr);
      return { kind: 'bool', io: addr, input: isIn, get: () => (addr in f ? f[addr] : io[addr] || 0), set: x => { io[addr] = x ? 1 : 0; } };
    }
    get(path) {
      const r = this.resolve(path);
      if (!r) return undefined;
      if (r.get) return r.get();
      return r.obj();
    }
    set(path, val) {
      if (IOADDR.test(path)) { this.io[path] = val ? 1 : 0; return; }
      const r = this.resolve(path);
      if (r && r.set) r.set(val);
    }
    routine(pi, name) { const p = this.prog.programs[pi]; return p && p.routines.find(r => r.name === name); }

    // compile: attach resolved operands to each instruction node; returns errors
    compileRung(ast, pi) {
      const errors = [], unknown = [];
      const want = { b: 'BOOL', bw: 'BOOL', n: 'DINT', d: 'DINT', t: 'TIMER', c: 'COUNTER', tc: 'TIMER' };
      eachIns(ast, ins => {
        const spec = INS[ins.op];
        if (!spec) { errors.push(ins.op + ' is not an instruction this PLC knows'); return; }
        const need = spec.a.length;
        if (ins.args.length !== need && !(spec.opt && ins.args.length >= need)) {
          errors.push(ins.op + ' takes ' + need + ' operand' + (need === 1 ? '' : 's') + ', got ' + ins.args.length); return;
        }
        ins.r = [];
        spec.a.forEach((k, j) => {
          const a = ins.args[j];
          if (k === 'p' && j === 1 && a === '?' && ins.r[0] && ins.r[0].obj && !ins.r[0].obj().PRE) { errors.push(ins.op + ' needs a preset'); return; }
          if (k === 'p') { ins.r.push(a === '?' ? null : (/^-?\d+$/.test(a) ? Number(a) : (errors.push(ins.op + ' preset must be ? or a whole number'), null))); return; }
          if (k === 'r') {
            if (a === '?') { errors.push('JSR needs a routine name'); return; }
            const p = this.prog.programs[pi];
            if (!p || !p.routines.find(r => r.name === a)) errors.push('No routine called ' + a + ' in this program');
            ins.r.push(a); return;
          }
          if (!a || a === '?') { errors.push(ins.op + ' still has a ? where a tag goes'); return; }
          const r = this.resolve(a);
          if (!r) {
            if (NAME.test(a)) { if (!unknown.find(u => u.name === a)) unknown.push({ name: a, want: want[k] }); errors.push('Tag ' + a + ' does not exist'); }
            else if (IOADDR.test(a)) errors.push('Address ' + a + ' does not exist');
            else errors.push('Cannot read operand "' + a + '"');
            return;
          }
          if (r.io && this.ioAddrs && !this.ioAddrs.has(r.io)) { errors.push('No I/O point at ' + r.io); return; }
          const ok =
            (k === 'b' && r.kind === 'bool') ||
            (k === 'bw' && r.kind === 'bool' && !r.input) ||
            (k === 'n' && (r.kind === 'num' || r.kind === 'lit')) ||
            (k === 'd' && r.kind === 'num') ||
            (k === 't' && r.kind === 'timer') ||
            (k === 'c' && r.kind === 'counter') ||
            (k === 'tc' && (r.kind === 'timer' || r.kind === 'counter'));
          if (!ok) {
            if (k === 'bw' && r.input) errors.push(ins.op + '(' + a + '): that is an input, the PLC cannot write it');
            else errors.push(ins.op + '(' + a + ') needs a ' + { b: 'BOOL', bw: 'BOOL', n: 'number', d: 'DINT or REAL tag', t: 'TIMER', c: 'COUNTER', tc: 'TIMER or COUNTER' }[k]);
          }
          ins.r.push(r);
        });
      });
      return { errors, unknown };
    }
    compileAll() {
      const errs = [];
      this.prog.programs.forEach((p, pi) => p.routines.forEach(r => r.rungs.forEach((g, n) => {
        const c = this.compileRung(g.ast, pi);
        g.err = c.errors.length ? c.errors[0] : null;
        if (g.err) errs.push(p.name + '/' + r.name + ' rung ' + n + ': ' + g.err);
      })));
      this.compileErrors = errs;
      return errs;
    }
    verifyRung(text, pi) {
      let ast;
      try { ast = parseRung(text); } catch (e) { return { ok: false, errors: [e.message], unknown: [] }; }
      if (!ast.items.length) return { ok: false, errors: ['The rung is empty. Use NOP() for a blank rung.'], unknown: [] };
      const c = this.compileRung(ast, pi || 0);
      return { ok: !c.errors.length, errors: c.errors, unknown: c.unknown, ast, text: rungText(ast) };
    }
    replaceRung(pi, routine, n, text, comment) {
      const r = typeof routine === 'number' ? this.prog.programs[pi].routines[routine] : this.routine(pi, routine);
      const v = this.verifyRung(text, pi);
      if (!v.ok) return v;
      const old = r.rungs[n] || {};
      r.rungs[n] = { text: v.text, comment: comment != null ? comment : (old.comment || ''), ast: v.ast };
      return v;
    }
    insertRung(pi, routine, n, text, comment) {
      const r = typeof routine === 'number' ? this.prog.programs[pi].routines[routine] : this.routine(pi, routine);
      const v = this.verifyRung(text, pi);
      if (!v.ok) return v;
      r.rungs.splice(n, 0, { text: v.text, comment: comment || '', ast: v.ast });
      return v;
    }
    deleteRung(pi, routine, n) {
      const r = typeof routine === 'number' ? this.prog.programs[pi].routines[routine] : this.routine(pi, routine);
      r.rungs.splice(n, 1);
    }
    createTag(name, type, desc) {
      if (!NAME.test(name) || this.prog.tags[name]) return false;
      this.prog.tags[name] = { type, desc: desc || '', init: 0 };
      this.prog.tagOrder.push(name);
      this._initTag(name);
      this.compileAll();
      return true;
    }

    // ---------- scan ----------
    scan(dt) {
      this.dt = dt;
      this.prog.programs.forEach((p, pi) => {
        const r = p.routines.find(x => x.name === 'MainRoutine') || p.routines[0];
        if (r) this.runRoutine(pi, r, 0);
      });
      this.scans++;
    }
    runRoutine(pi, r, depth) {
      if (depth > 8 || r.busy) return; // busy: a routine that jumps back into itself would scan forever
      r.busy = true;
      r.rungs.forEach(g => {
        if (g.err) { g.out = false; return; }
        g.out = this.seq(g.ast, true, pi, depth);
      });
      r.busy = false;
    }
    seq(n, rc, pi, depth) {
      for (const it of n.items) {
        if (it.type === 'br') {
          let any = false;
          for (const b of it.branches) { if (this.seq(b, rc, pi, depth)) any = true; }
          it.pin = rc; rc = any;
        } else rc = this.ins(it, rc, pi, depth);
      }
      n.pout = rc;
      return rc;
    }
    ins(n, rc, pi, depth) {
      const r = n.r, dt = this.dt;
      n.pin = rc;
      let out = rc, hi = false;
      switch (n.op) {
        case 'XIC': hi = !!r[0].get(); out = rc && hi; break;
        case 'XIO': hi = !r[0].get(); out = rc && hi; break;
        case 'OTE': r[0].set(rc); hi = rc; break;
        case 'OTL': if (rc) r[0].set(1); hi = !!r[0].get(); break;
        case 'OTU': if (rc) r[0].set(0); hi = rc; break;
        case 'ONS': { const s = r[0].get(); out = rc && !s; r[0].set(rc); hi = out; break; }
        case 'OSR': { const s = r[0].get(); r[1].set(rc && !s); r[0].set(rc); hi = !!r[1].get(); break; }
        case 'OSF': { const s = r[0].get(); r[1].set(!rc && s); r[0].set(rc); hi = !!r[1].get(); break; }
        case 'TON': case 'TOF': case 'RTO': {
          const t = r[0].obj(); if (r[1] != null) t.PRE = r[1];
          if (n.op === 'TON') {
            if (rc) { t.EN = 1; if (t.ACC < t.PRE) t.ACC = Math.min(t.PRE, t.ACC + dt); t.DN = t.ACC >= t.PRE ? 1 : 0; t.TT = t.DN ? 0 : 1; }
            else { t.EN = 0; t.TT = 0; t.DN = 0; t.ACC = 0; }
          } else if (n.op === 'TOF') {
            if (rc) { t.EN = 1; t.DN = 1; t.TT = 0; t.ACC = 0; }
            else { t.EN = 0; if (t.DN) { t.ACC = Math.min(t.PRE, t.ACC + dt); if (t.ACC >= t.PRE) { t.DN = 0; t.TT = 0; } else t.TT = 1; } }
          } else {
            if (rc) { t.EN = 1; if (t.ACC < t.PRE) t.ACC = Math.min(t.PRE, t.ACC + dt); t.DN = t.ACC >= t.PRE ? 1 : 0; t.TT = t.DN ? 0 : 1; }
            else { t.EN = 0; t.TT = 0; }
          }
          hi = !!t.EN; break;
        }
        case 'CTU': case 'CTD': {
          const c = r[0].obj(); if (r[1] != null) c.PRE = r[1];
          const bit = n.op === 'CTU' ? 'CU' : 'CD';
          if (rc && !c[bit]) c.ACC += n.op === 'CTU' ? 1 : -1;
          c[bit] = rc ? 1 : 0; c.DN = c.ACC >= c.PRE ? 1 : 0; hi = rc; break;
        }
        case 'RES': if (rc) { const o = r[0].obj(); o.ACC = 0; o.DN = 0; if ('TT' in o) { o.TT = 0; o.EN = 0; } } hi = rc; break;
        case 'MOV': if (rc) r[1].set(r[0].get()); hi = rc; break;
        case 'CLR': if (rc) r[0].set(0); hi = rc; break;
        case 'ADD': if (rc) r[2].set(r[0].get() + r[1].get()); hi = rc; break;
        case 'SUB': if (rc) r[2].set(r[0].get() - r[1].get()); hi = rc; break;
        case 'MUL': if (rc) r[2].set(r[0].get() * r[1].get()); hi = rc; break;
        case 'DIV': if (rc) { const b = r[1].get(); r[2].set(b ? r[0].get() / b : 0); } hi = rc; break;
        case 'MOD': if (rc) { const b = r[1].get(); r[2].set(b ? r[0].get() % b : 0); } hi = rc; break;
        case 'SQR': if (rc) r[1].set(Math.sqrt(Math.abs(r[0].get()))); hi = rc; break;
        case 'NEG': if (rc) r[1].set(-r[0].get()); hi = rc; break;
        case 'ABS': if (rc) r[1].set(Math.abs(r[0].get())); hi = rc; break;
        case 'AND': if (rc) r[2].set(r[0].get() & r[1].get()); hi = rc; break;
        case 'OR': if (rc) r[2].set(r[0].get() | r[1].get()); hi = rc; break;
        case 'XOR': if (rc) r[2].set(r[0].get() ^ r[1].get()); hi = rc; break;
        case 'NOT': if (rc) r[1].set(~r[0].get()); hi = rc; break;
        case 'BTD': if (rc) { const n = Math.max(0, Math.min(32, r[4].get())), m = n >= 32 ? -1 : (1 << n) - 1, d = r[3].get(); r[2].set((r[2].get() & ~(m << d)) | (((r[0].get() >>> r[1].get()) & m) << d)); } hi = rc; break;
        case 'EQU': hi = r[0].get() === r[1].get(); out = rc && hi; break;
        case 'NEQ': hi = r[0].get() !== r[1].get(); out = rc && hi; break;
        case 'LES': hi = r[0].get() < r[1].get(); out = rc && hi; break;
        case 'LEQ': hi = r[0].get() <= r[1].get(); out = rc && hi; break;
        case 'GRT': hi = r[0].get() > r[1].get(); out = rc && hi; break;
        case 'GEQ': hi = r[0].get() >= r[1].get(); out = rc && hi; break;
        case 'LIM': { const lo = r[0].get(), v = r[1].get(), h = r[2].get(); hi = lo <= h ? v >= lo && v <= h : v >= lo || v <= h; out = rc && hi; break; }
        case 'JSR': if (rc) { const sub = this.routine(pi, r[0]); if (sub) this.runRoutine(pi, sub, depth + 1); } hi = rc; break;
        case 'AFI': hi = false; out = false; break;
        case 'NOP': hi = rc; break;
      }
      n.hi = !!hi;
      return !!out;
    }

    // where a tag is used: [{pi, prog, routine, n, op, write}]
    xref(name) {
      const out = [];
      const def = this.prog.tags[name];
      const alias = def && def.alias;
      const hit = a => {
        if (a === name || a.startsWith(name + '.')) return true;
        if (alias && a === alias) return true;
        if (IOADDR.test(name)) { const t = this.prog.tags[a]; return t && t.alias === name; }
        return false;
      };
      this.prog.programs.forEach((p, pi) => p.routines.forEach(r => r.rungs.forEach((g, n) => eachIns(g.ast, ins => {
        ins.args.forEach((a, j) => {
          if (hit(a)) {
            const spec = INS[ins.op], k = spec && spec.a[j];
            out.push({ pi, prog: p.name, routine: r.name, n, op: ins.op, arg: a, write: k === 'bw' || k === 'd' || k === 't' || k === 'c' || k === 'tc' });
          }
        });
      }))));
      return out;
    }
  }

  DOG.PLC = { TYPES, MEMBERS, INS, NEWER, IOADDR, migrate, parseRung, rungText, fmt, eachIns, nodeAt, newIns, insertAt, removeAt, moveTo, pathOf, editRows, applyEdits, parseProgram, notCalled, serialize, clone, compare, Controller };
})(typeof window !== 'undefined' ? window : globalThis);
