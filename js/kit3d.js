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
  K.human = function (par, o) {
    const { mk, CAP, SPH, RB, C } = K, BXs = K.BX;
    const g = K.grp(par); K.lb(g, o.t, o.s, o.key);
    const suit = { roughness: 0.85, metalness: 0 }, skin = { roughness: 0.65, metalness: 0 }, SK = o.skin || 0xd9a07c;
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: K.blobT, transparent: true, depthWrite: false })); blob.position.y = 0.006; g.add(blob);
    const root = K.grp(g);
    const legs = [-1, 1].map(sd => {
      const hip = K.grp(root, 0.095 * sd, 0.93, 0);
      const lr = o.legR || 1; // round 5: baggy work pants are just fatter leg tubes with a cargo pocket
      mk(CAP(0.078 * lr, 0.29), o.pants || o.suit, hip, V3(0, -0.22, 0), suit);
      if (o.cargo) mk(RB(0.03, 0.13, 0.12, 0.012), o.pants, hip, V3(0.075 * lr * sd, -0.27, 0.005), suit);
      const knee = K.grp(hip, 0, -0.45, 0);
      mk(SPH(0.066 * lr, 20), o.pants || o.suit, knee, null, suit); mk(CAP(0.062 * lr, 0.26), o.pants || o.suit, knee, V3(0, -0.2, 0), suit);
      if (lr > 1) mk(C(0.064 * lr, 0.07 * lr, 0.07, 20), o.pants, knee, V3(0, -0.36, 0), suit);
      const ank = K.grp(knee, 0, -0.4, 0);
      mk(RB(0.115, 0.09, 0.27, 0.04), o.shoes || 0x2a211b, ank, V3(0, -0.035, 0.05), { roughness: 0.7 });
      if (o.shoes && !o.boots) mk(RB(0.118, 0.025, 0.272, 0.01), 0xe8e8e4, ank, V3(0, -0.068, 0.05), { roughness: 0.6 });
      if (o.boots) { mk(RB(0.12, 0.022, 0.276, 0.008), 0x2a1d14, ank, V3(0, -0.07, 0.05), { roughness: 0.8 }); mk(C(0.06, 0.062, 0.09, 16), o.shoes, ank, V3(0, 0.02, 0), { roughness: 0.7 }); }
      return { hip, knee, ank };
    });
    mk(RB(0.3 * (o.legR || 1), 0.17, 0.21 * (o.legR || 1), 0.07), o.pants || o.suit, root, V3(0, 0.97, 0), suit);
    if (o.belt) mk(C(0.155 * (o.legR || 1), 0.155 * (o.legR || 1), 0.035, 28), o.belt, root, V3(0, 1.035, 0), { roughness: 0.5 }).scale.set(1, 1, 0.72);
    const up = K.grp(root, 0, 0.98, 0), torso = K.grp(up);
    const tp = [[0.001, -0.02], [0.15, 0], [0.145, 0.08], [0.14, 0.18], [0.165, 0.32], [0.18, 0.44], [0.175, 0.52], [0.14, 0.58], [0.07, 0.62], [0.001, 0.63]].map(([r, y]) => new THREE.Vector2(r, y));
    const tg = new THREE.LatheGeometry(tp, 32); tg.scale(1, 1, 0.62); mk(tg, o.suit, torso, null, suit);
    if (o.button) {
      // button-up work shirt: collar, a placket down the front with buttons, a chest pocket on the right
      const dk = new THREE.Color(o.suit).multiplyScalar(0.82).getHex();
      mk(RB(0.034, 0.5, 0.012, 0.005), dk, torso, V3(0, 0.33, 0.104), suit).rotation.x = -0.04;
      for (let i = 0; i < 5; i++) mk(C(0.007, 0.007, 0.004, 10).rotateX(PI / 2), 0xe8e6df, torso, V3(0, 0.15 + i * 0.1, 0.112 + (i > 2 ? -0.004 * (i - 2) : 0)), { roughness: 0.4 });
      [-1, 1].forEach(sd => { const c = mk(RB(0.085, 0.012, 0.05, 0.005), o.suit, torso, V3(0.045 * sd, 0.6, 0.065), suit); c.rotation.set(-0.5, -0.5 * sd, 0.35 * sd); });
      const pk = mk(RB(0.07, 0.075, 0.01, 0.006), dk, torso, V3(-0.075, 0.43, 0.1), suit); pk.rotation.y = -0.28;
      mk(RB(0.074, 0.022, 0.012, 0.004), o.suit, torso, V3(-0.075, 0.468, 0.103), suit).rotation.y = -0.28;
    }
    if (o.logo) {
      // RUFF logo on the left chest, cut to follow the curve of the shirt
      const lt = K.tex(256, 112, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = '900 72px Nunito, "Segoe UI", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = o.logo.fg; x.fillText('RUFF', w / 2, h * 0.44); x.fillStyle = o.logo.bar || '#93d91f'; x.fillRect(w * 0.16, h * 0.8, w * 0.68, h * 0.09); });
      const lg = mk(new THREE.PlaneGeometry(0.075, 0.033), 0xffffff, torso, V3(0.078, 0.47, 0.103), { map: lt, transparent: true, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
      lg.rotation.y = 0.3; lg.castShadow = false;
    }
    if (o.vest) {
      const vp = [[0.156, 0.1], [0.15, 0.2], [0.172, 0.32], [0.188, 0.44], [0.184, 0.5]].map(([r, y]) => new THREE.Vector2(r, y));
      const vg = new THREE.LatheGeometry(vp, 32); vg.scale(1, 1, 0.66); mk(vg, o.vest, torso, null, { roughness: 0.6, side: THREE.DoubleSide, emissive: o.vest, emissiveIntensity: 0.06 });
      [[0.2, 0.154], [0.37, 0.181]].forEach(([y, r]) => { const t = new THREE.CylinderGeometry(r, r, 0.032, 32, 1, true); t.scale(1, 1, 0.67); mk(t, 0xdfe6e8, torso, V3(0, y, 0), { metalness: 0.15, roughness: 0.3, emissive: 0x262626, side: THREE.DoubleSide }); });
    }
    mk(C(0.048, 0.054, 0.1, 20), SK, up, V3(0, 0.645, 0), skin);
    const head = K.grp(up, 0, 0.75, 0);
    mk(SPH(0.105), SK, head, null, skin).scale.set(0.92, 1.1, 1.0);
    const nose = mk(CAP(0.014, 0.025, 12), SK, head, V3(0, -0.01, 0.1), skin); nose.rotation.x = 0.35;
    [-1, 1].forEach(sd => { mk(SPH(0.024, 12), SK, head, V3(0.098 * sd, 0, 0), skin).scale.set(0.45, 1, 0.8); });
    if (!o.cap) mk(RB(0.17, 0.036, 0.03, 0.013), 0x1d2a33, head, V3(0, 0.018, 0.09), { metalness: 0.6, roughness: 0.12 });
    else [-1, 1].forEach(sd => mk(SPH(0.012, 10), 0x1b1410, head, V3(0.036 * sd, 0.022, 0.094), { roughness: 0.3 }));
    if (o.eyeGlasses) {
      // safety glasses worn on the face: a clear wraparound lens, black top bar, arms back over the ears
      const lens = mk(new THREE.CylinderGeometry(0.118, 0.118, 0.042, 24, 1, true, -0.95, 1.9), 0x9cc8e0, head, V3(0, 0.02, -0.005), { transparent: true, opacity: 0.24, roughness: 0.15, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
      lens.scale.set(0.94, 1, 1); lens.castShadow = false;
      mk(new THREE.CylinderGeometry(0.12, 0.12, 0.009, 24, 1, true, -0.98, 1.96), 0x18191b, head, V3(0, 0.042, -0.005), { roughness: 0.4, side: THREE.DoubleSide }).scale.set(0.94, 1, 1);
      [-1, 1].forEach(sd => mk(BXs(0.006, 0.008, 0.1), 0x18191b, head, V3(0.1 * sd, 0.035, -0.045), { roughness: 0.4 }));
    }
    if (o.hair2) {
      // short hair showing under the cap at the sides and back, with sideburns
      const HS = []; for (let i = 0; i < 30; i++) { const a = -PI * 0.62 + (i / 29) * PI * 1.24, y = -0.008 + (i % 2) * 0.026, r = 0.1; HS.push([SPH(0.022, 8), K.at(Math.sin(a) * r * 0.93, y, -Math.cos(a) * r)]); }
      [-1, 1].forEach(sd => HS.push([SPH(0.02, 8), K.at(0.092 * sd, -0.03, 0.02)]));
      K.merged(HS, o.hair2, head, { roughness: 0.95 });
    }
    if (o.beard) {
      // thick stubble (round 6, cut down from a full beard): a speckled shell hugging the jaw, chin and upper lip
      if (!K.stubT) K.stubT = K.tex(256, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,0.78)'; x.fillRect(0, 0, w, h);
        let z = 7; const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 2600; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.95)' : 'rgba(180,180,180,0.9)'; x.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); }
        for (let i = 0; i < 900; i++) { x.clearRect(r() * w, r() * h, 1.2, 1.2); } });
      const bm = { map: K.stubT, transparent: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 };
      const sh = mk(new THREE.SphereGeometry(0.105, 28, 12, PI / 2 - 1.74, 3.48, PI * 0.57, PI * 0.4), o.beard, head, V3(0, 0, 0.002), bm);
      sh.scale.set(0.92 * 1.028, 1.1 * 1.012, 1.035); sh.castShadow = false;
      const mu = mk(SPH(0.03, 14), o.beard, head, V3(0, -0.034, 0.1), Object.assign({}, bm, { polygonOffsetFactor: -2 })); mu.scale.set(1.35, 0.3, 0.42); mu.castShadow = false;
      mk(SPH(0.012, 8), 0x8a4a3c, head, V3(0, -0.052, 0.104), { roughness: 0.6, metalness: 0 }).scale.set(1.6, 0.45, 0.5);
    }
    if (o.curls) {
      // short dark curls showing under the cap at the sides and back
      const CL = []; for (let i = 0; i < 26; i++) { const a = -PI * 0.7 + (i / 25) * PI * 1.4, y = -0.005 + (i % 3) * 0.028, r = 0.1 + (i % 2) * 0.008; CL.push([SPH(0.026 + (i % 4) * 0.003, 10), K.at(Math.sin(a) * r, y, -Math.cos(a) * r * 0.95)]); }
      K.merged(CL, o.curls, head, { roughness: 0.95 });
    }
    if (o.cap) {
      // ball cap, brim forward, safety glasses parked on top
      mk(new THREE.SphereGeometry(0.112, 32, 16, 0, TAU, 0, PI / 2), o.cap, head, V3(0, 0.03, 0), { roughness: 0.75 }).scale.set(1, 0.85, 1.06);
      mk(C(0.113, 0.113, 0.02, 32), o.cap, head, V3(0, 0.035, 0), { roughness: 0.75 }).scale.set(1, 1, 1.06);
      const brim = mk(RB(0.17, 0.012, 0.11, 0.005), o.cap, head, V3(0, 0.04, 0.135), { roughness: 0.75 }); brim.rotation.x = 0.12;
      mk(SPH(0.012, 8), o.cap, head, V3(0, 0.125, 0), { roughness: 0.75 });
      if (o.capText) {
        // bold white letters on the front of the crown, on a band shaped to the curve of the cap
        const ct = K.tex(512, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = '900 104px Nunito, "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.fillText(o.capText, w / 2, h * 0.54); });
        // the band hugs the crown: each vertex is pushed out to the cap's own curve plus a hair
        const bg = new THREE.CylinderGeometry(0.1, 0.1, 0.042, 24, 4, true, -0.62, 1.24), bp = bg.attributes.position;
        for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) + 0.066, n = (y - 0.03) / (0.85 * 0.112), r = 0.112 * Math.sqrt(Math.max(0, 1 - n * n)) + 0.0018, x = bp.getX(i), z = bp.getZ(i), l = Math.hypot(x, z) || 1; bp.setXYZ(i, x / l * r, bp.getY(i), z / l * r * 1.06); }
        bg.computeVertexNormals();
        const band = mk(bg, 0xffffff, head, V3(0, 0.066, 0), { map: ct, transparent: true, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
        band.castShadow = false;
      }
      if (o.glasses) {
        const gl = K.grp(head, 0, 0.1, 0.07); gl.rotation.x = -0.55;
        mk(RB(0.16, 0.034, 0.012, 0.01), 0x9fd7ff, gl, null, { transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.2 });
        mk(RB(0.164, 0.008, 0.014, 0.003), 0x18191b, gl, V3(0, 0.019, 0), { roughness: 0.4 });
        [-1, 1].forEach(sd => mk(BXs(0.006, 0.006, 0.12), 0x18191b, gl, V3(0.083 * sd, 0.012, -0.06), { roughness: 0.4 }));
      }
    } else if (o.hat) {
      mk(new THREE.SphereGeometry(0.125, 32, 16, 0, TAU, 0, PI / 2), o.hat, head, V3(0, 0.035, 0), { roughness: 0.35 }).scale.set(1, 0.92, 1.1);
      mk(C(0.138, 0.138, 0.012, 32), o.hat, head, V3(0, 0.035, 0.01), { roughness: 0.35 }).scale.set(1, 1, 1.12);
    } else mk(new THREE.SphereGeometry(0.11, 24, 12, 0, TAU, 0, PI / 2.2), o.hair || 0x3a2a1e, head, V3(0, 0.02, -0.01), { roughness: 0.9 });
    const arms = [-1, 1].map(sd => {
      const sh = K.grp(up, 0.205 * sd, 0.53, 0); sh.rotation.z = 0.07 * sd;
      mk(SPH(0.068, 20), o.suit, sh, null, suit); mk(CAP(0.052, 0.2), o.suit, sh, V3(0, -0.15, 0), suit);
      const el = K.grp(sh, 0, -0.3, 0);
      mk(CAP(0.045, 0.19), o.suit, el, V3(0, -0.14, 0), suit);
      mk(SPH(0.047, 16), o.glove || (o.hands ? SK : 0x3a3a3a), el, V3(0, -0.3, 0.005), { roughness: 0.8 }).scale.set(0.8, 1.15, 0.62);
      // a thumb that only shows for thumbs up and thumbs down; it points along the hand's +z
      const th = o.thumbs ? mk(CAP(0.015, 0.035, 10).rotateX(PI / 2), SK, el, V3(0.0, -0.29, 0.045), skin) : null;
      if (th) th.visible = false;
      if (o.hairyHands) {
        // hairy hands (round 6): short dark strands on the back and outer side of the hand
        const HH = []; let z = 11 + (sd > 0 ? 5 : 0); const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
        const up = V3(0, 1, 0);
        for (let n = 0; n < 400 && HH.length < 46; n++) {
          const u = r() * 2 - 1, ph = r() * TAU, q = Math.sqrt(1 - u * u), nrm = V3(q * Math.cos(ph), u, q * Math.sin(ph));
          if (!(nrm.x * sd > 0.1 || nrm.z < -0.25) || nrm.y < -0.6 || nrm.y > 0.75) continue;
          // strands lie almost flat, combed down the hand toward the fingers
          const pnt = V3(nrm.x * 0.047 * 0.8, -0.3 + nrm.y * 0.047 * 1.15, 0.005 + nrm.z * 0.047 * 0.62);
          const nw = V3(nrm.x / 0.8, nrm.y / 1.15, nrm.z / 0.62).normalize(), down = V3(0, -1, 0), tg = down.sub(nw.clone().multiplyScalar(-nw.y)).normalize();
          const ax = tg.multiplyScalar(0.93).add(nw.clone().multiplyScalar(0.36)).normalize(), L2 = 0.009 + r() * 0.004;
          HH.push([new THREE.CylinderGeometry(0.0009, 0.0015, L2, 3), new THREE.Matrix4().compose(pnt.add(ax.clone().multiplyScalar(L2 * 0.42)), new THREE.Quaternion().setFromUnitVectors(up, ax), V3(1, 1, 1))]);
        }
        K.merged(HH, o.hairyHands, el, { roughness: 0.9, metalness: 0 }).castShadow = false;
      }
      if (o.button) mk(C(0.05, 0.05, 0.03, 16), o.suit, el, V3(0, -0.25, 0), suit); // shirt cuff
      return { sh, el, th };
    });
    if (o.backpack) {
      mk(RB(0.27, 0.36, 0.13, 0.05), o.backpack, up, V3(0, 0.33, -0.17), { roughness: 0.8 });
      mk(RB(0.2, 0.12, 0.05, 0.03), o.backpack, up, V3(0, 0.24, -0.245), { roughness: 0.8 });
      mk(RB(0.1, 0.008, 0.004, 0.002), 0x3a3d42, up, V3(0, 0.3, -0.272), { roughness: 0.4, metalness: 0.5 });
      [-1, 1].forEach(sd => { const st = mk(RB(0.04, 0.5, 0.016, 0.006), o.backpack, up, V3(0.085 * sd, 0.36, 0.0), { roughness: 0.8 }); st.scale.set(1, 1, 1); st.position.z = 0.105; st.rotation.x = -0.12;
        mk(RB(0.04, 0.42, 0.016, 0.006), o.backpack, up, V3(0.085 * sd, 0.36, -0.095), { roughness: 0.8 }); });
    }
    let tool = null, walkie = null;
    if (o.tablet) { tool = K.grp(arms[0].el, 0, -0.31, 0.06); mk(RB(0.2, 0.012, 0.14, 0.006), 0x1a1d20, tool, null, { metalness: 0.4 }); tool.rotation.x = -0.9; }
    if (o.walkie) {
      // two-way radio: one clipped on the belt, one in the right hand for radio calls (only one shows at a time)
      const radio = par2 => { const r = K.grp(par2); mk(RB(0.055, 0.11, 0.032, 0.008), 0x1b1d20, r, null, { roughness: 0.5 }); mk(C(0.006, 0.008, 0.08, 8), 0x111214, r, V3(0.016, 0.09, 0)); mk(RB(0.034, 0.03, 0.004, 0.002), 0x3c8a3a, r, V3(0, 0.025, 0.017), { emissive: 0x3c8a3a, emissiveIntensity: 0.4 }); mk(C(0.008, 0.008, 0.012, 10), 0xd23b2b, r, V3(-0.014, 0.06, 0)); return r; };
      const belt = radio(root); belt.position.set(-0.17 * (o.legR || 1), 0.97, 0.06); belt.rotation.y = -0.6;
      const hand = radio(arms[0].el); hand.position.set(0, -0.33, 0.03); hand.rotation.x = PI; hand.visible = false;
      walkie = { belt, hand };
    }
    if (o.build) { g.scale.setScalar(o.build.h || 1); torso.scale.set(o.build.w || 1, 1, o.build.d || o.build.w || 1); arms.forEach((A, i) => { A.sh.position.x *= o.build.w || 1; }); }
    return { g, root, legs, up, torso, head, arms, tool, walkie };
  };
  // ---------- round 8: low-poly people, PS1 style ----------
  // Same joints as K.human (hips, knees, ankles, upper body, head, shoulders, elbows) so every walk, bit, dance and tool still fits.
  // Same clothes and colors as before. Flat-shaded parts with few sides, and tiny pixel textures with no smoothing for the cloth,
  // with the folds and seams painted in, the way old console games did it.
  K.pix = function (w, h, draw, rep) {
    const t = K.tex(w, h, draw); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); return t;
  };
  const hx = (c, f) => { const k = new THREE.Color(c); k.r = Math.min(1, k.r * f + (f > 1 ? 0.012 * (f - 1) * 10 : 0)); k.g = Math.min(1, k.g * f + (f > 1 ? 0.012 * (f - 1) * 10 : 0)); k.b = Math.min(1, k.b * f + (f > 1 ? 0.012 * (f - 1) * 10 : 0)); return '#' + k.getHexString(); };
  // cloth: the base color with pixel noise, plus a pattern per kind. knit = ribbed sweatshirt, twill = work pants, weave = shirt
  K.clothT = function (base, kind, seed) {
    return K.pix(16, 16, (x, w, h) => {
      let z = seed || 7; const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        let f = 1 + (r() - 0.5) * (kind === 'knit' ? 0.12 : 0.08);
        if (kind === 'twill' && (i + j) % 4 === 0) f *= 1.05;
        if (kind === 'weave' && (i % 2 === 0) !== (j % 2 === 0)) f *= 1.03;
        if (kind === 'knit' && i % 2 === 0) f *= 1.08;
        if (j === 0) f *= 0.86; // a fold line every tile
        x.fillStyle = hx(base, f); x.fillRect(i, j, 1, 1);
      }
    });
  };
  K.lowHuman = function (par, o) {
    const { mk } = K, BX = K.BX;
    const F = (extra) => Object.assign({ flatShading: true, roughness: 0.9, metalness: 0 }, extra || {});
    const ICO = (r, d) => new THREE.IcosahedronGeometry(r, d || 0);
    const CY = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s || 6);
    const SK = o.skin || 0xd9a07c, skin = F({ roughness: 0.7 });
    const pantsT = K.clothT(o.pants || o.suit, o.cargo ? 'twill' : 'twill', 11), suitT = K.clothT(o.suit, o.button ? 'weave' : 'knit', 23);
    const P = rep => F({ map: K.rep(pantsT, rep[0], rep[1]) }), S = rep => F({ map: K.rep(suitT, rep[0], rep[1]) });
    const dk = (c, f) => new THREE.Color(c).multiplyScalar(f || 0.78).getHex();
    const g = K.grp(par); K.lb(g, o.t, o.s, o.key);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: K.blobT, transparent: true, depthWrite: false })); blob.position.y = 0.006; g.add(blob);
    const root = K.grp(g), lr = o.legR || 1;
    const legs = [-1, 1].map(sd => {
      const hip = K.grp(root, 0.095 * sd, 0.93, 0);
      mk(CY(0.084 * lr, 0.07 * lr, 0.44), 0xffffff, hip, V3(0, -0.22, 0), P([2, 3]));
      if (o.cargo) mk(BX(0.034, 0.13, 0.12), 0xffffff, hip, V3(0.082 * lr * sd, -0.27, 0.005), P([1, 1]));
      const knee = K.grp(hip, 0, -0.45, 0);
      mk(ICO(0.069 * lr), 0xffffff, knee, null, P([1, 1]));
      mk(CY(0.066 * lr, 0.058 * lr, 0.38), 0xffffff, knee, V3(0, -0.2, 0), P([2, 3]));
      if (lr > 1) mk(CY(0.066 * lr, 0.072 * lr, 0.07), 0xffffff, knee, V3(0, -0.36, 0), P([2, 1]));
      const ank = K.grp(knee, 0, -0.4, 0);
      const sc = o.shoes || 0x2a211b;
      mk(BX(0.112, 0.075, 0.25), sc, ank, V3(0, -0.036, 0.045), F());
      const toe = mk(BX(0.104, 0.05, 0.07), sc, ank, V3(0, -0.032, 0.15), F()); toe.rotation.x = 0.32;
      if (o.boots) { mk(CY(0.062, 0.066, 0.1, 6), sc, ank, V3(0, 0.015, 0), F()); mk(BX(0.12, 0.02, 0.27), 0x2a1d14, ank, V3(0, -0.07, 0.05), F()); }
      else mk(BX(0.118, 0.022, 0.268), 0xe8e8e4, ank, V3(0, -0.069, 0.05), F({ roughness: 0.6 }));
      return { hip, knee, ank };
    });
    mk(BX(0.3 * lr, 0.17, 0.21 * lr), 0xffffff, root, V3(0, 0.97, 0), P([2, 1]));
    if (o.belt) {
      mk(CY(0.157 * lr, 0.157 * lr, 0.036, 8), o.belt, root, V3(0, 1.035, 0), F({ roughness: 0.6 })).scale.set(1, 1, 0.74);
      mk(BX(0.042, 0.03, 0.01), 0xb7a26a, root, V3(0, 1.035, 0.118), F({ metalness: 0.5, roughness: 0.4 }));
    }
    const up = K.grp(root, 0, 0.98, 0), torso = K.grp(up);
    const tp = [[0.001, -0.02], [0.15, 0], [0.145, 0.08], [0.14, 0.18], [0.165, 0.32], [0.18, 0.44], [0.175, 0.52], [0.14, 0.58], [0.07, 0.62], [0.001, 0.63]];
    const lathe = (pts, sc, segs) => { const gg = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * sc, y)), segs || 8); gg.scale(1, 1, 0.62); return gg; };
    mk(lathe(tp, 1), 0xffffff, torso, null, S([4, 3]));
    if (!o.button) {
      // sweatshirt: ribbed waist band, a crew neck and a front pocket
      mk(lathe([[0.152, -0.01], [0.153, 0.07]], 1.03), dk(o.suit, 0.86), torso, null, F());
      mk(CY(0.066, 0.074, 0.04, 8), dk(o.suit, 0.86), torso, V3(0, 0.6, 0), F()).scale.set(1, 1, 0.8);
      const pk = mk(BX(0.17, 0.11, 0.014), 0xffffff, torso, V3(0, 0.13, 0.092), S([1, 1])); pk.rotation.x = 0.06;
      mk(BX(0.17, 0.012, 0.016), dk(o.suit, 0.72), torso, V3(0, 0.185, 0.094), F());
    }
    if (o.button) {
      mk(BX(0.034, 0.5, 0.012), dk(o.suit, 0.82), torso, V3(0, 0.33, 0.104), F()).rotation.x = -0.04;
      for (let i = 0; i < 5; i++) mk(BX(0.012, 0.012, 0.006), 0xe8e6df, torso, V3(0, 0.15 + i * 0.1, 0.112 + (i > 2 ? -0.004 * (i - 2) : 0)), F());
      [-1, 1].forEach(sd => { const c = mk(BX(0.085, 0.012, 0.05), 0xffffff, torso, V3(0.045 * sd, 0.6, 0.065), S([1, 1])); c.rotation.set(-0.5, -0.5 * sd, 0.35 * sd); });
      const pk = mk(BX(0.07, 0.075, 0.01), dk(o.suit, 0.82), torso, V3(-0.075, 0.43, 0.1), F()); pk.rotation.y = -0.28;
      mk(BX(0.074, 0.022, 0.012), o.suit, torso, V3(-0.075, 0.468, 0.103), F()).rotation.y = -0.28;
    }
    if (o.logo) {
      // RUFF on the left chest in chunky pixel letters
      const lt = K.pix(24, 10, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = '900 9px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = o.logo.fg; x.fillText('RUFF', w / 2, 4); x.fillStyle = o.logo.bar || '#93d91f'; x.fillRect(4, 8, 16, 2); });
      const lg = mk(new THREE.PlaneGeometry(0.075, 0.031), 0xffffff, torso, V3(0.078, 0.47, 0.104), { map: lt, transparent: true, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
      lg.rotation.y = 0.3; lg.castShadow = false;
    }
    mk(CY(0.048, 0.055, 0.1, 6), SK, up, V3(0, 0.645, 0), skin);
    const head = K.grp(up, 0, 0.75, 0);
    mk(ICO(0.105, 1), SK, head, null, skin).scale.set(0.92, 1.1, 1.0);
    const nose = mk(new THREE.ConeGeometry(0.018, 0.042, 4), SK, head, V3(0, -0.012, 0.104), skin); nose.rotation.x = PI / 2 - 0.25; nose.rotation.y = PI / 4;
    [-1, 1].forEach(sd => {
      mk(BX(0.014, 0.036, 0.024), SK, head, V3(0.097 * sd, -0.002, 0), skin);
      // big readable eyes, the old console way: a white with a dark pupil, and a thick brow
      mk(BX(0.032, 0.018, 0.004), 0xf2efe8, head, V3(0.035 * sd, 0.012, 0.096), F({ roughness: 0.5 }));
      mk(BX(0.014, 0.016, 0.006), 0x2a1c14, head, V3(0.033 * sd, 0.012, 0.098), F({ roughness: 0.4 }));
      const br = mk(BX(0.036, 0.012, 0.01), o.hair2 || o.curls || 0x2a1d16, head, V3(0.036 * sd, 0.034, 0.097), F()); br.rotation.z = -0.14 * sd;
    });
    mk(BX(0.032, 0.006, 0.005), 0x7a3e34, head, V3(0, -0.05, 0.099), F());
    if (o.eyeGlasses) {
      const lens = mk(new THREE.CylinderGeometry(0.118, 0.118, 0.04, 10, 1, true, -0.95, 1.9), 0x9cc8e0, head, V3(0, 0.022, -0.005), { transparent: true, opacity: 0.26, roughness: 0.15, metalness: 0, side: THREE.DoubleSide, depthWrite: false, flatShading: true });
      lens.scale.set(0.94, 1, 1); lens.castShadow = false;
      mk(new THREE.CylinderGeometry(0.12, 0.12, 0.009, 10, 1, true, -0.98, 1.96), 0x18191b, head, V3(0, 0.043, -0.005), F({ side: THREE.DoubleSide })).scale.set(0.94, 1, 1);
      [-1, 1].forEach(sd => mk(BX(0.006, 0.008, 0.1), 0x18191b, head, V3(0.1 * sd, 0.036, -0.045), F()));
    }
    if (o.hair2) {
      // short hair under the cap: a chunky band round the sides and back, and sideburns
      const sh = mk(new THREE.CylinderGeometry(0.104, 0.108, 0.055, 8, 1, true, 1.05, TAU - 2.1), o.hair2, head, V3(0, 0.004, -0.004), F({ side: THREE.DoubleSide })); sh.scale.set(0.95, 1, 1.04);
      [-1, 1].forEach(sd => mk(BX(0.014, 0.04, 0.026), o.hair2, head, V3(0.094 * sd, -0.028, 0.026), F()));
    }
    if (o.curls) {
      // dark curls under the cap: chunky faceted clumps round the sides and back
      const CL = []; for (let i = 0; i < 16; i++) { const a = -PI * 0.68 + (i / 15) * PI * 1.36, y = -0.004 + (i % 2) * 0.03, r = 0.1 + (i % 3) * 0.005; CL.push([ICO(0.03 + (i % 3) * 0.003), K.at(Math.sin(a) * r, y, -Math.cos(a) * r * 0.95)]); }
      K.merged(CL, o.curls, head, F({ roughness: 0.95 }));
    }
    if (o.stubble) {
      // thick stubble (round 6) on a low-poly shell
      if (!K.stubT) K.stubT = K.tex(256, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,0.78)'; x.fillRect(0, 0, w, h);
        let z = 7; const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 2600; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.95)' : 'rgba(180,180,180,0.9)'; x.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6); }
        for (let i = 0; i < 900; i++) { x.clearRect(r() * w, r() * h, 1.2, 1.2); } });
      const bm = F({ map: K.stubT, transparent: true, roughness: 1, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
      const sh = mk(new THREE.SphereGeometry(0.105, 10, 4, PI / 2 - 1.74, 3.48, PI * 0.57, PI * 0.4), o.stubble, head, V3(0, 0, 0.002), bm);
      sh.scale.set(0.92 * 1.06, 1.1 * 1.03, 1.07); sh.castShadow = false;
      const mu = mk(BX(0.06, 0.012, 0.012), o.stubble, head, V3(0, -0.036, 0.1), Object.assign({}, bm, { polygonOffsetFactor: -2 })); mu.castShadow = false;
    }
    if (o.cap) {
      // ball cap: an eight-sided crown, a flat brim, a button on top
      mk(new THREE.SphereGeometry(0.114, 8, 4, 0, TAU, 0, PI / 2), o.cap, head, V3(0, 0.03, 0), F()).scale.set(1, 0.85, 1.06);
      mk(CY(0.115, 0.115, 0.022, 8), o.cap, head, V3(0, 0.035, 0), F()).scale.set(1, 1, 1.06);
      const brim = mk(BX(0.17, 0.014, 0.11), o.cap, head, V3(0, 0.04, 0.135), F()); brim.rotation.x = 0.12;
      mk(ICO(0.013), o.cap, head, V3(0, 0.126, 0), F());
      if (o.capText) {
        // chunky pixel letters on a flat front panel
        const ct = K.pix(40, 12, (x, w, h) => { x.clearRect(0, 0, w, h); x.font = '900 11px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffffff'; x.fillText(o.capText, w / 2, h / 2 + 1); });
        const band = mk(new THREE.PlaneGeometry(0.11, 0.034), 0xffffff, head, V3(0, 0.07, 0.104), { map: ct, transparent: true, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
        band.rotation.x = -0.32; band.castShadow = false;
      }
      if (o.glasses) {
        const gl = K.grp(head, 0, 0.1, 0.07); gl.rotation.x = -0.55;
        mk(BX(0.16, 0.034, 0.012), 0x9fd7ff, gl, null, { transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.2, flatShading: true });
        mk(BX(0.164, 0.008, 0.014), 0x18191b, gl, V3(0, 0.019, 0), F());
        [-1, 1].forEach(sd => mk(BX(0.006, 0.006, 0.12), 0x18191b, gl, V3(0.083 * sd, 0.012, -0.06), F()));
      }
    } else mk(new THREE.SphereGeometry(0.112, 8, 4, 0, TAU, 0, PI / 2.2), o.hair || 0x3a2a1e, head, V3(0, 0.02, -0.01), F());
    const arms = [-1, 1].map(sd => {
      const sh = K.grp(up, 0.205 * sd, 0.53, 0); sh.rotation.z = 0.07 * sd;
      mk(ICO(0.064), 0xffffff, sh, null, S([1, 1])).scale.set(1, 0.92, 0.95);
      mk(CY(0.06, 0.051, 0.3), 0xffffff, sh, V3(0, -0.15, 0), S([2, 3]));
      const el = K.grp(sh, 0, -0.3, 0);
      mk(ICO(0.052), 0xffffff, el, null, S([1, 1]));
      mk(CY(0.051, 0.045, 0.24), 0xffffff, el, V3(0, -0.12, 0), S([2, 2]));
      mk(CY(0.053, 0.053, 0.035), dk(o.suit, o.button ? 0.9 : 0.8), el, V3(0, -0.245, 0), F());
      mk(ICO(0.047, 1), o.glove || (o.hands ? SK : 0x3a3a3a), el, V3(0, -0.3, 0.005), skin).scale.set(0.8, 1.15, 0.62);
      const th = o.thumbs ? mk(CY(0.014, 0.013, 0.06, 5).rotateX(PI / 2), SK, el, V3(0.0, -0.29, 0.045), skin) : null;
      if (th) th.visible = false;
      if (o.hairyHands) {
        // hairy hands (round 6): short dark strands on the back and outer side of the hand
        const HH = []; let z = 11 + (sd > 0 ? 5 : 0); const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
        const upv = V3(0, 1, 0);
        for (let n = 0; n < 400 && HH.length < 46; n++) {
          const u = r() * 2 - 1, ph = r() * TAU, q = Math.sqrt(1 - u * u), nrm = V3(q * Math.cos(ph), u, q * Math.sin(ph));
          if (!(nrm.x * sd > 0.1 || nrm.z < -0.25) || nrm.y < -0.6 || nrm.y > 0.75) continue;
          const pnt = V3(nrm.x * 0.047 * 0.8, -0.3 + nrm.y * 0.047 * 1.15, 0.005 + nrm.z * 0.047 * 0.62);
          const nw = V3(nrm.x / 0.8, nrm.y / 1.15, nrm.z / 0.62).normalize(), down = V3(0, -1, 0), tg = down.sub(nw.clone().multiplyScalar(-nw.y)).normalize();
          const ax = tg.multiplyScalar(0.93).add(nw.clone().multiplyScalar(0.36)).normalize(), L2 = 0.009 + r() * 0.004;
          HH.push([new THREE.CylinderGeometry(0.0009, 0.0015, L2, 3), new THREE.Matrix4().compose(pnt.add(ax.clone().multiplyScalar(L2 * 0.42)), new THREE.Quaternion().setFromUnitVectors(upv, ax), V3(1, 1, 1))]);
        }
        K.merged(HH, o.hairyHands, el, { roughness: 0.9, metalness: 0 }).castShadow = false;
      }
      return { sh, el, th };
    });
    if (o.backpack) {
      mk(BX(0.27, 0.36, 0.13), o.backpack, up, V3(0, 0.33, -0.17), F());
      mk(BX(0.2, 0.12, 0.05), o.backpack, up, V3(0, 0.24, -0.245), F());
      mk(BX(0.1, 0.008, 0.004), 0x3a3d42, up, V3(0, 0.3, -0.272), F({ metalness: 0.5, roughness: 0.4 }));
      [-1, 1].forEach(sd => { const st = mk(BX(0.04, 0.5, 0.016), o.backpack, up, V3(0.085 * sd, 0.36, 0.112), F()); st.rotation.x = -0.12;
        mk(BX(0.04, 0.42, 0.016), o.backpack, up, V3(0.085 * sd, 0.36, -0.095), F()); });
    }
    let walkie = null;
    if (o.walkie) {
      const radio = par2 => { const r = K.grp(par2); mk(BX(0.055, 0.11, 0.032), 0x1b1d20, r, null, F({ roughness: 0.5 })); mk(CY(0.006, 0.008, 0.08, 5), 0x111214, r, V3(0.016, 0.09, 0), F()); mk(BX(0.034, 0.03, 0.004), 0x3c8a3a, r, V3(0, 0.025, 0.017), { emissive: 0x3c8a3a, emissiveIntensity: 0.4, flatShading: true }); mk(CY(0.008, 0.008, 0.012, 5), 0xd23b2b, r, V3(-0.014, 0.06, 0), F()); return r; };
      const belt = radio(root); belt.position.set(-0.17 * lr, 0.97, 0.06); belt.rotation.y = -0.6;
      const hand = radio(arms[0].el); hand.position.set(0, -0.33, 0.03); hand.rotation.x = PI; hand.visible = false;
      walkie = { belt, hand };
    }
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
  K.zoomBy = k => { const g = K.cam.goal; g.r = clamp(g.r * k, 0.8, 34); };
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
        else { g.th -= dx * ROT; g.ph = clamp(g.ph - dy * ROT, 0.03, 1.52); }
      }
      p.x = e.clientX; p.y = e.clientY;
      if (ptr.size === 2) {
        const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (pinch) g.r = clamp(g.r * pinch / d, 0.8, 30);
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
