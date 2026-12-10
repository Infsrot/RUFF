const assert = require('assert');
const DOG = require('./load')(['plc.js']);
const P = DOG.PLC;
const T = [];
const test = (n, f) => T.push([n, f]);

const SRC = `DOG PROGRAM v1
TAG A BOOL "input a"
TAG B BOOL "input b"
TAG Q BOOL "out"
TAG Q2 BOOL "out 2"
TAG Os BOOL ""
TAG Pulse BOOL ""
TAG N DINT "number"
TAG M DINT ""
TAG T1 TIMER 1000 "timer"
TAG C1 COUNTER 3 "counter"
TAG R1 ROBOT "robot"
ALIAS In0 ZA_IO:1:I.Pt00.Data "aliased input"
PROGRAM Main "test program"
ROUTINE MainRoutine
RC: a or b and not q2
0: [XIC(A),XIC(B)]XIO(Q2)OTE(Q);
1: XIC(A)ONS(Os)OTE(Pulse);
2: XIC(B)TON(T1,?,?);
3: XIC(A)CTU(C1,?,?);
4: XIC(A)MOV(5,N)ADD(N,2,M);
5: EQU(M,7)OTE(Q2);
6: XIC(In0)OTE(R1.Cmd_Start);
7: JSR(Sub);
ROUTINE Sub
0: GRT(N,4)OTL(R1.Sts_Home);
`;

test('parses tags, aliases, programs and rungs', () => {
  const p = P.parseProgram(SRC);
  assert.strictEqual(p.tags.T1.type, 'TIMER');
  assert.strictEqual(p.tags.T1.init, 1000);
  assert.strictEqual(p.tags.In0.alias, 'ZA_IO:1:I.Pt00.Data');
  assert.strictEqual(p.programs[0].routines[0].rungs.length, 8);
  assert.strictEqual(p.programs[0].routines[0].rungs[0].comment, 'a or b and not q2');
});

test('branch OR then series AND', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  c.set('B', 1); c.scan(50); assert.strictEqual(c.get('Q'), 1);
  c.set('B', 0); c.scan(50); assert.strictEqual(c.get('Q'), 0);
});

test('ONS gives a one-scan pulse', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  c.set('A', 1); c.scan(50); assert.strictEqual(c.get('Pulse'), 1);
  c.scan(50); assert.strictEqual(c.get('Pulse'), 0);
});

test('TON times across scans and resets when false', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  c.set('B', 1);
  for (let i = 0; i < 19; i++) c.scan(50);
  assert.strictEqual(c.get('T1.DN'), 0); assert.strictEqual(c.get('T1.TT'), 1);
  c.scan(50); assert.strictEqual(c.get('T1.DN'), 1);
  c.set('B', 0); c.scan(50); assert.strictEqual(c.get('T1.ACC'), 0); assert.strictEqual(c.get('T1.DN'), 0);
});

test('TON preset written in the rung overrides the tag', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  c.replaceRung(0, 0, 2, 'XIC(B)TON(T1,200,0);');
  c.set('B', 1); for (let i = 0; i < 4; i++) c.scan(50);
  assert.strictEqual(c.get('T1.DN'), 1); assert.strictEqual(c.get('T1.PRE'), 200);
});

test('CTU counts rising edges only', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  for (let i = 0; i < 3; i++) { c.set('A', 1); c.scan(50); c.scan(50); c.set('A', 0); c.scan(50); }
  assert.strictEqual(c.get('C1.ACC'), 3); assert.strictEqual(c.get('C1.DN'), 1);
});

test('MOV, ADD and EQU work together; JSR runs the sub routine', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  c.set('A', 1); c.scan(50); c.scan(50);
  assert.strictEqual(c.get('M'), 7); assert.strictEqual(c.get('Q2'), 1);
  assert.strictEqual(c.get('R1.Sts_Home'), 1);
});

test('alias reads the I/O point', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  c.set('ZA_IO:1:I.Pt00.Data', 1); c.scan(50);
  assert.strictEqual(c.get('R1.Cmd_Start'), 1);
});

test('forces override the input image', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  c.forces['ZA_IO:1:I.Pt00.Data'] = 1; c.scan(50);
  assert.strictEqual(c.get('R1.Cmd_Start'), 1);
});

test('live highlight marks true instructions', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  c.set('A', 1); c.scan(50);
  const ast = c.prog.programs[0].routines[0].rungs[0].ast;
  assert.strictEqual(ast.items[0].branches[0].items[0].hi, true);
  assert.strictEqual(ast.items[0].branches[1].items[0].hi, false);
});

test('verify catches unknown tag, wrong type, bad syntax and bad instruction', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  let v = c.verifyRung('XIC(Nope)OTE(Q);'); assert.ok(!v.ok); assert.strictEqual(JSON.stringify(v.unknown.map(u => u.name)), '["Nope"]');
  v = c.verifyRung('TON(N,?,?);'); assert.ok(!v.ok); assert.match(v.errors[0], /TIMER/);
  v = c.verifyRung('XIC(A)[OTE(Q);'); assert.ok(!v.ok);
  v = c.verifyRung('XYZ(A);'); assert.ok(!v.ok); assert.match(v.errors[0], /XYZ/);
  v = c.verifyRung('XIC(A)OTE(Q);'); assert.ok(v.ok, v.errors.join());
});

test('replaceRung refuses a bad rung and keeps the old one running', () => {
  const c = new P.Controller(P.parseProgram(SRC));
  const r = c.replaceRung(0, 0, 0, 'XIC(A)[OTE(Q);');
  assert.ok(!r.ok);
  c.set('A', 1); c.scan(50); assert.strictEqual(c.get('Q'), 1);
});

test('serialize then parse gives the same program', () => {
  const p = P.parseProgram(SRC), s = P.serialize(p), p2 = P.parseProgram(s);
  assert.strictEqual(P.serialize(p2), s);
  assert.strictEqual(P.compare(p, p2).length, 0);
});

test('compare finds an edited, added and deleted rung', () => {
  const a = P.parseProgram(SRC), c = new P.Controller(P.parseProgram(SRC));
  c.replaceRung(0, 0, 1, 'XIC(B)ONS(Os)OTE(Pulse);');
  const d = P.compare(a, c.prog);
  assert.strictEqual(d.length, 1); assert.strictEqual(d[0].kind, 'changed'); assert.strictEqual(d[0].n, 1);
  c.deleteRung(0, 1, 0);
  assert.ok(P.compare(a, c.prog).some(x => x.kind === 'deleted' && x.routine === 'Sub'));
});

test('parseProgram rejects junk with a line number', () => {
  assert.throws(() => P.parseProgram('hello world'), e => /line 1/i.test(e.message));
});

test('old ST10 program text loads renamed', () => {
  const old = `DOG PROGRAM v1
TAG ST10_Step DINT "ST10 step"
TAG ST40_Clamped BOOL "clamped at ST40"
TAG ALM_ST10_Index BOOL ""
PROGRAM ST10_Load "ST10 load"
ROUTINE MainRoutine
RC: ST10 rung
0: XIC(ST40_Clamped)MOV(10,ST10_Step);
`;
  assert.strictEqual(typeof P.migrate, 'function');
  const t = P.migrate(old);
  assert.ok(/ALM_ST1_Index/.test(t) && /ST1_Step/.test(t) && /ST4_Clamped/.test(t) && /PROGRAM ST1_Load "ST1 load"/.test(t), t);
  assert.ok(!/ST[1-5]0/.test(t), t);
  assert.ok(/MOV\(10,ST1_Step\)/.test(t), 'step numbers stay');
  const prog = P.parseProgram(old);
  assert.ok(P.serialize(prog).includes('ST1_Step') && !/ST[1-5]0/.test(P.serialize(prog)));
});

let fail = 0;
const flt = process.argv[2];
for (const [n, f] of T) { if (flt && !n.includes(flt)) continue; try { f(); console.log('ok  ', n); } catch (e) { fail++; console.log('FAIL', n, '\n   ', e.message); } }
console.log(fail ? `${fail} failed` : 'all passed'); process.exit(fail ? 1 : 0);
