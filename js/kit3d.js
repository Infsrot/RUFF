// DOG 3D kit: the three.js pieces the scene is built from. Rounded parts, textures, the hall,
// guard fence, people with planted-foot walking, the orbit camera, hover names and labels.
// Carried over from Weld Cell 01 v5 and opened up so scene.js can use it.
(function (root) {
  const DOG = root.DOG = root.DOG || {};
  const K = DOG.K3 = {};
  K.tod = (root.DOG_THEME && root.DOG_THEME.tod) || null; // round 8: this load's time of day, rolled in index.html
  K.cloudK = (root.DOG_THEME && root.DOG_THEME.vary && root.DOG_THEME.vary.clouds) || 1; // round 9: cloud cover, rolled there too
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const angd = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
  Object.assign(K, { clamp, ease, angd });

  K.init = function (canvas) {
    if (typeof THREE === 'undefined') return false;
    try { K.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { return false; }
    const R = K.renderer;
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = (K.tod && K.tod.exp) || 1.15;
    K.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 120);
    K.ANI = Math.min(8, R.capabilities.getMaxAnisotropy() || 1);
    textures();
    K.scene = stage();
    return true;
  };

  // ---------- meshes ----------
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  K.V3 = V3;
  K.mk = function (geo, col, par, pos, mo) {
    const mat = new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.55, metalness: 0.2 }, mo || {}));
    mat.color.convertSRGBToLinear(); if (mo && mo.emissive != null) mat.emissive.convertSRGBToLinear();
    const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
    if (pos) m.position.copy(pos);
    (par || K.scene).add(m); return m;
  };
  // rounded box
  K.RB = function (w, h, d, r) {
    const mn = Math.min(w, h, d); r = Math.min(r == null ? mn * 0.22 : r, 0.06, mn / 2 - 1e-5);
    const b = r * 0.7, cr = Math.max(r - b, 1e-4), W = w - 2 * b, H = h - 2 * b, D = Math.max(d - 2 * b, 1e-4), x = -W / 2, y = -H / 2;
    const s = new THREE.Shape(); s.moveTo(x + cr, y); s.lineTo(x + W - cr, y); s.quadraticCurveTo(x + W, y, x + W, y + cr); s.lineTo(x + W, y + H - cr);
    s.quadraticCurveTo(x + W, y + H, x + W - cr, y + H); s.lineTo(x + cr, y + H); s.quadraticCurveTo(x, y + H, x, y + H - cr); s.lineTo(x, y + cr); s.quadraticCurveTo(x, y, x + cr, y);
    const g = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 6 });
    g.translate(0, 0, -D / 2); return g;
  };
  // capsule along y
  K.CAP = function (r, len, seg) {
    const pts = [];
    for (let i = 0; i <= 10; i++) { const a = -PI / 2 + i / 10 * PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, r * Math.cos(a)), -len / 2 + r * Math.sin(a))); }
    for (let i = 0; i <= 10; i++) { const a = i / 10 * PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, r * Math.cos(a)), len / 2 + r * Math.sin(a))); }
    return new THREE.LatheGeometry(pts, seg || 28);
  };
  K.C = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s || 32);
  K.SPH = (r, s) => new THREE.SphereGeometry(r, s || 28, Math.round((s || 28) * 0.7));
  K.BX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  K.at = function (x, y, z, ry, rx, rz) {
    const m = new THREE.Matrix4();
    if (ry || rx || rz) m.makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
    m.setPosition(x, y, z); return m;
  };
  // many shapes in one mesh, one draw call
  K.merge = function (list) {
    const P = [], N = [], U = [], parts = [];
    list.forEach(([g, m]) => {
      parts.push(K.shapeOf(g, m));
      g = g.index ? g.toNonIndexed() : g.clone(); if (m) g.applyMatrix4(m);
      P.push(g.attributes.position.array); N.push(g.attributes.normal.array);
      U.push(g.attributes.uv ? g.attributes.uv.array : new Float32Array(g.attributes.position.count * 2));
    });
    const cat = a => { const o = new Float32Array(a.reduce((s, x) => s + x.length, 0)); let k = 0; a.forEach(x => { o.set(x, k); k += x.length; }); return o; };
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.BufferAttribute(cat(P), 3)); G.setAttribute('normal', new THREE.BufferAttribute(cat(N), 3)); G.setAttribute('uv', new THREE.BufferAttribute(cat(U), 2));
    G.userData.parts = parts;
    return G;
  };
  // Collision shape of one part, in the space m puts it in: an upright cylinder when it is one, else a box.
  // The motion checks use these so a merged mesh is not one big box.
  K.shapeOf = function (g, m) {
    const M = m || new THREE.Matrix4(), e = M.elements;
    const P0 = g.parameters;
    if (!g.boundingBox) g.computeBoundingBox();
    const upright = g.type === 'CylinderGeometry' && Math.abs(g.boundingBox.max.y - g.boundingBox.min.y - P0.height) < 1e-4 && Math.abs(g.boundingBox.max.y + g.boundingBox.min.y) < 1e-4;
    if (upright && Math.abs(e[5]) > 0.999 * Math.hypot(e[4], e[5], e[6])) {
      const sy = Math.hypot(e[4], e[5], e[6]), sx = Math.hypot(e[0], e[1], e[2]), r = Math.max(P0.radiusTop, P0.radiusBottom) * sx, hh = P0.height / 2 * sy;
      return { cyl: [e[12], e[13] - hh, e[14], e[13] + hh, r] };
    }
    const b = g.boundingBox.clone().applyMatrix4(M);
    return { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] };
  };
  K.merged = (list, col, par, mo) => K.mk(K.merge(list), col, par, null, mo);
  K.grp = function (par, x, y, z, ry) { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (ry) g.rotation.y = ry; (par || K.scene).add(g); return g; };
  // hover name + card key
  K.lb = function (o, t, s, key) { o.userData.lbl = t; if (s) o.userData.sub = s; if (key) o.userData.key = key; return o; };
  K.flat = function (par, w, d, col, x, y, z, mo) {
    const m = K.mk(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), col, par, V3(x, y, z), Object.assign({ roughness: 0.7, metalness: 0 }, mo || {}));
    m.castShadow = false; return m;
  };
  K.plane = function (par, w, h, x, y, z, mo) { const m = K.mk(new THREE.PlaneGeometry(w, h), 0xffffff, par, V3(x, y, z), mo); m.castShadow = false; return m; };
  K.setC = function (mat, hex, em) { mat.color.setHex(hex).convertSRGBToLinear(); if (em) mat.emissive.setHex(hex).convertSRGBToLinear(); };
  K.glow = function (m, hex, k) { m.material.emissive.setHex(hex).convertSRGBToLinear(); m.material.emissiveIntensity = k; };
  // a curve between t=a..b of another curve (for cut cables)
  K.sub = function (c, a, b) { const s = new THREE.Curve(); s.getPoint = (t, o) => c.getPoint(a + (b - a) * t, o); return s; };

  // ---------- textures ----------
  const tex = K.tex = function (w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = K.ANI || 1; return t;
  };
  K.rep = (t, u, v) => { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(u, v); return c; };
  function speck(x, w, h, n, a, rgb) { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${rgb},${(Math.random() * a).toFixed(3)})`; const r = 0.6 + Math.random() * 1.8; x.fillRect(Math.random() * w, Math.random() * h, r, r); } }
  function blot(x, w, h, n, a, rgb, R) { for (let i = 0; i < n; i++) { const cx = Math.random() * w, cy = Math.random() * h, r = R * (0.4 + Math.random()), g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(cx - r, cy - r, 2 * r, 2 * r); } }
  K.speck = speck; K.blot = blot;
  K.sign = function (txt, o) {
    o = o || {};
    const W = o.w || 512, H = o.h || 128;
    return tex(W, H, (x, w, h) => {
      x.fillStyle = o.bg || '#f2b705'; x.fillRect(0, 0, w, h);
      if (o.border) { x.strokeStyle = o.border; x.lineWidth = h * 0.06; x.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1); }
      x.fillStyle = o.fg || '#151515'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const lines = String(txt).split('\n');
      const fs = o.fs || Math.min(h * 0.62 / lines.length, w * 1.6 / Math.max(...lines.map(l => l.length)));
      x.font = `${o.weight || 'bold'} ${fs}px ${o.font || 'Arial, Helvetica, sans-serif'}`;
      lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * fs * 1.1 + fs * 0.04));
    });
  };
  function textures() {
    // round 4: pale aqua office floor, big glossy tiles with soft water light rippling over them
    K.floorT = tex(512, 512, (x, w, h) => {
      x.fillStyle = '#8ed0da'; x.fillRect(0, 0, w, h); blot(x, w, h, 22, 0.12, '60,160,185', 90); blot(x, w, h, 18, 0.12, '255,255,255', 80);
      // caustics: wobbly bright threads like light through a fish tank
      x.lineWidth = 2.2; x.lineCap = 'round';
      for (let i = 0; i < 46; i++) { let px = Math.random() * w, py = Math.random() * h, a = Math.random() * 6.3; x.strokeStyle = `rgba(255,255,255,${(0.18 + Math.random() * 0.22).toFixed(2)})`; x.beginPath(); x.moveTo(px, py);
        for (let k = 0; k < 7; k++) { a += (Math.random() - 0.5) * 1.6; const nx = px + Math.cos(a) * 18, ny = py + Math.sin(a) * 18; x.quadraticCurveTo((px + nx) / 2 + (Math.random() - 0.5) * 10, (py + ny) / 2 + (Math.random() - 0.5) * 10, nx, ny); px = nx; py = ny; } x.stroke(); }
      speck(x, w, h, 5000, 0.08, '40,110,120'); speck(x, w, h, 4000, 0.12, '255,255,255');
      x.fillStyle = 'rgba(70,150,165,.35)'; x.fillRect(0, 0, w, 2); x.fillRect(0, 0, 2, h); x.fillRect(0, h / 2, w, 1); x.fillRect(w / 2, 0, 1, h);
    });
    K.floorT.wrapS = K.floorT.wrapT = THREE.RepeatWrapping; K.floorT.repeat.set(20, 20);
    K.blobT = tex(64, 64, x => { const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
    K.hazT = tex(256, 32, (x, w, h) => { x.fillStyle = '#93d91f'; x.fillRect(0, 0, w, h); x.fillStyle = '#0f5f73'; for (let i = -2; i < 16; i++) { x.beginPath(); x.moveTo(i * 24, h); x.lineTo(i * 24 + 12, h); x.lineTo(i * 24 + 12 + h, 0); x.lineTo(i * 24 + h, 0); x.fill(); } });
    K.hazT.wrapS = THREE.RepeatWrapping;
    K.fenceT = tex(64, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#24282b'; x.fillRect(0, 0, w, 6); x.fillRect(0, 0, 6, h); });
    K.fenceT.wrapS = K.fenceT.wrapT = THREE.RepeatWrapping;
    // round 4: clear, lightly aqua plexiglass instead of wire mesh, so you can see straight into the cells
    K.meshMat = { color: 0xd6f7ff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, roughness: 0.03, metalness: 0.15, emissive: 0x1d6f86, emissiveIntensity: 0.12 };
    K.cbT = tex(64, 64, (x, w, h) => { x.fillStyle = '#b98c58'; x.fillRect(0, 0, w, h); speck(x, w, h, 300, 0.12, '60,40,20'); x.fillStyle = '#d9c49a'; x.fillRect(0, 28, w, 8); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, w, 1); x.fillRect(0, 0, 1, h); });
    K.loT = tex(256, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e3f3f6'); x.fillStyle = g; x.fillRect(0, 0, w, h); speck(x, w, h, 900, 0.05, '60,120,130');
      x.fillStyle = '#93d91f'; x.fillRect(0, 0, w, 9); x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(0, 2, w, 2); x.fillStyle = 'rgba(40,110,125,.22)'; for (let c = 0; c < 2; c++) x.fillRect(c * 128, 9, 2, h); x.fillRect(0, h - 3, w, 3); });
    K.clT = tex(128, 256, (x, w, h) => { x.fillStyle = '#d3f0f4'; x.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const g = x.createLinearGradient(i * 32, 0, i * 32 + 32, 0); g.addColorStop(0, 'rgba(30,110,130,.1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(0.6, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(30,110,130,.12)'); x.fillStyle = g; x.fillRect(i * 32, 0, 32, h); } speck(x, w, h, 400, 0.06, '40,110,120'); });
    K.drT = tex(128, 128, (x, w, h) => { x.fillStyle = '#eef9fb'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { const g = x.createLinearGradient(0, y, 0, y + 16); g.addColorStop(0, 'rgba(255,255,255,.25)'); g.addColorStop(0.6, 'rgba(0,0,0,.03)'); g.addColorStop(1, 'rgba(0,0,0,.22)'); x.fillStyle = g; x.fillRect(0, y, w, 16); } speck(x, w, h, 500, 0.1, '60,60,60'); });
    K.beltT = tex(128, 32, (x, w, h) => { x.fillStyle = '#1f2224'; x.fillRect(0, 0, w, h); speck(x, w, h, 500, 0.25, '120,120,120'); x.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < w; i += 16) x.fillRect(i, 0, 3, h); });
    K.beltT.wrapS = K.beltT.wrapT = THREE.RepeatWrapping;
    K.spatT = tex(64, 64, (x, w, h) => { x.clearRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const r = 1 + Math.random() * 4; x.fillStyle = `rgba(${40 + Math.random() * 40 | 0},${30 + Math.random() * 30 | 0},25,${0.7 + Math.random() * 0.3})`; x.beginPath(); x.arc(8 + Math.random() * 48, 8 + Math.random() * 48, r, 0, TAU); x.fill(); } });
    K.dustT = tex(64, 64, (x, w, h) => { x.fillStyle = 'rgba(150,145,135,.85)'; x.beginPath(); x.arc(32, 32, 30, 0, TAU); x.fill(); speck(x, w, h, 900, 0.5, '90,85,80'); });
    K.arcT = tex(64, 64, x => { const rg = x.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.25, 'rgba(170,220,255,.9)'); rg.addColorStop(1, 'rgba(80,140,255,0)'); x.fillStyle = rg; x.fillRect(0, 0, 64, 64); });
    // sky for the windows and the dome: deep blue up top, pale at the horizon, soft cumulus
    const clouds = (x, w, h, y0, y1, n, R) => { n = Math.max(1, Math.round(n * K.cloudK)); for (let i = 0; i < n; i++) { const cx = Math.random() * w, cy = y0 + Math.random() * (y1 - y0), r = R * (0.6 + Math.random() * 0.8);
      for (let k = 0; k < 7; k++) { const px = cx + (k - 3) * r * 0.55 + (Math.random() - 0.5) * r * 0.3, py = cy - Math.sin(k / 6 * PI) * r * 0.45, pr = r * (0.45 + Math.random() * 0.3), g = x.createRadialGradient(px, py, 0, px, py, pr);
        g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.6, 'rgba(250,253,255,.75)'); g.addColorStop(1, 'rgba(235,245,255,0)'); x.fillStyle = g; x.fillRect(px - pr, py - pr, 2 * pr, 2 * pr); } } };
    K.skyT = tex(512, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2f8fe8'); g.addColorStop(0.7, '#8fd0fb'); g.addColorStop(1, '#d9f3ff'); x.fillStyle = g; x.fillRect(0, 0, w, h); clouds(x, w, h, h * 0.35, h * 0.95, 9, 26); });
    K.skyT.wrapS = THREE.RepeatWrapping;
    // round 8: the sky follows this load's time of day (index.html rolls it; midday if there's no roll)
    const D = (K.tod && K.tod.dome) || ['#1f74d6', '#56aef2', '#bfe6ff', '#e6f8ff'];
    K.domeT = tex(1024, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, D[0]); g.addColorStop(0.32, D[1]); g.addColorStop(0.47, D[2]); g.addColorStop(0.5, D[3]); g.addColorStop(0.53, '#a8d9b0'); g.addColorStop(1, '#4f9a5a'); x.fillStyle = g; x.fillRect(0, 0, w, h); clouds(x, w, h, h * 0.2, h * 0.46, 26, 34); });
    // view out the open dock door: sky, a line of trees, grass
    K.outT = tex(256, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h * 0.62); g.addColorStop(0, '#3d98ea'); g.addColorStop(1, '#d4f1ff'); x.fillStyle = g; x.fillRect(0, 0, w, h); clouds(x, w, h * 0.62, h * 0.1, h * 0.4, 4, 22);
      for (let i = 0; i < 14; i++) { const cx = i * 20 + Math.random() * 10, r = 14 + Math.random() * 12, tg = x.createRadialGradient(cx, h * 0.6, 0, cx, h * 0.6, r); tg.addColorStop(0, '#3e9a4a'); tg.addColorStop(1, '#2f7a3d'); x.fillStyle = tg; x.beginPath(); x.arc(cx, h * 0.62, r, PI, 0); x.fill(); }
      const gg = x.createLinearGradient(0, h * 0.62, 0, h); gg.addColorStop(0, '#79c96a'); gg.addColorStop(1, '#4fae4a'); x.fillStyle = gg; x.fillRect(0, h * 0.62, w, h * 0.38); speck(x, w, h, 900, 0.25, '30,90,30'); });
    K.grassT = tex(256, 256, (x, w, h) => { x.fillStyle = '#5fb553'; x.fillRect(0, 0, w, h); blot(x, w, h, 30, 0.12, '40,110,40', 50); blot(x, w, h, 20, 0.1, '190,240,150', 40); speck(x, w, h, 6000, 0.25, '30,90,30'); });
    K.grassT.wrapS = K.grassT.wrapT = THREE.RepeatWrapping; K.grassT.repeat.set(24, 24);
    // soap bubble: clear middle, bright rim, a highlight
    K.bubT = tex(128, 128, x => { const g = x.createRadialGradient(64, 64, 40, 64, 64, 62); g.addColorStop(0, 'rgba(200,250,255,0.06)'); g.addColorStop(0.75, 'rgba(170,240,255,0.35)'); g.addColorStop(0.92, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      const hl = x.createRadialGradient(44, 40, 0, 44, 40, 18); hl.addColorStop(0, 'rgba(255,255,255,.95)'); hl.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = hl; x.fillRect(20, 16, 48, 48); });
    K.glowT = tex(64, 64, x => { const rg = x.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.3, 'rgba(255,255,255,.45)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = rg; x.fillRect(0, 0, 64, 64); });
  }
  K.meshUV = (g, w, h) => { const u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * w / 0.06, u.getY(k) * h / 0.06); return g; };

  // ---------- stage: lights, floor, reflections ----------
  function envMap() {
    const es = new THREE.Scene(), lin = c => new THREE.Color(c).convertSRGBToLinear();
    const room = new THREE.Mesh(new THREE.BoxGeometry(40, 14, 40), new THREE.MeshBasicMaterial({ color: lin(0x9cc2dc), side: THREE.BackSide })); room.position.y = 6; es.add(room);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: lin(0xa9dfe3) })); fl.position.y = -0.5; es.add(fl);
    for (const x of [-10, 0, 10]) for (const z of [-10, 0, 10]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.8).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: lin(0xfff4e6).multiplyScalar(6), side: THREE.DoubleSide })); m.position.set(x, 12.5, z); es.add(m); }
    [[0, -19.9, 0], [0, 19.9, PI], [-19.9, 0, PI / 2], [19.9, 0, -PI / 2]].forEach(([x, z, ry]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 2.2), new THREE.MeshBasicMaterial({ color: lin(0xbfe4ff).multiplyScalar(3.2) })); m.position.set(x, 9, z); m.rotation.y = ry; es.add(m); });
    const pm = new THREE.PMREMGenerator(K.renderer); const t = pm.fromScene(es, 0.04).texture; pm.dispose(); return t;
  }
  function stage() {
    const T = K.tod || {}, s = new THREE.Scene(), sky = new THREE.Color(T.sky || 0xcfe9f8).convertSRGBToLinear();
    s.background = sky; s.fog = new THREE.Fog(sky, 32, 80);
    try { s.environment = envMap(); } catch (e) { /* no reflections, still fine */ }
    // sky dome (no fog, no tone mapping so the blue stays clean)
    const dome = new THREE.Mesh(new THREE.SphereGeometry(75, 48, 24), new THREE.MeshBasicMaterial({ map: K.domeT, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
    dome.renderOrder = -1; dome.position.y = -6; s.add(dome); K.dome = dome;
    const H = T.hemi || [0xe2f6ff, 0x8fcfd2, 0.66], KY = T.key || [0xfff4e4, 1.45], FI = T.fill || [0xbfe2ff, 0.5];
    K.sunOff = T.off || [5, 12, 8];
    s.add(new THREE.HemisphereLight(H[0], H[1], H[2]));
    const key = K.key = new THREE.DirectionalLight(KY[0], KY[1]);
    key.position.set(K.sunOff[0], K.sunOff[1], K.sunOff[2]); key.target.position.set(0, 0, 0); s.add(key.target);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 }); s.add(key);
    const fill = new THREE.DirectionalLight(FI[0], FI[1]); fill.position.set(-K.sunOff[0] * 1.4, 6, -5); s.add(fill);
    // grass outside the hall; the hall's own floor is laid by K.hallFloor
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: K.grassT, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 }));
    fl.position.y = -0.003; fl.receiveShadow = true; s.add(fl);
    return s;
  }
  // polished concrete inside the hall, glossy enough to catch the window light
  K.hallFloor = function (x0, x1, z0, z1) {
    const t = K.rep(K.floorT, (x1 - x0) / 4, (z1 - z0) / 4);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.3, metalness: 0.02, envMapIntensity: 0.55 }));
    m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); m.receiveShadow = true; K.scene.add(m); return m;
  };
  // keep the shadow box on what the camera is looking at, sized to the view
  K.shadowFollow = function (t, r) {
    const k = K.key, e = clamp(r * 0.75, 3.5, 14);
    const o = K.sunOff || [5, 12, 8]; k.target.position.set(t.x, 0, t.z); k.position.set(t.x + o[0], o[1], t.z + o[2]);
    const c = k.shadow.camera; if (Math.abs(c.right - e) > 0.05) { c.left = c.bottom = -e; c.right = c.top = e; c.updateProjectionMatrix(); }
  };

  // ---------- hall walls: block below, cladding above, windows up top ----------
  K.walls = [];
  function wallSeg(par, cx, cz, len, ry, cols, HH) {
    const g = K.grp(par, cx, 0, cz, ry);
    K.plane(g, len, 1.4, 0, 0.7, 0, { map: K.rep(K.loT, len / 2.8, 1), roughness: 0.3, metalness: 0, envMapIntensity: 0.8 });
    K.plane(g, len, HH - 1.4, 0, 1.4 + (HH - 1.4) / 2, 0, { map: K.rep(K.clT, len / 2, (HH - 1.4) / 4), roughness: 0.4, metalness: 0.1, envMapIntensity: 0.6 });
    const sk = K.rep(K.skyT, (len - 1.6) / 8, 1); sk.offset.x = Math.random();
    K.plane(g, len - 1.6, 0.9, 0, HH - 1.25, 0.005, { map: sk, emissive: 0xffffff, emissiveMap: sk, emissiveIntensity: 0.9, roughness: 0.12, metalness: 0.1 });
    { const M = [], n = Math.max(2, Math.round((len - 1.6) / 1.4)); for (let k = 0; k <= n; k++) M.push([K.BX(0.06, 0.96, 0.04), K.at(-(len - 1.6) / 2 + k * (len - 1.6) / n, HH - 1.25, 0.02)]);
      M.push([K.BX(len - 1.5, 0.06, 0.05), K.at(0, HH - 0.77, 0.02)], [K.BX(len - 1.5, 0.08, 0.08), K.at(0, HH - 1.73, 0.03)]); K.merged(M, 0xf2f6f8, g, { roughness: 0.35, metalness: 0.4 }); }
    if (cols) { const L = [], m = Math.max(1, Math.round(len / 6)); for (let k = 0; k <= m; k++) L.push([K.BX(0.32, HH, 0.32), K.at(-len / 2 + 0.16 + k * (len - 0.32) / m, HH / 2, 0.16)]); K.merged(L, 0xf4fafb, g, { roughness: 0.3, metalness: 0.1 }); }
    g.userData.n = V3(Math.sin(ry), 0, Math.cos(ry)); K.walls.push(g);
    return g;
  }
  K.shopWalls = function (par, x0, x1, z0, z1, HH) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    return [wallSeg(par, cx, z0, x1 - x0, 0, 1, HH), wallSeg(par, cx, z1, x1 - x0, PI, 0, HH), wallSeg(par, x0, cz, z1 - z0, PI / 2, 1, HH), wallSeg(par, x1, cz, z1 - z0, -PI / 2, 1, HH)];
  };
  // a wall the camera is behind gets hidden so you can always see in
  K.cutaway = function () {
    const c = K.camera.position;
    K.walls.forEach(g => { const d = (c.x - g.position.x) * g.userData.n.x + (c.z - g.position.z) * g.userData.n.z; g.visible = d > 0.4; });
  };
  K.woodPallet = function (par, x, y, z, ry) {
    const g = K.grp(par, x, y, z, ry), L = [];
    [-0.34, 0, 0.34].forEach(dz => L.push([K.BX(1.2, 0.02, 0.1), K.at(0, 0.01, dz)], [K.BX(1.2, 0.1, 0.1), K.at(0, 0.07, dz)]));
    for (let i = 0; i < 5; i++) L.push([K.BX(0.13, 0.022, 0.8), K.at(-0.535 + i * 0.2675, 0.131, 0)]);
    K.merged(L, 0xa88552, g, { roughness: 0.92, metalness: 0 }); return g;
  };
  K.cartons = function (g, n, hh) {
    const L = []; for (let i = 0; i < 4; i++) for (let k = 0; k < n; k++) L.push([K.BX(0.56, hh, 0.38), K.at(i < 2 ? -0.29 : 0.29, 0.142 + hh / 2 + k * hh, i % 2 ? -0.195 : 0.195)]);
    K.merged(L, 0xffffff, g, { map: K.cbT, roughness: 0.9, metalness: 0 });
  };

  // ---------- guard fence: white posts with lime caps, pale frames, clear plexiglass panels ----------
  K.YEL = 0xf2b705; K.POST = 0xf4f9fb; K.CAPC = 0x93d91f; K.FRAME = 0xcfe9f1;
  K.fenceRun = function (par, x1, z1, x2, z2, o) {
    o = o || {}; const h = o.h || 2.0, bot = o.bot == null ? 0.15 : o.bot;
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(len / 1.3 - 1e-6)), seg = len / n;
    const g = K.grp(par, x1, 0, z1); g.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
    K.lb(g, o.t || 'Guard fence', o.s, o.key || 'FENCE');
    const P = [], Fr = [], In = [];
    const Cp = [];
    for (let i = 0; i <= n; i++) { const q = i * seg; P.push([K.BX(0.06, h, 0.06), K.at(q, h / 2, 0)], [K.BX(0.13, 0.012, 0.13), K.at(q, 0.006, 0)]); Cp.push([K.BX(0.08, 0.05, 0.08), K.at(q, h + 0.025, 0)]); }
    for (let i = 0; i < n; i++) {
      const a = i * seg + 0.03, b = (i + 1) * seg - 0.03, pw = b - a, cx = (a + b) / 2, top = h - 0.06, ph = top - bot;
      Fr.push([K.BX(pw, 0.03, 0.03), K.at(cx, top, 0)], [K.BX(pw, 0.03, 0.03), K.at(cx, bot, 0)], [K.BX(0.03, ph, 0.03), K.at(a + 0.015, bot + ph / 2, 0)], [K.BX(0.03, ph, 0.03), K.at(b - 0.015, bot + ph / 2, 0)]);
      In.push([K.meshUV(new THREE.PlaneGeometry(pw - 0.06, ph - 0.03), pw - 0.06, ph - 0.03), K.at(cx, bot + ph / 2, 0)]);
    }
    K.merged(P, K.POST, g, { roughness: 0.25, metalness: 0.1 }); K.merged(Cp, K.CAPC, g, { roughness: 0.3, emissive: 0x5a8f10, emissiveIntensity: 0.25 }); K.merged(Fr, K.FRAME, g, { roughness: 0.3, metalness: 0.3 });
    const m = K.merged(In, 0xffffff, g, K.meshMat); m.castShadow = false; m.userData.see = 1;
    return g;
  };

  // ---------- people ----------
  const GS = 0.6, LA = 0.85, GA_A = 0.29;
  K.KG = PI * GS / GA_A; // gait phase per meter walked, keeps the planted foot still
  function gait(ph, w) {
    ph = ((ph % TAU) + TAU) % TAU; const u = ph / TAU;
    if (u < GS) { const s = u / GS; return { xf: GA_A * (1 - 2 * s) * w, lift: 0, st: 1 }; }
    const s = (u - GS) / (1 - GS), e = s * s * (3 - 2 * s); return { xf: (-GA_A + 2 * GA_A * e) * w, lift: Math.sin(PI * s) * w, st: 0 };
  }
  K.gait = gait;
  // ---------- people (round 10): smooth and rounded, the way newer games draw them ----------
  // Same joints as before (hips, knees, ankles, upper body, head, shoulders, elbows), so every walk, bit, dance and tool
  // still fits. Same clothes and colors. Parts are smooth shaded with rounded ends, and each joint's parts are baked into
  // a few meshes (one per material, colors kept in the vertices), so both people together stay cheap on a phone.
  const SS = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // smooth normals that also close the seam of a lathe or a sphere: vertices on the same spot share one normal
  function weld(g) {
    g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, M = new Map(), q = v => Math.round(v * 2e4);
    for (let i = 0; i < P.count; i++) { const k = q(P.getX(i)) + ',' + q(P.getY(i)) + ',' + q(P.getZ(i)), e = M.get(k); if (e) e.push(i); else M.set(k, [i]); }
    M.forEach(ix => { if (ix.length < 2) return; let x = 0, y = 0, z = 0; ix.forEach(i => { x += N.getX(i); y += N.getY(i); z += N.getZ(i); }); const l = Math.hypot(x, y, z) || 1; ix.forEach(i => N.setXYZ(i, x / l, y / l, z / l)); });
    return g;
  }
  // a surface from a grid of points, f(u, v) for u, v in 0..1, facing out when u runs left to right and v bottom to top
  function sheet(nu, nv, f) {
    const P = [], U = [], I = [], p = V3(0, 0, 0);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { f(i / nu, j / nv, p); P.push(p.x, p.y, p.z); U.push(i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, d, a, d, c); }
    const g = new THREE.BufferGeometry(); g.setIndex(I);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    return weld(g);
  }
  // a lathe from [radius, y] points listed bottom to top; sz squashes it front to back
  const turn = (pts, segs, sz) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), segs || 22, PI); if (sz) g.scale(1, 1, sz); return weld(g); };
  // a limb hanging from its joint: from y0 (top) down to y1, radius r0 at the top and r1 at the bottom, rounded ends,
  // with soft bulges [y, extra radius, width] for cloth that bunches up
  function limb(r0, r1, y0, y1, bumps, segs, mid) {
    const R = y => { let r = r0 + (r1 - r0) * (y0 - y) / (y0 - y1); (bumps || []).forEach(([by, dr, w]) => { r += dr * Math.exp(-(((y - by) / w) ** 2)); }); return r; };
    const hb = r1 * 0.75, ht = r0 * 0.75, yb = y1 + hb, yt = y0 - ht, P = [];
    const cr = mid ? 3 : 4, n = mid || 9;
    for (let i = 0; i <= cr; i++) { const a = -PI / 2 + i / cr * PI / 2, rb = R(yb); P.push([rb * Math.cos(a), yb + hb * Math.sin(a)]); }
    for (let i = 1; i < n; i++) { const y = yb + (yt - yb) * i / n; P.push([R(y), y]); }
    for (let i = 0; i <= cr; i++) { const a = i / cr * PI / 2, rt = R(yt); P.push([rt * Math.cos(a), yt + ht * Math.sin(a)]); }
    return turn(P, segs || 16);
  }
  // a tube along points, thinner toward the ends (tip = radius left at the ends)
  function tube(pts, segs, r, tip, closed) {
    const c = new THREE.CatmullRomCurve3(pts, !!closed), g = new THREE.TubeGeometry(c, segs, r, 8, !!closed);
    if (tip != null) { const p = g.attributes.position, P = V3(0, 0, 0); for (let i = 0; i <= segs; i++) { c.getPointAt(i / segs, P); const f = tip + (1 - tip) * Math.sqrt(Math.max(0, 1 - (2 * i / segs - 1) ** 2)); for (let j = 0; j <= 8; j++) { const k = i * 9 + j; p.setXYZ(k, P.x + (p.getX(k) - P.x) * f, P.y + (p.getY(k) - P.y) * f, P.z + (p.getZ(k) - P.z) * f); } } g.computeVertexNormals(); }
    return g;
  }
  const ball = (r, w, h) => weld(new THREE.SphereGeometry(r, w || 18, h || 12));
  const M4 = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(V3(x || 0, y || 0, z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), V3(sx || 1, sy || sx || 1, sz || sx || 1));
  // parts are collected per joint and per material, then baked into one mesh each: colors go in the vertices,
  // UVs are boxed from the positions so the weave is the same size on every part
  function bakeGeo(list) {
    const P = [], N = [], C = [], U = [], c = new THREE.Color();
    list.forEach(([g, m, col]) => {
      g = g.index ? g.toNonIndexed() : g.clone(); if (m) g.applyMatrix4(m);
      const p = g.attributes.position, n = g.attributes.normal, vc = g.attributes.color;
      c.set(col).convertSRGBToLinear();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        P.push(x, y, z); N.push(nx, ny, nz);
        if (vc) C.push(c.r * vc.getX(i), c.g * vc.getY(i), c.b * vc.getZ(i)); else C.push(c.r, c.g, c.b);
        if (ax >= ay && ax >= az) U.push(z * 9, y * 9); else if (ay >= az) U.push(x * 9, z * 9); else U.push(x * 9, y * 9);
      }
    });
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    return G;
  }
  function pTex() {
    if (K.weaveT) return;
    let z = 5; const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
    // cloth: near white with a fine knit grain, so it only shades the color under it a little
    K.weaveT = K.tex(128, 128, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { x.fillStyle = `rgba(0,0,0,${(r() * 0.07).toFixed(3)})`; x.fillRect(i, j, 1, 1); }
      });
    // hair: fine streaks
    K.hairT = K.tex(128, 128, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { const a = r() * w, b = r() * h; x.strokeStyle = r() < 0.5 ? `rgba(0,0,0,${(0.12 + r() * 0.25).toFixed(2)})` : `rgba(255,255,255,${(0.2 + r() * 0.3).toFixed(2)})`; x.lineWidth = 0.6 + r() * 0.8; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - 0.5) * 3, b + 5 + r() * 8); x.stroke(); } });
    [K.weaveT, K.hairT].forEach(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
    // thick stubble: speckles that fade out at the top edge (the cheek line)
    K.stubT = K.tex(256, 128, (x, w, h) => { x.clearRect(0, 0, w, h);
      const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.62)'); g.addColorStop(0.72, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 14000; i++) { const u = r(), v = r(), keep = 1 - SS(0.7, 1, v); if (r() > keep) continue; x.fillStyle = `rgba(255,255,255,${(0.6 + r() * 0.4).toFixed(2)})`; x.fillRect(u * w, v * h, 0.8 + r(), 0.8 + r()); }
      for (let i = 0; i < 2500; i++) x.clearRect(r() * w, r() * h, 1, 1); });
    K.stubT.flipY = false;
  }
  // ---- the head: an egg, narrower at the jaw, a flatter face, cheekbones, a brow, a chin and eye sockets
  const gs = (d, cx, cy, cz, w) => Math.exp(-((d.x - cx) ** 2 + (d.y - cy) ** 2 + (d.z - cz) ** 2) / (w * w));
  function headP(d, out, noSock) {
    let px = d.x * 0.093, py = d.y * 0.116, pz = d.z * 0.104;
    const jaw = SS(0.05, -0.85, d.y);
    px *= 1 - 0.24 * jaw * (0.6 + 0.4 * Math.max(0, d.z));
    if (d.z < 0) pz *= 1 + 0.07 * SS(-0.3, 0.5, d.y) - 0.16 * SS(-0.1, -0.85, d.y);
    else pz *= 1 - 0.08 * d.z * d.z * SS(-0.4, 0.3, d.y) * (1 - SS(0.4, 0.9, d.y));
    let push = 0.005 * (gs(d, 0.5, -0.12, 0.8, 0.22) + gs(d, -0.5, -0.12, 0.8, 0.22)) + 0.0045 * (gs(d, 0.3, 0.25, 0.9, 0.18) + gs(d, -0.3, 0.25, 0.9, 0.18)) + 0.008 * gs(d, 0, -0.8, 0.6, 0.25) + 0.005 * (gs(d, 0.72, -0.6, 0.3, 0.25) + gs(d, -0.72, -0.6, 0.3, 0.25));
    if (!noSock) push -= 0.0062 * (gs(d, 0.36, 0.1, 0.92, 0.12) + gs(d, -0.36, 0.1, 0.92, 0.12));
    return out.set(px, py, pz).addScaledVector(d, push);
  }
  const dirOf = (phi, e, o) => o.set(Math.sin(phi) * Math.cos(e), Math.sin(e), Math.cos(phi) * Math.cos(e));
  // the elevation, at this heading, where f(point) crosses zero (f grows going up)
  function seek(phi, f) { let a = -1.45, b = 1.5; const d = V3(0, 0, 0); for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (f(dirOf(phi, m, d)) > 0) b = m; else a = m; } return (a + b) / 2; }
  const faceAt = (phi, y, off, out) => { const dd = V3(0, 0, 0); dirOf(phi, seek(phi, x => headP(x, dd).y - y), dd); return headP(dd, out).addScaledVector(dd, off); };
  // the cap sits a bit lower at the back; its crown stands a little off the head, taller at the top and flatter at the front
  const capEdge = z => 0.03 + 0.016 * z / 0.105;
  const crownOff = d => 0.0085 + 0.009 * Math.max(0, d.y) ** 2 + 0.005 * Math.max(0, d.z) * Math.max(0, d.y);
  const crownP = (d, out, extra) => { headP(d, out, 1).addScaledVector(d, crownOff(d) + (extra || 0)); if (out.y > 0.06) out.y = 0.06 + (out.y - 0.06) * 0.86; return out; };
  const crownE = phi => seek(phi, d => { const p = crownP(d, V3(0, 0, 0)); return p.y - capEdge(p.z); });
  // ---- the body: a lathe with a squarer cross section, a fuller chest and the depth squashed
  let TP0 = null; // made on first use, so this file still loads when three.js could not
  const TPf = () => TP0 || (TP0 = (() => { const c = new THREE.CatmullRomCurve3([[0.001, -0.02], [0.15, 0], [0.146, 0.08], [0.142, 0.18], [0.165, 0.32], [0.181, 0.44], [0.19, 0.515], [0.18, 0.568], [0.136, 0.605], [0.07, 0.625], [0.001, 0.633]].map(([r, y]) => V3(r, y, 0)));
    return c.getPoints(30).map(v => [Math.max(v.x, 0.001), v.y]); })());
  const TR = y => { const TP = TPf(); if (y <= TP[0][1]) return TP[0][0]; for (let i = 1; i < TP.length; i++) if (TP[i][1] >= y) { const [r0, y0] = TP[i - 1], [r1, y1] = TP[i]; return r0 + (r1 - r0) * (y - y0) / Math.max(1e-6, y1 - y0); } return 0.001; };
  const sq = th => (Math.abs(Math.cos(th)) ** 2.4 + Math.abs(Math.sin(th)) ** 2.4) ** (-1 / 2.4);
  // a lathe point at angle phi round the body (0 = front) and radius r, moved onto the body's own shape
  function bodyAt(phi, r, y, out) {
    const s = sq(PI / 2 - phi), c = Math.cos(phi);
    const chest = 0.012 * SS(0.2, 0.36, y) * (1 - SS(0.5, 0.6, y)) * Math.max(0, c) ** 2 - 0.005 * SS(0.3, 0.42, y) * (1 - SS(0.5, 0.58, y)) * Math.max(0, -c) ** 2;
    return out.set(r * Math.sin(phi) * s, y, r * c * s * 0.62 + chest);
  }
  const bodyFix = (g, dr) => { const p = g.attributes.position, v = V3(0, 0, 0); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); bodyAt(Math.atan2(x, z), Math.hypot(x, z) + (dr || 0), y, v); p.setXYZ(i, v.x, v.y, v.z); } return weld(g); };
  // the angle round the body whose surface point is x across, at height y and radius r
  const bodyPhi = (x, y, r) => { let a = 0, b = PI / 2; const ax = Math.abs(x), v = V3(0, 0, 0); for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (bodyAt(m, r, y, v).x > ax) b = m; else a = m; } return Math.sign(x || 1) * (a + b) / 2; };
  // is this point inside the body?
  const inBody = p => { if (p.y > 0.632 || p.y < -0.02) return false; const r = TR(p.y), ph = bodyPhi(p.x, p.y, r), f = bodyAt(ph, r, p.y, V3(0, 0, 0)); if (Math.abs(p.x) > Math.abs(f.x) + 1e-4) return false; const b = bodyAt(PI - ph, r, p.y, V3(0, 0, 0)); return p.z < f.z && p.z > b.z; };
  // a patch that lies on the front of the body, off mm out from the cloth
  const onBody = (x0, x1, y0, y1, off, nu, nv, sideBack) => sheet(nu || 6, nv || 6, (u, v, p) => { const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * v, r = TR(y) + off, ph = bodyPhi(x, y, r); bodyAt(sideBack ? PI - ph : ph, r, y, p); });

  K.human = function (par, o) {
    pTex();
    const SK = new THREE.Color(o.skin || 0xd9a07c).multiply(new THREE.Color(0.96, 0.85, 0.77)).getHex(), lr = o.legR || 1, dk = (c, f) => new THREE.Color(c).multiplyScalar(f || 0.78).getHex();
    const SM = extra => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.8, metalness: 0 }, extra));
    const MAT = {
      cloth: SM({ roughness: 0.92, map: K.weaveT, envMapIntensity: 0.55 }),
      skin: SM({ roughness: 0.66, envMapIntensity: 0.35 }), hair: SM({ roughness: 0.95, map: K.hairT, envMapIntensity: 0.4 }),
      shoe: SM({ roughness: 0.55 }), shiny: SM({ roughness: 0.22 }), metal: SM({ roughness: 0.32, metalness: 0.7 })
    };
    const BK = new Map(), add = (bone, kind, geo, col, m) => { let e = BK.get(bone); if (!e) BK.set(bone, e = {}); (e[kind] = e[kind] || []).push([geo, m, col]); };
    const solo = (geo, bone, mo, pos) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.7, metalness: 0 }, mo))); if (mo && mo.color != null) m.material.color.convertSRGBToLinear(); if (pos) m.position.copy(pos); m.castShadow = m.receiveShadow = true; bone.add(m); return m; };
    // safety glasses: a clear lens that wraps round, a black top bar, arms going back (worn, or parked up on the cap)
    function specs(bone, k, ax, al) {
      const lens = solo(new THREE.CylinderGeometry(0.072 * k, 0.072 * k, 0.036 * k, 28, 1, true, -1.5, 3.0).scale(1.3, 1, 1), bone, { color: 0x9cc8e0, transparent: true, opacity: 0.1, roughness: 0.05, envMapIntensity: 0.45, side: THREE.DoubleSide, depthWrite: false }, V3(0, 0.011 * k, 0.046 * k));
      lens.castShadow = false;
      add(bone, 'shiny', new THREE.CylinderGeometry(0.0735 * k, 0.0735 * k, 0.007 * k, 28, 1, true, -1.52, 3.04).scale(1.3, 1, 1), 0x18191b, M4(0, 0.03 * k, 0.046 * k));
      [-1, 1].forEach(sd => add(bone, 'shiny', K.RB(0.005, 0.006, al, 0.002), 0x18191b, M4(ax * sd, 0.02 * k, 0.05 * k - al / 2, -0.12, 0)));
    }
    const g = K.grp(par); K.lb(g, o.t, o.s, o.key);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: K.blobT, transparent: true, depthWrite: false })); blob.position.y = 0.006; g.add(blob);
    const root = K.grp(g), PC = o.pants || o.suit;
    // ---- legs: thigh, knee, shin with the pants breaking over the shoe, shoe or boot
    const legs = [-1, 1].map(sd => {
      const hip = K.grp(root, 0.095 * sd, 0.93, 0);
      add(hip, 'cloth', limb(0.089 * lr, 0.066 * lr, 0.06, -0.475, [[-0.05, 0.004 * lr, 0.08]]), PC, M4(0, 0, 0, 0, 0, 0, 1, 1, 0.96));
      if (o.cargo) {
        const TRr = y => 0.089 * lr + (0.066 - 0.089) * lr * (0.06 - y) / 0.57;
        const onLeg = (y0, y1, off) => sheet(5, 5, (u, v, p) => { const y = y0 + (y1 - y0) * v, ph = sd > 0 ? 1.15 + 0.8 * u : -1.95 + 0.8 * u, r = TRr(y) + off; p.set(r * Math.sin(ph), y, r * Math.cos(ph) * 0.96); });
        add(hip, 'cloth', onLeg(-0.335, -0.2, 0.006), PC); add(hip, 'cloth', onLeg(-0.215, -0.188, 0.0095), dk(PC, 0.86));
      }
      const knee = K.grp(hip, 0, -0.45, 0);
      add(knee, 'cloth', ball(0.0655 * lr), PC);
      const hem = lr > 1 ? [[-0.33, 0.012 * lr, 0.04], [-0.385, 0.016 * lr, 0.02]] : [[-0.35, 0.006, 0.025], [-0.385, 0.006, 0.012]];
      add(knee, 'cloth', limb(0.062 * lr, 0.06 * lr, 0.035, -0.405, hem), PC, M4(0, 0, 0, 0, 0, 0, 1, 1, 0.97));
      const ank = K.grp(knee, 0, -0.4, 0), sc = o.shoes || 0x2a211b;
      // sole: the outline of a foot, extruded and rounded
      const fs = new THREE.Shape(); fs.moveTo(0, -0.09); fs.bezierCurveTo(0.042, -0.09, 0.05, -0.05, 0.052, 0.01); fs.bezierCurveTo(0.056, 0.09, 0.062, 0.13, 0.05, 0.165);
      fs.bezierCurveTo(0.038, 0.195, -0.034, 0.198, -0.048, 0.168); fs.bezierCurveTo(-0.058, 0.13, -0.054, 0.07, -0.048, 0.01); fs.bezierCurveTo(-0.046, -0.05, -0.042, -0.09, 0, -0.09);
      const sh = o.boots ? 0.026 : 0.022, sole = new THREE.ExtrudeGeometry(fs, { depth: sh, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 4 });
      sole.rotateX(PI / 2); sole.translate(0, -0.054, 0);
      add(ank, 'shoe', sole, o.boots ? 0x2a1d14 : 0xe8e8e4);
      // upper: a squashed egg, lower at the toe, flat underneath
      const UH = o.boots ? 0.056 : 0.05, shoeTop = zz => { const zs = clamp((zz - 0.046) / 0.13, -1, 1), fr = SS(-0.2, 1, zs); return UH * (1 - 0.42 * fr) * Math.sqrt(1 - zs * zs) - 0.03 - 0.006 * fr; };
      const up = new THREE.SphereGeometry(1, 22, 14), pp = up.attributes.position;
      for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), fr = SS(-0.2, 1, z);
        const yy = Math.max(y, -0.6) * UH * (1 - 0.42 * fr);
        pp.setXYZ(i, x * 0.05 * (1 + 0.1 * fr), yy - 0.03 - 0.006 * fr, 0.046 + z * 0.13); }
      add(ank, 'shoe', weld(up), sc);
      if (o.boots) {
        add(ank, 'shoe', turn([[0.001, -0.03], [0.062, -0.028], [0.064, 0.04], [0.068, 0.095], [0.06, 0.1], [0.001, 0.1]], 20, 0.95), sc);
      } else add(ank, 'shoe', turn([[0.001, -0.02], [0.056, -0.018], [0.058, 0.018], [0.052, 0.026], [0.001, 0.026]], 18), sc);
      // laces across the top of the foot
      for (let i = 0; i < 4; i++) { const z = 0.055 + i * 0.02, y = shoeTop(z) + 0.002; add(ank, 'shoe', K.BX(0.032, 0.005, 0.008), o.boots ? dk(sc, 0.6) : 0x2b2c2f, M4(0, y, z, -0.35 - i * 0.08)); }
      return { hip, knee, ank };
    });
    // ---- hips and belt
    const pel = turn([[0.001, 0.865], [0.07, 0.868], [0.125, 0.89], [0.15, 0.94], [0.155, 1.0], [0.15, 1.045], [0.001, 1.05]].map(([r, y]) => [r * lr, y]), 28);
    add(root, 'cloth', bodyFix(pel), PC);
    if (o.belt) {
      add(root, 'shoe', bodyFix(turn([[0.155 * lr + 0.003, 1.017], [0.155 * lr + 0.005, 1.02], [0.155 * lr + 0.005, 1.05], [0.155 * lr + 0.003, 1.053]], 28)), o.belt);
      const bz = bodyAt(0, 0.155 * lr + 0.005, 1.035, V3(0, 0, 0)).z;
      add(root, 'metal', K.RB(0.046, 0.032, 0.008, 0.003), 0xb7a26a, M4(0, 1.035, bz + 0.003));
    }
    // ---- upper body
    const up = K.grp(root, 0, 0.98, 0), torso = K.grp(up);
    add(torso, 'cloth', bodyFix(turn(TPf(), 32)), o.suit);
    const SC = o.suit, SD = dk(o.suit, 0.86);
    if (!o.button) {
      // sweatshirt: ribbed waist band, crew neck, front pocket with its two openings
      add(torso, 'cloth', bodyFix(turn([[0.158, -0.012], [0.161, -0.006], [0.161, 0.062], [0.158, 0.07]], 32)), SD);
      add(torso, 'cloth', new THREE.TorusGeometry(0.061, 0.011, 10, 28).rotateX(PI / 2), SD, M4(0, 0.6, 0.004, 0.08, 0, 0, 1, 1, 0.84));
      add(torso, 'cloth', sheet(10, 6, (u, v, p) => { const y = 0.08 + 0.12 * v, hw = 0.1 - 0.03 * v, x = -hw + 2 * hw * u, r = TR(y) + 0.004; bodyAt(bodyPhi(x, y, r), r, y, p); }), SC);
      [-1, 1].forEach(sd => add(torso, 'cloth', sheet(1, 6, (u, v, p) => { const y = 0.085 + 0.11 * v, hw = 0.1 - 0.03 * v, x = sd > 0 ? hw - 0.012 + 0.008 * u : -hw + 0.004 + 0.008 * u, r = TR(y) + 0.0047; bodyAt(bodyPhi(x, y, r), r, y, p); }), dk(SC, 0.55)));
    } else {
      // button-up work shirt: collar, placket with buttons, a chest pocket with a flap
      add(torso, 'cloth', onBody(-0.017, 0.017, 0.06, 0.56, 0.003, 2, 14), SD);
      for (let i = 0; i < 5; i++) { const y = 0.15 + i * 0.1, z = bodyAt(0, TR(y) + 0.006, y, V3(0, 0, 0)).z; add(torso, 'shiny', ball(0.0065, 10, 6), 0xe8e6df, M4(0, y, z, 0, 0, 0, 1, 1, 0.45)); }
      add(torso, 'cloth', onBody(-0.112, -0.04, 0.39, 0.465, 0.0035, 4, 4), SD);
      add(torso, 'cloth', onBody(-0.114, -0.038, 0.452, 0.48, 0.0055, 4, 2), SC);
      const col = new THREE.LatheGeometry([[0.056, 0.585], [0.058, 0.61], [0.06, 0.632], [0.066, 0.628], [0.078, 0.608], [0.09, 0.588]].map(([r, y]) => new THREE.Vector2(r, y)), 24, 0.3, TAU - 0.6);
      col.scale(1, 1, 0.92); add(up, 'cloth', weld(col), SC);
    }
    if (o.logo) {
      // RUFF on the left chest (centred between the backpack straps when there is one), on a patch that follows the shirt
      const lt = K.tex(256, 112, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = '900 74px Nunito, "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = o.logo.fg; x.fillText('RUFF', w / 2, h * 0.43); x.fillStyle = o.logo.bar || '#93d91f'; x.fillRect(w * 0.15, h * 0.8, w * 0.7, h * 0.1); });
      const lg = solo(o.backpack ? onBody(-0.038, 0.038, 0.452, 0.486, 0.0058, 6, 2) : onBody(0.04, 0.116, 0.452, 0.486, 0.0058, 6, 2), torso, { map: lt, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
      lg.castShadow = false;
    }
    // ---- neck and head
    add(up, 'skin', turn([[0.001, 0.585], [0.05, 0.59], [0.049, 0.65], [0.046, 0.7], [0.042, 0.735], [0.001, 0.745]], 20, 0.92), SK);
    const head = K.grp(up, 0, 0.75, 0), d = V3(0, 0, 0), q = V3(0, 0, 0);
    {
      const hg = new THREE.SphereGeometry(1, 36, 28), hp = hg.attributes.position, cols = [];
      for (let i = 0; i < hp.count; i++) {
        d.set(hp.getX(i), hp.getY(i), hp.getZ(i)); headP(d, q); hp.setXYZ(i, q.x, q.y, q.z);
        // a little warmer on the cheeks, nose and ears, a little darker under the jaw
        const warm = 0.5 * (gs(d, 0.5, -0.15, 0.8, 0.28) + gs(d, -0.5, -0.15, 0.8, 0.28)) + 0.4 * gs(d, 0, -0.1, 1, 0.25), shade = 0.12 * SS(-0.55, -0.95, d.y) * SS(-0.2, 0.6, d.z);
        cols.push((1 - shade) * (1 + 0.02 * warm), (1 - shade) * (1 - 0.09 * warm), (1 - shade) * (1 - 0.1 * warm));
      }
      hg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      add(head, 'skin', weld(hg), SK);
    }
    // eyes: a white, an iris and a pupil (both caps on the ball), an upper lid and a lash line
    const IR = o.eyes || 0x4b3020;
    [-1, 1].forEach(sd => {
      d.set(0.36 * sd, 0.1, 0.92).normalize(); headP(d, q, 1); const c = q.clone().addScaledVector(d, -0.0085), r = 0.0115;
      add(head, 'shiny', ball(r, 16, 12), 0xe6ded5, M4(c.x, c.y, c.z));
      add(head, 'shiny', weld(new THREE.SphereGeometry(r + 0.0003, 18, 4, 0, TAU, 0, 0.58)).rotateX(PI / 2), IR, M4(c.x, c.y, c.z, 0, 0.06 * sd));
      add(head, 'shiny', weld(new THREE.SphereGeometry(r + 0.0005, 12, 3, 0, TAU, 0, 0.25)).rotateX(PI / 2), 0x0b0b0c, M4(c.x, c.y, c.z, 0, 0.06 * sd));
      add(head, 'skin', weld(new THREE.SphereGeometry(r + 0.0012, 16, 6, 0, TAU, 0, PI / 2)), SK, M4(c.x, c.y, c.z, -0.35));
      add(head, 'skin', weld(new THREE.SphereGeometry(r + 0.0011, 16, 6, 0, TAU, PI / 2, PI / 2)), SK, M4(c.x, c.y, c.z, 0.45));
      add(head, 'hair', new THREE.TorusGeometry(r + 0.0012, 0.0011, 5, 14, PI).rotateX(PI / 2), 0x1d1510, M4(c.x, c.y, c.z, -0.35));
      // brow: a thick tube along the brow ridge
      const bp = [[0.17, 0.27, 0.97], [0.33, 0.3, 0.9], [0.5, 0.25, 0.8]].map(([x, y, z]) => { const dd = V3(x * sd, y, z).normalize(); return headP(dd, V3(0, 0, 0)).addScaledVector(dd, 0.0025); });
      const BR = o.stubble ? 0.0042 : 0.0037; [0, 1].forEach(k => add(head, 'hair', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bp.map((v, i) => v.clone().add(V3(0, k * (0.0035 - i * 0.0008), -k * 0.001)))), 10, BR, 6, false), o.hair2 || o.curls || 0x2a1d16));
      // ear: a flat egg, cupped on the outside
      const eg = new THREE.SphereGeometry(1, 14, 10), ep = eg.attributes.position;
      for (let i = 0; i < ep.count; i++) { const x = ep.getX(i), y = ep.getY(i), z = ep.getZ(i); ep.setXYZ(i, x * 0.008 - (x > 0 ? 0.005 * (1 - y * y - z * z) : 0), y * 0.023, z * 0.016); }
      d.set(sd, -0.1, -0.12).normalize(); headP(d, q);
      add(head, 'skin', weld(eg), SK, M4(q.x + 0.004 * sd, q.y, q.z, 0, (sd > 0 ? 0 : PI) - 0.3 * sd, 0.1 * sd));
    });
    {
      // nose: a ridge from between the eyes to a rounded tip, with the two wings
      // nose: a wedge, narrow at the bridge, wide at the nostrils, the tip tucked under, plus the two wings
      const ng = new THREE.SphereGeometry(1, 14, 12), np = ng.attributes.position;
      for (let i = 0; i < np.count; i++) { const x = np.getX(i), y = np.getY(i), z = np.getZ(i), t = (1 - y) / 2, py = 0.014 - t * 0.049;
        const fz = faceAt(0, py, 0, q).z - 0.003, wd = 0.0055 + 0.0085 * t ** 1.6, dp = 0.004 + 0.0175 * t ** 0.9 * (1 - 0.45 * SS(0.84, 1, t));
        np.setXYZ(i, x * wd, py, fz + z * (z > 0 ? dp : 0.004)); }
      add(head, 'skin', weld(ng), SK);
      [-1, 1].forEach(sd => add(head, 'skin', ball(0.0056, 10, 8), SK, M4(0.0098 * sd, -0.031, faceAt(0, -0.031, 0, q).z + 0.0042)));
      // lips that follow the face, and the line between them
      const LC = new THREE.Color(SK).lerp(new THREE.Color(0xb0584d), 0.34).getHex();
      const lip = (y0, bow, off, rr, w) => tube([...Array(7)].map((_, i) => { const u = i / 6 * 2 - 1; return faceAt(u * w, y0 + bow * (1 - u * u), off * (1 - u * u) - 0.001, V3(0, 0, 0)); }), 16, rr, 0.3);
      add(head, 'skin', lip(-0.0518, 0.0015, 0.0032, 0.0032, 0.165), dk(LC, 0.88));
      add(head, 'skin', lip(-0.0592, -0.001, 0.0038, 0.004, 0.15), LC);
      add(head, 'skin', lip(-0.0553, 0, 0.0036, 0.001, 0.17), 0x4a2622);
    }
    // short hair under the cap, round the sides and back. lo(phi) = where the hairline ends at that heading
    const burn = o.stubble ? -0.045 : -0.02, hairLo = phi => { const a = Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi))); return burn + (0.005 - burn) * SS(0.95, 1.3, a) * (1 - SS(1.75, 2.3, a)) - 0.03 * SS(1.9, 2.6, a) + 0.03 * (1 - SS(0.85, 1.0, a)); };
    const hairShell = (off, col, kind) => add(head, kind || 'hair', sheet(30, 5, (u, v, p) => {
      const phi = 0.9 + u * (TAU - 1.8), top = seek(phi, dd => { const pp = headP(dd, V3(0, 0, 0)).addScaledVector(dd, off); return pp.y - capEdge(pp.z) - 0.008; }), lo = Math.min(top - 0.05, seek(phi, dd => headP(dd, V3(0, 0, 0)).addScaledVector(dd, off).y - hairLo(phi)));
      const e = lo + (top - lo) * v; dirOf(phi, e, d); headP(d, p).addScaledVector(d, off * (0.55 + 0.45 * SS(0, 0.35, v)));
    }), col);
    if (o.hair2) hairShell(0.0048, o.hair2);
    if (o.curls) {
      hairShell(0.004, o.curls);
      // dark curls poking out under the cap: little clumps round the sides and back
      let z = 3; const r = () => (z = (z * 16807) % 2147483647) / 2147483647; const CL = [];
      for (let i = 0; i < 70; i++) {
        const phi = 1.2 + (i + r() * 0.6) / 70 * (TAU - 2.4), top = seek(phi, dd => { const pp = headP(dd, V3(0, 0, 0)); return pp.y - capEdge(pp.z) + 0.006; }), lo = seek(phi, dd => headP(dd, V3(0, 0, 0)).y - hairLo(phi) - 0.012);
        const e = lo + (top - lo) * (0.35 + 0.65 * r()); dirOf(phi, e, d); headP(d, q).addScaledVector(d, 0.005 + r() * 0.0025);
        const rr = 0.0078 + r() * 0.0042; CL.push([ball(rr, 7, 5), M4(q.x, q.y, q.z, r() * 3, r() * 3, 0, 1, 0.85, 1)]);
      }
      CL.forEach(([gg, m]) => add(head, 'hair', gg, o.curls, m));
    }
    if (o.stubble) {
      // thick stubble on the jaw, chin and upper lip, fading out at the cheek line
      const top = phi => { const a = Math.abs(phi); return -0.041 + 0.013 * SS(0.08, 0.3, a) + 0.006 * SS(0.3, 0.55, a) - 0.012 * SS(0.75, 1.25, a); };
      const st = sheet(26, 10, (u, v, p) => { const phi = -1.3 + 2.6 * u, hi = seek(phi, dd => headP(dd, V3(0, 0, 0)).y - top(phi)), e = -1.25 + (hi + 1.25) * v; dirOf(phi, e, d); headP(d, p).addScaledVector(d, 0.0014); });
      const sm = solo(st, head, { color: o.stubble, map: K.stubT, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, depthWrite: false });
      sm.castShadow = false;
    }
    if (o.cap) {
      // ball cap: six panels with stitching and air holes, a button, a rolled edge and a curved brim, fitted over the head and hair
      const CN = 44, CT = 14, E = []; for (let i = 0; i <= CN; i++) E.push(crownE(i / CN * TAU));
      const capT = K.capT || (K.capT = K.tex(512, 256, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
        for (let k = 0; k < 6; k++) { const u = k / 6 * w; x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(u - 1.5, 0, 3, h); x.fillStyle = 'rgba(0,0,0,0.16)'; for (let y = 0; y < h; y += 7) { x.fillRect(u - 7, y, 1.5, 4); x.fillRect(u + 5.5, y, 1.5, 4); } }
        for (let k = 0; k < 6; k++) if (k !== 0 && k !== 5) { x.fillStyle = 'rgba(0,0,0,0.45)'; x.beginPath(); x.ellipse((k + 0.5) / 6 * w, h * 0.3, 4, 6, 0, 0, TAU); x.fill(); }
        x.fillStyle = 'rgba(0,0,0,0.18)'; for (let u = 0; u < w; u += 7) x.fillRect(u, h * 0.93, 4, 1.5); }));
      capT.wrapS = THREE.RepeatWrapping;
      const crown = sheet(CN, CT, (u, v, p) => { const i = Math.round(u * CN), phi = u * TAU, e = E[i] + (PI / 2 - E[i]) * (1 - (1 - v) ** 1.15); crownP(dirOf(phi, e, d), p); });
      const cm = solo(crown, head, { color: o.cap, map: capT, roughness: 0.85 });
      cm.name = 'crown';
      add(head, 'cloth', ball(0.011, 12, 6), o.cap, M4(0, crownP(V3(0, 1, 0), q).y, 0, 0, 0, 0, 1, 0.5, 1));
      const rim = []; for (let i = 0; i < CN; i++) { const phi = i / CN * TAU; crownP(dirOf(phi, E[i], d), q, 0.0006); rim.push(q.clone()); }
      add(head, 'cloth', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 88, 0.0028, 6, true), dk(o.cap, 0.8));
      // brim: rooted under the front edge, curved down at the sides, tipped down a little
      const BW = 1.25, ob = V3(0, 0, 0);
      const brimAt = (u, s, side, p) => { const phi = u * BW, i = Math.round(((phi / TAU) % 1 + 1) % 1 * CN); crownP(dirOf(phi, E[i] + 0.012, d), p, -0.004);
        const a = u * PI / 2; ob.set(0.108 * Math.sin(a), p.y, 0.036 + 0.15 * Math.cos(a)); const L = Math.hypot(ob.x - p.x, ob.z - p.z) * s;
        p.x += (ob.x - p.x) * s; p.z += (ob.z - p.z) * s; p.y += -0.2 * L - 0.022 * s * u * u + side * 0.0024; return p; };
      const brimTop = sheet(20, 5, (u, v, p) => brimAt(1 - u * 2, v, 1, p)), brimBot = sheet(20, 5, (u, v, p) => brimAt(u * 2 - 1, v, -1, p));
      add(head, 'cloth', brimTop, o.cap); add(head, 'cloth', brimBot, dk(o.cap, 0.7));
      const lip = []; for (let i = 0; i <= 24; i++) lip.push(brimAt(i / 12 - 1, 1, 0, V3(0, 0, 0)));
      add(head, 'cloth', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lip), 40, 0.0026, 6, false), o.cap);
      if (o.capText) {
        // big bold letters on the front panel, on a patch that follows the crown
        const ct = K.tex(512, 160, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = '900 132px Nunito, "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
          x.lineJoin = 'round'; x.lineWidth = 10; x.strokeStyle = 'rgba(0,0,0,0.55)'; x.strokeText(o.capText, w / 2, h * 0.55); x.fillStyle = '#ffffff'; x.fillText(o.capText, w / 2, h * 0.55); });
        const tw = 0.6, txt = sheet(16, 6, (u, v, p) => { const phi = -tw + 2 * tw * u, e0 = crownE(phi) + 0.06; crownP(dirOf(phi, e0 + 0.36 * v, d), p, 0.0012); });
        const tm = solo(txt, head, { map: ct, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
        tm.castShadow = false;
      }
      if (o.glasses) {
        // safety glasses parked up on the front of the cap, arms along its sides
        const gl = K.grp(head); gl.rotation.x = -0.45; specs(gl, 1.04, 0.104, 0.05);
      }
    } else add(head, 'hair', weld(new THREE.SphereGeometry(0.112, 24, 10, 0, TAU, 0, PI / 2.2)), o.hair || 0x3a2a1e, M4(0, 0.02, -0.01));
    if (o.eyeGlasses) specs(head, 1, 0.0965, 0.11);
    // ---- arms: shoulder, sleeve, elbow, forearm, cuff, hand with fingers and a thumb
    const arms = [-1, 1].map(sd => {
      const sh = K.grp(up, 0.205 * sd, 0.53, 0); sh.rotation.z = 0.07 * sd;
      add(sh, 'cloth', ball(0.059, 18, 12), SC, M4(0, -0.013, 0, 0, 0, 0, 1, 0.8, 0.95));
      add(sh, 'cloth', limb(0.052, 0.049, 0.025, -0.33, o.button ? null : [[-0.12, 0.003, 0.06]]), SC);
      const el = K.grp(sh, 0, -0.3, 0);
      add(el, 'cloth', ball(0.0525, 16, 12), SC);
      add(el, 'cloth', limb(0.047, 0.045, 0.035, -0.235, o.button ? null : [[-0.17, 0.006, 0.03]]), SC);
      add(el, 'cloth', limb(o.button ? 0.05 : 0.046, o.button ? 0.05 : 0.044, -0.215, -0.262, null, 20), o.button ? SC : SD);
      if (o.button) add(el, 'shiny', ball(0.0045, 8, 6), 0xe8e6df, M4(0, -0.24, 0.05, 0, 0, 0, 1, 1, 0.5));
      const HC = o.glove || (o.hands ? SK : 0x3a3a3a);
      add(el, 'skin', limb(0.031, 0.029, -0.25, -0.285, null, 14), HC);
      // the palm faces the leg, the back of the hand faces out
      const pr = [0.017, 0.044, 0.038], pc = [0, -0.305, 0.004];
      add(el, 'skin', ball(1, 16, 12), HC, M4(pc[0], pc[1], pc[2], 0, 0, 0, pr[0], pr[1], pr[2]));
      for (let f = 0; f < 4; f++) { const fz = -0.021 + f * 0.0142, L = [0.029, 0.036, 0.039, 0.035][f]; add(el, 'skin', limb(0.0078, 0.0068, 0, -L, null, 8, 3), HC, M4(-0.003 * sd, -0.335 + (f === 0 || f === 3 ? 0.004 : 0), fz, 0, 0, -0.32 * sd)); }
      const restTh = [limb(0.0092, 0.0078, 0, -0.036, null, 8, 3), M4(-0.006 * sd, -0.286, 0.033, -0.55, 0, -0.25 * sd)];
      let th = null;
      if (o.thumbs) {
        // the thumb that comes out for thumbs up and thumbs down; it points along the hand's +z
        th = solo(K.CAP(0.0105, 0.032, 12).rotateX(PI / 2), el, { color: SK, roughness: 0.58 }, V3(0, -0.296, 0.042)); th.visible = false;
        th.userData.rest = solo(restTh[0], el, { color: SK, roughness: 0.58 }); th.userData.rest.applyMatrix4(restTh[1]);
      } else add(el, 'skin', restTh[0], HC, restTh[1]);
      if (o.hairyHands) {
        // hairy hands: short dark strands on the back of the hand and the wrist, combed down toward the fingers
        let z = 11 + (sd > 0 ? 5 : 0); const r = () => (z = (z * 16807) % 2147483647) / 2147483647, upv = V3(0, 1, 0), dn = V3(0, -1, 0);
        for (let n = 0, made = 0; n < 1600 && made < 110; n++) {
          const u = r() * 2 - 1, ph = r() * TAU, k = Math.sqrt(1 - u * u), nrm = V3(k * Math.cos(ph), u, k * Math.sin(ph));
          if (nrm.x * sd < 0.25 || nrm.y < -0.75 || nrm.y > 0.8) continue;
          const pnt = V3(pc[0] + nrm.x * pr[0], pc[1] + nrm.y * pr[1], pc[2] + nrm.z * pr[2]);
          const nw = V3(nrm.x / pr[0], nrm.y / pr[1], nrm.z / pr[2]).normalize(), tg = dn.clone().addScaledVector(nw, nw.y).normalize();
          const ax = tg.multiplyScalar(0.97).addScaledVector(nw, 0.2).normalize(), L2 = 0.004 + r() * 0.003;
          add(el, 'hair', new THREE.CylinderGeometry(0.0003, 0.0007, L2, 3), o.hairyHands, new THREE.Matrix4().compose(pnt.addScaledVector(ax, L2 * 0.42), new THREE.Quaternion().setFromUnitVectors(upv, ax), V3(1, 1, 1)));
          made++;
        }
      }
      return { sh, el, th };
    });
    if (o.backpack) {
      // backpack: a rounded bag, a front pocket with a zip, straps over the shoulders
      const BP = o.backpack;
      add(up, 'cloth', K.RB(0.27, 0.37, 0.13, 0.05), BP, M4(0, 0.33, -0.175));
      add(up, 'cloth', K.RB(0.2, 0.13, 0.05, 0.025), BP, M4(0, 0.235, -0.252));
      add(up, 'metal', K.RB(0.12, 0.006, 0.004, 0.002), 0x3a3d42, M4(0, 0.29, -0.278));
      [-1, 1].forEach(sd => {
        const x = 0.088 * sd, pts = [];
        for (let i = 0; i <= 14; i++) { const a = -1.1 + i / 14 * 3.7, dir = V3(0, Math.sin(a), Math.cos(a)), c = V3(x, 0.42, -0.02), p = c.clone();
          for (let t = 0; t < 0.3; t += 0.002) { p.copy(c).addScaledVector(dir, t); if (!inBody(p)) break; }
          p.addScaledVector(dir, 0.007); pts.push(p); }
        const curve = new THREE.CatmullRomCurve3(pts), ribbon = sheet(1, 28, (u, v, p) => { const t = v, c = curve.getPoint(t), tg = curve.getTangent(t); const side = V3(1, 0, 0).sub(tg.clone().multiplyScalar(tg.x)).normalize(); p.copy(c).addScaledVector(side, (u - 0.5) * 0.042); });
        add(up, 'cloth', ribbon, BP);
      });
    }
    let walkie = null;
    if (o.walkie) {
      // two-way radio: one clipped on the belt, one in the right hand for radio calls (only one shows at a time)
      const radio = (par2) => { const rg = K.grp(par2); const R = [];
        R.push(['shoe', K.RB(0.055, 0.11, 0.032, 0.008), 0x1b1d20, null]); R.push(['shoe', K.C(0.006, 0.008, 0.08, 10), 0x111214, M4(0.016, 0.09, 0)]);
        R.push(['shiny', K.C(0.008, 0.008, 0.012, 10), 0xd23b2b, M4(-0.014, 0.06, 0)]);
        R.forEach(([k, gg, c, m]) => add(rg, k, gg, c, m));
        const scr = solo(K.RB(0.034, 0.03, 0.004, 0.002), rg, { color: 0x3c8a3a, emissive: 0x3c8a3a, emissiveIntensity: 0.4 }, V3(0, 0.025, 0.017)); scr.material.emissive.convertSRGBToLinear(); scr.castShadow = false;
        return rg; };
      const belt = radio(root); belt.position.set(-0.17 * lr, 0.97, 0.06); belt.rotation.y = -0.6;
      const hand = radio(arms[0].el); hand.position.set(0, -0.33, 0.03); hand.rotation.x = PI; hand.visible = false;
      walkie = { belt, hand };
    }
    // bake: one mesh per joint and material
    BK.forEach((e, bone) => Object.keys(e).forEach(kind => { const m = new THREE.Mesh(bakeGeo(e[kind]), MAT[kind]); m.castShadow = kind !== 'hair' || bone === head; m.receiveShadow = true; bone.add(m); }));
    if (o.build) { g.scale.setScalar(o.build.h || 1); torso.scale.set(o.build.w || 1, 1, o.build.d || o.build.w || 1); arms.forEach(A => { A.sh.position.x *= o.build.w || 1; }); }
    return { g, root, legs, up, torso, head, arms, tool: null, walkie };
  };
  // a: {x, z, ry, v, phase, reach, work, carry}
  K.poseHuman = function (H, a, t) {
    H.g.position.set(a.x, 0, a.z); H.g.rotation.y = a.ry;
    const w = ease(a.v / 0.35), r = ease(a.reach || 0), ths = [0, 0]; let drop = null;
    [a.phase, a.phase + PI].forEach((ph, i) => {
      const p = gait(ph, w), L = H.legs[i], th = Math.asin(clamp(p.xf / LA, -0.95, 0.95)); ths[i] = th;
      L.hip.rotation.x = -th - 0.42 * p.lift; L.knee.rotation.x = 0.04 + 1.05 * p.lift; L.ank.rotation.x = -(L.hip.rotation.x + L.knee.rotation.x) - 0.18 * p.lift;
      if (p.st) { const d = LA * (1 - Math.cos(th)); drop = drop == null ? d : Math.min(drop, d); }
    });
    H.root.position.y = -(drop || 0) * 0.75;
    let aL = -ths[1] * 0.9, aR = -ths[0] * 0.9, eL = -0.15 - 0.5 * Math.max(0, ths[1]), eR = -0.15 - 0.5 * Math.max(0, ths[0]);
    if (a.hold) { aL = -0.55; eL = -1.1; }
    const work = a.work ? 0.5 + 0.5 * Math.sin(t * 2.4) : 0, rr = Math.max(r * (a.work ? 0.6 : 1), 0) + work * 0.35;
    aL += (-1.2 - aL) * rr; aR += (-1.05 - aR) * rr; eL += (-0.55 - eL) * rr; eR += (-0.7 - eR) * rr;
    // wave: right arm up and out, forearm swinging
    const wv = ease(a.wave || 0);
    aL *= 1 - wv; eL += (-0.25 - eL) * wv;
    H.arms[0].sh.rotation.z = -0.07 - 2.55 * wv; H.arms[0].el.rotation.z = -wv * (0.35 + 0.45 * Math.sin(t * 11));
    H.arms[0].sh.rotation.x = aL; H.arms[1].sh.rotation.x = aR; H.arms[0].el.rotation.x = eL; H.arms[1].el.rotation.x = eR;
    H.up.rotation.x = 0.03 + 0.22 * rr + 0.05 * w; H.up.rotation.y = (ths[0] - ths[1]) * 0.25;
    H.torso.scale.y = 1 + 0.012 * Math.sin(t * 1.8 + a.x * 3);
    H.head.rotation.y = (1 - w) * (1 - rr) * 0.38 * Math.sin(t * 0.45 + a.z * 2) + (a.look || 0); H.head.rotation.x = -0.04 + 0.18 * rr + (a.nod || 0);
  };

  // ---------- labels: placed by priority then distance. Each tries 8 spots around its point (then two further out)
  // and keeps the spot it had last frame if it still fits. A label that moved off its point gets a leader line.
  // Nothing goes over another label, off the view, or over anything marked .lblAvoid (control strip, tooltip, part card).
  K.LBL = [];
  K.addLbl = function (box, t, f, pri) { const d = document.createElement('div'); d.className = 'lbl'; d.textContent = t; d.style.display = 'none'; box.appendChild(d); K.LBL.push({ d, f, pri: pri || 1, box }); };
  const SPOTS = (x, y, w, h) => { const g = 7, q = 5; return [
    [x - w / 2, y - h - g], [x + q, y - h - q], [x - w - q, y - h - q], [x + g, y - h / 2], [x - w - g, y - h / 2],
    [x - w / 2, y + g], [x + q, y + q], [x - w - q, y + q], [x - w / 2, y - 2 * h - 3 * g], [x - w / 2, y + h + 3 * g]]; };
  let leadSvg = null;
  K.drawLabels = function (stg, on) {
    if (!on) return;
    const w = stg.clientWidth, h = stg.clientHeight, cand = [], placed = [], cam = K.camera, sr = stg.getBoundingClientRect();
    stg.querySelectorAll('.lblAvoid').forEach(e => { if (e.hidden || !e.offsetParent) return; const r = e.getBoundingClientRect(); placed.push({ x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height }); });
    if (!leadSvg && K.LBL.length) { leadSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); leadSvg.setAttribute('class', 'leads'); K.LBL[0].box.prepend(leadSvg); }
    const lines = [], far = Math.max(30, K.cam.cur.r * 1.5);
    K.LBL.forEach(l => {
      const p = l.f(); if (!p) { l.d.style.display = 'none'; return; }
      const d = p.distanceTo(cam.position), v = p.clone().project(cam);
      if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && d < far) cand.push({ l, x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h, d }); else l.d.style.display = 'none';
    });
    cand.sort((a, b) => b.l.pri - a.l.pri || a.d - b.d);
    const free = b => !placed.some(q => b.x < q.x + q.w + 3 && q.x < b.x + b.w + 3 && b.y < q.y + q.h + 2 && q.y < b.y + b.h + 2);
    for (const c of cand) {
      const l = c.l; if (!l.w) { l.d.style.display = ''; l.w = l.d.offsetWidth; l.h = l.d.offsetHeight; }
      const S = SPOTS(c.x, c.y, l.w, l.h), order = l.last != null ? [l.last, ...S.keys()] : [...S.keys()];
      let ok = null, k0 = -1;
      for (const k of order) {
        const b = { x: S[k][0], y: S[k][1], w: l.w, h: l.h };
        if (b.x < 2 || b.y < 2 || b.x + b.w > w - 2 || b.y + b.h > h - 2) continue;
        if (free(b)) { ok = b; k0 = k; break; }
      }
      if (!ok) { l.d.style.display = 'none'; l.last = null; continue; }
      placed.push(ok); l.last = k0; l.d.style.display = ''; l.d.style.left = ok.x.toFixed(1) + 'px'; l.d.style.top = ok.y.toFixed(1) + 'px';
      // leader from the point to the nearest edge of the label
      const ex = clamp(c.x, ok.x, ok.x + ok.w), ey = clamp(c.y, ok.y, ok.y + ok.h);
      if (Math.hypot(ex - c.x, ey - c.y) > 9) lines.push(`M${c.x.toFixed(1)} ${c.y.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
      lines.push(`M${(c.x - 2).toFixed(1)} ${c.y.toFixed(1)}a2 2 0 1 0 4 0a2 2 0 1 0 -4 0`);
    }
    if (leadSvg) { leadSvg.style.display = ''; leadSvg.innerHTML = lines.length ? `<path d="${lines.join('')}"/>` : ''; }
  };
  K.hideLabels = () => { K.LBL.forEach(l => { l.d.style.display = 'none'; l.last = null; }); if (leadSvg) leadSvg.style.display = 'none'; };
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) document.fonts.ready.then(() => K.LBL.forEach(l => { l.w = 0; }));

  // ---------- orbit camera: drag turns, right drag or shift drag pans, pinch or ctrl+scroll zooms ----------
  K.cam = { cur: null, goal: null, rate: 6 };
  K.setGoal = function (c, snap) {
    const g = { r: c.r, th: c.th, ph: c.ph, t: c.t.clone() };
    K.cam.goal = g; if (snap || !K.cam.cur) K.cam.cur = { r: g.r, th: g.th, ph: g.ph, t: g.t.clone() };
    else { const d = angd(g.th, K.cam.cur.th); K.cam.goal.th = K.cam.cur.th + d; }
  };
  K.camUpdate = function (dt) {
    const s = K.cam, k = 1 - Math.exp(-dt * (s.rate || 6)), c = s.cur, g = s.goal;
    c.t.lerp(g.t, k); c.r += (g.r - c.r) * k; c.th += (g.th - c.th) * k; c.ph += (g.ph - c.ph) * k;
    const cam = K.camera;
    cam.position.set(c.t.x + c.r * Math.sin(c.ph) * Math.sin(c.th), c.t.y + c.r * Math.cos(c.ph), c.t.z + c.r * Math.sin(c.ph) * Math.cos(c.th));
    cam.lookAt(c.t);
  };
  K.zoomBy = k => { const g = K.cam.goal; g.r = clamp(g.r * k, Math.min(0.8, g.r), 34); };
  K.controls = function (o) {
    const cv = o.canvas, ROT = 0.0045, ptr = new Map(); let pinch = 0, mid = null, downAt = null, panning = false;
    const pan = (dx, dy) => {
      const g = K.cam.goal, s = g.r * 0.0016, th = K.cam.cur.th;
      const rx = Math.cos(th), rz = -Math.sin(th), fx = -Math.sin(th), fz = -Math.cos(th);
      g.t.x += (-dx * rx + dy * fx) * s; g.t.z += (-dx * rz + dy * fz) * s;
      g.t.x = clamp(g.t.x, -13, 11); g.t.z = clamp(g.t.z, -7, 7);
      o.onPan && o.onPan();
    };
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); o.onUser && o.onUser();
      downAt = ptr.size === 1 ? { x: e.clientX, y: e.clientY } : null; panning = e.button === 2 || e.shiftKey;
      if (ptr.size === 2) { const [a, b] = [...ptr.values()]; mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
      o.tip.hidden = true;
    });
    cv.addEventListener('pointermove', e => {
      if (!ptr.has(e.pointerId)) { if (e.pointerType !== 'touch') o.hover(e.clientX, e.clientY); return; }
      const p = ptr.get(e.pointerId), g = K.cam.goal, dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (ptr.size === 1) {
        if (panning) pan(dx, dy);
        else {
          g.th -= dx * ROT; g.ph = clamp(g.ph - dy * ROT, 0.03, 1.52);
          if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) >= 6) o.onTurn && o.onTurn(); // a real drag, not a shaky click
        }
      }
      p.x = e.clientX; p.y = e.clientY;
      if (ptr.size === 2) {
        const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (pinch) g.r = clamp(g.r * pinch / d, Math.min(0.8, g.r), 30);
        if (mid) pan(m.x - mid.x, m.y - mid.y);
        pinch = d; mid = m;
      }
    });
    const up = e => {
      if (downAt && ptr.size === 1 && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 6 && !panning) o.pick(e.clientX, e.clientY, e.pointerType);
      downAt = null; ptr.delete(e.pointerId); pinch = 0; mid = null; panning = false;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', e => { downAt = null; ptr.delete(e.pointerId); pinch = 0; mid = null; });
    cv.addEventListener('pointerleave', () => { if (!ptr.size) o.tip.hidden = true; });
    let zhT = 0;
    if (/Mac|iPhone|iPad/.test(navigator.platform || '')) o.zhint.textContent = 'Pinch, or hold Ctrl or ⌘ and scroll, to zoom';
    cv.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) { o.zhint.classList.add('show'); clearTimeout(zhT); zhT = setTimeout(() => o.zhint.classList.remove('show'), 1400); return; }
      e.preventDefault(); o.onUser && o.onUser(); const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1); K.zoomBy(Math.exp(clamp(d, -60, 60) * 0.006));
    }, { passive: false });
    let gs0 = null;
    cv.addEventListener('gesturestart', e => { e.preventDefault(); gs0 = K.cam.goal.r; });
    cv.addEventListener('gesturechange', e => { e.preventDefault(); if (gs0 != null && ptr.size < 2) K.cam.goal.r = clamp(gs0 / (e.scale || 1), 0.8, 30); });
    cv.addEventListener('gestureend', e => { e.preventDefault(); gs0 = null; });
  };
})(typeof window !== 'undefined' ? window : globalThis);
