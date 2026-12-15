'use strict';
/* ==========================================================================
   PIT-X v3 — application layer
   inputs · presets · run loop · KPIs · 3D sync · charts · integrity · case
   study · scenarios · model · guide · CSV · self-tests
   All numbers come from PXE (engine.js). No network access.
   ========================================================================== */
const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => Array.prototype.slice.call(root.querySelectorAll(sel));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NF = new Intl.NumberFormat('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fx = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const fyr = (v, H) => (Number.isFinite(v) ? v.toFixed(1) : '> ' + Math.round(H));
const icon = (id) => '<svg class="icon" aria-hidden="true"><use href="#' + id + '"/></svg>';

/* --------------------------------------------------------------------------
   1. Inputs
   -------------------------------------------------------------------------- */
const LEVELS4 = ['None', 'Low', 'Moderate', 'High'];
const GROUPS = [
  { id: 'chem', title: 'Fluid chemistry', sub: 'T · CO₂ · H₂S · Cl⁻ · pH · O₂', open: true },
  { id: 'flow', title: 'Flow, water & deposits', sub: 'velocity · water · solids · MIC', open: true },
  { id: 'mit', title: 'Mitigation', sub: 'inhibitor · pigging', open: false },
  { id: 'pipe', title: 'Pipe & operation', sub: 'D · t · grade · pressure', open: false },
  { id: 'eng', title: 'Time & stochastic engine', sub: 'age · ν · scatter · seed', open: false }
];
const SPEC = [
  { key: 'T', g: 'chem', label: 'Temperature', unit: '°C', min: 5, max: 120, step: 1, hint: 'Faster kinetics; above ~70–80 °C protective FeCO₃ scale starts to form.' },
  { key: 'pCO2', g: 'chem', label: 'CO₂ partial pressure', unit: 'bar', min: 0, max: 10, step: 0.01, hint: 'Main driver of “sweet” corrosion (carbonic acid).' },
  { key: 'pH2S', g: 'chem', label: 'H₂S partial pressure', unit: 'bar', min: 0, max: 1, step: 0.001, hint: 'FeS film lowers general rate but favours localised attack.' },
  { key: 'cl', g: 'chem', label: 'Chloride', unit: 'mg/L', min: 0, max: 300000, step: 500, hint: 'Breaks down films and stabilises pits. Seawater ≈ 19 000 mg/L.' },
  { key: 'pH', g: 'chem', label: 'In-situ pH', unit: '', min: 3.5, max: 8.5, step: 0.1, hint: 'Higher pH (bicarbonate) reduces CO₂ corrosion.' },
  { key: 'o2', g: 'chem', label: 'Dissolved O₂ (ingress)', unit: 'ppb', min: 0, max: 2000, step: 5, hint: 'Air ingress or poor deaeration; strong cathodic reactant.' },
  { key: 'U', g: 'flow', label: 'Liquid velocity', unit: 'm/s', min: 0.1, max: 10, step: 0.1, hint: 'Below ~1 m/s water and solids drop out at 6 o’clock.' },
  { key: 'wc', g: 'flow', label: 'Water cut', unit: '%', min: 0, max: 100, step: 1, hint: 'Share of water in the liquid; low water cut may stay oil-wet.' },
  { key: 'accum', g: 'flow', type: 'switch', label: 'Water trapped at low point', hint: 'Stagnant water at a sag, drip or dead leg (as at Carlsbad).' },
  { key: 'dep', g: 'flow', type: 'select', opts: ['None', 'Light', 'Moderate', 'Heavy'], label: 'Solids / sludge deposits', hint: 'Under-deposit cells shield the surface from inhibitor.' },
  { key: 'mic', g: 'flow', type: 'select', opts: LEVELS4, label: 'Microbial activity (SRB/APB)', hint: 'Microbiologically influenced corrosion.' },
  { key: 'inhEff', g: 'mit', label: 'Inhibitor efficiency', unit: '%', min: 0, max: 99, step: 1, hint: 'Lab efficiency of the chemical (0 = none).' },
  { key: 'inhAv', g: 'mit', label: 'Inhibitor availability', unit: '%', min: 0, max: 100, step: 1, hint: 'Share of time the injection is actually working.' },
  { key: 'pig', g: 'mit', label: 'Cleaning-pig interval', unit: 'months', min: 0, max: 24, step: 1, hint: '0 = never pigged (unpiggable section).' },
  { key: 'OD', g: 'pipe', label: 'Outside diameter', unit: 'mm', min: 60, max: 1500, step: 0.1, hint: '762 mm = 30 in.' },
  { key: 'wt', g: 'pipe', label: 'Wall thickness', unit: 'mm', min: 3, max: 40, step: 0.01, hint: '8.51 mm = 0.335 in.' },
  { key: 'grade', g: 'pipe', type: 'select', opts: Object.keys(PXE.GRADES), label: 'API 5L grade', hint: 'Sets SMYS for the burst calculation.' },
  { key: 'Pop', g: 'pipe', label: 'Operating pressure', unit: 'MPa', min: 0.5, max: 25, step: 0.01, hint: '1 MPa ≈ 145 psi.' },
  { key: 'maop', g: 'pipe', label: 'MAOP', unit: 'MPa', min: 0.5, max: 25, step: 0.01, hint: 'Maximum allowable operating pressure.' },
  { key: 'L', g: 'pipe', label: 'Corroded length (axial)', unit: 'mm', min: 20, max: 12000, step: 10, hint: 'Axial extent of the pit colony used in B31G.' },
  { key: 'lineKm', g: 'pipe', label: 'Line length at risk', unit: 'km', min: 0.1, max: 500, step: 0.1, hint: 'For extreme-value extrapolation of the deepest pit.' },
  { key: 'tx', g: 'eng', label: 'Age in service', unit: 'yr', min: 1, max: 80, step: 0.5, hint: 'Current age; the run continues beyond it as a projection.' },
  { key: 'nu', g: 'eng', label: 'Pit growth exponent ν', unit: '', min: 0.3, max: 1, step: 0.05, hint: 'd ∝ τ^ν. ν < 1: growth slows as pits deepen.' },
  { key: 'cv', g: 'eng', label: 'Growth-rate scatter (CoV)', unit: '', min: 0.1, max: 0.8, step: 0.05, hint: 'Pit-to-pit variability (lognormal).' },
  { key: 'seed', g: 'eng', label: 'Random seed', unit: '', min: 1, max: 9999, step: 1, hint: 'Same seed → identical pit population.' }
];
const SPECK = Object.fromEntries(SPEC.map((s) => [s.key, s]));

const PRESETS = {
  carlsbad: { name: 'Carlsbad 2000 — NTSB case', sub: '30 in gas line · low point · MIC · 50 yr', color: '#f43f5e', real: true,
    p: { T: 30, pCO2: 0.3, pH2S: 0, cl: 30000, pH: 6.4, o2: 0, U: 0.1, wc: 100, accum: 1, dep: 3, mic: 3, inhEff: 0, inhAv: 0, pig: 0,
      OD: 762, wt: 8.51, grade: 'X52', Pop: 4.65, maop: 5.77, L: 6528, lineKm: 5, tx: 50, nu: 0.6, cv: 0.4, seed: 1 } },
  sweet: { name: 'Inhibited wet-gas line', sub: 'CO₂ 1.5 bar · 50 °C · pigged monthly', color: '#34d399',
    p: { T: 50, pCO2: 1.5, pH2S: 0, cl: 20000, pH: 5.2, o2: 0, U: 3, wc: 10, accum: 0, dep: 0, mic: 0, inhEff: 95, inhAv: 99, pig: 1,
      OD: 273.1, wt: 9.27, grade: 'X52', Pop: 7, maop: 8, L: 300, lineKm: 20, tx: 20, nu: 0.6, cv: 0.4, seed: 1 } },
  water: { name: 'Produced-water line', sub: 'Cl⁻ 80 000 · MIC · deposits · no inhibitor', color: '#f6b445',
    p: { T: 45, pCO2: 0.2, pH2S: 0, cl: 80000, pH: 6.0, o2: 0, U: 0.4, wc: 100, accum: 0, dep: 2, mic: 2, inhEff: 0, inhAv: 0, pig: 0,
      OD: 219.1, wt: 8.18, grade: 'X42', Pop: 3, maop: 4, L: 500, lineKm: 8, tx: 15, nu: 0.6, cv: 0.4, seed: 1 } },
  sour: { name: 'Sour multiphase flowline', sub: 'H₂S 0.05 bar · CO₂ 2 bar · 60 °C', color: '#a78bfa',
    p: { T: 60, pCO2: 2, pH2S: 0.05, cl: 50000, pH: 4.8, o2: 0, U: 1.5, wc: 40, accum: 0, dep: 1, mic: 0, inhEff: 90, inhAv: 95, pig: 3,
      OD: 323.9, wt: 9.53, grade: 'X60', Pop: 6, maop: 7, L: 400, lineKm: 12, tx: 20, nu: 0.6, cv: 0.4, seed: 1 } },
  inj: { name: 'Seawater injection line', sub: 'O₂ ingress 50 ppb · 2 m/s', color: '#38d6f5',
    p: { T: 30, pCO2: 0, pH2S: 0, cl: 19000, pH: 7.8, o2: 50, U: 2, wc: 100, accum: 0, dep: 0, mic: 1, inhEff: 0, inhAv: 0, pig: 0,
      OD: 406.4, wt: 9.53, grade: 'X52', Pop: 10, maop: 12, L: 300, lineKm: 15, tx: 10, nu: 0.6, cv: 0.4, seed: 1 } }
};
/* provenance of the Carlsbad inputs: m = reported by NTSB, a = assumption for this study */
const CASE_SRC = { OD: 'm', wt: 'm', grade: 'm', Pop: 'm', maop: 'm', L: 'm', tx: 'm', pH: 'm', cl: 'a', mic: 'm', dep: 'm', accum: 'm', inhEff: 'm', inhAv: 'm', pig: 'm',
  T: 'a', pCO2: 'a', pH2S: 'a', o2: 'a', U: 'a', wc: 'a', lineKm: 'a', nu: 'a', cv: 'a', seed: 'a' };

let P = Object.assign({}, PRESETS.carlsbad.p);
let activePreset = 'carlsbad';
let SIM = null;
let tNow = P.tx;
let playing = false;
let tab = 'sim';
let SC = [];
const SC_KEY = 'pitx.v3.scenarios';

function engineP(p) {
  return Object.assign({}, p, { smys: PXE.GRADES[p.grade] || 359 });
}

const store = {
  get(k, f) { try { const v = localStorage.getItem(k); return v == null ? f : v; } catch (e) { return f; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
};
let toastTimer = 0;
function toast(msg, type) {
  const el = $('toast');
  el.innerHTML = icon(type === 'warn' ? 'i-warn' : type === 'ok' ? 'i-check' : 'i-info') + '<span></span>';
  el.querySelector('span').textContent = msg;
  el.dataset.type = type || 'info';
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 3000);
}
function announce(msg) { const el = $('srStatus'); el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 60); }

function fmtVal(s, v) {
  if (s.type === 'select') return s.key === 'grade' ? v : s.opts[v];
  if (s.type === 'switch') return v ? 'Yes' : 'No';
  return NF.format(v) + (s.unit ? ' ' + s.unit : '');
}

function buildInputs() {
  const form = $('inputForm');
  form.innerHTML = GROUPS.map((g) => '<details class="group" ' + (g.open ? 'open' : '') + ' data-g="' + g.id + '"><summary>' + icon('i-chev') + g.title + '<small>' + g.sub + '</small></summary><div class="group__body">' +
    SPEC.filter((s) => s.g === g.id).map(fieldHTML).join('') + '</div></details>').join('');
  SPEC.forEach(wireField);
}
function fieldHTML(s) {
  const id = 'in_' + s.key;
  const tag = '<span class="field__src" id="src_' + s.key + '" hidden></span>';
  if (s.type === 'switch') {
    return '<div class="field field--row"><div><div class="field__head" style="margin:0"><label for="' + id + '">' + s.label + tag + '</label></div><p class="field__hint">' + s.hint + '</p></div>' +
      '<span class="switch"><input type="checkbox" id="' + id + '"><i></i></span></div>';
  }
  if (s.type === 'select') {
    const opts = s.opts.map((o, i) => '<option value="' + (s.key === 'grade' ? o : i) + '">' + o + (s.key === 'grade' ? ' — SMYS ' + PXE.GRADES[o] + ' MPa' : '') + '</option>').join('');
    return '<div class="field"><div class="field__head"><label for="' + id + '">' + s.label + tag + '</label></div><select id="' + id + '">' + opts + '</select><p class="field__hint">' + s.hint + '</p></div>';
  }
  return '<div class="field"><div class="field__head"><label for="' + id + '">' + s.label + tag + '</label></div>' +
    '<div class="field__ctl"><input type="range" id="rg_' + s.key + '" min="' + s.min + '" max="' + s.max + '" step="' + s.step + '" aria-label="' + esc(s.label) + ' slider" tabindex="-1">' +
    '<div class="field__num"><input id="' + id + '" type="number" inputmode="decimal" min="' + s.min + '" max="' + s.max + '" step="' + s.step + '" aria-describedby="h_' + s.key + ' e_' + s.key + '">' +
    (s.unit ? '<span>' + s.unit + '</span>' : '') + '</div></div>' +
    '<p class="field__hint" id="h_' + s.key + '">' + s.hint + '</p><p class="field__err" id="e_' + s.key + '" role="alert"></p></div>';
}
function setRangeFill(r) { r.style.setProperty('--fill', ((r.value - r.min) / (r.max - r.min) * 100) + '%'); }
function wireField(s) {
  const inp = $('in_' + s.key);
  if (s.type === 'switch') { inp.addEventListener('change', () => setP(s.key, inp.checked ? 1 : 0)); return; }
  if (s.type === 'select') { inp.addEventListener('change', () => setP(s.key, s.key === 'grade' ? inp.value : Number(inp.value))); return; }
  const rg = $('rg_' + s.key);
  rg.addEventListener('input', () => { inp.value = rg.value; setRangeFill(rg); $('e_' + s.key).textContent = ''; inp.removeAttribute('aria-invalid'); setP(s.key, Number(rg.value)); });
  inp.addEventListener('input', () => {
    const v = Number(inp.value);
    if (inp.value.trim() === '' || !Number.isFinite(v) || v < s.min || v > s.max) {
      inp.setAttribute('aria-invalid', 'true'); $('e_' + s.key).textContent = 'Allowed: ' + NF.format(s.min) + ' – ' + NF.format(s.max) + (s.unit ? ' ' + s.unit : '');
      return;
    }
    inp.removeAttribute('aria-invalid'); $('e_' + s.key).textContent = '';
    rg.value = v; setRangeFill(rg); setP(s.key, v);
  });
  inp.addEventListener('change', () => {
    let v = Number(inp.value);
    if (inp.value.trim() === '' || !Number.isFinite(v)) v = P[s.key];
    v = clamp(v, s.min, s.max);
    inp.value = v; rg.value = v; setRangeFill(rg); inp.removeAttribute('aria-invalid'); $('e_' + s.key).textContent = '';
    setP(s.key, v);
  });
}
function syncInputs() {
  SPEC.forEach((s) => {
    const inp = $('in_' + s.key);
    if (s.type === 'switch') inp.checked = !!P[s.key];
    else if (s.type === 'select') inp.value = P[s.key];
    else { inp.value = P[s.key]; const rg = $('rg_' + s.key); rg.value = P[s.key]; setRangeFill(rg); inp.removeAttribute('aria-invalid'); $('e_' + s.key).textContent = ''; }
  });
  syncSrcTags();
}
function syncSrcTags() {
  const base = activePreset === 'carlsbad' ? PRESETS.carlsbad.p : null;
  SPEC.forEach((s) => {
    const el = $('src_' + s.key);
    const src = base && CASE_SRC[s.key];
    const same = base && P[s.key] === base[s.key];
    if (src && same) { el.hidden = false; el.dataset.s = src; el.textContent = src === 'm' ? 'NTSB' : 'ASSUMED'; el.title = src === 'm' ? 'Reported in NTSB/PAR-03/01' : 'Not reported — assumption for this study'; }
    else el.hidden = true;
  });
}
function setP(key, v) {
  P[key] = v;
  if (key === 'maop' && P.Pop > P.maop) toast('Operating pressure is above MAOP', 'warn');
  if (activePreset && PRESETS[activePreset] && PRESETS[activePreset].p[key] !== v) { /* edited preset */ }
  syncSrcTags();
  markPresets();
  scheduleRun(key === 'tx');
}
function markPresets() {
  $$('.preset').forEach((b) => {
    const pr = PRESETS[b.dataset.preset];
    const same = Object.keys(pr.p).every((k) => pr.p[k] === P[k]);
    b.setAttribute('aria-pressed', same ? 'true' : 'false');
  });
}
function buildPresets() {
  $('presetRow').innerHTML = Object.entries(PRESETS).map(([k, v]) =>
    '<button type="button" class="preset" data-preset="' + k + '" aria-pressed="false"><span class="preset__dot" style="background:' + v.color + ';box-shadow:0 0 10px ' + v.color + '"></span>' +
    '<b>' + esc(v.name) + (v.real ? '<span class="preset__tag">REAL CASE</span>' : '') + '</b><small>' + esc(v.sub) + '</small></button>').join('');
  $$('.preset').forEach((b) => b.addEventListener('click', () => loadPreset(b.dataset.preset)));
}
function loadPreset(k, quiet) {
  const pr = PRESETS[k];
  if (!pr) return;
  P = Object.assign({}, pr.p);
  activePreset = k;
  syncInputs(); markPresets();
  stopPlay();
  runNow(true);
  closeSidebar();
  if (!quiet) toast('Loaded: ' + pr.name, 'ok');
}

/* --------------------------------------------------------------------------
   2. Run loop
   -------------------------------------------------------------------------- */
let runTimer = 0;
function scheduleRun(resetTime) { clearTimeout(runTimer); runTimer = setTimeout(() => runNow(resetTime), 140); }
function runNow(resetTime) {
  const t0 = performance.now();
  SIM = PXE.simulate(engineP(P));
  SIM.ms = performance.now() - t0;
  if (resetTime || tNow > SIM.H) tNow = P.tx;
  sensCache = null;
  renderTimelineMarks();
  frame(true);
  renderPanels();
  if (window.REPORT && window.REPORT.isOpen()) window.REPORT.refresh();
}

let lastFrame3D = 0;
function frame(force) {
  if (!SIM) return;
  const S = PXE.summary(SIM, tNow);
  renderKPIs(S);
  renderHUD(S);
  renderStatus(S);
  const now = performance.now();
  if (V3.ok && (force || now - lastFrame3D > 45)) {
    lastFrame3D = now;
    V3.setData({ sim: SIM, t: tNow, depths: PXE.pitDepths(SIM, tNow), uni: SIM.ch.Vu * tNow });
    const lab = $('pitLabelTxt');
    if (lab) lab.textContent = 'Deepest pit ' + fx(S.d50, 2) + ' mm · ' + fx(S.lossPct, 0) + ' % wall';
  }
  const sl = $('ts');
  sl.value = Math.round(tNow / SIM.H * 1000);
  sl.style.setProperty('--fill', (tNow / SIM.H * 100) + '%');
  sl.setAttribute('aria-valuetext', tNow.toFixed(1) + ' years');
  $('tl').textContent = tNow.toFixed(1) + ' yr';
  if (tab === 'sim') markCursor();
}

/* --------------------------------------------------------------------------
   3. KPIs, HUD, status, verdict
   -------------------------------------------------------------------------- */
function levelOf(S) {
  const p = SIM.p;
  if (S.d50 >= p.wt - 1e-6) return { lv: 'bad', key: 'leak', title: 'Through-wall leak', text: 'The median deepest pit has perforated the wall in this segment.' };
  if (S.Pf <= p.Pop) return { lv: 'bad', key: 'burst', title: 'Burst predicted at operating pressure', text: 'B31G failure pressure ' + fx(S.Pf, 2) + ' MPa is below the operating pressure ' + fx(p.Pop, 2) + ' MPa. The line would rupture before the pit perforates.' };
  if (S.ERF > 1 || S.d50 >= 0.8 * p.wt) return { lv: 'warn', key: 'repair', title: 'Repair or pressure reduction required', text: 'ERF = ' + fx(S.ERF, 2) + ' > 1: the safe pressure is below MAOP. Repair, de-rate or re-inspect.' };
  if (S.lossPct > 40) return { lv: 'warn', key: 'watch', title: 'Significant local metal loss', text: 'Still above MAOP margin, but the loss rate justifies in-line inspection and mitigation.' };
  return { lv: 'ok', key: 'ok', title: 'Acceptable at this time', text: 'Failure pressure keeps the B31G safety margin above MAOP.' };
}
function renderKPIs(S) {
  const p = SIM.p, L = SIM.life;
  const lossCol = S.lossPct > 80 ? 'var(--red)' : S.lossPct > 50 ? 'var(--orange)' : S.lossPct > 25 ? 'var(--amber)' : 'var(--green)';
  const pfr = S.Pf / p.Pop;
  const pfCol = pfr <= 1 ? 'var(--red)' : S.ERF > 1 ? 'var(--amber)' : 'var(--green)';
  const tile = (l, tag, v, u, s, col, bar) => '<div class="kpi" style="--kc:' + col + '"><div class="kpi__l">' + l + '<em>' + tag + '</em></div><div class="kpi__v">' + v + '<small>' + u + '</small></div><div class="kpi__s">' + s + '</div>' + (bar != null ? '<div class="kpi__bar"><i style="width:' + clamp(bar, 0, 100) + '%"></i></div>' : '') + '</div>';
  $('kpis').innerHTML =
    tile('Deepest pit', 'P50', fx(S.d50, 2), 'mm', fx(S.lossPct, 0) + ' % of wall · P10–P90 ' + fx(S.d10, 1) + '–' + fx(S.d90, 1), lossCol, S.lossPct) +
    tile('Remaining wall', 'w', fx(S.rem, 2), 'mm', 'uniform loss ' + fx(S.uni, 2) + ' mm', lossCol, 100 - S.lossPct) +
    tile('Failure pressure', 'B31G', fx(S.Pf, 2), 'MPa', 'operating ' + fx(p.Pop, 2) + ' · MAOP ' + fx(p.maop, 2), pfCol, S.Pf / S.P0 * 100) +
    tile('Repair factor', 'ERF', fx(Math.min(S.ERF, 99), 2), '', S.ERF > 1 ? 'above 1 → repair / de-rate' : 'below 1 → acceptable', S.ERF > 1 ? 'var(--amber)' : 'var(--green)', S.ERF / 1.5 * 100) +
    tile('Probability of burst', 'POF', fx(S.POFb * 100, 0), '%', 'leak ' + fx(S.POFl * 100, 0) + ' % of segments', S.POFb > 0.5 ? 'var(--red)' : S.POFb > 0.05 ? 'var(--amber)' : 'var(--green)', S.POFb * 100) +
    tile('Predicted burst age', 'P50', fyr(L.burst, SIM.H), 'yr', 'ERF > 1 at ' + fyr(L.erf, SIM.H) + ' yr', Number.isFinite(L.burst) ? (L.burst <= p.tx ? 'var(--red)' : 'var(--amber)') : 'var(--green)', null);
}
function renderHUD(S) {
  $('hudYear').textContent = tNow.toFixed(1);
  const pr = PRESETS[activePreset];
  const same = pr && Object.keys(pr.p).every((k) => pr.p[k] === P[k]);
  $('hudCase').textContent = same ? pr.name : 'Custom scenario';
  const v = levelOf(S);
  const proj = tNow > SIM.p.tx + 1e-6 ? '<span class="alert" data-lv="warn">' + icon('i-info') + 'Projection beyond current age</span>' : '';
  $('hudAlert').innerHTML = '<span class="alert" data-lv="' + v.lv + '">' + icon(v.lv === 'ok' ? 'i-check' : 'i-warn') + esc(v.title) + '</span>' + proj;
}
let lastVerdict = '';
function renderStatus(S) {
  const ch = SIM.ch;
  const lvU = { Low: 'ok', Moderate: 'info', High: 'warn', Severe: 'bad' };
  $('appStatus').innerHTML =
    '<span class="pill" data-lv="' + lvU[S.uniClass] + '" title="NACE SP0775 category of the general rate"><i></i>Uniform ' + fx(ch.Vu, 3) + ' mm/yr · ' + S.uniClass + '</span>' +
    '<span class="pill" data-lv="' + lvU[S.pitClass] + '" title="NACE SP0775 category of the pitting rate (deepest pit / time)"><i></i>Pitting ' + fx(S.pitRate, 2) + ' mm/yr · ' + S.pitClass + '</span>' +
    '<span class="pill" data-lv="info"><i></i>' + esc(ch.regime) + '</span>';
  const v = levelOf(S);
  if (v.key !== lastVerdict) {
    if (lastVerdict && (v.key === 'burst' || v.key === 'leak')) announce(v.title + ' at ' + tNow.toFixed(1) + ' years.');
    lastVerdict = v.key;
  }
  renderVerdict(S, v);
}
function renderVerdict(S, v) {
  const p = SIM.p;
  const max = Math.max(S.P0, p.maop * PXE.C.SF) * 1.04;
  const pos = (x) => clamp(100 - x / max * 100, 0, 100);   // red on the left: lower pressure = worse
  $('verdict').innerHTML =
    '<div class="verdict" data-lv="' + v.lv + '"><div class="verdict__ic">' + icon(v.lv === 'ok' ? 'i-shield' : 'i-warn') + '</div><div><h4>' + esc(v.title) + '</h4><p>' + esc(v.text) + '</p></div></div>' +
    '<div class="gauge"><div class="gauge__track">' +
      '<div class="gauge__mk" style="left:' + pos(p.Pop) + '%"><span>Pop ' + fx(p.Pop, 2) + '</span></div>' +
      '<div class="gauge__mk" style="left:' + pos(p.maop * PXE.C.SF) + '%"><span>MAOP×1.39</span></div>' +
      '<div class="gauge__mk gauge__mk--pf" style="left:' + (100 - clamp(S.Pf / max * 100, 0, 100)) + '%"><span>Pf ' + fx(S.Pf, 2) + ' MPa</span></div>' +
    '</div></div>' +
    '<div class="kv"><span>Intact-pipe flow-stress pressure P₀</span><b>' + fx(S.P0, 2) + ' MPa</b>' +
    '<span>Safe pressure Pf / 1.39</span><b>' + fx(S.Psafe, 2) + ' MPa</b>' +
    '<span>Critical depth for burst at Pop</span><b>' + fx(SIM.life.dCrit * 100, 0) + ' % of wall</b>' +
    '<span>Deepest pit along whole line (Gumbel)</span><b>' + fx(S.line, 2) + ' mm · ' + fx(S.linePct, 0) + ' %</b></div>';
}

function renderTimelineMarks() {
  const L = SIM.life, H = SIM.H, m = [];
  m.push(['age', SIM.p.tx, 'Age ' + SIM.p.tx]);
  if (Number.isFinite(L.erf)) m.push(['erf', L.erf, 'ERF>1']);
  if (Number.isFinite(L.burst)) m.push(['burst', L.burst, 'Burst']);
  m.sort((a, b) => a[1] - b[1]);
  let prev = -1e9, row = 0;
  $('tMarks').innerHTML = m.map((x) => {
    const pos = x[1] / H * 100;
    row = pos - prev < 9 ? 1 - row : 0; prev = pos;
    return '<b data-k="' + x[0] + '" style="left:' + pos + '%;top:' + (row * 12) + 'px">' + x[2] + '</b>';
  }).join('');
}

/* play */
let playLast = 0;
function startPlay() {
  if (tNow >= SIM.H - 1e-6) tNow = 0;
  playing = true; playLast = performance.now();
  setPlayIcon();
  requestAnimationFrame(playStep);
}
function stopPlay() { playing = false; setPlayIcon(); }
function setPlayIcon() {
  const b = $('bPlay');
  b.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  b.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
  const r = $('bRun');
  r.querySelector('span').textContent = playing ? 'Pause animation' : 'Animate service life';
  r.querySelector('use').setAttribute('href', playing ? '#i-pause' : '#i-play');
}
function playStep(ts) {
  if (!playing) return;
  const dt = (ts - playLast) / 1000; playLast = ts;
  tNow = Math.min(SIM.H, tNow + dt * SIM.H / 14);
  frame(false);
  if (tNow >= SIM.H) { stopPlay(); frame(true); return; }
  requestAnimationFrame(playStep);
}

/* --------------------------------------------------------------------------
   4. Chart kit (SVG)
   -------------------------------------------------------------------------- */
function ticks(min, max, n) {
  const span = (max - min) || 1, s0 = span / (n || 5), mag = Math.pow(10, Math.floor(Math.log10(s0))), e = s0 / mag;
  const st = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag, out = [];
  for (let v = Math.ceil(min / st - 1e-9) * st; v <= max + 1e-9; v += st) out.push(Number(v.toFixed(10)));
  return out;
}
const tickFmt = (v) => (Math.abs(v) >= 1000 ? NF.format(v) : Number(v.toFixed(3)).toString());

function lineChart(el, cfg) {
  const W = Math.max(320, el.clientWidth || 640), H = cfg.h || 250;
  const m = { l: 50, r: cfg.r || 18, t: 12, b: 34 };
  const xs = cfg.series[0].x, x1 = cfg.xmax != null ? cfg.xmax : xs[xs.length - 1];
  let y1 = cfg.ymax != null ? cfg.ymax : 0;
  if (cfg.ymax == null) cfg.series.forEach((s) => { (s.band ? s.band[1] : s.y).forEach((v) => { if (Number.isFinite(v)) y1 = Math.max(y1, v); }); });
  (cfg.hlines || []).forEach((h) => { if (cfg.ymax == null) y1 = Math.max(y1, h.y); });
  y1 = cfg.ymax != null ? y1 : (y1 || 1) * 1.08;
  const y0 = cfg.ymin || 0;
  const X = (v) => m.l + v / x1 * (W - m.l - m.r), Y = (v) => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
  let g = '';
  ticks(y0, y1, 5).forEach((v) => { g += '<line class="gr" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text x="' + (m.l - 7) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + tickFmt(v) + '</text>'; });
  ticks(0, x1, Math.max(4, Math.round(W / 110))).forEach((v) => { g += '<text x="' + X(v) + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + tickFmt(v) + '</text>'; });
  (cfg.zones || []).forEach((z) => { g += '<rect x="' + X(z.x0) + '" y="' + m.t + '" width="' + Math.max(0, X(z.x1) - X(z.x0)) + '" height="' + (H - m.t - m.b) + '" fill="' + z.color + '"/>' + (z.label ? '<text x="' + (X(z.x0) + 6) + '" y="' + (m.t + 13) + '" style="fill:#62788f;font-size:10.5px">' + z.label + '</text>' : ''); });
  const pts = (x, y) => Array.from(x, (v, i) => X(v).toFixed(1) + ',' + Y(clamp(y[i], y0, y1)).toFixed(1)).join(' ');
  cfg.series.forEach((s) => {
    if (s.band) {
      const up = Array.from(s.x, (v, i) => X(v).toFixed(1) + ',' + Y(clamp(s.band[1][i], y0, y1)).toFixed(1));
      const dn = Array.from(s.x, (v, i) => X(v).toFixed(1) + ',' + Y(clamp(s.band[0][i], y0, y1)).toFixed(1)).reverse();
      g += '<polygon points="' + up.concat(dn).join(' ') + '" fill="' + s.color + '" opacity="0.16"/>';
    }
  });
  cfg.series.forEach((s) => {
    if (s.fill) g += '<polygon points="' + X(s.x[0]) + ',' + Y(y0) + ' ' + pts(s.x, s.y) + ' ' + X(s.x[s.x.length - 1]) + ',' + Y(y0) + '" fill="' + s.color + '" opacity="0.08"/>';
    g += '<polyline fill="none" stroke="' + s.color + '" stroke-width="' + (s.w || 2.2) + '" ' + (s.dash ? 'stroke-dasharray="' + s.dash + '"' : '') + ' stroke-linejoin="round" points="' + pts(s.x, s.y) + '"/>';
  });
  (cfg.hlines || []).forEach((h) => { if (h.y > y1 || h.y < y0) return; g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(h.y) + '" y2="' + Y(h.y) + '" stroke="' + h.color + '" stroke-dasharray="5 4" stroke-width="1.4"/><text x="' + (W - m.r - 4) + '" y="' + (Y(h.y) - 5) + '" text-anchor="end" style="fill:' + h.color + ';font-weight:650">' + h.label + '</text>'; });
  (cfg.vlines || []).forEach((v) => { if (!Number.isFinite(v.x) || v.x > x1) return; g += '<line x1="' + X(v.x) + '" x2="' + X(v.x) + '" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="' + v.color + '" stroke-dasharray="' + (v.dash || '2 4') + '" stroke-width="1.4"/>' + (v.label ? '<text x="' + (X(v.x) + 5) + '" y="' + (m.t + 26) + '" style="fill:' + v.color + ';font-weight:650">' + v.label + '</text>' : ''); });
  g += '<line class="ax" x1="' + m.l + '" x2="' + m.l + '" y1="' + m.t + '" y2="' + (H - m.b) + '"/><line class="ax" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + (H - m.b) + '" y2="' + (H - m.b) + '"/>';
  g += '<text class="lbl" x="' + ((W + m.l) / 2) + '" y="' + (H - 3) + '" text-anchor="middle">' + cfg.xl + '</text><text class="lbl" transform="translate(12 ' + ((H - m.b + m.t) / 2) + ') rotate(-90)" text-anchor="middle">' + cfg.yl + '</text>';
  g += '<line class="cursor" x1="0" x2="0" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="#38d6f5" stroke-width="1" opacity="0"/>';
  g += '<line class="nowline" x1="0" x2="0" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="#e7eef8" stroke-dasharray="1 3" stroke-width="1.3" opacity="0"/>';
  const legend = cfg.legend === false ? '' : '<div class="legend">' + cfg.series.filter((s) => s.name).map((s) => '<span><i style="background:' + s.color + '"></i>' + s.name + '</span>').join('') + (cfg.hlines || []).map((h) => '<span><i style="background:' + h.color + ';height:2px"></i>' + h.label + '</span>').join('') + '</div>';
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(cfg.aria || cfg.yl) + '">' + g + '<rect class="hit" x="' + m.l + '" y="' + m.t + '" width="' + (W - m.l - m.r) + '" height="' + (H - m.t - m.b) + '" fill="transparent"/></svg>' + legend + '<div class="tip" hidden></div>';
  el._X = X; el._cfg = cfg; el._x1 = x1;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), cur = svg.querySelector('.cursor');
  const hit = svg.querySelector('.hit');
  hit.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) / r.width * W;
    const xv = clamp((sx - m.l) / (W - m.l - m.r) * x1, 0, x1);
    const s0 = cfg.series[0], n = s0.x.length;
    let i = 0, best = Infinity;
    for (let k = 0; k < n; k++) { const d = Math.abs(s0.x[k] - xv); if (d < best) { best = d; i = k; } }
    cur.setAttribute('x1', X(s0.x[i])); cur.setAttribute('x2', X(s0.x[i])); cur.setAttribute('opacity', '0.8');
    tip.hidden = false;
    tip.innerHTML = '<div style="color:#93a7c1;margin-bottom:3px">' + (cfg.xtip || 't') + ' = <b>' + s0.x[i].toFixed(1) + '</b> ' + (cfg.xu || 'yr') + '</div>' +
      cfg.series.filter((s) => s.name).map((s) => { const j = Math.min(i, s.y.length - 1); return '<div><i style="background:' + s.color + '"></i>' + s.name + ': <b>' + (cfg.yfmt ? cfg.yfmt(s.y[j]) : s.y[j].toFixed(2)) + '</b></div>'; }).join('');
    const px = (X(s0.x[i]) / W) * r.width;
    tip.style.left = Math.min(px + 12, r.width - tip.offsetWidth - 4) + 'px';
    tip.style.top = '8px';
  });
  hit.addEventListener('pointerleave', () => { tip.hidden = true; cur.setAttribute('opacity', '0'); });
}
function setNowLine(el, t) {
  if (!el || !el._X) return;
  const l = el.querySelector('.nowline');
  if (!l) return;
  l.setAttribute('x1', el._X(t)); l.setAttribute('x2', el._X(t)); l.setAttribute('opacity', t <= el._x1 ? '0.9' : '0');
}
function markCursor() { $$('#cMain .chart-sub').forEach((c) => setNowLine(c, tNow)); }

/* --------------------------------------------------------------------------
   5. Panels
   -------------------------------------------------------------------------- */
function renderPanels() {
  renderChain();
  renderMain();
  if (tab === 'ana') renderAnalysis();
  if (tab === 'int') renderIntegrity();
  if (tab === 'case') renderCase();
  if (tab === 'sc') renderScenarios();
  if (tab === 'mod') renderModel();
  $('nrep').textContent = SIM.REPS;
}

function renderChain() {
  const ch = SIM.ch, p = SIM.p;
  const row = (n, t, s, v, hi) => '<div class="chain__row' + (hi ? ' chain__row--hi' : '') + '"><span class="chain__n">' + n + '</span><div>' + t + '<small>' + s + '</small></div><b>' + v + '</b></div>';
  const maxC = Math.max(...ch.contrib.map((c) => c[1]), 0.01);
  $('chain').innerHTML = '<div class="chain">' +
    row(1, 'CO₂ corrosion rate (de Waard–Lotz–Dugstad)', 'f<sub>CO₂</sub> ' + fx(ch.fCO2, 3) + ' bar · pH<sub>CO₂</sub> ' + fx(ch.pHCO2, 2) + ' · scale factor ' + fx(ch.Fs, 2) + ' · local velocity ' + fx(ch.Uloc, 2) + ' m/s', fx(ch.Vco2, 3) + ' mm/yr') +
    row(2, '× H₂S film, + O₂ ingress', 'F<sub>H₂S</sub> ' + fx(ch.FH2S, 2) + ' · O₂ term ' + fx(ch.Vo2, 3) + ' mm/yr', fx(ch.Vco2 * ch.FH2S + ch.Vo2, 3) + ' mm/yr') +
    row(3, '× water wetting', 'F<sub>w</sub> ' + fx(ch.Fw, 2) + (p.accum ? ' — trapped water at the low point' : ''), fx(ch.Vu0, 3) + ' mm/yr') +
    row(4, '× (1 − inhibition) = general rate', 'efficiency × availability = ' + fx(ch.inh * 100, 0) + ' % · NACE category ' + PXE.classUniform(ch.Vu), fx(ch.Vu, 3) + ' mm/yr') +
    row(5, 'Pitting factor (localisation)', 'base ' + PXE.C.PF0 + ' + contributions below' + (ch.pigK > 0 ? ' · pigging removes ' + fx(75 * ch.pigK, 0) + ' % of deposits' : ''), '× ' + fx(ch.PF, 2)) +
    '<div class="pfbars">' + ch.contrib.map((c) => '<div class="pfbar"><span>' + c[0] + '</span><i style="width:' + (c[1] / maxC * 100) + '%;opacity:' + (c[1] > 0 ? 1 : 0.15) + '"></i><b>+' + fx(c[1], 2) + '</b></div>').join('') + '</div>' +
    row(6, 'Mean pit growth in the first year', 'K<sub>cal</sub> ' + PXE.C.KCAL + ' × (general under deposits + MIC ' + fx(ch.Vmic, 3) + ') × PF · then d = k·τ<sup>' + p.nu + '</sup>', fx(ch.PR, 3) + ' mm', true) +
    '</div>';
}

function renderMain() {
  const el = $('cMain'), s = SIM, p = s.p;
  el.innerHTML = '<div class="chart chart-sub" id="cMainA"></div><div class="chart chart-sub" id="cMainB" style="margin-top:8px"></div>';
  const zones = [{ x0: p.tx, x1: s.H, color: 'rgba(56,214,245,0.04)', label: 'projection' }];
  lineChart($('cMainA'), {
    series: [
      { name: 'Deepest pit P50', color: '#f97316', x: s.time, y: s.P50, band: [s.P10, s.P90], w: 2.6 },
      { name: 'Uniform loss', color: '#93a7c1', x: s.time, y: s.unif, dash: '6 4', w: 1.6 }
    ],
    hlines: [{ y: p.wt, label: 'Wall ' + p.wt + ' mm', color: '#f43f5e' }, { y: 0.8 * p.wt, label: '80 % limit', color: '#f6b445' }],
    vlines: [{ x: p.tx, color: '#38d6f5', label: 'age ' + p.tx, dash: '4 3' }],
    zones, ymax: p.wt * 1.08, xl: 'Time in service [yr]', yl: 'Metal loss [mm]', h: 250, aria: 'Deepest pit depth versus time with P10–P90 band'
  });
  lineChart($('cMainB'), {
    series: [{ name: 'Failure pressure (B31G, P50)', color: '#38d6f5', x: s.time, y: s.Pf50, band: [s.Pf10, s.Pf90], w: 2.4 },
      { name: 'P(burst) × 10 MPa', color: '#f43f5e', x: s.time, y: Array.from(s.POFb, (v) => v * 10), dash: '3 3', w: 1.6 }],
    hlines: [{ y: p.Pop, label: 'Operating ' + p.Pop + ' MPa', color: '#f6b445' }, { y: p.maop, label: 'MAOP ' + p.maop, color: '#a78bfa' }],
    vlines: [{ x: s.life.burst, color: '#f43f5e', label: Number.isFinite(s.life.burst) ? 'burst ' + s.life.burst.toFixed(1) + ' yr' : '' }],
    zones, xl: 'Time in service [yr]', yl: 'Pressure [MPa]', h: 220, aria: 'Failure pressure versus time'
  });
  markCursor();
}

/* ---------- analysis ---------- */
let sensCache = null, sensJob = 0;
function renderAnalysis() {
  const s = SIM, p = s.p;
  $('anaNote').innerHTML = s.N + ' pits per replicate segment · ' + s.REPS + ' replicates · segment ' + s.Lseg.toFixed(1) + ' m × ' + Math.round(s.arc * 360) + '° wetted arc (' + s.area.toFixed(2) + ' m²) · mean initiation ' + s.tauInit.toFixed(1) + ' yr · ' + Math.round(s.pMeta * 100) + ' % of pits repassivate · run time ' + Math.round(s.ms) + ' ms';
  // histogram
  const d = PXE.pitDepths(s, tNow), uni = s.ch.Vu * tNow;
  const vals = Array.from(d).filter((v) => v > 0).map((v) => Math.min(p.wt, v + uni));
  histChart($('cHist'), vals, p.wt);
  clockChart($('cClock'), s.pits0, d, p.wt);
  gumbelChart($('cGum'), PXE.gumbel(s, Math.max(tNow, 0.5)), p);
  if (sensCache) tornadoChart($('cTor'), sensCache); else runSensitivity();
}
function histChart(el, vals, wt) {
  const W = Math.max(320, el.clientWidth || 600), H = 240, m = { l: 46, r: 14, t: 12, b: 34 }, nb = 20;
  const bins = new Array(nb).fill(0);
  vals.forEach((v) => { bins[Math.min(nb - 1, Math.floor(v / wt * nb))]++; });
  const ymax = Math.max(...bins, 1) * 1.1;
  const X = (i) => m.l + i / nb * (W - m.l - m.r), Y = (v) => H - m.b - v / ymax * (H - m.t - m.b);
  let g = '';
  ticks(0, ymax, 4).forEach((v) => { g += '<line class="gr" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text x="' + (m.l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + tickFmt(v) + '</text>'; });
  bins.forEach((c, i) => { const f = (i + 0.5) / nb; g += '<rect x="' + (X(i) + 1) + '" y="' + Y(c) + '" width="' + (X(1) - X(0) - 2) + '" height="' + (H - m.b - Y(c)) + '" rx="2" fill="' + rampCss(f) + '"><title>' + (i / nb * wt).toFixed(2) + '–' + ((i + 1) / nb * wt).toFixed(2) + ' mm: ' + c + ' pits</title></rect>'; });
  [0, 0.25, 0.5, 0.75, 1].forEach((f) => { g += '<text x="' + X(f * nb) + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + (f * wt).toFixed(1) + '</text>'; });
  g += '<line class="ax" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + (H - m.b) + '" y2="' + (H - m.b) + '"/>';
  g += '<text class="lbl" x="' + ((W + m.l) / 2) + '" y="' + (H - 3) + '" text-anchor="middle">Local metal loss [mm]</text><text class="lbl" transform="translate(12 ' + (H / 2) + ') rotate(-90)" text-anchor="middle">Number of pits</text>';
  const act = vals.length, mean = act ? vals.reduce((a, b) => a + b, 0) / act : 0;
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Histogram of pit depths">' + g + '</svg><div class="legend"><span>' + act + ' active pits</span><span>mean ' + mean.toFixed(2) + ' mm</span><span>max ' + (act ? Math.max(...vals).toFixed(2) : '0') + ' mm</span></div>';
}
function rampCss(f) {
  const st = [[0, [111, 120, 132]], [0.12, [138, 106, 76]], [0.35, [217, 102, 26]], [0.6, [190, 45, 20]], [0.85, [120, 14, 14]], [1, [255, 26, 64]]];
  f = clamp(f, 0, 1);
  for (let i = 1; i < st.length; i++) if (f <= st[i][0]) { const a = st[i - 1], b = st[i], k = (f - a[0]) / (b[0] - a[0]); return 'rgb(' + a[1].map((v, j) => Math.round(v + (b[1][j] - v) * k)).join(',') + ')'; }
  return 'rgb(255,40,80)';
}
function clockChart(el, P, d, wt) {
  const S = Math.min(Math.max(280, el.clientWidth || 300), 360), c = S / 2, R = S / 2 - 34, n = 24;
  const cnt = new Array(n).fill(0), mx = new Array(n).fill(0);
  for (let j = 0; j < P.N; j++) { if (d[j] <= 0) continue; const k = Math.floor((((P.theta[j] % 360) + 360) % 360) / 360 * n) % n; cnt[k]++; mx[k] = Math.max(mx[k], d[j]); }
  const cm = Math.max(...cnt, 1);
  let g = '<circle cx="' + c + '" cy="' + c + '" r="' + R + '" fill="none" stroke="#2a3f5a"/><circle cx="' + c + '" cy="' + c + '" r="' + (R * 0.5) + '" fill="none" stroke="#162538"/>';
  for (let k = 0; k < n; k++) {
    const a0 = k / n * 2 * Math.PI, a1 = (k + 1) / n * 2 * Math.PI, r = 8 + (R - 8) * cnt[k] / cm;
    const p = (a, rr) => (c + rr * Math.sin(a)).toFixed(1) + ',' + (c - rr * Math.cos(a)).toFixed(1);
    if (cnt[k]) g += '<path d="M' + p(a0, 8) + ' L' + p(a0, r) + ' A' + r + ' ' + r + ' 0 0 1 ' + p(a1, r) + ' L' + p(a1, 8) + ' Z" fill="' + rampCss(mx[k] / wt) + '" stroke="#0b1625"><title>' + cnt[k] + ' pits, deepest ' + mx[k].toFixed(2) + ' mm</title></path>';
  }
  [[12, 0], [3, 90], [6, 180], [9, 270]].forEach((h) => { const a = h[1] * Math.PI / 180; g += '<text x="' + (c + (R + 16) * Math.sin(a)) + '" y="' + (c - (R + 16) * Math.cos(a) + 4) + '" text-anchor="middle" class="lbl">' + h[0] + '</text>'; });
  g += '<text x="' + c + '" y="' + (c + 4) + '" text-anchor="middle" style="fill:#62788f;font-size:10px">flow ⊙</text>';
  el.innerHTML = '<svg viewBox="0 0 ' + S + ' ' + S + '" style="max-width:' + S + 'px;margin:auto" role="img" aria-label="Distribution of pits by clock position">' + g + '</svg><div class="legend" style="justify-content:center"><span>bar length = number of pits</span><span>colour = deepest pit in sector</span></div>';
}
function gumbelChart(el, G, p) {
  const W = Math.max(320, el.clientWidth || 600), H = 240, m = { l: 50, r: 16, t: 12, b: 34 };
  const yT = Math.log(G.T) + 0.3665;
  const x0 = -2, x1 = Math.max(5, yT + 0.5);
  const ymax = p.wt * 1.08;
  const X = (v) => m.l + (v - x0) / (x1 - x0) * (W - m.l - m.r), Y = (v) => H - m.b - v / ymax * (H - m.t - m.b);
  let g = '';
  ticks(0, ymax, 5).forEach((v) => { g += '<line class="gr" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text x="' + (m.l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + tickFmt(v) + '</text>'; });
  ticks(x0, x1, 6).forEach((v) => { g += '<text x="' + X(v) + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + tickFmt(v) + '</text>'; });
  g += '<line x1="' + X(x0) + '" y1="' + Y(clamp(G.mu + G.beta * x0, 0, ymax)) + '" x2="' + X(x1) + '" y2="' + Y(clamp(G.mu + G.beta * x1, 0, ymax)) + '" stroke="#38d6f5" stroke-width="2"/>';
  G.pts.forEach((q) => { g += '<circle cx="' + X(q[0]) + '" cy="' + Y(Math.min(q[1], ymax)) + '" r="3.2" fill="#f97316" opacity=".85"/>'; });
  g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(p.wt) + '" y2="' + Y(p.wt) + '" stroke="#f43f5e" stroke-dasharray="5 4"/><text x="' + (m.l + 4) + '" y="' + (Y(p.wt) - 5) + '" style="fill:#f43f5e;font-weight:650">wall</text>';
  g += '<circle cx="' + X(yT) + '" cy="' + Y(Math.min(G.lineMedian, ymax)) + '" r="6" fill="none" stroke="#fff" stroke-width="2"/><text x="' + (X(yT) - 8) + '" y="' + (Y(Math.min(G.lineMedian, ymax)) + 18) + '" text-anchor="end" style="fill:#fff;font-weight:650">whole line ≈ ' + G.lineMedian.toFixed(2) + ' mm</text>';
  g += '<line class="ax" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + (H - m.b) + '" y2="' + (H - m.b) + '"/><line class="ax" x1="' + m.l + '" x2="' + m.l + '" y1="' + m.t + '" y2="' + (H - m.b) + '"/>';
  g += '<text class="lbl" x="' + ((W + m.l) / 2) + '" y="' + (H - 3) + '" text-anchor="middle">Reduced variate y = −ln(−ln F)</text><text class="lbl" transform="translate(12 ' + (H / 2) + ') rotate(-90)" text-anchor="middle">Deepest loss per segment [mm]</text>';
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gumbel plot">' + g + '</svg><div class="legend"><span>μ = ' + G.mu.toFixed(2) + ' mm</span><span>β = ' + G.beta.toFixed(3) + ' mm</span><span>' + NF.format(Math.round(G.T)) + ' segments in ' + p.lineKm + ' km</span></div>';
}
const SENS_KEYS = [
  { key: 'T', label: 'Temperature', min: 5, max: 120 }, { key: 'pCO2', label: 'CO₂ pressure', min: 0, max: 10 },
  { key: 'cl', label: 'Chloride', min: 0, max: 300000 }, { key: 'pH', label: 'pH (±0.5)', abs: 0.5, min: 3.5, max: 8.5 },
  { key: 'U', label: 'Velocity', min: 0.1, max: 10 }, { key: 'mic', label: 'MIC (±1 level)', abs: 1, min: 0, max: 3 },
  { key: 'dep', label: 'Deposits (±1 level)', abs: 1, min: 0, max: 3 }, { key: 'inhAv', label: 'Inhibitor availability (±10 pts)', abs: 10, min: 0, max: 100 },
  { key: 'o2', label: 'O₂ ingress (±20 ppb)', abs: 20, min: 0, max: 2000 }, { key: 'nu', label: 'Growth exponent ν (±0.1)', abs: 0.1, min: 0.3, max: 1 }
];
function runSensitivity() {
  const job = ++sensJob, p = engineP(P);
  const base = PXE.simulate(p, { reps: 24, nt: 41 });
  const b0 = PXE.interp(base, base.P50, p.tx);
  const out = [];
  let i = 0;
  $('cTor').innerHTML = '<p class="note">Computing ' + SENS_KEYS.length * 2 + ' extra runs…</p>';
  const step = () => {
    if (job !== sensJob) return;
    if (i >= SENS_KEYS.length) {
      sensCache = { rows: out.sort((a, b) => (Math.abs(b.hi) + Math.abs(b.lo)) - (Math.abs(a.hi) + Math.abs(a.lo))), b0, wt: p.wt };
      if (tab === 'ana') tornadoChart($('cTor'), sensCache);
      return;
    }
    const k = SENS_KEYS[i++], v = p[k.key], dv = k.abs != null ? k.abs : Math.abs(v) * 0.2;
    const lo = Object.assign({}, p, { [k.key]: clamp(v - dv, k.min, k.max) }), hi = Object.assign({}, p, { [k.key]: clamp(v + dv, k.min, k.max) });
    const sl = PXE.simulate(lo, { reps: 24, nt: 41 }), sh = PXE.simulate(hi, { reps: 24, nt: 41 });
    out.push({ label: k.label, lo: PXE.interp(sl, sl.P50, p.tx) - b0, hi: PXE.interp(sh, sh.P50, p.tx) - b0 });
    setTimeout(step, 0);
  };
  setTimeout(step, 30);
}
function tornadoChart(el, S) {
  const rows = S.rows, W = Math.max(320, el.clientWidth || 600), rh = 22, m = { l: 190, r: 50, t: 10, b: 30 }, H = m.t + m.b + rows.length * rh;
  const mx = Math.max(...rows.map((r) => Math.max(Math.abs(r.lo), Math.abs(r.hi))), 0.01) * 1.1;
  const X = (v) => m.l + (v + mx) / (2 * mx) * (W - m.l - m.r);
  let g = '<line class="ax" x1="' + X(0) + '" x2="' + X(0) + '" y1="' + m.t + '" y2="' + (H - m.b) + '"/>';
  rows.forEach((r, i) => {
    const y = m.t + i * rh + 3;
    g += '<text x="' + (m.l - 8) + '" y="' + (y + 12) + '" text-anchor="end">' + r.label + '</text>';
    [[r.lo, '#38d6f5'], [r.hi, '#f97316']].forEach((q) => { const a = X(Math.min(0, q[0])), b = X(Math.max(0, q[0])); g += '<rect x="' + a + '" y="' + y + '" width="' + Math.max(1, b - a) + '" height="' + (rh - 7) + '" rx="3" fill="' + q[1] + '" opacity=".85"><title>' + (q[0] >= 0 ? '+' : '') + q[0].toFixed(2) + ' mm</title></rect>'; });
  });
  ticks(-mx, mx, 4).forEach((v) => { g += '<text x="' + X(v) + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + (v > 0 ? '+' : '') + tickFmt(v) + '</text>'; });
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Sensitivity tornado">' + g + '</svg><div class="legend"><span><i style="background:#38d6f5"></i>input decreased</span><span><i style="background:#f97316"></i>input increased</span><span>change in deepest pit (mm) from ' + S.b0.toFixed(2) + ' mm</span></div>';
}

/* ---------- integrity ---------- */
function renderIntegrity() {
  const s = SIM, p = s.p, S = PXE.summary(s, tNow), L = s.life, b = PXE.b31g(p, S.d50);
  lineChart($('cPf'), {
    series: [{ name: 'Pf P50', color: '#38d6f5', x: s.time, y: s.Pf50, band: [s.Pf10, s.Pf90] }, { name: 'Safe pressure Pf/1.39', color: '#34d399', x: s.time, y: Array.from(s.Pf50, (v) => v / PXE.C.SF), dash: '6 4', w: 1.6 }],
    hlines: [{ y: p.Pop, label: 'Operating', color: '#f6b445' }, { y: p.maop, label: 'MAOP', color: '#a78bfa' }],
    vlines: [{ x: p.tx, color: '#93a7c1', label: 'age' }], xl: 'Time in service [yr]', yl: 'Pressure [MPa]', h: 250
  });
  lineChart($('cPof'), {
    series: [{ name: 'Burst (Pf ≤ Pop)', color: '#f43f5e', x: s.time, y: Array.from(s.POFb, (v) => v * 100), fill: true },
      { name: 'Depth > 80 % wall', color: '#f6b445', x: s.time, y: Array.from(s.POF80, (v) => v * 100), dash: '6 4' },
      { name: 'Leak (through-wall)', color: '#a78bfa', x: s.time, y: Array.from(s.POFl, (v) => v * 100), dash: '2 3' }],
    ymax: 100, vlines: [{ x: p.tx, color: '#93a7c1', label: 'age' }], xl: 'Time in service [yr]', yl: 'Probability [%]', h: 250, yfmt: (v) => v.toFixed(0) + ' %'
  });
  const next = Number.isFinite(L.erf) ? Math.max(0, (L.erf - p.tx) / 2) : Infinity;
  const row = (a, v, n) => '<tr><td>' + a + '</td><td class="num">' + v + '</td><td>' + (n || '') + '</td></tr>';
  $('lifeTbl').innerHTML = '<div class="table-wrap"><table><thead><tr><th>Milestone (P50 curve)</th><th class="num">Age [yr]</th><th>Meaning</th></tr></thead><tbody>' +
    row('ERF reaches 1', fyr(L.erf, s.H), 'safe pressure falls below MAOP → repair or de-rate') +
    row('Burst at operating pressure', fyr(L.burst, s.H), 'Pf = ' + p.Pop + ' MPa (critical depth ' + (L.dCrit * 100).toFixed(0) + ' % wall)') +
    row('Depth reaches 80 % of wall', fyr(L.lim80, s.H), 'B31G applicability limit') +
    row('Through-wall leak', fyr(L.leak, s.H), 'pit perforates the wall') +
    row('Suggested re-inspection', Number.isFinite(next) ? (next <= 0 ? 'now' : 'within ' + next.toFixed(1) + ' yr') : 'routine', 'half the time remaining to ERF = 1') +
    '</tbody></table></div>';
  const r2 = (a, v) => '<tr><td>' + a + '</td><td class="num">' + v + '</td></tr>';
  $('b31Tbl').innerHTML = '<div class="table-wrap"><table><tbody>' +
    r2('D × t', p.OD + ' × ' + p.wt + ' mm') + r2('SMYS · flow stress σ<sub>f</sub> = SMYS + 69', p.smys + ' · ' + (p.smys + 68.95).toFixed(0) + ' MPa') +
    r2('Corroded length L', NF.format(p.L) + ' mm') + r2('z = L²/(D·t) · Folias M', fx(b.z, 1) + ' · ' + fx(b.M, 2)) +
    r2('Depth d (P50 at ' + tNow.toFixed(1) + ' yr) · d/t', fx(S.d50, 2) + ' mm · ' + fx(S.d50 / p.wt, 3)) +
    r2('P₀ = 2σ<sub>f</sub>t/D', fx(b.P0, 2) + ' MPa') + r2('P<sub>f</sub> = P₀(1−0.85d/t)/(1−0.85d/(tM))', fx(b.Pf, 2) + ' MPa') +
    r2('P<sub>safe</sub> = P<sub>f</sub>/1.39 · ERF = MAOP/P<sub>safe</sub>', fx(b.Psafe, 2) + ' MPa · ' + fx(b.ERF, 2)) + '</tbody></table></div>';
  const cls = (c) => '<span class="cls" data-c="' + c + '">' + c + '</span>';
  $('naceTbl').innerHTML = '<div class="table-wrap"><table><thead><tr><th>Category</th><th class="num">Uniform [mm/yr]</th><th class="num">Pitting [mm/yr]</th></tr></thead><tbody>' +
    '<tr><td>' + cls('Low') + '</td><td class="num">&lt; 0.025</td><td class="num">&lt; 0.13</td></tr><tr><td>' + cls('Moderate') + '</td><td class="num">0.025 – 0.12</td><td class="num">0.13 – 0.20</td></tr>' +
    '<tr><td>' + cls('High') + '</td><td class="num">0.13 – 0.25</td><td class="num">0.21 – 0.38</td></tr><tr><td>' + cls('Severe') + '</td><td class="num">&gt; 0.25</td><td class="num">&gt; 0.38</td></tr>' +
    '<tr><td><b>This scenario</b></td><td class="num">' + fx(s.ch.Vu, 3) + ' → ' + cls(S.uniClass) + '</td><td class="num">' + fx(S.pitRate, 3) + ' → ' + cls(S.pitClass) + '</td></tr></tbody></table></div>' +
    '<p class="note">Pitting rate here = deepest pit (P50) divided by time in service, i.e. the long-term average; early-life rates are higher because growth slows with ν &lt; 1.</p>';
}

/* ---------- case study ---------- */
const CASE = {
  facts: [
    ['Date / time', '19 Aug 2000, 05:26 MDT', 'Rupture near the Pecos River crossing, Carlsbad, New Mexico'],
    ['Pipeline', 'Line 1103, El Paso Natural Gas Co.', 'Natural-gas transmission, built 1950'],
    ['Pipe', '30 in OD (762 mm), API 5LX grade X52', 'Nominal wall 0.335 in (8.51 mm), DSAW seam'],
    ['Pressure', '≈ 675 psig (4.65 MPa) at failure', 'MAOP 837 psig (5.77 MPa), 72 % SMYS'],
    ['Consequences', '12 fatalities; fire for 55 min', 'Crater 51 ft wide × 113 ft long; 49 ft of pipe ejected'],
    ['Damage found', 'Internal corrosion on the pipe bottom', 'Max wall reduction 72 %; damaged length 21 ft 5 in (6.53 m)'],
    ['Deposits / water', 'Liquids and solids accumulated at a low point', 'Drip upstream ~70 % filled with blackish material'],
    ['Chemistry', 'Chlorides in all samples', '> 9 000 ppm in 3 of 4 line samples; up to 333 000–400 000 ppm; pH 6.2–6.4'],
    ['Microbes', 'SRB in 10 of 11 samples; APB > 10⁴ cells/mL in 9 of 13 pit samples', 'Anaerobic bacteria in all deposit samples'],
    ['Mitigation', 'No inhibitor injected; no coupons', 'Rupture section could not be pigged (drip, reduced-port valve)'],
    ['Probable cause', '“…significant reduction in pipe wall thickness due to severe internal corrosion”', 'Corrosion control program failed to prevent, detect, or control it']
  ],
  timeline: [
    ['1950', 'Line 1103 constructed with 0.335 in X52 pipe and a drip (liquid trap) near the river.'],
    ['mid-1970s', 'Pigging facilities added — but the section past block valve No. 6, including the drip, cannot be pigged.'],
    ['1989', 'The drip on neighbouring line 1100 is removed; its liquids and solids can now flow into line 1103.'],
    ['19 Aug 2000', 'Rupture at 675 psig, below MAOP. Fire burns 55 min; 12 campers killed.', 'bad'],
    ['After 2000', 'During a hydrostatic test of the rebuilt line, line 1103 fails again ~2 097 ft downstream — pitting at the bottom, ≈ 69 % wall loss.', 'bad'],
    ['Jun 2001', 'OPS proposes a $2.525 million civil penalty.'],
    ['Feb 2003', 'NTSB adopts report PAR-03/01.']
  ]
};
function caseCompare() {
  const p = engineP(PRESETS.carlsbad.p);
  const s = PXE.simulate(p);
  const S = PXE.summary(s, p.tx);
  const obs = 0.72 * p.wt;
  const bObs = PXE.b31g(p, obs);
  return { s, S, obs, bObs, p };
}
function renderCase() {
  const C = caseCompare();
  const isCase = activePreset === 'carlsbad';
  $('caseBody').innerHTML =
    '<div class="case-hero"><p class="eyebrow" style="color:#fb7185">Real failure · NTSB/PAR-03/01</p><h2>Carlsbad, New Mexico — 19 August 2000</h2>' +
    '<p>A 50-year-old 30-inch natural-gas pipeline ruptured beside the Pecos River. Water, chlorides, solids and bacteria had collected for years at a low point that cleaning pigs could not reach. Internal pits along the 6 o’clock position had removed up to 72 % of the wall; the pipe burst at normal operating pressure before any pit leaked.</p>' +
    '<button type="button" class="btn btn--accent" id="bLoadCase">' + icon('i-play') + (isCase ? 'Case loaded — animate 1950 → 2000' : 'Load this case into the simulator') + '</button>' +
    '<div class="case-stats"><div class="case-stat"><b>12</b><span>fatalities</span></div><div class="case-stat"><b>72 %</b><span>max wall loss (internal)</span></div><div class="case-stat"><b>50 yr</b><span>in service (1950 → 2000)</span></div><div class="case-stat"><b>4.65 MPa</b><span>operating pressure at rupture</span></div></div></div>' +
    '<div class="grid-2"><article class="card"><div class="card__head"><div><h3>Key facts (from the NTSB report)</h3></div></div><div class="table-wrap"><table><thead><tr><th>Item</th><th>Reported</th><th>Detail</th></tr></thead><tbody>' +
    CASE.facts.map((f) => '<tr><td><b>' + f[0] + '</b></td><td>' + esc(f[1]) + '</td><td>' + esc(f[2]) + '</td></tr>').join('') + '</tbody></table></div></article>' +
    '<article class="card"><div class="card__head"><div><h3>Timeline</h3></div></div><div class="tline">' + CASE.timeline.map((t) => '<div class="tline__i" data-k="' + (t[2] || '') + '"><b>' + t[0] + '</b><p>' + esc(t[1]) + '</p></div>').join('') + '</div></article></div>' +
    '<article class="card"><div class="card__head"><div><h3>PIT-X versus the field observation</h3><p class="card__sub">Carlsbad preset: NTSB-reported inputs plus stated assumptions (T, CO₂, velocity, growth exponent).</p></div></div>' +
    '<div class="cmp"><div class="cmp__c"><span>Deepest internal loss at 50 yr</span><b>' + fx(C.S.lossPct, 0) + ' % <small style="font-size:13px;color:#93a7c1">model P50</small></b><small>observed 72 % · P10–P90 ' + fx(C.S.d10 / C.p.wt * 100, 0) + '–' + fx(C.S.d90 / C.p.wt * 100, 0) + ' %</small></div>' +
    '<div class="cmp__c"><span>B31G failure pressure at the observed 72 % depth</span><b>' + fx(C.bObs.Pf, 2) + ' MPa</b><small>operating 4.65 MPa → burst confirmed (Pf &lt; Pop)</small></div>' +
    '<div class="cmp__c"><span>Model age at which Pf = Pop</span><b>' + fyr(C.s.life.burst, C.s.H) + ' yr</b><small>actual failure at 50 yr; B31G is conservative (critical depth ' + fx(C.s.life.dCrit * 100, 0) + ' %)</small></div></div>' +
    '<div class="warn">' + icon('i-warn') + '<div><b>Read this honestly.</b> The calibration constant K<sub>cal</sub> was tuned so that this case gives ≈ 72 % loss at 50 years. Agreement on depth is therefore a calibration check, not independent validation. The independent checks are (1) that Modified B31G, with the reported geometry and the observed depth, predicts burst below the operating pressure, and (2) that the model puts the damage at the 6 o’clock position of a stagnant, unpigged low point — exactly where it was found.</div></div></article>' +
    '<article class="card"><div class="card__head"><div><h3>Lessons for pitting control</h3></div></div><ul class="clean">' +
    '<li>Low points, drips and dead legs collect water and solids: they need internal inspection (UT/ILI), not the assumption that “dry gas is not corrosive”.</li>' +
    '<li>Sections that cannot be pigged should be modified (as EPNG did after the accident) or monitored with coupons/probes and liquid sampling.</li>' +
    '<li>Chloride, deposits and bacteria acted together: biocide plus cleaning pigs plus inhibitor is far more effective than any one measure.</li>' +
    '<li>A long colony of pits can burst a line at normal pressure before any single pit leaks — integrity assessment must use remaining strength, not only “depth vs. wall”.</li></ul></article>';
  $('bLoadCase').addEventListener('click', () => { if (activePreset !== 'carlsbad') loadPreset('carlsbad'); go('sim'); tNow = 0; startPlay(); });
}

/* ---------- scenarios ---------- */
const SC_COL = ['#f97316', '#38d6f5', '#a78bfa', '#34d399', '#f472b6', '#facc15', '#60a5fa', '#fb7185'];
function loadScenarios() {
  try {
    const a = JSON.parse(store.get(SC_KEY, '[]'));
    SC = Array.isArray(a) ? a.filter((x) => x && typeof x.name === 'string' && x.p && SPEC.every((s) => s.key in x.p)).slice(0, 8) : [];
  } catch (e) { SC = []; }
  $('nsc').textContent = SC.length;
}
function saveScenario() {
  if (SC.length >= 8) { toast('Maximum of 8 scenarios — delete one first', 'warn'); return; }
  const pr = PRESETS[activePreset];
  const same = pr && Object.keys(pr.p).every((k) => pr.p[k] === P[k]);
  SC.push({ name: (same ? pr.name : 'Scenario ' + (SC.length + 1)).slice(0, 40), p: Object.assign({}, P) });
  if (!store.set(SC_KEY, JSON.stringify(SC))) toast('Storage blocked — kept for this session only', 'warn'); else toast('Scenario saved', 'ok');
  $('nsc').textContent = SC.length;
  if (tab === 'sc') renderScenarios();
}
function renderScenarios() {
  $('scEmpty').hidden = SC.length > 0; $('scContent').hidden = SC.length === 0;
  if (!SC.length) return;
  const runs = SC.map((x) => { const p = engineP(x.p), s = PXE.simulate(p, { reps: 40 }); return { x, p, s, S: PXE.summary(s, p.tx) }; });
  $('sct').innerHTML = '<thead><tr><th>Name</th><th class="num">T °C</th><th class="num">CO₂ bar</th><th class="num">Cl⁻ mg/L</th><th class="num">Inhib. %</th><th class="num">Age yr</th><th class="num">Deepest mm</th><th class="num">% wall</th><th class="num">Pf MPa</th><th class="num">Burst at yr</th><th></th></tr></thead><tbody>' +
    runs.map((r, i) => '<tr><td><span class="sc-dot" style="background:' + SC_COL[i] + '"></span><input class="sc-name" data-i="' + i + '" value="' + esc(r.x.name) + '" aria-label="Scenario name"></td><td class="num">' + r.p.T + '</td><td class="num">' + r.p.pCO2 + '</td><td class="num">' + NF.format(r.p.cl) + '</td><td class="num">' + Math.round(r.p.inhEff * r.p.inhAv / 100) + '</td><td class="num">' + r.p.tx + '</td><td class="num">' + fx(r.S.d50, 2) + '</td><td class="num">' + fx(r.S.lossPct, 0) + '</td><td class="num">' + fx(r.S.Pf, 2) + '</td><td class="num">' + fyr(r.s.life.burst, r.s.H) + '</td>' +
      '<td style="white-space:nowrap"><button type="button" class="btn btn--sm" data-load="' + i + '">Load</button> <button type="button" class="btn btn--sm btn--danger" data-del="' + i + '" aria-label="Delete ' + esc(r.x.name) + '">' + icon('i-trash') + '</button></td></tr>').join('') + '</tbody>';
  $$('#sct [data-load]').forEach((b) => b.addEventListener('click', () => { P = Object.assign({}, SC[+b.dataset.load].p); activePreset = ''; syncInputs(); markPresets(); runNow(true); go('sim'); toast('Scenario loaded', 'ok'); }));
  $$('#sct [data-del]').forEach((b) => b.addEventListener('click', () => { SC.splice(+b.dataset.del, 1); store.set(SC_KEY, JSON.stringify(SC)); $('nsc').textContent = SC.length; renderScenarios(); }));
  $$('#sct .sc-name').forEach((inp) => inp.addEventListener('change', () => { SC[+inp.dataset.i].name = inp.value.slice(0, 40) || 'Scenario'; store.set(SC_KEY, JSON.stringify(SC)); }));
  const xmax = Math.max(...runs.map((r) => r.s.H));
  const series = runs.map((r, i) => ({ name: r.x.name, color: SC_COL[i], x: r.s.time, y: Array.from(r.s.P50, (v) => v / r.p.wt * 100) }));
  lineChart($('cSc'), { series, xmax, ymax: 105, hlines: [{ y: 80, label: '80 %', color: '#f6b445' }], xl: 'Time in service [yr]', yl: 'Deepest pit [% of wall]', h: 270, yfmt: (v) => v.toFixed(0) + ' %' });
}
function scenarioCSV() {
  const keys = SPEC.map((s) => s.key);
  const lines = ['name,' + keys.join(',') + ',deepest_mm,loss_pct,Pf_MPa,burst_age_yr'];
  SC.forEach((x) => { const p = engineP(x.p), s = PXE.simulate(p, { reps: 40 }), S = PXE.summary(s, p.tx); lines.push('"' + x.name.replace(/"/g, '""') + '",' + keys.map((k) => x.p[k]).join(',') + ',' + S.d50.toFixed(3) + ',' + S.lossPct.toFixed(1) + ',' + S.Pf.toFixed(3) + ',' + (Number.isFinite(s.life.burst) ? s.life.burst.toFixed(2) : '')); });
  return lines.join('\n');
}
function seriesCSV() {
  const s = SIM, keys = SPEC.map((x) => x.key);
  const head = '# PIT-X v3 time series; inputs: ' + keys.map((k) => k + '=' + P[k]).join('; ');
  const rows = ['t_yr,P10_mm,P50_mm,P90_mm,uniform_mm,Pf_P50_MPa,POF_burst,POF_leak,POF_80pct'];
  for (let i = 0; i < s.NT; i++) rows.push([s.time[i].toFixed(3), s.P10[i].toFixed(4), s.P50[i].toFixed(4), s.P90[i].toFixed(4), s.unif[i].toFixed(4), s.Pf50[i].toFixed(4), s.POFb[i].toFixed(3), s.POFl[i].toFixed(3), s.POF80[i].toFixed(3)].join(','));
  return head + '\n' + rows.join('\n');
}
function download(name, text, mime) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime || 'text/csv' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('Downloaded ' + name, 'ok');
  } catch (e) { toast('Download blocked in this view', 'warn'); }
}

/* ---------- model ---------- */
function renderModel() {
  if ($('modelBody').dataset.done) return;
  $('modelBody').dataset.done = '1';
  const C = PXE.C;
  $('modelBody').innerHTML =
    '<div class="section-head"><div><p class="eyebrow">Engine ' + PXE.ENGINE_VERSION + '</p><h2>Model &amp; assumptions</h2></div><p class="note">Every number on screen comes from the chain below. Coefficients marked “assumed” are engineering judgement for teaching, not fitted constants.</p></div>' +
    '<div class="grid-2"><article class="card"><div class="card__head"><div><h3>1 · General CO₂ corrosion (de Waard–Lotz–Dugstad 1995 form)</h3></div></div>' +
    '<div class="eq">log a = P·(0.0031 − 1.4/T) &nbsp;<em>; f<sub>CO₂</sub> = a·p<sub>CO₂</sub></em></div>' +
    '<div class="eq">pH<sub>CO₂</sub> = 3.71 + 0.00417·t − 0.5·log f<sub>CO₂</sub></div>' +
    '<div class="eq">log V<sub>r</sub> = 4.93 − 1119/T + 0.58·log f<sub>CO₂</sub> − 0.34·(pH − pH<sub>CO₂</sub>)</div>' +
    '<div class="eq">V<sub>m</sub> = 2.45·U<sup>0.8</sup>/d<sup>0.2</sup>·f<sub>CO₂</sub> &nbsp;<em>; V<sub>CO₂</sub> = F<sub>s</sub>/(1/V<sub>r</sub> + 1/V<sub>m</sub>)</em></div>' +
    '<div class="eq">log F<sub>s</sub> = 2400/T − 0.6·log f<sub>CO₂</sub> − 6.7 &nbsp;<em>(F<sub>s</sub> ≤ 1)</em></div>' +
    '<p class="note">T in K, t in °C, P total pressure in bar, U local liquid velocity (m/s), d internal diameter (m). At a trapped-water low point U is set to 0.05 m/s.</p></article>' +
    '<article class="card"><div class="card__head"><div><h3>2 · Other general terms</h3></div></div>' +
    '<div class="eq">F<sub>H₂S</sub> = 1/(1 + 10·√p<sub>H₂S</sub>) <em>assumed</em></div>' +
    '<div class="eq">V<sub>O₂</sub> = ' + C.K_O2 + '·[O₂]<sub>ppb</sub>·√max(U, 0.3) <em>assumed</em></div>' +
    '<div class="eq">F<sub>w</sub> = 1 (trapped water) or 0.05 + WC/40, raised when U &lt; 1 m/s</div>' +
    '<div class="eq">V<sub>u</sub> = (V<sub>CO₂</sub>·F<sub>H₂S</sub> + V<sub>O₂</sub>)·F<sub>w</sub>·(1 − η·A)</div>' +
    '<p class="note">η = inhibitor efficiency, A = availability. H₂S regime is reported from p<sub>CO₂</sub>/p<sub>H₂S</sub> (&gt; 500 CO₂-dominated, 20–500 mixed, &lt; 20 H₂S-dominated).</p></article></div>' +
    '<div class="grid-2"><article class="card"><div class="card__head"><div><h3>3 · Localisation and pit growth</h3></div></div>' +
    '<div class="eq">PF = ' + C.PF0 + ' + ' + C.W_CL + '·c<sub>Cl</sub> + ' + C.W_DEP + '·c<sub>dep</sub> + ' + C.W_MIC + '·c<sub>MIC</sub> + ' + C.W_H2S + '·c<sub>H₂S</sub> + ' + C.W_SCALE + '·c<sub>scale</sub> + ' + C.W_FLOW + '·c<sub>flow</sub></div>' +
    '<div class="eq">c<sub>Cl</sub> = log(1 + Cl/1000)/log 301 · c<sub>scale</sub> = 4F<sub>s</sub>(1 − F<sub>s</sub>) · c<sub>flow</sub> = 1 − U (U &lt; 1)</div>' +
    '<div class="eq">k̄ = K<sub>cal</sub>·[V<sub>u0</sub>(1 − η·A·(1 − 0.15·dep)) + ' + C.V_MIC + '·MIC]·PF, &nbsp;K<sub>cal</sub> = ' + C.KCAL + '</div>' +
    '<div class="eq">d<sub>j</sub>(t) = k<sub>j</sub>·(min(t, t<sub>s,j</sub>) − t<sub>i,j</sub>)<sup>ν</sup> + V<sub>u</sub>·t</div>' +
    '<p class="note">Per pit: k<sub>j</sub> lognormal (mean k̄, CoV input); initiation t<sub>i</sub> ~ Exp(mean 4/PF yr); a share of pits repassivates (t<sub>s</sub>). Pits per segment = ' + C.DENS + '·PF·wetted area. Pigging every m months scales deposits by 1 − 0.75·e<sup>−m/6</sup> and MIC by 1 − 0.4·e<sup>−m/6</sup>.</p></article>' +
    '<article class="card"><div class="card__head"><div><h3>4 · Statistics and integrity</h3></div></div>' +
    '<div class="eq">' + C.REPS + ' replicate segments → P10 / P50 / P90 of the deepest pit</div>' +
    '<div class="eq">Gumbel: β = s√6/π, μ = x̄ − 0.5772β; line max ≈ μ + β(ln N<sub>seg</sub> + 0.3665)</div>' +
    '<div class="eq">σ<sub>f</sub> = SMYS + 68.95 MPa; z = L²/(Dt)</div>' +
    '<div class="eq">M = √(1 + 0.6275z − 0.003375z²) (z ≤ 50); M = 0.032z + 3.3 (z &gt; 50)</div>' +
    '<div class="eq">P<sub>f</sub> = (2σ<sub>f</sub>t/D)·(1 − 0.85d/t)/(1 − 0.85d/(tM)); P<sub>safe</sub> = P<sub>f</sub>/1.39; ERF = MAOP/P<sub>safe</sub></div>' +
    '<p class="note">Modified ASME B31G (0.85dL). Burst probability = share of replicate segments with P<sub>f</sub> ≤ operating pressure.</p></article></div>' +
    '<article class="card"><div class="card__head"><div><h3>Calibration and limits</h3></div></div>' +
    '<div class="table-wrap"><table><thead><tr><th>Item</th><th>Status</th><th>Comment</th></tr></thead><tbody>' +
    '<tr><td>de Waard–Lotz–Dugstad equations</td><td><span class="tag tag--c">PUBLISHED FORM</span></td><td>Semi-empirical; intended for uniform CO₂ corrosion of carbon steel with free water.</td></tr>' +
    '<tr><td>Modified B31G</td><td><span class="tag tag--c">INDUSTRY METHOD</span></td><td>Valid for blunt metal loss up to 80 % of wall; conservative for long irregular colonies.</td></tr>' +
    '<tr><td>K<sub>cal</sub> = ' + C.KCAL + '</td><td><span class="tag tag--m">CALIBRATED</span></td><td>Single-point calibration: Carlsbad preset → ≈ 72 % at 50 yr (NTSB). Not validated against other lines.</td></tr>' +
    '<tr><td>PF weights, O₂, H₂S, MIC, pigging terms</td><td><span class="tag tag--a">ASSUMED</span></td><td>Chosen to give realistic ranks and magnitudes (NACE SP0775 categories); not fitted.</td></tr>' +
    '<tr><td>Pit statistics (ν, CoV, initiation, repassivation)</td><td><span class="tag tag--a">ASSUMED</span></td><td>Typical literature ranges; user-adjustable.</td></tr></tbody></table></div>' +
    '<div class="warn">' + icon('i-warn') + '<div><b>Not for real decisions.</b> PIT-X has no erosion, stress-corrosion cracking, weld-zone, top-of-line or multiphase flow-regime model, no time-varying operation and no inspection updating. Use it to learn how the factors interact, not for fitness-for-service or inspection planning.</div></div></article>';
}

/* --------------------------------------------------------------------------
   6. Tabs, sidebar, guide
   -------------------------------------------------------------------------- */
function go(next) {
  tab = next;
  $$('.tab').forEach((b) => { const on = b.dataset.tab === next; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
  $$('.panel').forEach((p) => { p.hidden = p.id !== 'panel-' + next; });
  renderPanels();
  if (next === 'sim') frame(false);
}
function openSidebar() { $('sidebar').classList.add('is-open'); $('scrim').hidden = false; $('bOpenInputs').setAttribute('aria-expanded', 'true'); }
function closeSidebar() { $('sidebar').classList.remove('is-open'); $('scrim').hidden = true; $('bOpenInputs').setAttribute('aria-expanded', 'false'); }

const GUIDE_AR = [
  ['ما هو PIT-X 3؟', '<p>محاكٍ تعليمي للتآكل النقري الداخلي في خطوط أنابيب النفط والغاز من الفولاذ الكربوني. يبدأ من كيمياء المائع وظروف التشغيل، فيحسب معدل التآكل العام، ثم يحوّله إلى مجتمع من الحُفر (مونت كارلو)، ثم يقيّم ضغط الانفجار بطريقة <bdi>ASME B31G</bdi> المعدّلة.</p>'],
  ['خطوات سريعة', '<ul><li>اختر سيناريو من اللوحة اليسرى، ومنها الحالة الحقيقية «<bdi>Carlsbad 2000</bdi>».</li><li>عدّل المدخلات؛ تُعاد الحسابات تلقائياً خلال جزء من الثانية.</li><li>اضغط ▶ لتشغيل عمر الخط منذ التركيب، أو اسحب شريط الزمن.</li><li>راقب المؤشرات: أعمق حفرة، ضغط الانهيار، معامل الإصلاح <bdi>ERF</bdi>، احتمال الانفجار.</li></ul>'],
  ['المشهد ثلاثي الأبعاد', '<ul><li>اسحب للدوران، و<bdi>Shift</bdi> أو الزر الأيمن للتحريك، والعجلة للتكبير.</li><li>اللون يمثل نسبة فقد الجدار (رمادي = سليم، أحمر = عميق، وردي متوهج = نافذ).</li><li>الماء والرواسب تظهر عند الساعة 6 حيث تتجمع فعلياً.</li><li>سماكة الجدار وأفواه الحفر مكبّرة للرؤية؛ أما نسبة العمق إلى الجدار ومواقع الحفر فهي من النموذج.</li></ul>'],
  ['العوامل المؤثرة', '<ul><li><b>الحرارة:</b> تسرّع التفاعل، وفوق نحو 70–80 °م تتكوّن قشرة <bdi>FeCO₃</bdi> قد تكون واقية جزئياً فتسبب هجوماً موضعياً.</li><li><b>CO₂:</b> المحرك الرئيسي للتآكل «الحلو».</li><li><b>H₂S:</b> غشاء <bdi>FeS</bdi> يقلل التآكل العام ويزيد النقري.</li><li><b>الكلوريد:</b> يكسر الأغشية ويثبّت الحُفر.</li><li><b>pH:</b> ارتفاعه يقلل التآكل.</li><li><b>الأكسجين:</b> مُختزِل قوي حتى بأجزاء من البليون.</li><li><b>السرعة والماء الراكد:</b> تحت 1 م/ث يترسب الماء والرمل في القاع.</li><li><b>الرواسب والبكتيريا (MIC):</b> خلايا تحت الرواسب ونشاط <bdi>SRB/APB</bdi>.</li><li><b>المثبطات والكشط (pigging):</b> أهم وسائل الحماية.</li></ul>'],
  ['قراءة النتائج', '<ul><li><b>P50</b> هو الوسيط عبر ' + PXE.C.REPS + ' مقطعاً متكرراً، والنطاق المظلل من <bdi>P10</bdi> إلى <bdi>P90</bdi>.</li><li><b>ERF &gt; 1</b> يعني أن الضغط الآمن أقل من <bdi>MAOP</bdi> ويلزم إصلاح أو خفض الضغط.</li><li>عندما يصبح ضغط الانهيار أقل من ضغط التشغيل ينفجر الخط قبل أن تنفذ الحفرة، كما حدث في كارلسباد.</li><li>تبويب «Pit statistics» يعرض توزيع الأعماق ومواقع الحفر ومخطط <bdi>Gumbel</bdi> والحساسية.</li></ul>'],
  ['التقرير الأكاديمي', '<p>زر «Academic report» يفتح تقريراً كاملاً بالعربية أو الإنجليزية، تُحدَّث جداوله وأشكاله من المحاكاة الحالية، ويمكن طباعته أو حفظه PDF.</p>'],
  ['تنبيه', '<p>النموذج شبه تجريبي ومُعايَر على حالة موثقة واحدة؛ لا يُستخدم لقرارات السلامة الفعلية أو تقييم الصلاحية للخدمة.</p>']
];
function openGuide() {
  $('gBody').innerHTML = GUIDE_AR.map((g) => '<h3>' + g[0] + '</h3>' + g[1]).join('');
  $('gp').hidden = false; $('gScrim').hidden = false; $('gX').focus();
}
function closeGuide() { $('gp').hidden = true; $('gScrim').hidden = true; $('bGuide').focus(); }

function wireUI() {
  $$('.tab').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab)));
  $('workspace').querySelector('.tabs').addEventListener('keydown', (e) => {
    const tabs = $$('.tab'), i = tabs.findIndex((b) => b.dataset.tab === tab);
    let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % tabs.length; if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') j = 0; if (e.key === 'End') j = tabs.length - 1;
    if (j >= 0) { e.preventDefault(); go(tabs[j].dataset.tab); tabs[j].focus(); }
  });
  $('bPlay').addEventListener('click', () => (playing ? stopPlay() : startPlay()));
  $('bRun').addEventListener('click', () => { if (playing) { stopPlay(); return; } tNow = 0; go('sim'); closeSidebar(); startPlay(); });
  $('bReset').addEventListener('click', () => loadPreset(activePreset && PRESETS[activePreset] ? activePreset : 'carlsbad'));
  $('bSave').addEventListener('click', saveScenario);
  $('bSave2').addEventListener('click', saveScenario);
  $('bExportSc').addEventListener('click', () => { if (!SC.length) { toast('No scenarios saved yet', 'warn'); return; } download('pitx-scenarios.csv', scenarioCSV()); });
  $('bCsv').addEventListener('click', () => download('pitx-timeseries.csv', seriesCSV()));
  $('ts').addEventListener('input', () => { stopPlay(); tNow = $('ts').value / 1000 * SIM.H; frame(false); });
  $('ts').addEventListener('change', () => { frame(true); if (tab !== 'sim') renderPanels(); });
  $$('[data-view]').forEach((b) => b.addEventListener('click', () => { $$('[data-view]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); V3.setView(b.dataset.view); }));
  $$('[data-nudge]').forEach((b) => b.addEventListener('click', () => V3.nudge(b.dataset.nudge)));
  $('oCut').addEventListener('change', (e) => V3.setOpts({ cut: e.target.checked }));
  $('oHeat').addEventListener('change', (e) => V3.setOpts({ heat: e.target.checked }));
  $('oWater').addEventListener('change', (e) => V3.setOpts({ water: e.target.checked }));
  $('oDep').addEventListener('change', (e) => V3.setOpts({ deposits: e.target.checked }));
  $('bShot').addEventListener('click', () => {
    const url = V3.snapshot(); if (!url) { toast('3D view not available', 'warn'); return; }
    const a = document.createElement('a'); a.href = url; a.download = 'pitx-3d.png'; document.body.appendChild(a); a.click(); a.remove();
  });
  $('bOpenInputs').addEventListener('click', openSidebar);
  $('bCloseInputs').addEventListener('click', closeSidebar);
  $('scrim').addEventListener('click', closeSidebar);
  $('bGuide').addEventListener('click', openGuide);
  $('gX').addEventListener('click', closeGuide);
  $('gScrim').addEventListener('click', closeGuide);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!$('gp').hidden) closeGuide(); else if ($('sidebar').classList.contains('is-open')) closeSidebar(); }
    if (e.key === ' ' && e.target === document.body) { e.preventDefault(); playing ? stopPlay() : startPlay(); }
  });
  $('bOpenReport').addEventListener('click', () => window.REPORT && window.REPORT.open($('bOpenReport')));
  let rz = 0;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (tab === 'sim') renderMain(); else renderPanels(); }, 200); });
}

/* --------------------------------------------------------------------------
   7. Self-tests  (PITX.test() or #selftest)
   -------------------------------------------------------------------------- */
function selfTest() {
  const R = [];
  const ok = (name, cond, info) => R.push({ test: name, pass: !!cond, info: info || '' });
  const pc = engineP(PRESETS.carlsbad.p);
  const b = PXE.b31g(pc, 0.72 * pc.wt);
  ok('B31G Carlsbad Pf at 72 % ≈ 3.72 MPa', Math.abs(b.Pf - 3.72) < 0.02, b.Pf.toFixed(3));
  ok('B31G intact P0 = 2σf t/D', Math.abs(PXE.b31g(pc, 0).Pf - 2 * (359 + 68.95) * 8.51 / 762) < 1e-9);
  ok('B31G Pf decreases with depth', PXE.b31g(pc, 2).Pf > PXE.b31g(pc, 4).Pf);
  ok('Folias M short defect = 1 at L→0', Math.abs(PXE.b31g(Object.assign({}, pc, { L: 0.001 }), 1).M - 1) < 1e-4);
  const ch = PXE.chemistry(pc);
  ok('fCO2 < pCO2 at pressure (a < 1)', ch.a < 1 && ch.a > 0.5, ch.a.toFixed(3));
  const hot = PXE.chemistry(Object.assign({}, pc, { T: 110, accum: 0, U: 2 }));
  ok('FeCO3 scale factor < 1 at 110 °C', hot.Fs < 1, hot.Fs.toFixed(3));
  ok('Inhibitor lowers general rate', PXE.chemistry(Object.assign({}, pc, { inhEff: 90, inhAv: 100 })).Vu < ch.Vu);
  ok('Higher pH lowers CO2 rate', PXE.chemistry(Object.assign({}, pc, { pH: 7.2 })).Vco2 < ch.Vco2);
  ok('Chloride raises pitting factor', PXE.chemistry(Object.assign({}, pc, { cl: 100000 })).PF > ch.PF);
  ok('Pigging lowers pitting factor', PXE.chemistry(Object.assign({}, pc, { pig: 1 })).PF < ch.PF);
  const s = PXE.simulate(pc);
  const S = PXE.summary(s, 50);
  ok('Carlsbad calibration: 62–82 % at 50 yr', S.lossPct > 62 && S.lossPct < 82, S.lossPct.toFixed(1) + ' %');
  ok('Carlsbad burst predicted ≤ 50 yr', s.life.burst <= 50, s.life.burst.toFixed(1));
  let mono = true; for (let i = 1; i < s.NT; i++) if (s.P50[i] < s.P50[i - 1] - 1e-9) mono = false;
  ok('P50 deepest pit is monotonic', mono);
  ok('P10 ≤ P50 ≤ P90', Array.from(s.P50).every((v, i) => s.P10[i] <= v + 1e-9 && v <= s.P90[i] + 1e-9));
  ok('Depth capped at wall', Math.max(...s.P90) <= pc.wt + 1e-9);
  const s2 = PXE.simulate(pc);
  ok('Deterministic for the same seed', s2.P50[60] === s.P50[60]);
  const sw = engineP(PRESETS.sweet.p), ss = PXE.simulate(sw);
  ok('Inhibited line stays below ERF 1 at its age', PXE.summary(ss, sw.tx).ERF < 1);
  ok('Time series CSV has header', seriesCSV().split('\n')[1].startsWith('t_yr,'));
  const pass = R.filter((r) => r.pass).length;
  if (console.table) console.table(R);
  toast('Self-test: ' + pass + ' / ' + R.length + ' passed', pass === R.length ? 'ok' : 'warn');
  return { pass, total: R.length, results: R };
}

/* --------------------------------------------------------------------------
   8. Startup
   -------------------------------------------------------------------------- */
function startup() {
  buildPresets();
  buildInputs();
  loadScenarios();
  syncInputs();
  markPresets();
  wireUI();
  V3.init($('v3'));
  runNow(true);
  if (location.hash === '#selftest') setTimeout(selfTest, 300);
}
window.PITX = {
  get P() { return Object.assign({}, P); }, get sim() { return SIM; }, get t() { return tNow; }, get presets() { return PRESETS; },
  get scenarios() { return SC.slice(); }, get activePreset() { return activePreset; }, caseFacts: CASE, caseCompare, engineP, SPEC,
  setInputs(o) { Object.assign(P, o); activePreset = ''; syncInputs(); markPresets(); runNow(true); },
  loadPreset, setTime(t) { tNow = clamp(t, 0, SIM.H); frame(true); }, test: selfTest, go
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startup); else startup();
