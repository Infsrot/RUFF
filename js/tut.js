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
      'You\'re Nic, the maintenance tech on a line that builds robot dogs.',
      'Parts fail at random during a shift. When the line goes down, it\'s on you to find what broke and fix it.',
      'A shift is 15 minutes. The 1x, 2x, 5x and 10x bubbles under the 3D view make the shop move faster, but the clock stays the same. Pause stops both.',
      'Every dog built is worth 100 points, and a quick fix earns a bonus. Downtime eats into your score, and so does swapping out a part that wasn\'t bad.'],
      go: { label: 'Start a shift', to: 'shift' } },
    { id: 'sound', t: 'Sound', p: [
      'Phone users: turn off silent mode / turn your ringer on to hear the music.',
      'The music starts the first time you tap anywhere. The speaker button mutes it without stopping the song. Use the slider for volume and Next to skip.'],
      go: { label: 'Take me there', to: 'sound' } },
    { id: 'start', t: 'Starting a shift', p: [
      'Open Shift difficulty and pick Easy, Hard or Legendary. The line resets and starts up by itself.',
      'The LINE chip under the 3D view reads AUTO while the line runs and STOPPED when it doesn\'t.',
      'Each zone has a stack light. Green means running, flashing amber means stopped, and red means there\'s an alarm.',
      'If the line stops, press RESET to clear the alarms, then START.'],
      go: { label: 'Take me there', to: 'shift' } },
    { id: 'fault', t: 'When a fault hits', p: [
      'The alarm bar under the 3D view turns red and tells you what tripped. Tap it to jump to the Alarms tab.',
      'That zone\'s stack light goes red, and the music changes until the line is back up.'],
      go: { label: 'Take me there', to: 'alarm' } },
    { id: 'fix', t: 'Fixing a fault', p: [
      'Use Go to to send Nic to the spot. If it\'s inside a fence, open that gate first. The line stops. Then put your lock on it.',
      'Then work through the action buttons. Once the fix is in, press RESET and START.',
      'The hint glow always points to the next step. You can turn it off in Shift difficulty when you want to test yourself.'],
      go: { label: 'Take me there', to: 'nic' } },
    { id: 'hmi', t: 'Line HMI', p: [
      'START, STOP, RESET and HOLD DOG are up top.',
      'Below them, every station, robot arm and the robot dog shows what it\'s doing right now.'],
      go: { label: 'Take me there', to: 'tab:hmi' } },
    { id: 'alm', t: 'Alarms', p: [
      'Every alarm that\'s on right now, with the time it came in and the step its station was on.',
      'Start with the one marked 1st. It tripped before the others, and the rest are usually just side effects of it.'],
      go: { label: 'Take me there', to: 'tab:alm' } },
    { id: 'seq', t: 'Sequence', p: [
      'Each station runs through numbered steps. This tab shows which step it\'s on and what it\'s waiting for.',
      'When the line stops, the stuck station tells you which input it never got.'],
      go: { label: 'Take me there', to: 'tab:seq' } },
    { id: 'plc', t: 'PLC', p: [
      'This is the live ladder program, laid out like the software you\'d use at the plant. A green contact is true and a green coil is on.',
      'Search for a tag or a part, like Load sensor 1 or Conveyor eye. A contact that should be green but isn\'t will point you right at the problem.',
      'Press an instruction on the toolbar to add it to a rung, or drag it on. The Try it guide walks you through your first one, and Restore stock puts the original program back.'],
      go: { label: 'Take me there', to: 'tab:plc' } },
    { id: 'io', t: 'I/O', p: [
      'The input and output lights on both I/O drops, laid out like the real cards. A lit amber input is on, and a lit green output is on.',
      'Forced points show here too, and a warning bar comes up over the 3D view. A force stays on until you take it off.'],
      go: { label: 'Take me there', to: 'tab:io' } },
    { id: 'nic', t: 'Nic', p: [
      'Send Nic anywhere on the floor, then pick a tool. He can look, use his meter, clean, tighten, swap a part or lock a gate.',
      'The same buttons sit under the 3D view, so you can work without leaving the line.'],
      go: { label: 'Take me there', to: 'tab:tech' } },
    { id: 'ready', t: 'You\'re ready', p: [
      'Pick a difficulty and start your first shift. Good luck out there.',
      'Need this again? Hit How to play at the top of the page.'],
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
