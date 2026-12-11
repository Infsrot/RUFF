// RUFF Manufacturing: the How to play slideshow (round 9).
// A glass window with one idea per slide: a real snapshot of the sim with the part that matters ringed,
// a short title, a few sentences, and "Take me there" where it fits. It opens on every visit until the
// player ticks "Don't show this again", and the How to play button in the header brings it back any time.
// Skip, the X and Esc always close it. Tapping outside does nothing, so nobody loses it by accident.
(function () {
  'use strict';
  const DOG = window.DOG = window.DOG || {};
  const KEY = 'dog.tut';

  // slides, in the order nic asked for. go.to names a place ui.js knows how to open (DOG.Tut.bind)
  const SL = [
    { id: 'welcome', t: 'Welcome to RUFF Manufacturing', p: [
      'Robot dogs get built on this line, and you\'re Nic, the maintenance tech.',
      'A shift runs 15 minutes. Faults pop up at random, and your job is to find them, fix them and get the line running again.',
      'Pick Easy, Hard or Legendary. The 1x, 2x, 5x, 10x and Pause bubbles under the 3D view set the pace.',
      'Each dog built is worth 100 points and fast fixes earn a bonus. Downtime, swapping good parts and skipping lockout steps cost you.'],
      go: { label: 'Start a shift', to: 'shift' } },
    { id: 'sound', t: 'Sound', p: [
      'Phone users: turn off silent mode / turn your ringer on to hear the music.',
      'The music starts on your first tap. The speaker button mutes and unmutes it without stopping the song, the slider sets the volume and Next skips ahead.'],
      go: { label: 'Take me there', to: 'sound' } },
    { id: 'start', t: 'Starting a shift', p: [
      'Open Shift difficulty and pick Easy, Hard or Legendary. The line resets and starts running on its own.',
      'The LINE chip under the 3D view says AUTO while it runs and STOPPED when it doesn\'t.',
      'Each zone has a stack light: green is running, flashing amber is stopped, red is an alarm. If the line stops, RESET clears the alarms and START gets it going again.'],
      go: { label: 'Take me there', to: 'shift' } },
    { id: 'fault', t: 'When a fault hits', p: [
      'The alarm bar under the 3D view turns red and names the alarm. Tap it to open the Alarms tab.',
      'The stack light on that zone goes red, and the music switches to a fault track until the line is back up.'],
      go: { label: 'Take me there', to: 'alarm' } },
    { id: 'fix', t: 'Fixing a fault', p: [
      'Send Nic to the spot with Go to. If the spot is inside a fence, lock out that zone first.',
      'Then follow the highlighted action buttons. When the fix is in, RESET and START bring the line back.',
      'The hint glow always points at the next step. Turn it off in Shift difficulty when you want a real test.'],
      go: { label: 'Take me there', to: 'nic' } },
    { id: 'hmi', t: 'Line HMI', p: [
      'The main controls: START, STOP, RESET and HOLD DOG.',
      'Under them you can see every station, robot arm and the robot dog at a glance, and what each one is doing right now.'],
      go: { label: 'Take me there', to: 'tab:hmi' } },
    { id: 'alm', t: 'Alarms', p: [
      'Every active alarm, with the time it came on and the step its station was on.',
      'The one marked 1st is the first out. It came on before the others, so start there. The rest are often just knock-on effects.'],
      go: { label: 'Take me there', to: 'tab:alm' } },
    { id: 'seq', t: 'Sequence', p: [
      'Each station works through numbered steps. This shows the step it\'s on and what it\'s waiting for before it can move on.',
      'When the line stops, the station that\'s stuck tells you which input it never got.'],
      go: { label: 'Take me there', to: 'tab:seq' } },
    { id: 'plc', t: 'PLC', p: [
      'The live ladder program, running as you watch. Green shows where power is flowing.',
      'Search a tag or device, like PX-101 or Conveyor eye. A contact that should be green but isn\'t points right at the problem.',
      'Click a rung to edit it. Restore stock puts the original program back.'],
      go: { label: 'Take me there', to: 'tab:plc' } },
    { id: 'io', t: 'I/O', p: [
      'The input and output lights on the two I/O drops, like the real cards. Amber inputs are on, green outputs are on.',
      'Forced points show up here too, with a warning bar over the 3D view. A force stays on until you take it off.'],
      go: { label: 'Take me there', to: 'tab:io' } },
    { id: 'nic', t: 'Nic', p: [
      'Send Nic anywhere on the floor, then use his tools: look, meter, clean, tighten, replace a part and lock out a zone.',
      'The same buttons sit under the 3D view too, so you can work without leaving the line.'],
      go: { label: 'Take me there', to: 'tab:tech' } },
    { id: 'ready', t: 'You\'re ready.', p: [
      'Pick a difficulty and start your first shift. Good luck out there.',
      'You can open this again any time with How to play at the top of the page.'],
      go: { label: 'Start a shift', to: 'shift' }, alt: { label: 'Replay tutorial', to: 'replay' } }
  ];

  let root = null, i = 0, opener = null, api = null, sx = null;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shots = () => DOG.TUTSHOTS || {};

  function off() { try { return localStorage.getItem(KEY) === 'off'; } catch (e) { return false; } }
  function setOff(v) { try { if (v) localStorage.setItem(KEY, 'off'); else localStorage.removeItem(KEY); } catch (e) { /* storage off: it just shows again next time */ } }

  function build() {
    if (root) return;
    root = document.createElement('div');
    root.className = 'tut'; root.id = 'tut'; root.hidden = true;
    root.innerHTML = `<div class="tutw" role="dialog" aria-modal="true" aria-labelledby="tutT" aria-describedby="tutP">
      <div class="tuth"><b>How to play</b><span class="cnt" id="tutN"></span><button type="button" class="x" id="tutX" aria-label="Close the tutorial">&times;</button></div>
      <div class="tutb" id="tutB"><div class="tutpic" id="tutPic"></div><div class="tutx"><h2 id="tutT" tabindex="-1"></h2><div id="tutP"></div><div class="tutgo" id="tutGo"></div></div></div>
      <div class="tutf">
        <div class="tutdots" id="tutD" role="group" aria-label="Slides">${SL.map((s, k) => `<button type="button" data-k="${k}" aria-label="Slide ${k + 1}: ${esc(s.t)}"><i></i></button>`).join('')}</div>
        <div class="tutnav"><button type="button" class="tbtn" id="tutBack">Back</button><span class="sp"></span><button type="button" class="tbtn nx" id="tutNext">Next</button></div>
        <div class="tutopt"><label class="tutno"><input type="checkbox" id="tutOff"> Don't show this again</label>
          <span class="re">You can reopen it any time with How to play at the top.</span>
          <button type="button" class="tbtn skip" id="tutSkip">Skip tutorial</button></div>
      </div></div>`;
    document.body.appendChild(root);
    $('tutX').onclick = () => close();
    $('tutSkip').onclick = () => close();
    $('tutBack').onclick = () => show(i - 1);
    $('tutNext').onclick = () => (i < SL.length - 1 ? show(i + 1) : close());
    $('tutD').onclick = e => { const b = e.target.closest('[data-k]'); if (b) show(+b.dataset.k); };
    $('tutOff').onchange = e => setOff(e.target.checked);
    root.addEventListener('keydown', key);
    // swipe left and right on the picture and text, the page still scrolls up and down
    const B = $('tutB');
    B.addEventListener('pointerdown', e => { sx = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
    B.addEventListener('pointerup', e => {
      if (!sx) return; const dx = e.clientX - sx.x, dy = e.clientY - sx.y; sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(i + (dx < 0 ? 1 : -1));
    });
    B.addEventListener('pointercancel', () => { sx = null; });
  }

  function key(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'ArrowRight' && !e.target.matches('input[type=range]')) { e.preventDefault(); show(i + 1); return; }
    if (e.key === 'ArrowLeft' && !e.target.matches('input[type=range]')) { e.preventDefault(); show(i - 1); return; }
    if (e.key === 'Tab') {
      // keep focus inside the window while it's open
      const f = [...root.querySelectorAll('button:not([disabled]),input,[tabindex="0"]')].filter(x => x.offsetParent);
      if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }

  function pic(s) {
    const S = shots()[s.id], el = $('tutPic');
    if (!S) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.style.aspectRatio = S.w + ' / ' + S.h;
    el.style.setProperty('--ar', (S.w / S.h).toFixed(3));
    el.innerHTML = `<img src="img/tut/${s.id}.webp" width="${S.w}" height="${S.h}" alt="${esc(S.alt || '')}" decoding="async">` +
      (S.r || []).map(r => `<i class="ring" style="left:${(r[0] * 100).toFixed(2)}%;top:${(r[1] * 100).toFixed(2)}%;width:${(r[2] * 100).toFixed(2)}%;height:${(r[3] * 100).toFixed(2)}%"></i>`).join('');
    const im = el.querySelector('img'); im.onerror = () => { im.remove(); };
    // fetch the next picture ahead of time so Next feels instant
    const nx = SL[i + 1]; if (nx && shots()[nx.id]) { const p = new Image(); p.src = `img/tut/${nx.id}.webp`; }
  }

  function show(k) {
    k = Math.max(0, Math.min(SL.length - 1, k));
    i = k; const s = SL[i];
    $('tutN').textContent = `${i + 1} of ${SL.length}`;
    $('tutT').textContent = s.t;
    $('tutP').innerHTML = s.p.map(x => `<p>${esc(x)}</p>`).join('');
    const btns = [s.go, s.alt].filter(Boolean);
    $('tutGo').innerHTML = btns.map((g, n) => `<button type="button" class="tbtn ${g.to === 'replay' ? '' : 'go'}" data-n="${n}">${esc(g.label)}</button>`).join('');
    $('tutGo').querySelectorAll('[data-n]').forEach(b => { b.onclick = () => go(btns[+b.dataset.n].to); });
    pic(s);
    $('tutBack').disabled = i === 0;
    $('tutNext').textContent = i === SL.length - 1 ? 'Done' : 'Next';
    root.querySelectorAll('#tutD [data-k]').forEach(b => { if (+b.dataset.k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $('tutB').scrollTop = 0;
  }

  function open(k) {
    build();
    if (!root.hidden) { show(k || 0); return; }
    opener = document.activeElement;
    $('tutOff').checked = off();
    root.hidden = false;
    document.documentElement.classList.add('tutOpen');
    show(k || 0);
    $('tutT').focus({ preventScroll: true });
  }

  function close(stay) {
    if (!root || root.hidden) return;
    root.hidden = true;
    document.documentElement.classList.remove('tutOpen');
    if (!stay && opener && opener.focus && document.contains(opener)) opener.focus({ preventScroll: true });
    if (api && api.closed) api.closed();
  }

  function go(to) {
    if (to === 'replay') { show(0); $('tutT').focus({ preventScroll: true }); return; }
    close(true);
    if (api && api.go) api.go(to);
  }

  DOG.Tut = {
    slides: SL,
    open, close,
    get isOpen() { return !!root && !root.hidden; },
    get index() { return i; },
    get off() { return off(); },
    // ui.js hands over how to open each place, and gets told when the window closes
    bind(a) { api = a; },
    // on load: open unless the player said not to (?test pages only open it when they ask with ?tut)
    auto() {
      const q = location.search;
      if (/[?&]test\b/.test(q) && !/[?&]tut\b/.test(q)) return false;
      if (off()) return false;
      open(0);
      return true;
    }
  };
})();
