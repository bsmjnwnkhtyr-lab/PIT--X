/* ==========================================================================
   PIT-X v3 — 3D view (Three.js r128, PBR + image-based lighting)
   Pipe axis = x. Angle θ measured from 12 o'clock, clockwise looking
   downstream; 180° = 6 o'clock (bottom), where free water and pits collect.
   Geometry is schematic: wall thickness and pit mouths are exaggerated so
   they read on screen; pit positions and depth/wall ratios are model outputs.
   ========================================================================== */
const V3 = (function () {
  'use strict';
  const VIS = { R: 3, W: 0.55, L: 12 };
  const NTH = 200, NX = 240;
  let el, renderer, scene, camera, pmrem, envTex;
  let innerMesh, outerMesh, capMesh, waterMesh, depMesh, leakGroup, grid;
  let ok = false, needs = true, lastT = 0;
  let opts = { cut: true, water: true, deposits: true, heat: true };
  let data = null;            // { sim, t, depths, uni, wet, leaks, maxIdx }
  const cam = { th: -0.75, ph: 1.05, rad: 17, tgt: null, goal: null };
  let labelEl = null;

  const deg = (d) => d * Math.PI / 180;
  const lerp = (a, b, f) => a + (b - a) * f;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function range() { return opts.cut ? [deg(62), deg(298)] : [0, Math.PI * 2]; }

  /* colour ramp for wall-loss fraction (linear-space RGB) */
  const RAMP = [
    [0.00, [0.30, 0.33, 0.37]], [0.12, [0.45, 0.33, 0.22]], [0.35, [0.80, 0.36, 0.06]],
    [0.60, [0.55, 0.09, 0.03]], [0.85, [0.20, 0.02, 0.02]], [1.00, [1.00, 0.10, 0.25]]
  ];
  function ramp(f, out) {
    f = clamp(f, 0, 1);
    for (let i = 1; i < RAMP.length; i++) {
      if (f <= RAMP[i][0]) {
        const a = RAMP[i - 1], b = RAMP[i], k = (f - a[0]) / (b[0] - a[0]);
        out[0] = lerp(a[1][0], b[1][0], k); out[1] = lerp(a[1][1], b[1][1], k); out[2] = lerp(a[1][2], b[1][2], k);
        return out;
      }
    }
    out[0] = 1; out[1] = 0.15; out[2] = 0.3; return out;
  }

  function fallback(msg) {
    const f = document.getElementById('fallback3d');
    if (f) { f.hidden = false; f.innerHTML = '<div><b>3D view unavailable</b><p>' + msg + '</p><p>All calculations, charts and the report still work.</p></div>'; }
    const l = document.getElementById('loading3d'); if (l) l.hidden = true;
  }

  /* procedural studio environment for reflections */
  function buildEnv() {
    const es = new THREE.Scene();
    const g = new THREE.SphereGeometry(50, 32, 16);
    const cols = [];
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 50;
      const c = y > 0 ? new THREE.Color().setRGB(lerp(0.10, 0.55, y), lerp(0.14, 0.62, y), lerp(0.20, 0.72, y)) : new THREE.Color().setRGB(0.05, 0.06, 0.08);
      cols.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    es.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const panel = (w, h, x, y, z, s) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(s, s, s * 1.05), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); es.add(m);
    };
    panel(40, 14, 0, 40, 0, 1.6); panel(20, 30, 40, 10, 10, 0.9); panel(16, 24, -38, 8, -18, 0.6); panel(30, 8, 0, 6, 45, 0.5);
    envTex = pmrem.fromScene(es, 0.04).texture;
  }

  function init(container) {
    el = container;
    if (typeof THREE === 'undefined') { fallback('Three.js failed to load.'); return false; }
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) { fallback('WebGL is not available in this browser.'); return false; }
    if (!renderer.getContext()) { fallback('WebGL context could not be created.'); return false; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'viewport__canvas';
    el.insertBefore(renderer.domElement, el.firstChild);

    scene = new THREE.Scene();
    pmrem = new THREE.PMREMGenerator(renderer);
    buildEnv();
    scene.environment = envTex;

    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
    cam.tgt = new THREE.Vector3(VIS.L / 2, -0.8, 0);
    cam.goal = { th: cam.th, ph: cam.ph, rad: cam.rad, tgt: cam.tgt.clone() };

    scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x1a1410, 0.45));
    const key = new THREE.DirectionalLight(0xfff1e0, 1.15);
    key.position.set(8, 16, 10); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 60;
    key.target.position.set(VIS.L / 2, 0, 0);
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0x7cc8ff, 0.7); rim.position.set(-10, 4, -12); scene.add(rim);
    const inside = new THREE.PointLight(0xffe2b8, 0.55, 16, 2); inside.position.set(VIS.L / 2, 1.2, 0); scene.add(inside);

    // floor: shadow catcher + faint grid
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(VIS.L / 2, -VIS.R - 0.9, 0); floor.receiveShadow = true;
    scene.add(floor);
    grid = new THREE.GridHelper(60, 60, 0x2b4462, 0x182a40);
    grid.position.set(VIS.L / 2, -VIS.R - 0.89, 0);
    grid.material.transparent = true; grid.material.opacity = 0.35;
    scene.add(grid);
    // pipe supports
    const sMat = new THREE.MeshStandardMaterial({ color: 0x2a3442, metalness: 0.6, roughness: 0.5 });
    [1.2, VIS.L - 1.2].forEach((x) => {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 3.6), sMat);
      s.position.set(x, -VIS.R - 0.45, 0); s.castShadow = s.receiveShadow = true; scene.add(s);
    });

    innerMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({
      vertexColors: true, metalness: 0.3, roughness: 0.7, side: THREE.DoubleSide, envMapIntensity: 0.35 }));
    innerMesh.castShadow = innerMesh.receiveShadow = true;
    outerMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({
      color: 0x1a2532, metalness: 0.2, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.4, envMapIntensity: 0.5, side: THREE.DoubleSide }));
    outerMesh.castShadow = outerMesh.receiveShadow = true;
    capMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({
      color: 0xb9c3cf, metalness: 0.9, roughness: 0.28, side: THREE.DoubleSide }));
    capMesh.castShadow = true;
    waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshPhysicalMaterial({
      color: 0x2a86c9, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.18, clearcoat: 1, depthWrite: false }));
    depMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({
      color: 0x2a1b10, metalness: 0.1, roughness: 0.95, transparent: true, opacity: 0.4, depthWrite: false }));
    depMesh.receiveShadow = true;
    leakGroup = new THREE.Group();
    scene.add(innerMesh, outerMesh, capMesh, depMesh, waterMesh, leakGroup);

    labelEl = document.getElementById('pitLabel');
    bindControls();
    window.addEventListener('resize', resize);
    if (window.ResizeObserver) new ResizeObserver(resize).observe(el);
    resize();
    const l = document.getElementById('loading3d'); if (l) l.hidden = true;
    ok = true;
    requestAnimationFrame(loop);
    return true;
  }

  function resize() {
    if (!renderer) return;
    const w = el.clientWidth || 600, h = el.clientHeight || 400;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 50 : 36;
    camera.updateProjectionMatrix();
    needs = true;
  }

  /* ---------- geometry ---------- */
  function surfaceGeometry(radius, th0, th1, nth, nx, colors) {
    const g = new THREE.BufferGeometry();
    const n = (nth + 1) * (nx + 1);
    const pos = new Float32Array(n * 3);
    const idx = [];
    for (let i = 0; i < nth; i++) for (let j = 0; j < nx; j++) {
      const a = i * (nx + 1) + j, b = a + 1, c = a + (nx + 1), d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    g.setIndex(idx);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (colors) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.userData = { th0, th1, nth, nx };
    for (let i = 0; i <= nth; i++) {
      const th = lerp(th0, th1, i / nth);
      for (let j = 0; j <= nx; j++) {
        const k = (i * (nx + 1) + j) * 3, r = typeof radius === 'function' ? radius(i, j) : radius;
        pos[k] = VIS.L * j / nx; pos[k + 1] = r * Math.cos(th); pos[k + 2] = r * Math.sin(th);
      }
    }
    g.computeVertexNormals();
    return g;
  }

  let disp = null, dispKey = '';
  function rebuildStatic() {
    const [th0, th1] = range();
    const key = th0 + '|' + th1;
    if (key === dispKey && innerMesh.geometry.attributes.position) return;
    dispKey = key;
    innerMesh.geometry.dispose();
    innerMesh.geometry = surfaceGeometry(VIS.R - VIS.W, th0, th1, NTH, NX, true);
    outerMesh.geometry.dispose();
    outerMesh.geometry = surfaceGeometry(VIS.R, th0, th1, Math.round(NTH / 3), 2, false);
    disp = new Float32Array((NTH + 1) * (NX + 1));
  }

  /* end caps & cut faces: annulus strips from inner (displaced) to outer radius */
  function rebuildCaps() {
    const [th0, th1] = range();
    const ri = VIS.R - VIS.W, pts = [], idx = [];
    const push = (x, r, th) => { pts.push(x, r * Math.cos(th), r * Math.sin(th)); return pts.length / 3 - 1; };
    [0, NX].forEach((j) => {
      for (let i = 0; i < NTH; i++) {
        const t0 = lerp(th0, th1, i / NTH), t1 = lerp(th0, th1, (i + 1) / NTH), x = VIS.L * j / NX;
        const a = push(x, ri + disp[i * (NX + 1) + j], t0), b = push(x, ri + disp[(i + 1) * (NX + 1) + j], t1);
        const c = push(x, VIS.R, t0), d = push(x, VIS.R, t1);
        idx.push(a, b, c, b, d, c);
      }
    });
    if (opts.cut) [0, NTH].forEach((i) => {
      const th = lerp(th0, th1, i / NTH);
      for (let j = 0; j < NX; j++) {
        const x0 = VIS.L * j / NX, x1 = VIS.L * (j + 1) / NX;
        const a = push(x0, ri + disp[i * (NX + 1) + j], th), b = push(x1, ri + disp[i * (NX + 1) + j + 1], th);
        const c = push(x0, VIS.R, th), d = push(x1, VIS.R, th);
        idx.push(a, b, c, b, d, c);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setIndex(idx); g.computeVertexNormals();
    capMesh.geometry.dispose(); capMesh.geometry = g;
  }

  /* circular segment (liquid or deposit) lying in the pipe bottom */
  function segmentGeometry(r, fill, rough) {
    const a = Math.acos(clamp(1 - 2 * fill, -1, 1));   // half-angle from bottom
    const shape = new THREE.Shape();
    const n = 48;
    for (let i = 0; i <= n; i++) {
      const th = Math.PI - a + 2 * a * i / n;       // around 6 o'clock
      const y = r * Math.cos(th), z = r * Math.sin(th);
      if (i === 0) shape.moveTo(z, y); else shape.lineTo(z, y);
    }
    const yTop = r * Math.cos(Math.PI - a);
    if (rough) {
      const zA = r * Math.sin(Math.PI + a), zB = r * Math.sin(Math.PI - a);
      for (let i = 1; i < 30; i++) {
        const z = lerp(zA, zB, i / 30);
        shape.lineTo(z, yTop + rough * (0.5 + 0.5 * Math.sin(i * 2.7) * Math.cos(i * 1.3)));
      }
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: VIS.L - 0.02, bevelEnabled: false, steps: 1, curveSegments: 4 });
    g.rotateY(Math.PI / 2);                        // extrude along +x
    g.translate(0.01, 0, 0);
    return g;
  }

  /* ---------- per-frame data → displacement ---------- */
  function setData(d) {
    data = d;
    if (!ok) return;
    rebuildStatic();
    const [th0, th1] = range();
    const sim = d.sim, p = sim.p, P = sim.pits0;
    const ri = VIS.R - VIS.W;
    const g = innerMesh.geometry, pos = g.attributes.position.array, col = g.attributes.color.array;
    const dth = (th1 - th0) / NTH, dx = VIS.L / NX;
    const sigT = deg(p.accum ? 26 : clamp(30 + 150 * (sim.arc - 0.25) / 0.75, 30, 180));
    const uniFrac = clamp(d.uni / p.wt, 0, 1);

    // uniform loss over the wetted arc
    for (let i = 0; i <= NTH; i++) {
      const th = th0 + i * dth;
      let off = Math.abs(((th / Math.PI * 180) - 180)); off = deg(off);
      const wet = Math.exp(-0.5 * (off / sigT) * (off / sigT));
      const base = uniFrac * wet * VIS.W;
      for (let j = 0; j <= NX; j++) disp[i * (NX + 1) + j] = base;
    }
    // pits: paraboloid footprints, max-combined
    let maxF = 0, maxJ = -1;
    const leaks = [];
    for (let q = 0; q < P.N; q++) {
      const dep = d.depths[q];
      if (dep <= 0) continue;
      const th = deg(P.theta[q]);
      if (th < th0 - 0.2 || th > th1 + 0.2) continue;
      const wetAt = Math.exp(-0.5 * Math.pow(Math.abs(th - Math.PI) / sigT, 2));
      const fr = clamp((dep + d.uni * wetAt) / p.wt, 0, 1);
      if (fr > maxF) { maxF = fr; maxJ = q; }
      if (fr >= 0.999) leaks.push(q);
      const depth = fr * VIS.W;
      const rho = clamp((0.07 + 0.3 * Math.sqrt(dep / p.wt)) * P.w[q], 0.05, 0.6);  // visual mouth radius
      const xc = P.z[q] * VIS.L;
      const ic = (th - th0) / dth, jc = xc / dx;
      const ri0 = Math.max(0, Math.floor(ic - rho / (ri * dth)) - 1), ri1 = Math.min(NTH, Math.ceil(ic + rho / (ri * dth)) + 1);
      const rj0 = Math.max(0, Math.floor(jc - rho / dx) - 1), rj1 = Math.min(NX, Math.ceil(jc + rho / dx) + 1);
      for (let i = ri0; i <= ri1; i++) {
        const s = (i - ic) * dth * ri;
        for (let j = rj0; j <= rj1; j++) {
          const x = (j - jc) * dx, rr = (s * s + x * x) / (rho * rho);
          if (rr >= 1) continue;
          const v = depth * (1 - rr) * (1 - 0.15 * rr);
          const k = i * (NX + 1) + j;
          if (v > disp[k]) disp[k] = v;
        }
      }
    }
    // write positions + colours
    const c = [0, 0, 0];
    for (let i = 0; i <= NTH; i++) {
      const th = th0 + i * dth, cs = Math.cos(th), sn = Math.sin(th);
      for (let j = 0; j <= NX; j++) {
        const k = i * (NX + 1) + j, r = ri + disp[k], f = disp[k] / VIS.W;
        pos[k * 3 + 1] = r * cs; pos[k * 3 + 2] = r * sn;
        if (opts.heat) ramp(f, c); else { const s = 0.58 - 0.25 * f; c[0] = s; c[1] = s * 0.96; c[2] = s * 0.92; }
        // faint mill-scale streaks for realism
        const n = 0.035 * Math.sin(j * 0.37 + i * 0.11) * Math.cos(i * 0.23);
        col[k * 3] = c[0] + n; col[k * 3 + 1] = c[1] + n; col[k * 3 + 2] = c[2] + n;
      }
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    rebuildCaps();

    // liquids & deposits
    const ch = sim.ch;
    const showWater = opts.water && (p.accum || (p.wc > 1 && (p.U < 1.5 || p.wc > 40)));
    waterMesh.visible = showWater;
    if (showWater) {
      const fill = p.accum ? 0.22 : clamp(0.06 + 0.25 * p.wc / 100, 0.06, 0.32);
      if (waterMesh.userData.k !== fill) { waterMesh.userData.k = fill; waterMesh.geometry.dispose(); waterMesh.geometry = segmentGeometry(ri - 0.02, fill, 0); }
    }
    const showDep = opts.deposits && ch.depEff > 0.2;
    depMesh.visible = showDep;
    if (showDep) {
      const dk = 0.025 + 0.03 * ch.depEff;
      if (depMesh.userData.k !== dk) { depMesh.userData.k = dk; depMesh.geometry.dispose(); depMesh.geometry = segmentGeometry(ri - 0.01, dk, 0.05); }
      depMesh.material.opacity = 0.12 + 0.05 * ch.depEff;
    }

    // leaks: glowing breach markers on the outer surface
    while (leakGroup.children.length) { const o = leakGroup.children.pop(); if (o.geometry) o.geometry.dispose(); }
    leaks.slice(0, 6).forEach((q) => {
      const th = deg(P.theta[q]), x = P.z[q] * VIS.L;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff3b5c }));
      m.position.set(x, (VIS.R + 0.02) * Math.cos(th), (VIS.R + 0.02) * Math.sin(th));
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.32, 32), new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
      halo.position.copy(m.position); halo.lookAt(new THREE.Vector3(x, 0, 0)); halo.userData.pulse = true;
      leakGroup.add(m, halo);
    });
    const pl = leakGroup.children.length ? new THREE.PointLight(0xff3355, 2.5, 6, 2) : null;
    if (pl) { pl.position.copy(leakGroup.children[0].position).multiplyScalar(1.05); leakGroup.add(pl); }

    data.maxIdx = maxJ; data.maxF = maxF;
    needs = true;
  }

  /* ---------- camera ---------- */
  const VIEWS = {
    iso: { th: -0.75, ph: 1.05, rad: 17 },
    inside: { th: -1.35, ph: 0.42, rad: 12.5 },
    section: { th: -Math.PI / 2, ph: Math.PI / 2 - 0.02, rad: 13 },
    side: { th: 0, ph: Math.PI / 2 - 0.05, rad: 19 },
    top: { th: -Math.PI / 2, ph: 0.06, rad: 17 }
  };
  function setView(k) {
    const v = VIEWS[k] || VIEWS.iso;
    cam.goal = { th: v.th, ph: v.ph, rad: v.rad, tgt: new THREE.Vector3(k === 'section' ? -1 : VIS.L / 2, k === 'top' ? -1.2 : -0.8, 0) };
    if (k === 'section') cam.goal.tgt.set(VIS.L / 2, -0.6, 0);
    needs = true;
  }
  function bindControls() {
    const c = renderer.domElement;
    let drag = null;
    c.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, b: e.button, s: e.shiftKey }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointerup', (e) => { drag = null; try { c.releasePointerCapture(e.pointerId); } catch (_) {} });
    c.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.b === 2 || drag.s) {
        const k = cam.goal.rad * 0.0016;
        const right = new THREE.Vector3(Math.cos(cam.goal.th), 0, -Math.sin(cam.goal.th));
        cam.goal.tgt.addScaledVector(right, -dx * k);
        cam.goal.tgt.y += dy * k;
      } else {
        cam.goal.th -= dx * 0.006;
        cam.goal.ph = clamp(cam.goal.ph - dy * 0.006, 0.05, Math.PI - 0.05);
      }
      needs = true;
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('wheel', (e) => { e.preventDefault(); cam.goal.rad = clamp(cam.goal.rad * (1 + Math.sign(e.deltaY) * 0.08), 5, 40); needs = true; }, { passive: false });
  }
  function nudge(kind) {
    if (kind === 'in') cam.goal.rad = clamp(cam.goal.rad * 0.85, 5, 40);
    if (kind === 'out') cam.goal.rad = clamp(cam.goal.rad / 0.85, 5, 40);
    if (kind === 'left') cam.goal.th += 0.25;
    if (kind === 'right') cam.goal.th -= 0.25;
    needs = true;
  }

  function placeLabel() {
    if (!labelEl) return;
    if (!data || data.maxIdx < 0 || data.maxF < 0.02) { labelEl.hidden = true; return; }
    const P = data.sim.pits0, q = data.maxIdx;
    const th = deg(P.theta[q]), r = VIS.R - VIS.W + data.maxF * VIS.W;
    const v = new THREE.Vector3(P.z[q] * VIS.L, r * Math.cos(th), r * Math.sin(th)).project(camera);
    if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) { labelEl.hidden = true; return; }
    labelEl.hidden = false;
    labelEl.style.transform = 'translate(' + ((v.x + 1) / 2 * el.clientWidth) + 'px,' + ((1 - v.y) / 2 * el.clientHeight) + 'px)';
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!ok || document.hidden || !el.offsetParent) return;
    const g = cam.goal;
    const e = 0.16;
    const moving = Math.abs(g.th - cam.th) + Math.abs(g.ph - cam.ph) + Math.abs(g.rad - cam.rad) + g.tgt.distanceTo(cam.tgt) > 1e-3;
    if (moving) {
      cam.th = lerp(cam.th, g.th, e); cam.ph = lerp(cam.ph, g.ph, e); cam.rad = lerp(cam.rad, g.rad, e);
      cam.tgt.lerp(g.tgt, e); needs = true;
    }
    const pulse = leakGroup && leakGroup.children.length;
    if (pulse) {
      const s = 1 + 0.35 * Math.sin(ts / 180);
      leakGroup.children.forEach((o) => { if (o.userData.pulse) { o.scale.setScalar(s); o.material.opacity = 0.75 - 0.3 * Math.sin(ts / 180); } });
      needs = true;
    }
    if (!needs) return;
    needs = false;
    const sp = Math.sin(cam.ph);
    camera.position.set(cam.tgt.x + cam.rad * sp * Math.sin(cam.th), cam.tgt.y + cam.rad * Math.cos(cam.ph), cam.tgt.z + cam.rad * sp * Math.cos(cam.th));
    camera.lookAt(cam.tgt);
    renderer.render(scene, camera);
    placeLabel();
    lastT = ts;
  }

  function setOpts(o) {
    Object.assign(opts, o);
    if (data) setData(data);
    needs = true;
  }
  function snapshot() { if (!ok) return null; renderer.render(scene, camera); return renderer.domElement.toDataURL('image/png'); }

  return { init, setData, setView, setOpts, nudge, snapshot, get ok() { return ok; }, VIS };
})();
