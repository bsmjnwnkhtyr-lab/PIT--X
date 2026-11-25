'use strict';
/* ==========================================================================
   PIT-X v2 — single-file simulator
   Sections: model · state · inputs · metrics · charts · scenarios · report
             · 3D view · guide / tour · startup · self-tests
   All calculations are local. Three.js is vendored inline; no network access.
   ========================================================================== */

const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => Array.prototype.slice.call(root.querySelectorAll(sel));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NF = new Intl.NumberFormat('en-US');
const nint = (v) => NF.format(Math.round(v));
const n2 = (v) => Number(v).toFixed(2);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* --------------------------------------------------------------------------
   1. Model — the single source of truth for every number shown in the app
   -------------------------------------------------------------------------- */
const MODEL = Object.freeze({
  K0: 0.5,          // mm·yr^-n calibration scale (illustrative)
  N: 0.5,           // power-law exponent (assumed)
  EA: 25,           // apparent activation energy, kJ/mol (assumed)
  RG: 8.314e-3,     // gas constant, kJ/(mol·K)
  WV: 0.9,          // displayed pipe-wall fraction of outer radius
  RR: 5,            // displayed outer radius, model units
  DUR: 8            // seconds for a full animated run
});

const DEF = Object.freeze({ cl: 20000, T: 40, pH: 7, o2: 4, tx: 10, w0: 12.7, d0: 0.2 });
const K0 = MODEL.K0;   // exposed for the academic report tables
const N = MODEL.N;
const EA = MODEL.EA;

const COL = ['#f5b544', '#a78bfa', '#34d399', '#f472b6', '#60a5fa', '#facc15'];

const SPEC = [
  { key: 'cl', group: 'env', label: 'Chloride concentration', unit: 'mg/L', min: 100, max: 200000, step: 100,
    hint: 'Chloride breaks down the passive film and stabilises pits. Seawater is about 19 000 mg/L.' },
  { key: 'T', group: 'env', label: 'Temperature', unit: '°C', min: 5, max: 120, step: 1,
    hint: 'Raises reaction kinetics through an Arrhenius temperature factor.' },
  { key: 'pH', group: 'env', label: 'Bulk pH', unit: '', min: 3, max: 11, step: 0.1,
    hint: 'Acidic bulk water weakens passivation; strongly alkaline water favours a stable film.' },
  { key: 'o2', group: 'env', label: 'Dissolved oxygen', unit: 'mg/L', min: 0, max: 12, step: 0.1,
    hint: 'Supports cathodic reduction on the surface surrounding the pit.' },
  { key: 'tx', group: 'geo', label: 'Exposure time', unit: 'years', min: 0.1, max: 30, step: 0.1,
    hint: 'Service exposure represented by the simulation.' },
  { key: 'w0', group: 'geo', label: 'Initial wall thickness', unit: 'mm', min: 4, max: 30, step: 0.1,
    hint: 'Nominal wall thickness. 12.7 mm is 0.5 in.' },
  { key: 'd0', group: 'geo', label: 'Initial pit depth', unit: 'mm', min: 0, max: 3, step: 0.05,
    hint: 'Assumed pit depth at t = 0, representing an already initiated pit.' }
];

const PRESETS = {
  A: { cl: 5000, T: 25, pH: 7, o2: 4, tx: 10, w0: 12.7, d0: 0.2, label: 'Reference conditions' },
  B: { cl: 20000, T: 40, pH: 7, o2: 4, tx: 10, w0: 12.7, d0: 0.2, label: 'Higher chloride and temperature' },
  C: { cl: 40000, T: 60, pH: 5, o2: 8, tx: 10, w0: 12.7, d0: 0.2, label: 'More aggressive model conditions' }
};

function fac(p) {
  const Tk = p.T + 273.15;
  return {
    Cl: Math.pow(Math.max(p.cl, 1) / 2e4, 0.35),
    T: Math.exp(MODEL.EA / MODEL.RG * (1 / 298.15 - 1 / Tk)),
    pH: p.pH < 7 ? 1 + 0.25 * (7 - p.pH) : p.pH > 9 ? 1 / (1 + 0.4 * (p.pH - 9)) : 1,
    O2: 0.2 + 0.8 * Math.sqrt(Math.max(p.o2, 0) / 8)
  };
}
function Kf(p) {
  const f = fac(p);
  return MODEL.K0 * f.Cl * f.T * f.pH * f.O2;
}
function dAt(p, t) {
  return Math.min(p.w0, p.d0 + Kf(p) * Math.pow(Math.max(t, 0), MODEL.N));
}
function rAt(p, t) {
  if (dAt(p, t) >= p.w0) return 0;
  return MODEL.N * Kf(p) * Math.pow(Math.max(t, 0.05), MODEL.N - 1);
}
function perfTime(p) {
  if (p.d0 >= p.w0) return 0;
  const k = Kf(p);
  if (!(k > 0)) return Infinity;
  return Math.pow((p.w0 - p.d0) / k, 1 / MODEL.N);
}
function meanRate(p) {
  return (dAt(p, p.tx) - p.d0) / Math.max(p.tx, 1e-9);
}

/* --------------------------------------------------------------------------
   2. State and small UI helpers
   -------------------------------------------------------------------------- */
let P = Object.assign({}, DEF);
let tc = 0;             // current simulation time, years
let run = false;
let st = 'Idle';        // Idle | Ready | Running | Paused | Complete | Through-wall
let tab = 'sim';
let SC = [];            // saved scenarios: [{name, p}]
let dirty = true;       // 3D geometry needs rebuilding
let throughNotified = false;
let lastResultsAt = 0;

const SC_KEY = 'pitx.scenarios.v2';
const GUIDE_KEY = 'pitx.guide.v2';

const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v == null ? fallback : v; } catch (e) { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch (e) { return false; } },
  del(key) { try { localStorage.removeItem(key); } catch (e) {} }
};

let toastTimer = 0;
function toast(message, type) {
  const el = $('toast');
  if (!el) return;
  el.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#' +
    (type === 'error' ? 'i-warn' : type === 'warn' ? 'i-warn' : type === 'ok' ? 'i-check' : 'i-info') +
    '"/></svg><span></span>';
  el.querySelector('span').textContent = message;
  el.dataset.type = type || 'info';
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 3200);
}

let announceTimer = 0;
function announce(message) {
  const el = $('srStatus');
  if (!el) return;
  clearTimeout(announceTimer);
  el.textContent = '';
  announceTimer = setTimeout(() => { el.textContent = message; }, 80);
}

function setTabindex(el, value) { if (el) el.tabIndex = value; }

/* --------------------------------------------------------------------------
   3. Inputs — labelled fields, inline validation, explicit clamping
   -------------------------------------------------------------------------- */
function specOf(key) { return SPEC.find((s) => s.key === key); }
function rangeText(s) { return nint(s.min) + ' – ' + nint(s.max) + (s.unit ? ' ' + s.unit : ''); }
function fieldValueText(s, v) { return NF.format(v) + (s.unit ? ' ' + s.unit : ''); }

function setFieldError(s, message, invalid) {
  const input = $('in_' + s.key);
  const box = $('e_' + s.key);
  if (box) box.textContent = message || '';
  if (input) {
    if (invalid) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

function buildInputs() {
  ['env', 'geo'].forEach((group) => {
    const host = $('flds-' + group);
    if (!host) return;
    host.innerHTML = SPEC.filter((s) => s.group === group).map((s) => {
      const value = DEF[s.key];
      return '<div class="field is-help" data-key="' + s.key + '">' +
        '<div class="field__head"><label for="in_' + s.key + '">' + esc(s.label) + '</label>' +
        '<span class="field__range">' + rangeText(s) + '</span></div>' +
        '<div class="field__control">' +
        '<input id="in_' + s.key + '" type="number" inputmode="decimal" min="' + s.min + '" max="' + s.max +
        '" step="' + s.step + '" value="' + value + '" autocomplete="off" spellcheck="false" ' +
        'aria-describedby="h_' + s.key + ' e_' + s.key + '">' +
        (s.unit ? '<span class="field__unit">' + esc(s.unit) + '</span>' : '') +
        '</div>' +
        '<p class="field__hint" id="h_' + s.key + '">' + esc(s.hint) + '</p>' +
        '<p class="field__error" id="e_' + s.key + '" role="alert"></p>' +
        '</div>';
    }).join('');
  });

  SPEC.forEach((s) => {
    const input = $('in_' + s.key);
    if (!input) return;
    input.addEventListener('input', () => {
      const raw = input.value.trim();
      const v = Number(raw);
      if (raw === '' || !Number.isFinite(v)) {
        setFieldError(s, 'Enter a number between ' + rangeText(s) + '.', true);
        return;
      }
      if (v < s.min || v > s.max) {
        setFieldError(s, 'Allowed range: ' + rangeText(s) + '.', true);
        return;
      }
      setFieldError(s, '', false);
      applyField(s, v, false);
    });
    input.addEventListener('change', () => {
      const raw = input.value.trim();
      let v = Number(raw);
      let adjusted = false;
      if (raw === '' || !Number.isFinite(v)) { v = DEF[s.key]; adjusted = true; }
      if (v < s.min) { v = s.min; adjusted = true; }
      if (v > s.max) { v = s.max; adjusted = true; }
      if (adjusted) {
        input.value = v;
        setFieldError(s, 'Adjusted to ' + fieldValueText(s, v) + ' (allowed range ' + rangeText(s) + ').', false);
        toast('Value adjusted to ' + fieldValueText(s, v), 'warn');
      } else {
        setFieldError(s, '', false);
      }
      applyField(s, v, true);
    });
    input.addEventListener('blur', () => {
      if (input.getAttribute('aria-invalid') === 'true') {
        const raw = input.value.trim();
        let v = Number(raw);
        if (raw === '' || !Number.isFinite(v)) v = P[s.key];
        v = clamp(v, s.min, s.max);
        input.value = v;
        setFieldError(s, 'Using ' + fieldValueText(s, v) + '.', false);
        applyField(s, v, true);
      }
    });
  });
}

function applyField(s, value, fromChange) {
  P[s.key] = value;
  if (s.key === 'w0' && P.d0 >= P.w0) {
    P.d0 = Math.max(0, Number((P.w0 - 0.1).toFixed(2)));
    const d0Input = $('in_d0');
    if (d0Input) d0Input.value = P.d0;
    setFieldError(specOf('d0'), 'Initial pit depth must stay below wall thickness; adjusted to ' + P.d0.toFixed(2) + ' mm.', false);
  }
  if (tc > P.tx) tc = P.tx;
  if (st === 'Idle') st = 'Ready';
  repaint();
  if (fromChange && SC.length && tab === 'sc') renderScenarios();
}

function syncInputs() {
  SPEC.forEach((s) => {
    const input = $('in_' + s.key);
    if (input) { input.value = P[s.key]; setFieldError(s, '', false); }
  });
}

function loadPreset(key) {
  const preset = PRESETS[key];
  if (!preset) return;
  P = { cl: preset.cl, T: preset.T, pH: preset.pH, o2: preset.o2, tx: preset.tx, w0: preset.w0, d0: preset.d0 };
  run = false;
  throughNotified = false;
  tc = P.tx;
  st = 'Ready';
  $('bPause').disabled = true;
  syncInputs();
  updateSim();
  if (tab !== 'sim') go('sim');
  closeSidebar(false);
  toast('Loaded preset ' + key + ' — ' + preset.label, 'ok');
  announce('Preset ' + key + ' loaded. Final pit depth ' + dAt(P, P.tx).toFixed(2) + ' millimetres.');
}

/* --------------------------------------------------------------------------
   4. Metrics, risk signal and legend
   -------------------------------------------------------------------------- */
function buildMetrics() {
  const tile = (label, tag, valueId, unit, subId, meterId) =>
    '<div class="metric">' +
      '<div class="metric__label">' + label + '<span class="metric__tag">' + tag + '</span></div>' +
      '<div class="metric__value"><b id="' + valueId + '">—</b><small>' + unit + '</small></div>' +
      '<div class="metric__sub" id="' + subId + '">—</div>' +
      (meterId ? '<div class="meter"><i id="' + meterId + '"></i></div>' : '') +
    '</div>';
  $('mets').innerHTML =
    tile('Pit depth', 'd(t)', 'mvD', 'mm', 'msD', 'mmD') +
    tile('Remaining wall', 'w_rem', 'mvW', 'mm', 'msW', 'mmW') +
    tile('Modeled rate', 'dd/dt', 'mvR', 'mm/yr', 'msR', '') +
    tile('Time to perforation', 't_perf', 'mvP', 'yr', 'msP', '');

  $('insightRows').innerHTML =
    '<div class="insight__row"><span>Exposure represented</span><b id="inExp">—</b></div>' +
    '<div class="insight__row"><span>Initial pit depth</span><b id="inD0">—</b></div>' +
    '<div class="insight__row"><span>Mean growth over exposure</span><b id="inMean">—</b></div>' +
    '<div class="insight__row"><span>Rate at current time</span><b id="inRate">—</b></div>';

  $('factorGrid').innerHTML = [
    ['Cl', 'Chloride', 'f_Cl'], ['T', 'Temperature', 'f_T'], ['pH', 'pH', 'f_pH'], ['O2', 'Oxygen', 'f_O₂']
  ].map((f) => '<div class="factor" id="fac' + f[0] + '"><span>' + f[2] + ' · ' + f[1] + '</span><b>—</b></div>').join('');
}

function statusInfo() {
  const d = dAt(P, tc);
  const through = d >= P.w0 - 1e-9;
  if (through) return { state: 'through', text: 'Through-wall' };
  if (run || st === 'Running') return { state: 'running', text: 'Running' };
  if (st === 'Paused') return { state: 'paused', text: 'Paused' };
  if (st === 'Complete') return { state: 'complete', text: 'Complete' };
  return { state: 'ready', text: 'Ready' };
}

function riskInfo(lossPct, through) {
  if (through) {
    return { level: 'critical', title: 'Through-wall penetration', text: 'The modeled pit has reached the far wall at the current simulation time. This is a model result, not an inspection finding.' };
  }
  if (lossPct >= 80) {
    return { level: 'critical', title: 'Critical local wall loss', text: 'More than 80 % of the nominal wall is consumed at the reference pit. In practice this would require immediate engineering assessment.' };
  }
  if (lossPct >= 50) {
    return { level: 'severe', title: 'Severe local wall loss', text: 'The reference pit consumes more than half of the nominal wall. Local penetration, not average wall loss, governs the risk here.' };
  }
  if (lossPct >= 20) {
    return { level: 'moderate', title: 'Moderate local wall loss', text: 'Localised loss is developing. Continued exposure or more aggressive conditions would deepen the pit further.' };
  }
  return { level: 'low', title: 'Low modeled wall loss', text: 'The reference pit is shallow relative to the wall under these inputs. Continue monitoring if the environment is aggressive.' };
}

function perfDisplay() {
  if (dAt(P, tc) >= P.w0 - 1e-9) return { value: '0', sub: 'wall already penetrated at this time' };
  const t = perfTime(P);
  if (!Number.isFinite(t)) return { value: '—', sub: 'no modeled penetration' };
  if (t > 999) return { value: '>999', sub: 'beyond a practical exposure window' };
  return {
    value: t < 10 ? t.toFixed(1) : String(Math.round(t)),
    sub: t <= P.tx ? 'within the modeled exposure window' : 'beyond the exposure window (extrapolated)'
  };
}

let lastLegend = '';
let lastRisk = '';
function updateSim() {
  const d = dAt(P, tc);
  const rem = Math.max(0, P.w0 - d);
  const loss = P.w0 > 0 ? d / P.w0 * 100 : 0;
  const k = Kf(P);
  const f = fac(P);

  $('mvD').textContent = d.toFixed(2);
  $('msD').textContent = loss.toFixed(1) + ' % of nominal wall';
  if ($('mmD')) $('mmD').style.width = clamp(loss, 0, 100) + '%';

  $('mvW').textContent = rem.toFixed(2);
  $('msW').textContent = 'from ' + P.w0.toFixed(1) + ' mm nominal';
  if ($('mmW')) $('mmW').style.width = clamp(rem / P.w0 * 100, 0, 100) + '%';

  $('mvR').textContent = rAt(P, tc).toFixed(2);
  $('msR').textContent = 'at t = ' + tc.toFixed(2) + ' yr';

  const perf = perfDisplay();
  $('mvP').textContent = perf.value;
  $('msP').textContent = perf.sub;

  $('inExp').textContent = tc.toFixed(2) + ' / ' + P.tx.toFixed(1) + ' yr';
  $('inD0').textContent = P.d0.toFixed(2) + ' mm';
  $('inMean').textContent = meanRate(P).toFixed(2) + ' mm/yr';
  $('inRate').textContent = rAt(P, tc).toFixed(2) + ' mm/yr';

  $('kValue').innerHTML = k.toFixed(3) + ' mm·yr<sup>−0.5</sup>';
  [['Cl', f.Cl], ['T', f.T], ['pH', f.pH], ['O2', f.O2]].forEach((pair) => {
    const row = $('fac' + pair[0]);
    if (!row) return;
    row.querySelector('b').textContent = '×' + pair[1].toFixed(3);
    row.classList.toggle('is-high', pair[1] > 1.15);
    row.classList.toggle('is-low', pair[1] < 0.85);
  });

  const info = statusInfo();
  const pill = $('statusPill');
  pill.dataset.state = info.state;
  $('statusText').textContent = info.text;

  const playBtn = $('bPlay');
  if (playBtn) {
    const playLabel = run ? 'Pause simulation' : 'Play simulation';
    if (playBtn.getAttribute('aria-label') !== playLabel) {
      playBtn.setAttribute('aria-label', playLabel);
      playBtn.title = playLabel;
      const use = playBtn.querySelector('use');
      if (use) use.setAttribute('href', run ? '#i-pause' : '#i-play');
    }
  }

  const risk = riskInfo(loss, info.state === 'through');
  const riskKey = risk.level + '|' + risk.title;
  if (riskKey !== lastRisk) {
    lastRisk = riskKey;
    $('riskBox').innerHTML = '<div class="risk" data-level="' + risk.level + '">' +
      '<span class="risk__icon"><svg class="icon" aria-hidden="true"><use href="#i-' +
      (risk.level === 'low' ? 'check' : 'warn') + '"/></svg></span>' +
      '<div><h4>' + risk.title + '</h4><p>' + risk.text + '</p></div></div>';
  }

  $('tl').textContent = tc.toFixed(2) + ' / ' + P.tx.toFixed(1) + ' yr';
  $('tsMax').textContent = P.tx.toFixed(1) + ' yr';
  const slider = $('ts');
  slider.value = Math.round(tc / P.tx * 1000);
  slider.style.setProperty('--fill', (tc / P.tx * 100) + '%');
  slider.setAttribute('aria-valuetext', tc.toFixed(2) + ' of ' + P.tx.toFixed(1) + ' years');

  const cls = loss < 20 ? 'Mild' : loss <= 50 ? 'Moderate' : 'Severe';
  const legend = '<span class="sw" style="background:#a9b4c2"></span>Remaining metal' +
    '<span class="sw" style="background:#6e3519"></span>Metal lost' +
    '<br>Visual class: <b>' + cls + '</b> · <b>' + pitCount(loss / 100) + '</b> pits shown' +
    '<br>Depth scale is expanded at low values for visibility (γ = 0.35); wall is schematic, not to scale.';
  if (legend !== lastLegend) { $('ov').innerHTML = legend; lastLegend = legend; }

  dirty = true;
  renderOnce = true;
}

let perfAnnounced = false;
function repaint() {
  updateSim();
  if (tab === 'res') results();
  else if (tab === 'sc') renderScenarios();
  else if (tab === 'rep') report();
}

/* --------------------------------------------------------------------------
   5. Charts — inline SVG with pointer/keyboard inspection
   -------------------------------------------------------------------------- */
const curve = (p, fn, n = 64) => Array.from({ length: n + 1 }, (_, i) => {
  const t = p.tx * i / n;
  return [t, fn(p, t)];
});
const seriesFor = (fn) => [{ n: 'Current inputs', c: '#22d3ee', pts: curve(P, fn) }]
  .concat(SC.map((s, i) => ({ n: s.name, c: COL[i % COL.length], dash: true, pts: curve(s.p, fn) })));

function niceDigits(v) {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(1) : v.toFixed(2);
}
function axisLabel(v) {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a === 0) return '0';
  return a >= 100 ? v.toFixed(0) : a >= 1 ? v.toFixed(1) : v.toFixed(2);
}

function chartMarkup(S, yl, o) {
  o = o || {};
  const W = o.w || 620, H = 290;
  const m = W < 430 ? { l: 42, r: 10, t: 14, b: 40 } : { l: 56, r: 16, t: 18, b: 44 };
  let xs = [], ys = [];
  S.forEach((s) => s.pts.forEach((q) => { xs.push(q[0]); ys.push(q[1]); }));
  const x1 = Math.max(Math.max.apply(null, xs), 0.1);
  let y0 = o.y0 != null ? o.y0 : 0;
  let y1 = o.y1 != null ? o.y1 : Math.max.apply(null, ys) * 1.08;
  if (!(y1 > y0)) y1 = y0 + Math.max(0.1, Math.abs(y0) * 0.1 + 0.1);
  const X = (v) => m.l + v / x1 * (W - m.l - m.r);
  const Y = (v) => H - m.b - (v - y0) / (y1 - y0) * (H - m.t - m.b);
  let g = '';
  for (let i = 0; i <= 5; i++) {
    const yv = y0 + (y1 - y0) * i / 5;
    const xv = x1 * i / 5;
    g += '<line class="chart-grid-line" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(yv).toFixed(1) + '" y2="' + Y(yv).toFixed(1) + '"/>' +
      '<text x="' + (m.l - 8) + '" y="' + (Y(yv) + 4).toFixed(1) + '" text-anchor="end">' + axisLabel(yv) + '</text>' +
      '<text x="' + X(xv).toFixed(1) + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + axisLabel(xv) + '</text>';
  }
  if (o.threshold != null && o.threshold > y0 && o.threshold < y1) {
    g += '<line class="chart-threshold" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(o.threshold).toFixed(1) + '" y2="' + Y(o.threshold).toFixed(1) + '"/>' +
      '<text x="' + (W - m.r) + '" y="' + (Y(o.threshold) - 5).toFixed(1) + '" text-anchor="end" style="fill:#f5b544">' + esc(o.thresholdLabel || 'threshold') + '</text>';
  }
  S.forEach((s, i) => {
    g += '<polyline class="chart-line" fill="none" stroke="' + s.c + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"' +
      (s.dash ? ' stroke-dasharray="6 4"' : '') +
      ' points="' + s.pts.map((q) => X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join(' ') + '"/>';
    if (s.dash) {
      const last = s.pts[s.pts.length - 1];
      g += '<circle cx="' + X(last[0]).toFixed(1) + '" cy="' + Y(last[1]).toFixed(1) + '" r="2.6" fill="' + s.c + '"/>';
    }
  });
  if (o.mk != null && o.mk >= 0 && o.mk <= x1) {
    g += '<line class="chart-marker" x1="' + X(o.mk).toFixed(1) + '" x2="' + X(o.mk).toFixed(1) + '" y1="' + m.t + '" y2="' + (H - m.b) + '"/>' +
      '<text x="' + (X(o.mk) + 5).toFixed(1) + '" y="' + (m.t + 10) + '" style="fill:' + (o.static ? '#44556c' : '#c6d4e5') + '">t = ' + o.mk.toFixed(2) + ' yr</text>';
  }
  g += '<line class="chart-axis" x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + (H - m.b) + '" y2="' + (H - m.b) + '"/>' +
    '<line class="chart-axis" x1="' + m.l + '" x2="' + m.l + '" y1="' + m.t + '" y2="' + (H - m.b) + '"/>' +
    '<text x="' + ((W + m.l) / 2) + '" y="' + (H - 8) + '" text-anchor="middle">Exposure time [years]</text>' +
    '<text transform="translate(13 ' + (H / 2) + ') rotate(-90)" text-anchor="middle">' + esc(yl) + '</text>';
  if (!o.static) {
    g += '<g class="chart-cursor" style="display:none"><line y1="' + m.t + '" y2="' + (H - m.b) + '"/>' +
      S.map((s, i) => '<circle data-i="' + i + '" r="3.4" stroke="' + s.c + '"/>').join('') + '</g>';
  }
  const aria = o.aria || (yl + ' versus exposure time. ' + S.map((s) => s.n + ': ' + s.pts.length + ' points').join('; ') + '.');
  const svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(aria) + '"' +
    (o.static ? '' : ' tabindex="0"') + '><title>' + esc(aria) + '</title>' + g + '</svg>';
  const legend = '<div class="chart__legend">' + S.map((s) =>
    '<span style="color:' + s.c + '"><i' + (s.dash ? ' class="dash"' : '') + ' style="background:' + s.c + '"></i>' + esc(s.n) + '</span>'
  ).join('') + '</div>';
  return { svg, legend, geo: { W, H, m, x1, y0, y1, X, Y } };
}

function sampleAt(pts, t) {
  if (!pts.length) return null;
  const step = pts.length > 1 ? pts[1][0] - pts[0][0] : 0;
  if (t < pts[0][0] - 1e-9 || t > pts[pts.length - 1][0] + step * 1.001) return null;
  if (!step) return pts[0][1];
  const idx = clamp(Math.floor((t - pts[0][0]) / step), 0, pts.length - 2);
  const a = pts[idx], b = pts[idx + 1];
  const r = (t - a[0]) / (b[0] - a[0] || 1);
  return a[1] + (b[1] - a[1]) * r;
}

function chartValueText(v, unit) {
  return niceDigits(v) + (unit ? ' ' + unit : '');
}

function showChartAt(el, t) {
  const meta = el._chart;
  if (!meta) return;
  const { S, geo, unit } = meta;
  t = clamp(t, 0, geo.x1);
  el._t = t;
  const x = geo.X(t);
  const svg = el.querySelector('svg');
  const cur = svg && svg.querySelector('.chart-cursor');
  if (cur) {
    cur.style.display = '';
    const line = cur.querySelector('line');
    line.setAttribute('x1', x.toFixed(1));
    line.setAttribute('x2', x.toFixed(1));
    S.forEach((s, i) => {
      const dot = cur.querySelector('circle[data-i="' + i + '"]');
      const v = sampleAt(s.pts, t);
      if (v == null) { dot.style.display = 'none'; return; }
      dot.style.display = '';
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', geo.Y(v).toFixed(1));
    });
  }
  const tip = el.querySelector('.chart-tip');
  if (tip) {
    const rows = S.map((s) => {
      const v = sampleAt(s.pts, t);
      if (v == null) return '';
      return '<div class="row"><span><i style="background:' + s.c + '"></i>' + esc(s.n) + '</span><b>' + chartValueText(v, unit) + '</b></div>';
    }).join('');
    tip.innerHTML = '<span class="t">t = ' + (t < 10 ? t.toFixed(2) : t.toFixed(1)) + ' yr</span>' + rows;
    const svgRect = svg.getBoundingClientRect();
    const boxRect = el.getBoundingClientRect();
    const px = (svgRect.left - boxRect.left) + (x / geo.W) * svgRect.width;
    const half = Math.min(120, boxRect.width / 2);
    tip.style.left = clamp(px, half, boxRect.width - half) + 'px';
    tip.style.top = '8px';
    tip.classList.add('is-on');
  }
}

function hideChartTip(el) {
  const tip = el.querySelector('.chart-tip');
  if (tip) tip.classList.remove('is-on');
  const cur = el.querySelector('.chart-cursor');
  if (cur) cur.style.display = 'none';
}

function mountChart(el, S, yl, o) {
  if (!el) return;
  const width = Math.max(280, Math.min(620, Math.round(el.getBoundingClientRect().width) || 620));
  const built = chartMarkup(S, yl, Object.assign({}, o || {}, { w: width }));
  el._chart = { S, geo: built.geo, unit: (o && o.unit) || '', w: width };
  el._t = null;
  el.innerHTML = built.svg + built.legend + '<div class="chart-tip" aria-hidden="true"></div>';
  if (!el.querySelector('svg')) return;
  if (!el._chartBound) {
    el._chartBound = true;
    const timeAt = (clientX) => {
      const meta = el._chart;
      const svg = el.querySelector('svg');
      if (!meta || !svg) return null;
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return null;
      const vx = (clientX - rect.left) / rect.width * meta.geo.W;
      if (vx < meta.geo.m.l || vx > meta.geo.W - meta.geo.m.r) return null;
      return (vx - meta.geo.m.l) / (meta.geo.W - meta.geo.m.l - meta.geo.m.r) * meta.geo.x1;
    };
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const t = timeAt(e.clientX);
      if (t == null) hideChartTip(el); else showChartAt(el, t);
    });
    el.addEventListener('pointerleave', () => hideChartTip(el));
    el.addEventListener('pointerdown', (e) => {
      const t = timeAt(e.clientX);
      if (t != null) showChartAt(el, t);
    });
    el.addEventListener('focusin', (e) => {
      if (!e.target.closest('svg')) return;
      showChartAt(el, el._t == null ? el._chart.geo.x1 * 0.6 : el._t);
    });
    el.addEventListener('focusout', () => hideChartTip(el));
    el.addEventListener('keydown', (e) => {
      if (!e.target.closest('svg')) return;
      const meta = el._chart;
      if (!meta) return;
      const step = meta.geo.x1 / 24;
      let handled = true;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') showChartAt(el, (el._t == null ? 0 : el._t) + step);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') showChartAt(el, (el._t == null ? 0 : el._t) - step);
      else if (e.key === 'Home') showChartAt(el, 0);
      else if (e.key === 'End') showChartAt(el, meta.geo.x1);
      else if (e.key === 'Escape') hideChartTip(el);
      else handled = false;
      if (handled) e.preventDefault();
    });
  }
}

function tornadoMarkup() {
  const base = dAt(P, P.tx);
  const rows = ['cl', 'T', 'pH', 'o2'].map((key) => {
    const spec = specOf(key);
    const delta = (m) => dAt(Object.assign({}, P, { [key]: clamp(P[key] * m, spec.min, spec.max) }), P.tx) - base;
    return { name: key === 'cl' ? 'Chloride' : key === 'T' ? 'Temperature' : key === 'pH' ? 'pH' : 'Oxygen', lo: delta(0.8), hi: delta(1.2) };
  });
  const W = 620, rowH = 52, H = rows.length * rowH + 42, axis = W / 2;
  const max = Math.max.apply(null, rows.map((r) => Math.max(Math.abs(r.lo), Math.abs(r.hi))).concat([1e-6]));
  const span = W / 2 - 104;
  let g = '<line x1="' + axis + '" x2="' + axis + '" y1="16" y2="' + (H - 30) + '" class="chart-axis"/>' +
    '<text x="' + axis + '" y="' + (H - 8) + '" text-anchor="middle">Change in final pit depth [mm]</text>';
  const aria = [];
  rows.forEach((r, i) => {
    const y = 18 + i * rowH;
    g += '<text x="8" y="' + (y + 26) + '">' + esc(r.name) + '</text>';
    [['lo', '#5b8cff', '−20 %'], ['hi', '#f5b544', '+20 %']].forEach((b, j) => {
      const val = r[b[0]];
      const w = val / max * span;
      const x = w < 0 ? axis + w : axis;
      g += '<rect x="' + x.toFixed(1) + '" y="' + (y + j * 16) + '" width="' + Math.abs(w).toFixed(1) + '" height="13" rx="3" fill="' + b[1] + '"/>' +
        '<text x="' + (w < 0 ? x - 5 : x + Math.abs(w) + 5).toFixed(1) + '" y="' + (y + j * 16 + 10.5) + '" text-anchor="' + (w < 0 ? 'end' : 'start') + '">' +
        b[2] + ': ' + (val >= 0 ? '+' : '') + val.toFixed(2) + '</text>';
    });
    aria.push(r.name + ' −20% ' + r.lo.toFixed(2) + ' mm, +20% ' + r.hi.toFixed(2) + ' mm');
  });
  return {
    svg: '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc('Sensitivity of final pit depth to ±20% input changes. ' + aria.join('. ')) + '">' +
      '<title>Sensitivity of final pit depth to ±20 % input changes</title>' + g + '</svg>',
    summary: aria.join(' · ')
  };
}

function scenarioBarMarkup(rs) {
  const W = 620, H = 280, base = 224, top = 24, left = 52;
  const max = Math.max.apply(null, rs.map((r) => r.d).concat([0.01])) * 1.15;
  const slot = (W - left - 20) / Math.max(rs.length, 1);
  const bw = Math.min(64, slot - 16);
  let g = '<line x1="' + left + '" x2="' + (W - 12) + '" y1="' + base + '" y2="' + base + '" class="chart-axis"/>' +
    '<line x1="' + left + '" x2="' + left + '" y1="' + top + '" y2="' + base + '" class="chart-axis"/>';
  for (let i = 0; i <= 4; i++) {
    const val = max * i / 4;
    const y = base - val / max * (base - top);
    g += '<line class="chart-grid-line" x1="' + left + '" x2="' + (W - 12) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>' +
      '<text x="' + (left - 6) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end">' + val.toFixed(1) + '</text>';
  }
  rs.forEach((r, i) => {
    const x = left + 8 + i * slot + (slot - 16 - bw) / 2;
    const h = r.d / max * (base - top);
    const name = r.s.name.length > 11 ? r.s.name.slice(0, 10) + '…' : r.s.name;
    g += '<rect x="' + x.toFixed(1) + '" y="' + (base - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" fill="' + COL[i % COL.length] + '"/>' +
      '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (base - h - 5).toFixed(1) + '" text-anchor="middle" style="fill:#eef5fc">' + r.d.toFixed(2) + '</text>' +
      '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (base + 16) + '" text-anchor="middle">' + esc(name) + '</text>';
  });
  g += '<text transform="translate(14 ' + ((base + top) / 2) + ') rotate(-90)" text-anchor="middle">Final pit depth [mm]</text>';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' +
    esc('Final pit depth by scenario: ' + rs.map((r) => r.s.name + ' ' + r.d.toFixed(2) + ' millimetres').join('; ')) +
    '"><title>Final pit depth by scenario</title>' + g + '</svg>';
}

function results() {
  const d = dAt(P, P.tx);
  const wallMax = Math.max.apply(null, [P.w0].concat(SC.map((s) => s.p.w0))) * 1.05;
  mountChart($('c1'), seriesFor(dAt), 'Pit depth [mm]', { mk: tc, unit: 'mm',
    aria: 'Pit depth versus exposure time. Final depth ' + d.toFixed(2) + ' millimetres after ' + P.tx + ' years.' });
  mountChart($('c2'), seriesFor((p, t) => p.w0 - dAt(p, t)), 'Remaining wall [mm]', { mk: tc, y1: wallMax, unit: 'mm',
    aria: 'Remaining wall thickness versus exposure time. Minimum ' + Math.max(0, P.w0 - d).toFixed(2) + ' millimetres.' });
  mountChart($('c3'), seriesFor(rAt), 'Rate [mm/yr]', { mk: tc, unit: 'mm/yr',
    aria: 'Modeled pitting rate versus exposure time. Current rate ' + rAt(P, tc).toFixed(2) + ' millimetres per year.' });

  const t = tornadoMarkup();
  $('c4').innerHTML = t.svg + '<p class="chart__hint">Bars show the change in final pit depth when one input is increased or decreased by 20 %.</p>';

  $('i1').innerHTML = 'Final depth <b>' + d.toFixed(2) + ' mm</b> (' + (d / P.w0 * 100).toFixed(0) + ' % of wall) after ' + P.tx.toFixed(1) + ' yr. Growth follows t<sup>' + MODEL.N + '</sup> with K = ' + Kf(P).toFixed(3) + ' mm·yr<sup>−0.5</sup>.';
  const pt = perfTime(P);
  $('i2').innerHTML = (d >= P.w0 ? 'The pit reaches the far wall within the exposure window.' : 'Remaining wall <b>' + (P.w0 - d).toFixed(2) + ' mm</b> at the end of exposure.') +
    (Number.isFinite(pt) ? ' Modeled time to perforation: <b>' + (pt < 1000 ? pt.toFixed(1) : '>999') + ' yr</b>.' : '');
  $('i3').innerHTML = 'Rate at the end of exposure <b>' + rAt(P, P.tx).toFixed(2) + ' mm/yr</b>; mean growth <b>' + meanRate(P).toFixed(2) + ' mm/yr</b>. The power law decelerates with time, so early rates are the highest.';
}

/* --------------------------------------------------------------------------
   6. Scenarios — saved locally, renameable, exportable
   -------------------------------------------------------------------------- */
function loadScenarios() {
  let list = [];
  try {
    const raw = store.get(SC_KEY, '[]');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      list = parsed.filter((s) => s && typeof s.name === 'string' && s.p && SPEC.every((sp) =>
        Number.isFinite(Number(s.p[sp.key])) && Number(s.p[sp.key]) >= sp.min && Number(s.p[sp.key]) <= sp.max
      )).slice(0, 6).map((s) => ({ name: s.name.slice(0, 28), p: Object.assign({}, s.p) }));
    }
  } catch (e) { list = []; }
  SC = list;
}

function persistScenarios() {
  const ok = store.set(SC_KEY, JSON.stringify(SC));
  if (!ok) toast('This browser blocked local storage; scenarios will last for this session only.', 'warn');
  return ok;
}

function nextName() {
  const used = SC.map((s) => s.name);
  for (let i = 0; i < 26; i++) {
    const name = 'Scenario ' + String.fromCharCode(65 + i);
    if (!used.includes(name)) return name;
  }
  return 'Scenario ' + (SC.length + 1);
}

function saveScenario() {
  if (SC.length >= 6) {
    toast('Six scenarios are saved — delete one before adding another.', 'warn');
    go('sc');
    return;
  }
  const duplicate = SC.find((s) => SPEC.every((sp) => Math.abs(Number(s.p[sp.key]) - Number(P[sp.key])) < 1e-9));
  if (duplicate) {
    toast('These inputs are already saved as “' + duplicate.name + '”.', 'warn');
    go('sc');
    return;
  }
  SC.push({ name: nextName(), p: Object.assign({}, P) });
  persistScenarios();
  updateScenarioCount();
  if (tab === 'sc') renderScenarios();
  if (tab === 'res') results();
  toast('Scenario saved — rename it in the Scenarios tab.', 'ok');
  announce('Scenario saved. ' + SC.length + ' of 6 scenarios in use.');
}

function updateScenarioCount() {
  const n = $('nsc');
  if (n) n.textContent = SC.length;
}

let pendingDel = -1;
let pendingTimer = 0;

function renderScenarios() {
  updateScenarioCount();
  const table = $('sct');
  const content = $('scContent');
  const empty = $('scEmpty');
  const clearWrap = $('clearWrap');
  if (!table || !content || !empty) return;

  if (!SC.length) {
    empty.hidden = false;
    content.hidden = true;
    clearWrap.innerHTML = '';
    table.innerHTML = '';
    $('ver').innerHTML = '';
    $('scb').innerHTML = '';
    return;
  }
  empty.hidden = true;
  content.hidden = false;

  const rs = SC.map((s) => ({ s, d: dAt(s.p, s.p.tx) }));
  table.innerHTML = '<caption class="sr-only">Saved scenarios with modeled results</caption>' +
    '<thead><tr><th scope="col">Scenario</th><th scope="col" class="num">Cl⁻ mg/L</th><th scope="col" class="num">T °C</th>' +
    '<th scope="col" class="num">pH</th><th scope="col" class="num">O₂ mg/L</th><th scope="col" class="num">Time yr</th>' +
    '<th scope="col" class="num">Pit mm</th><th scope="col" class="num">Wall mm</th><th scope="col" class="num">Mean mm/yr</th><th scope="col">Actions</th></tr></thead><tbody>' +
    rs.map((r, i) => {
      const p = r.s.p;
      return '<tr><td><input class="scenario-name" data-name="' + i + '" value="' + esc(r.s.name) + '" maxlength="28" aria-label="Name for scenario ' + (i + 1) + '"></td>' +
        '<td class="num" data-label="Cl⁻ mg/L">' + nint(p.cl) + '</td><td class="num" data-label="T °C">' + p.T + '</td><td class="num" data-label="pH">' + p.pH + '</td><td class="num" data-label="O₂ mg/L">' + p.o2 + '</td>' +
        '<td class="num" data-label="Time yr">' + p.tx + '</td><td class="num" data-label="Pit mm">' + r.d.toFixed(2) + '</td><td class="num" data-label="Wall mm">' + (p.w0 - r.d).toFixed(2) + '</td>' +
        '<td class="num" data-label="Mean mm/yr">' + meanRate(p).toFixed(2) + '</td>' +
        '<td><div class="row-actions"><button type="button" class="btn btn--sm" data-load="' + i + '">Load</button>' +
        '<button type="button" class="btn btn--sm btn--danger" data-del="' + i + '" aria-label="Delete ' + esc(r.s.name) + '">' +
        (pendingDel === i ? 'Confirm' : '<svg class="icon icon--sm" aria-hidden="true"><use href="#i-trash"/></svg>') + '</button></div></td></tr>';
    }).join('') + '</tbody>';

  clearWrap.innerHTML = '<button type="button" class="btn btn--sm btn--danger" id="bClearAll">Clear all</button>';

  let summary = '';
  if (rs.length >= 2) {
    const hi = rs.reduce((a, b) => (b.d > a.d ? b : a));
    const lo = rs.reduce((a, b) => (b.d < a.d ? b : a));
    const fh = fac(hi.s.p), fl = fac(lo.s.p);
    const names = { Cl: 'chloride concentration', T: 'temperature', pH: 'pH', O2: 'dissolved oxygen' };
    let best = '', ratio = 1;
    Object.keys(fh).forEach((k) => {
      const r = fh[k] / fl[k];
      if (Math.abs(Math.log(r)) > Math.abs(Math.log(ratio))) { best = k; ratio = r; }
    });
    summary = '<b>' + esc(hi.s.name) + '</b> is the most aggressive modeled scenario: final depth <b>' + hi.d.toFixed(2) + ' mm</b> (' +
      (hi.d / hi.s.p.w0 * 100).toFixed(0) + ' % of wall) versus <b>' + lo.d.toFixed(2) + ' mm</b> for <b>' + esc(lo.s.name) + '</b>. ' +
      (best ? 'The largest factor difference is ' + names[best] + ' (×' + ratio.toFixed(2) + ' on K). ' : '') +
      (hi.s.p.tx !== lo.s.p.tx ? 'Exposure times differ, which also contributes. ' : '') +
      'This ranks modeled conditions only.';
  } else {
    summary = 'Save one more scenario to see a comparison.';
  }
  $('ver').innerHTML = summary;
  $('scb').innerHTML = scenarioBarMarkup(rs);
}

function scenariosCSV() {
  const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  let s = 'PIT-X saved scenarios\n';
  s += 'Scenario,Chloride mg/L,Temperature C,pH,Dissolved O2 mg/L,Exposure yr,Wall mm,Initial pit mm,K mm/yr^n,Pit depth mm,Remaining wall mm,Mean rate mm/yr\n';
  SC.forEach((sc) => {
    const p = sc.p, d = dAt(p, p.tx);
    s += [q(sc.name), p.cl, p.T, p.pH, p.o2, p.tx, p.w0, p.d0, Kf(p).toFixed(4), d.toFixed(3), (p.w0 - d).toFixed(3), meanRate(p).toFixed(3)].join(',') + '\n';
  });
  return s;
}

/* --------------------------------------------------------------------------
   7. Engineering report, CSV and downloads
   -------------------------------------------------------------------------- */
function csv() {
  let s = 'PIT-X pitting corrosion simulation (illustrative educational model)\n';
  s += 'Developer,Anas Abdel Hakim Al-Misaawi\n';
  s += 'Institution,"College of Petroleum and Gas Engineering, University of Zawia"\n';
  s += 'Model,d = d0 + K*t^n\n';
  SPEC.forEach((sp) => { s += sp.label + ' [' + (sp.unit || '-') + '],' + P[sp.key] + '\n'; });
  s += 'Growth coefficient K [mm/yr^n],' + Kf(P).toFixed(4) + '\n';
  s += 'Time to perforation [yr],' + (Number.isFinite(perfTime(P)) ? perfTime(P).toFixed(3) : 'not reached') + '\n';
  s += 'Current simulation time [yr],' + tc.toFixed(3) + '\n\n';
  s += 'time_yr,pit_depth_mm,remaining_wall_mm,rate_mm_per_yr\n';
  curve(P, dAt, 40).forEach((q) => {
    s += q[0].toFixed(3) + ',' + q[1].toFixed(3) + ',' + (P.w0 - q[1]).toFixed(3) + ',' + rAt(P, q[0]).toFixed(3) + '\n';
  });
  return s;
}

function downloadText(filename, text, mime) {
  try {
    const blob = new Blob(['\uFEFF' + text], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast('Download started: ' + filename, 'ok');
  } catch (e) {
    toast('Download blocked here — use the copy button or open the file in its own tab.', 'warn');
  }
}

function report() {
  const d = dAt(P, P.tx);
  const f = fac(P);
  const k = Kf(P);
  const pt = perfTime(P);
  const stamp = new Date().toISOString().slice(0, 10);
  const depth = chartMarkup([{ n: 'Pit depth', c: '#0b2a4a', pts: curve(P, dAt) }], 'Pit depth [mm]', { static: true }).svg;
  const wall = chartMarkup([{ n: 'Remaining wall', c: '#0e7490', pts: curve(P, (p, t) => p.w0 - dAt(p, t)) }], 'Remaining wall [mm]', { static: true, y1: P.w0 * 1.05 }).svg;

  let scenRows = '';
  if (SC.length) {
    scenRows = '<h2>Saved scenario comparison</h2><table><thead><tr><th>Scenario</th><th>Cl⁻ mg/L</th><th>T °C</th><th>pH</th><th>O₂ mg/L</th><th>Time yr</th><th>Pit mm</th><th>Wall mm</th></tr></thead><tbody>' +
      SC.map((s) => {
        const sd = dAt(s.p, s.p.tx);
        return '<tr><td>' + esc(s.name) + '</td><td>' + s.p.cl + '</td><td>' + s.p.T + '</td><td>' + s.p.pH + '</td><td>' + s.p.o2 + '</td><td>' + s.p.tx + '</td><td>' + sd.toFixed(2) + '</td><td>' + (s.p.w0 - sd).toFixed(2) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  const html =
    '<span class="stamp">MODEL OUTPUT · ' + stamp + '</span>' +
    '<h2>PIT-X engineering report</h2>' +
    '<p><b>Pitting corrosion — carbon steel pipeline</b> (API 5L X65-type, OD 508 mm, assumed)<br>' +
    'Designed &amp; developed by Anas Abdel Hakim Al-Misaawi · College of Petroleum and Gas Engineering, University of Zawia · Department of Petroleum Engineering</p>' +
    '<p class="note">Educational model. Not a validated industrial prediction and not a fitness-for-service assessment.</p>' +
    '<h2>Input parameters</h2><table>' + SPEC.map((s) => '<tr><td>' + esc(s.label) + '</td><td>' + P[s.key] + ' ' + esc(s.unit || '—') + '</td></tr>').join('') + '</table>' +
    '<h2>Model</h2><div class="eq">d(t) = d₀ + K·t^' + MODEL.N + ' &nbsp;·&nbsp; K = K₀·f_Cl·f_T·f_pH·f_O₂</div>' +
    '<p class="note">K₀ = ' + MODEL.K0 + ' mm·yr^-' + MODEL.N + ' (illustrative), E_a = ' + MODEL.EA + ' kJ/mol. Factors: f_Cl = ' + f.Cl.toFixed(3) + ', f_T = ' + f.T.toFixed(3) + ', f_pH = ' + f.pH.toFixed(3) + ', f_O₂ = ' + f.O2.toFixed(3) + '; K = ' + k.toFixed(3) + ' mm·yr^-' + MODEL.N + '.</p>' +
    '<h2>Results at ' + P.tx + ' yr</h2><table>' +
    '<tr><td>Pit depth</td><td>' + d.toFixed(2) + ' mm (' + (d / P.w0 * 100).toFixed(0) + ' % of wall)</td></tr>' +
    '<tr><td>Remaining wall</td><td>' + (P.w0 - d).toFixed(2) + ' mm</td></tr>' +
    '<tr><td>Modeled rate dd/dt</td><td>' + rAt(P, P.tx).toFixed(2) + ' mm/yr</td></tr>' +
    '<tr><td>Mean pit growth rate</td><td>' + meanRate(P).toFixed(2) + ' mm/yr</td></tr>' +
    '<tr><td>Modeled time to perforation</td><td>' + (Number.isFinite(pt) ? pt.toFixed(2) + ' yr' : 'not reached') + '</td></tr>' +
    '<tr><td>Simulation time shown</td><td>' + tc.toFixed(2) + ' yr (' + st + ')</td></tr></table>' +
    depth + wall + scenRows +
    '<h2>Interpretation</h2><p>' + (d >= P.w0
      ? 'The modeled pit reaches the far wall within the exposure time. This indicates where local penetration governs the response; it is not an inspection result.'
      : 'Under these inputs the pit consumes ' + (d / P.w0 * 100).toFixed(0) + ' % of the nominal wall. Growth decelerates because d ∝ t^' + MODEL.N + '; local penetration, not average wall loss, controls the screening outcome.') + '</p>' +
    '<div class="warn"><b>Limitations.</b> Simplified educational model. K₀, the exponent and the activation energy are assumptions, not experimentally validated constants. Excludes flow, scale, inhibitors, CO₂/H₂S, microbial and stress effects, repassivation and pit-density statistics. Not for integrity decisions.</div>';

  $('rep').innerHTML = html;
  const ta = $('csvt');
  if (ta && document.activeElement !== ta) ta.value = csv();
}

/* --------------------------------------------------------------------------
   8. Core interaction wiring
   -------------------------------------------------------------------------- */
function go(next) {
  tab = next;
  $$('.tab').forEach((b) => {
    const on = b.dataset.tab === next;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
    if (on && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  $$('.panel').forEach((p) => { p.hidden = p.id !== 'panel-' + next; });
  if (next === 'sim') { updateSim(); renderOnce = true; }
  else if (next === 'res') results();
  else if (next === 'sc') renderScenarios();
  else if (next === 'rep') report();
}

function setRunning(next) {
  run = next;
  if (next) throughNotified = dAt(P, tc) >= P.w0;
  st = next ? 'Running' : (tc >= P.tx ? 'Complete' : 'Paused');
  if (next && tc >= P.tx) { tc = 0; throughNotified = false; st = 'Running'; }
  $('bPause').disabled = !run;
  updateSim();
  announce(next ? 'Simulation running.' : 'Simulation paused at ' + tc.toFixed(2) + ' years.');
}

function resetAll() {
  run = false;
  throughNotified = false;
  P = Object.assign({}, DEF);
  tc = 0;
  st = 'Idle';
  syncInputs();
  $('cut').checked = true;
  $('bPause').disabled = true;
  setView('iso');
  updateSim();
  go('sim');
  toast('Inputs reset to defaults', 'ok');
  announce('Simulation reset.');
}

function wireUI() {
  const form = $('inputForm');
  if (form) form.addEventListener('submit', (e) => e.preventDefault());

  $$('.tab').forEach((b) => {
    b.addEventListener('click', () => go(b.dataset.tab));
    b.addEventListener('keydown', (e) => {
      const tabs = $$('.tab');
      const i = tabs.indexOf(b);
      let n = -1;
      if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = tabs.length - 1;
      if (n >= 0) { e.preventDefault(); tabs[n].focus(); go(tabs[n].dataset.tab); }
    });
  });

  $('bRun').addEventListener('click', () => { if (!run) setRunning(true); else go('sim'); });
  $('bPause').addEventListener('click', () => setRunning(false));
  $('bReset').addEventListener('click', resetAll);
  $('bSave').addEventListener('click', saveScenario);
  $('bSave2').addEventListener('click', saveScenario);
  $('bSaveEmpty').addEventListener('click', saveScenario);
  $('bCmp').addEventListener('click', () => go('sc'));

  $$('.timeline__play').forEach((b) => b.addEventListener('click', () => setRunning(!run)));

  $('ts').addEventListener('input', (e) => {
    run = false;
    st = 'Paused';
    tc = Number(e.target.value) / 1000 * P.tx;
    updateSim();
  });

  $$('[data-preset]').forEach((b) => b.addEventListener('click', () => loadPreset(b.dataset.preset)));

  $$('.segmented [data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  $('cut').addEventListener('change', () => { dirty = true; renderOnce = true; });
  $('bResetView').addEventListener('click', () => { $('cut').checked = true; setView('iso'); });

  $('bOpenInputs').addEventListener('click', () => openSidebar(true));
  $('bCloseInputs').addEventListener('click', () => closeSidebar(true));
  $('scrim').addEventListener('click', () => closeSidebar(true));

  $('bExportSc').addEventListener('click', () => {
    if (!SC.length) { toast('Save a scenario before exporting.', 'warn'); return; }
    downloadText('PIT-X_scenarios.csv', scenariosCSV(), 'text/csv;charset=utf-8');
  });

  $('bPdf').addEventListener('click', () => {
    report();
    try { window.print(); } catch (e) { toast('Printing is blocked here — open the file in its own tab.', 'warn'); }
    if (window.self !== window.top) toast('If nothing opens, open the page in its own tab, then print.', 'warn');
  });
  window.addEventListener('beforeprint', () => { try { report(); } catch (e) {} });

  $('bCsv').addEventListener('click', () => downloadText('PIT-X_results.csv', csv(), 'text/csv;charset=utf-8'));
  $('bCopy').addEventListener('click', async () => {
    const ta = $('csvt');
    try {
      await navigator.clipboard.writeText(ta.value);
      toast('CSV copied to the clipboard', 'ok');
    } catch (e) {
      ta.focus(); ta.select();
      try { document.execCommand('copy'); toast('CSV selected and copied', 'ok'); }
      catch (err) { toast('Copy is blocked here — select the text manually.', 'warn'); }
    }
  });

  ['bOpenReport', 'bOpenReport2'].forEach((id) => {
    const b = $(id);
    if (b) b.addEventListener('click', () => {
      if (typeof window.__pitxOpenReport === 'function') window.__pitxOpenReport();
      else toast('The academic report is still loading.', 'warn');
    });
  });

  $('sct').addEventListener('click', (e) => {
    const load = e.target.closest('[data-load]');
    if (load) {
      const s = SC[Number(load.dataset.load)];
      if (!s) return;
      P = Object.assign({}, s.p);
      run = false;
      throughNotified = false;
      tc = P.tx;
      st = 'Ready';
      pendingDel = -1;
      $('bPause').disabled = true;
      syncInputs();
      updateSim();
      go('sim');
      closeSidebar(false);
      toast('Loaded “' + s.name + '” into the simulator', 'ok');
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      const i = Number(del.dataset.del);
      if (pendingDel !== i) {
        pendingDel = i;
        renderScenarios();
        clearTimeout(pendingTimer);
        pendingTimer = setTimeout(() => { if (pendingDel === i) { pendingDel = -1; renderScenarios(); } }, 3500);
        return;
      }
      const name = SC[i] ? SC[i].name : 'Scenario';
      SC.splice(i, 1);
      pendingDel = -1;
      clearTimeout(pendingTimer);
      persistScenarios();
      renderScenarios();
      if (tab === 'res') results();
      if (tab === 'rep') report();
      toast('Deleted “' + name + '”', 'ok');
      return;
    }
    const clear = e.target.closest('#bClearAll');
    if (clear) {
      $('clearWrap').innerHTML = '<div class="confirm"><span>Delete all ' + SC.length + ' scenarios?</span>' +
        '<button type="button" class="btn btn--sm btn--danger" id="bClearYes">Yes, delete</button>' +
        '<button type="button" class="btn btn--sm" id="bClearNo">Cancel</button></div>';
      return;
    }
    if (e.target.closest('#bClearYes')) {
      SC = [];
      pendingDel = -1;
      persistScenarios();
      renderScenarios();
      toast('All scenarios cleared', 'ok');
      return;
    }
    if (e.target.closest('#bClearNo')) { renderScenarios(); return; }
  });

  $('sct').addEventListener('change', (e) => {
    const inp = e.target.closest('[data-name]');
    if (!inp) return;
    const i = Number(inp.dataset.name);
    const name = (inp.value || '').trim().slice(0, 28) || nextName();
    if (!SC[i]) return;
    SC[i].name = name;
    inp.value = name;
    persistScenarios();
    renderScenarios();
    if (tab === 'res') results();
    if (tab === 'rep') report();
    toast('Renamed to “' + name + '”', 'ok');
  });

  let chartResizeTimer = 0;
  window.addEventListener('resize', () => {
    dirty = true;
    renderOnce = true;
    clearTimeout(chartResizeTimer);
    chartResizeTimer = setTimeout(() => { if (tab === 'res') results(); }, 180);
  });
}

/* --------------------------------------------------------------------------
   9. Three.js viewport
   -------------------------------------------------------------------------- */
let R3 = null;
let renderOnce = true;
const G = { th: 0.6, ph: 1.2, rad: 19, t: null };
const C = { th: 0.6, ph: 1.2, rad: 19, t: null };
const VW = {
  iso: [0.6, 1.2, 19, [0, 1.5, -2]],
  sec: [0, Math.PI / 2, 11, [0, 3.2, 0]],
  pit: [0.45, 0.9, 4.4, [2.5, 4.4, -2.2]],
  top: [0, 0.2, 13, [0, 4.5, -1]]
};

function setView(key) {
  const v = VW[key];
  if (!v) return;
  if (key === 'pit' || key === 'top') $('cut').checked = false;
  if (key === 'sec') $('cut').checked = true;
  G.th = v[0]; G.ph = v[1]; G.rad = v[2];
  if (G.t) G.t.set(v[3][0], v[3][1], v[3][2]);
  dirty = true;
  renderOnce = true;
  $$('.segmented [data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === key ? 'true' : 'false'));
}

function fallback3D(reason) {
  const loading = $('loading3d');
  if (loading) loading.hidden = true;
  const box = $('fallback3d');
  if (!box) return;
  box.hidden = false;
  box.innerHTML = '<div style="text-align:center">' +
    '<svg viewBox="0 0 640 220" role="img" aria-label="Schematic cross-section of a pipe wall with a corrosion pit">' +
    '<defs><linearGradient id="fb-steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa7b8"/><stop offset="1" stop-color="#5c6878"/></linearGradient>' +
    '<linearGradient id="fb-pit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22120b"/><stop offset="1" stop-color="#6e3519"/></linearGradient></defs>' +
    '<rect x="40" y="40" width="560" height="130" fill="url(#fb-steel)"/>' +
    '<path d="M270 40 Q270 122 320 128 Q370 122 370 40 Z" fill="url(#fb-pit)"/>' +
    '<text x="40" y="28" fill="#94a8c2" font-size="12">Pipe wall (schematic) · reference pit at centre</text></svg>' +
    '<p><b>3D view unavailable.</b> ' + esc(reason) + ' Metrics, charts, scenarios and reports still work.</p></div>';
}

function init3d() {
  const box = $('v3');
  if (!box) return;
  if (typeof THREE === 'undefined') { fallback3D('The 3D engine did not load.'); return; }
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    box.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a111e);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), new THREE.MeshBasicMaterial({ color: 0x3a475c, side: THREE.BackSide })));
    [[0, 30, 10, 40, 0, 8], [-35, 5, 0, 2, 20, 30], [35, 0, -10, 2, 16, 20], [0, -20, 0, 30, 0, 30]].forEach((q) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(q[3] || 1, q[4] || 1, q[5] || 1), new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(3.5) }));
      mesh.position.set(q[0], q[1], q[2]);
      es.add(mesh);
    });
    scene.environment = pm.fromScene(es, 0.04).texture;

    scene.add(new THREE.HemisphereLight(0xcfe3ff, 0x1a2233, 0.35));
    const d1 = new THREE.DirectionalLight(0xffffff, 1);
    d1.position.set(8, 12, 10);
    scene.add(d1);
    const d2 = new THREE.DirectionalLight(0x88aaff, 0.5);
    d2.position.set(-10, -4, -6);
    scene.add(d2);

    const group = new THREE.Group();
    scene.add(group);

    R3 = { renderer, scene, camera, group };
    G.t = new THREE.Vector3();
    C.t = new THREE.Vector3();
    setView('iso');
    C.th = G.th; C.ph = G.ph; C.rad = G.rad; C.t.copy(G.t);

    const cv = renderer.domElement;
    const pts = new Map();
    let lastPinch = 0;
    const pinch = () => {
      const a = Array.from(pts.values());
      return a.length === 2 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0;
    };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      lastPinch = pinch();
    });
    cv.addEventListener('pointermove', (e) => {
      const o = pts.get(e.pointerId);
      if (!o) return;
      const dx = e.clientX - o[0], dy = e.clientY - o[1];
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const n = pinch();
        if (n && lastPinch) G.rad = clamp(G.rad * lastPinch / n, 2.5, 45);
        lastPinch = n;
        renderOnce = true;
        return;
      }
      if (e.shiftKey || e.buttons === 2) {
        const k = G.rad * 0.0015;
        G.t.x -= Math.cos(G.th) * dx * k;
        G.t.z += Math.sin(G.th) * dx * k;
        G.t.y += dy * k;
      } else {
        G.th -= dx * 0.008;
        G.ph = clamp(G.ph - dy * 0.008, 0.1, 3.04);
      }
      renderOnce = true;
    });
    ['pointerup', 'pointercancel'].forEach((n) => cv.addEventListener(n, (e) => pts.delete(e.pointerId)));
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      G.rad = clamp(G.rad * Math.exp(e.deltaY * 0.001), 2.5, 45);
      renderOnce = true;
    }, { passive: false });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());

    new ResizeObserver(() => {
      const w = box.clientWidth, h = box.clientHeight;
      if (w && h) {
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderOnce = true;
      }
    }).observe(box);
  } catch (e) {
    fallback3D('This browser could not create a WebGL context.');
  }
}

function pitCount(fr) { return clamp(Math.round(3 + 24 * Math.min(1, fr / 0.7)), 3, 28); }

const PITS = (() => {
  let seed = 20261109;
  const rnd = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const list = [{ a: -2.6, z: -2.2, r: 0.8, asp: 1.15, ph: 0.6, f: 1, n: [1.3, 4.1, 2.2] }];
  const clusters = [[-2.3, -2.2], [2.4, -3.3], [1.3, -1.2]];
  for (let i = 1; i < 30; i++) {
    let a, z;
    if (rnd() < 0.55) {
      const c = clusters[i % 3];
      a = c[0] + (rnd() - 0.5) * 2;
      z = c[1] + (rnd() - 0.5) * 2;
    } else {
      a = (rnd() - 0.5) * 7;
      z = -4.2 + rnd() * 5.4;
    }
    list.push({ a: clamp(a, -3.6, 3.6), z: clamp(z, -4.2, 4.2), r: 0.16 + 0.42 * rnd(), asp: 1 + 1.1 * rnd(), ph: rnd() * 3.14, f: 0.2 + 0.65 * rnd(), n: [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3] });
  }
  return list;
})();

let RS = 0;
function rebuild() {
  if (!R3) return;
  const g = R3.group;
  while (g.children.length) {
    const o = g.children.pop();
    o.geometry.dispose();
    o.material.dispose();
  }
  const frac = clamp(dAt(P, tc) / P.w0, 0, 1);
  // Non-linear display mapping keeps shallow pits visible without implying through-wall loss.
  const dv = MODEL.WV * Math.pow(frac, 0.35);
  const thru = frac >= 1 - 1e-9;
  const ri = MODEL.RR - MODEL.WV;
  const full = !$('cut').checked;
  const z0 = -5, z1 = full ? 5 : 0;
  const sc = 0.35 + frac;
  const layers = [];
  for (let i = 0; i < pitCount(frac); i++) {
    const p = PITS[i];
    if (p.z > z1 + 0.3) continue;
    const dp = dv * p.f;
    if (dp < 0.012 && i) continue;
    const rx = p.r * sc * Math.sqrt(p.asp), ry = p.r * sc / Math.sqrt(p.asp);
    layers.push({ a: p.a, z: p.z, rx, ry, c: Math.cos(p.ph), s: Math.sin(p.ph), dp, bb: 1.7 * Math.max(rx, ry), n: p.n });
  }
  const evalDepth = (th, z) => {
    const a = MODEL.RR * (th - Math.PI / 2);
    let D = 0, rough = 0;
    for (const p of layers) {
      const dx = a - p.a, dz = z - p.z;
      if (Math.abs(dx) > p.bb || Math.abs(dz) > p.bb) continue;
      const x = dx * p.c + dz * p.s, y = -dx * p.s + dz * p.c;
      const an = Math.atan2(y, x);
      const mod = 1 + 0.13 * Math.sin(2 * an + p.n[0]) + 0.09 * Math.sin(3 * an + p.n[1]) + 0.06 * Math.sin(5 * an + p.n[2]) + 0.04 * Math.sin(9 * an + p.n[0] * 2);
      const u = Math.hypot(x / p.rx, y / p.ry) / mod;
      if (u < 1) {
        const d = p.dp * Math.pow(1 - u * u, 0.4);
        if (d > D) D = d;
        rough = Math.max(rough, 0.5 + 0.5 * u);
      } else if (u < 1.5) {
        rough = Math.max(rough, 1 - (u - 1) * 2);
      }
    }
    RS = rough;
    return Math.min(D, MODEL.WV);
  };

  const nt = run ? 200 : 340;
  const nz = Math.round((full ? 170 : 90) * (run ? 0.62 : 1));
  const n1 = nt + 1;
  const Dm = new Float32Array(n1 * (nz + 1));
  const T = 0.85 * MODEL.WV;
  const P0 = [], C0 = [], P1 = [], C1 = [], ix = [];
  for (let j = 0; j <= nz; j++) {
    const z = z0 + (z1 - z0) * j / nz;
    for (let i = 0; i <= nt; i++) {
      const th = i / nt * 2 * Math.PI;
      const D = evalDepth(th, z);
      const r = MODEL.RR - D;
      const base = 0.58 + 0.05 * Math.abs((Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1);
      const shade = D > 0 ? 1 - 0.7 * Math.pow(Math.min(1, D / (0.35 * MODEL.WV)), 0.6) : 1;
      const k = 0.7 * RS;
      const co = Math.cos(th), si = Math.sin(th);
      Dm[j * n1 + i] = D;
      P0.push(r * co, r * si, z);
      C0.push((base * (1 - k) + 0.33 * k) * shade, (base * 1.02 * (1 - k) + 0.19 * k) * shade, (base * 1.07 * (1 - k) + 0.12 * k) * shade);
      P1.push(ri * co, ri * si, z);
      C1.push(0.4, 0.43, 0.48);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nt; i++) {
      const a = j * n1 + i, c = a + n1;
      if (thru && Dm[a] >= T && Dm[a + 1] >= T && Dm[c] >= T && Dm[c + 1] >= T) continue;
      ix.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  const mk = (pos, col, idx) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.55, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(mk(P0, C0, ix), steel));
  g.add(new THREE.Mesh(mk(P1, C1, ix), steel.clone()));

  const strip = (z, fi, fo, color, op) => {
    const n = 720, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const th = i / n * 2 * Math.PI, a = fi(th), b = fo(th);
      pos.push(a * Math.cos(th), a * Math.sin(th), z, b * Math.cos(th), b * Math.sin(th), z);
    }
    for (let i = 0; i < n; i++) {
      const a = 2 * i;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    return new THREE.Mesh(mk(pos, null, idx), new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.6, side: THREE.DoubleSide, transparent: op < 1, opacity: op }));
  };
  g.add(strip(z0, () => ri, () => MODEL.RR, 0x9aa6b5, 1));
  if (full) g.add(strip(z1, () => ri, () => MODEL.RR, 0x9aa6b5, 1));
  else {
    g.add(strip(0, () => ri, (th) => MODEL.RR - evalDepth(th, 0), 0xa9b4c2, 1));
    g.add(strip(0, (th) => MODEL.RR - evalDepth(th, 0), () => MODEL.RR, 0x4a2a1c, 0.6));
  }
}

let lastFrame = 0;
let lastBuild = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (ts - lastFrame) / 1000 || 0);
  lastFrame = ts;
  if (run) {
    tc += dt * P.tx / MODEL.DUR;
    if (tc >= P.tx) {
      tc = P.tx;
      run = false;
      st = 'Complete';
      $('bPause').disabled = true;
      announce('Simulation complete at ' + P.tx.toFixed(1) + ' years. Final pit depth ' + dAt(P, P.tx).toFixed(2) + ' millimetres.');
    }
    updateSim();
    if (!throughNotified && dAt(P, tc) >= P.w0 - 1e-9) {
      throughNotified = true;
      announce('Modeled pit has reached the far wall.');
      toast('Modeled pit has reached the far wall.', 'warn');
    }
    if (tab === 'res' && ts - lastResultsAt > 600) { lastResultsAt = ts; results(); }
  }
  if (R3 && tab === 'sim') {
    const needsBuild = dirty && (ts - lastBuild > 90);
    if (needsBuild) { rebuild(); dirty = false; lastBuild = ts; }
    const moving = Math.abs(C.th - G.th) > 0.0005 || Math.abs(C.ph - G.ph) > 0.0005 ||
      Math.abs(C.rad - G.rad) > 0.005 || C.t.distanceTo(G.t) > 0.002;
    if (moving || renderOnce || needsBuild) {
      const k = 0.16;
      C.th += (G.th - C.th) * k;
      C.ph += (G.ph - C.ph) * k;
      C.rad += (G.rad - C.rad) * k;
      C.t.lerp(G.t, k);
      const aspect = R3.camera.aspect || 1;
      const fit = aspect < 1.6 ? Math.min(1.8, Math.pow(1.6 / aspect, 0.75)) : 1;
      const eff = C.rad * fit;
      R3.camera.position.set(
        C.t.x + eff * Math.sin(C.ph) * Math.sin(C.th),
        C.t.y + eff * Math.cos(C.ph),
        C.t.z + eff * Math.sin(C.ph) * Math.cos(C.th)
      );
      R3.camera.lookAt(C.t);
      R3.renderer.render(R3.scene, R3.camera);
      renderOnce = moving;
      const loading = $('loading3d');
      if (loading && !loading.classList.contains('is-done')) loading.classList.add('is-done');
    }
  }
}

function openSidebar(focus) {
  const bar = $('sidebar');
  if (!bar) return;
  bar.classList.add('is-on');
  $('scrim').hidden = false;
  $('bOpenInputs').setAttribute('aria-expanded', 'true');
  document.body.classList.add('is-locked');
  if (focus) $('bCloseInputs').focus();
}

function closeSidebar(focus) {
  const bar = $('sidebar');
  if (!bar || !bar.classList.contains('is-on')) return;
  bar.classList.remove('is-on');
  $('scrim').hidden = true;
  $('bOpenInputs').setAttribute('aria-expanded', 'false');
  document.body.classList.remove('is-locked');
  if (focus) $('bOpenInputs').focus();
}

/* --------------------------------------------------------------------------
   10. Arabic user guide and interface tour
   -------------------------------------------------------------------------- */
const li = (a) => '<ul>' + a.map((x) => '<li>' + x + '</li>').join('') + '</ul>';
const gk = (x) => '<div class="gk">' + x + '</div>';
const EX = {
  A: [5000, 25, 7, 4, 'ظروف مرجعية', 0.945, 11.755],
  B: [20000, 40, 7, 4, 'كلوريدات وحرارة أعلى', 2.163, 10.537],
  C: [40000, 60, 5, 8, 'ظروف أكثر عدوانية في النموذج', 8.921, 3.779]
};

const GD = [
  ['مقدمة وأهداف المحاكاة', gk('تُعد PIT-X أداة تعليمية تفاعلية لدراسة ظاهرة التآكل النقري (Pitting Corrosion)، وتوضيح تطور الحفر التآكلية مع الزمن، وبيان أثر الظروف الكيميائية والتشغيلية في عمق الحفرة وسماكة جدار الأنبوب المتبقية.') + gk('<b>أهداف المحاكاة</b>' + li(['فهم آلية حدوث التآكل النقري والتمييز بينه وبين التآكل المنتظم.', 'مشاهدة التمثيل ثلاثي الأبعاد للحفرة داخل الأنبوب.', 'دراسة أثر الكلوريدات ودرجة الحرارة والرقم الهيدروجيني والأكسجين الذائب.', 'تحليل عمق الحفرة ومعدل نموها وسماكة الجدار المتبقية.', 'مقارنة ظروف تشغيل مختلفة وتفسير نتائج النموذج.']))],
  ['مدخلات المحاكاة (Inputs)', gk('تسمح الواجهة بتغيير المتغيرات التالية قبل إجراء الدراسة:') + gk('<table dir="rtl"><tr><th>المتغير</th><th>المعنى</th><th>الوحدة</th></tr>' + [['Chloride Concentration', 'تركيز أيونات الكلوريد', 'mg/L'], ['Temperature', 'درجة الحرارة', '°C'], ['pH', 'الرقم الهيدروجيني', '—'], ['Dissolved Oxygen', 'الأكسجين الذائب', 'mg/L'], ['Exposure Time', 'زمن التعرض', 'Years'], ['Initial Wall Thickness', 'سماكة الجدار الابتدائية', 'mm'], ['Initial Pit Depth', 'عمق الحفرة الابتدائي', 'mm']].map((r) => '<tr><td dir="ltr">' + r[0] + '</td><td>' + r[1] + '</td><td dir="ltr">' + r[2] + '</td></tr>').join('') + '</table>') + gk('تظهر القيم المسموحة بجانب كل حقل، وتُعرض رسالة توضيحية إذا كانت القيمة خارج النطاق بدل تعديلها بصمت. ويمكن تحميل أحد الأمثلة الجاهزة (Reference · Elevated Cl/T · Aggressive) بضغطة واحدة.')],
  ['أدوات المحاكاة (Controls)', gk(li(['<b>Run simulation</b>: يبدأ تقدم الحالة ويعرض تطور الحفرة في النموذج ثلاثي الأبعاد.','<b>Pause</b>: يوقف تقدم المحاكاة مؤقتاً، ويمكن استئنافها بعد الإيقاف.','<b>Reset</b>: يعيد المدخلات إلى القيم الافتراضية ويعيد الحالة إلى البداية.','أوضاع العرض: <span dir="ltr">Isometric · Cross-section · Pit close-up · Top</span>، لإظهار الأنبوب والحفرة من زوايا مختلفة.','<b>Cutaway</b>: يتيح إظهار مقطع من الأنبوب لتوضيح موقع الحفرة وعمقها.','شريط الزمن أسفل النموذج: اسحبه لمشاهدة أي لحظة خلال زمن التعرض، وزر التشغيل بجانبه يبدأ أو يوقف الحركة.','بالماوس: اسحب للتدوير، Shift أو الزر الأيمن للتحريك، والعجلة للتكبير (بإصبعين على الهاتف). زر إعادة ضبط العرض يعيد الكاميرا إلى الوضع متساوي القياس.']))],
  ['قراءة النتائج وحفظ الحالات', gk(li(['<b>Pit depth vs exposure time</b>: يوضح تغير عمق الحفرة مع مرور الزمن.','<b>Remaining wall thickness</b>: يوضح سماكة الجدار المتبقية وفق النموذج.','<b>Modeled corrosion rate</b>: يعرض معدل نمو الحفرة المحسوب.','<b>Parameter sensitivity</b>: يوضح حساسية عمق الحفرة النهائي عند تغيير أحد المدخلات بنسبة ±20% مع تثبيت بقية المدخلات.','تمرير المؤشر فوق أي رسم (أو التركيز عليه بلوحة المفاتيح والأسهم) يعرض القيم عند الزمن المحدد.','<b>Time to perforation</b>: تقدير زمني من النموذج لوصول الحفرة إلى الجدار المقابل، ويظهر في بطاقات النتائج.','<b>Save scenario</b>: يحفظ مجموعة المدخلات الحالية ونتائجها كحالة مستقلة، ويمكن حفظ ست حالات كحد أقصى.','في تبويب <b>Scenarios</b> يمكن إعادة تسمية أي حالة، حذفها منفردة، تحميلها في المحاكاة، أو تصدير المقارنة بصيغة CSV. وتُحفظ الحالات في هذا المتصفح تلقائياً.','<b>Report</b>: يتيح طباعة التقرير أو حفظه PDF، وتنزيل البيانات بصيغة CSV أو نسخها.','<b>Academic report</b>: يفتح تقريراً أكاديمياً كاملاً بالعربية أو الإنجليزية، مع جداول وأشكال مرتبطة بالمحاكاة الحيّة.']))],
  ['قراءة الشكل ثلاثي الأبعاد', gk(li(['الحفر تجاويف حقيقية في هندسة سطح الأنبوب، متنوعة في القطر والعمق والشكل، لا ألوان مرسومة فوق سطح أملس.','الحفرة المرجعية (في منتصف الجزء المعروض من الأنبوب) عمقها يساوي قيمة <span dir="ltr">Pit depth</span> المحسوبة؛ وفي <span dir="ltr">Cross-section</span> يظهر السمك الأصلي والجزء المفقود والسمك المتبقي.','باقي الحفر <b>توزيع بصري تعليمي</b> حول الحفرة المرجعية، وليست قياسات أو حسابات مستقلة لكل حفرة.','يزداد عدد الحفر وأعماقها مع نسبة العمق إلى سماكة الجدار. تصنيف Mild / Moderate / Severe المعروض افتراض عرض بصري فقط (انظر وصف النافذة).','<b>مقياس العمق في العرض مضخّم عند القيم الصغيرة</b> (γ = 0.45) حتى تظهر الحفرة الأولى بوضوح؛ لذلك لا تُقرأ النسب من الشكل مباشرة. وسماكة الجدار مرسومة بصورة تخطيطية وليست بمقياس حقيقي.','تشير التسمية أسفل النموذج إلى تصنيف الفقدان ونسبة العمق، مع تنبيه أن الشكل توضيحي.']))],
  ['أمثلة تطبيقية', '<div class="gk">زمن التعرض 10 سنوات، سماكة الجدار 12.7 mm، وعمق الحفرة الابتدائي 0.2 mm.</div>' + Object.keys(EX).map((k) => { const e = EX[k]; return gk('<b>الحالة ' + k + ' – ' + e[4] + '</b><br><span dir="ltr">Cl⁻ = ' + e[0] + ' mg/L | T = ' + e[1] + ' °C | pH = ' + e[2] + ' | O₂ = ' + e[3] + ' mg/L</span><br>عمق الحفرة ≈ ' + e[5] + ' mm | سماكة الجدار المتبقية ≈ ' + e[6] + ' mm<br><button type="button" class="btn btn--sm" data-ex="' + k + '">تحميل هذا المثال في المحاكاة</button>'); }).join('')],
  ['تنفيذ مقارنة علمية سليمة', gk('لدراسة أثر عامل واحد بصورة واضحة، يُنصح باتباع طريقة تغيير متغير واحد في كل مرة (One-Factor-at-a-Time):' + li(['تثبيت درجة الحرارة عند 40°C وpH عند 7، والأكسجين الذائب عند 4 mg/L.','تثبيت زمن التعرض وسماكة الجدار وعمق الحفرة الابتدائي.','تغيير تركيز الكلوريدات فقط، مثلاً: 5,000 ثم 20,000 ثم 40,000 mg/L.','حفظ كل حالة باستخدام Save scenario، ثم الانتقال إلى تبويب Scenarios.','تكرار الخطوات نفسها لدراسة أثر درجة الحرارة، ثم pH، ثم الأكسجين الذائب كلٌّ على حدة.']) + 'تساعد هذه الطريقة على عزل أثر المتغير المدروس وتجنب نسبة التغير في النتائج إلى أكثر من عامل في الوقت نفسه.')],
  ['آلية التآكل النقري (Mechanism & Model)', gk('يعرض قسم Mechanism & model رسماً تفسيرياً للآلية. تبدأ الظاهرة بانهيار موضعي في الطبقة السلبية الواقية (Passive Film)، ثم تسهم أيونات الكلوريد في استمرار نشاط المنطقة المتآكلة.' + li(['<span dir="ltr">Passive film breakdown</span>: انهيار موضعي للطبقة الواقية.','<span dir="ltr">Chloride migration</span>: انتقال أيونات الكلوريد إلى داخل الحفرة.','<span dir="ltr">Anodic reaction</span>: ذوبان الحديد في منطقة الحفرة: <span dir="ltr">Fe → Fe²⁺ + 2e⁻</span>.','<span dir="ltr">Cathodic reaction</span>: اختزال الأكسجين على السطح المحيط.','<span dir="ltr">Local acidification</span>: زيادة الحموضة داخل الحفرة نتيجة التفاعلات الكيميائية.','<span dir="ltr">Pit propagation</span>: استمرار نمو الحفرة التآكلية.']))],
  ['النموذج الرياضي', gk('تعتمد المحاكاة على علاقة مبسطة لنمو عمق الحفرة:<div class="eq">d(t) = d₀ + K × tⁿ</div>حيث d(t) عمق الحفرة عند الزمن t، وd₀ عمقها الابتدائي، وK معامل النمو المتأثر بظروف التشغيل، وn أس النمو المفترض وقيمته 0.5.<div class="eq">K = K₀ × fCl × fT × fpH × fO₂</div>ويحسب النموذج سماكة الجدار المتبقية وفق العلاقة:<div class="eq">w_rem = max(0, w₀ − d)</div>ويُقدَّر زمن الوصول إلى الجدار المقابل بحل المعادلة عند d = w₀:<div class="eq">t_perf = ((w₀ − d₀) / K)²</div>')],
  ['حدود المحاكاة والاعتبارات العلمية', gk(li(['المحاكاة أداة تعليمية وليست نموذجاً صناعياً معتمداً للتنبؤ بعمر الأنابيب.','لم يُجرَ تحقق تجريبي أو معايرة للثوابت المستخدمة في النموذج؛ وقيمة K₀ توضيحية.','لا يشمل النموذج جميع العوامل المعدنية والكيميائية والتشغيلية المؤثرة في التآكل الحقيقي (الجريان، القشور، المثبطات، CO₂/H₂S، الأحياء الدقيقة، الإجهاد، إعادة التخميل).','تم تضخيم مقياس عمق الحفرة بصرياً عند القيم الصغيرة، وسماكة الجدار مرسومة تخطيطياً.','النتائج تعكس افتراضات النموذج، ولا يجوز اعتمادها وحدها لاتخاذ قرارات هندسية أو تشغيلية.']))],
  ['إمكانية الوصول والاختصارات', gk(li(['جميع الحقول مرتبطة بتسمياتها، ورسائل الخطأ تظهر نصياً بجانب الحقل.','يمكن التنقل بين التبويبات بمفاتيح الأسهم، وفتح خريطة التركيز على الرسم بمفتاح Tab ثم تحريك المؤشر بالأسهم.','شريط الزمن يعمل بلوحة المفاتيح، ويُعلن عن حالة التشغيل لقارئات الشاشة.','زر تخطي إلى المحاكاة يظهر عند أول ضغطة Tab.','يعمل التصميم على الهاتف واللوحي والحاسوب، ويحترم إعداد تقليل الحركة في نظام التشغيل.']))],
  ['الخلاصة', gk('توفر PIT-X بيئة تفاعلية تساعد الطلاب على الانتقال من المفاهيم النظرية إلى التجربة والتحليل، من خلال تعديل المتغيرات ومشاهدة تطور الحفرة وتحليل النتائج ومقارنة الحالات. وتكمن قيمتها التعليمية في دعم الفهم والتفسير العلمي، مع الالتزام بحدود النموذج وعدم اعتبار مخرجاته تنبؤات صناعية مؤكدة.') + gk('<button type="button" class="btn btn--primary btn--sm" id="gT2">ابدأ الجولة التعريفية داخل الواجهة</button>')]
];

let gi = clamp(Number(store.get(GUIDE_KEY, '0')) || 0, 0, GD.length - 1);
let guideOpen = false;
let guideReturn = null;

function buildGuideSelect() {
  const sel = $('gs');
  if (!sel) return;
  sel.innerHTML = GD.map((s, i) => '<option value="' + i + '">' + (i + 1) + '. ' + esc(s[0]) + '</option>').join('');
}

function gShow(i) {
  gi = clamp(i, 0, GD.length - 1);
  store.set(GUIDE_KEY, String(gi));
  const content = $('gc');
  content.innerHTML = '<h2>' + (gi + 1) + '. ' + esc(GD[gi][0]) + '</h2>' + GD[gi][1];
  content.classList.remove('anim');
  void content.offsetWidth;
  content.classList.add('anim');
  $('gs').value = gi;
  $('gn').textContent = (gi + 1) + ' / ' + GD.length;
  $('gpr').style.width = (gi + 1) / GD.length * 100 + '%';
  $('gP').disabled = !gi;
  $('gN').disabled = gi === GD.length - 1;
  const body = document.querySelector('.guide__body');
  if (body) body.scrollTop = 0;

  content.querySelectorAll('[data-ex]').forEach((b) => {
    b.addEventListener('click', () => {
      const e = EX[b.dataset.ex];
      P = { cl: e[0], T: e[1], pH: e[2], o2: e[3], tx: 10, w0: 12.7, d0: 0.2 };
      run = false;
      tc = P.tx;
      st = 'Ready';
      syncInputs();
      updateSim();
      closeGuide(true);
      go('sim');
      toast('تم تحميل الحالة ' + b.dataset.ex, 'ok');
      announce('Preset ' + b.dataset.ex + ' loaded.');
    });
  });
  const start = $('gT2');
  if (start) start.addEventListener('click', () => tour(0));
}

function openGuide() {
  if (guideOpen) return;
  guideReturn = document.activeElement;
  guideOpen = true;
  gShow(gi);
  $('gp').classList.add('is-on');
  $('gp').setAttribute('aria-hidden', 'false');
  $('gp').inert = false;
  $('gScrim').classList.add('is-on');
  document.body.classList.add('is-locked');
  setTimeout(() => { const x = $('gX'); if (x) x.focus(); }, 40);
}

function closeGuide(restore) {
  if (!guideOpen) return;
  guideOpen = false;
  $('gp').classList.remove('is-on');
  $('gp').setAttribute('aria-hidden', 'true');
  $('gp').inert = true;
  $('gScrim').classList.remove('is-on');
  document.body.classList.remove('is-locked');
  if (restore) {
    const el = guideReturn;
    guideReturn = null;
    if (el && el.focus) try { el.focus(); } catch (e) {}
  }
}

function trapFocus(box, e) {
  const f = $$('button,select,a[href],input,textarea', box).filter((x) => x.offsetParent !== null || x.getClientRects().length);
  if (!f.length) return;
  const a = f[0], z = f[f.length - 1];
  if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
  else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
}

const TOUR = [
  ['sim', () => window.innerWidth <= 920 ? '#bOpenInputs' : '#sidebar', 'مدخلات المحاكاة', 'ابدأ من هنا: غيّر الكلوريدات ودرجة الحرارة وpH والأكسجين الذائب وزمن التعرض وسماكة الجدار وعمق الحفرة الابتدائي. تظهر القيم المسموحة بجانب كل حقل.'],
  ['sim', '#bRun', 'تشغيل المحاكاة', 'Run simulation يبدأ تقدم الحالة، وPause يوقفها مؤقتاً، وReset يعيد القيم الافتراضية. جرّب أيضاً أزرار الأمثلة الجاهزة أعلى لوحة المدخلات.'],
  ['sim', '#mets', 'مؤشرات النتائج', 'أربع بطاقات: عمق الحفرة، الجدار المتبقي، المعدل المنمذج، وزمن الوصول إلى الجدار المقابل. كل القيم مشتقة من النموذج نفسه.'],
  ['sim', '#v3', 'النافذة ثلاثية الأبعاد', 'اسحب للتدوير، Shift أو الزر الأيمن للتحريك، والعجلة للتكبير. عمق الحفرة المرجعية في المركز يمثل Pit depth، ومقياس العمق مضخّم عند القيم الصغيرة لتسهيل المشاهدة.'],
  ['sim', '.timeline', 'الزمن وأوضاع العرض', 'اسحب شريط الزمن لتتبع الحالة عبر زمن التعرض، وجرّب Isometric وCross-section وPit close-up وTop مع Cutaway.'],
  ['res', '#c1', 'الرسوم البيانية', 'مرّر المؤشر فوق المنحنى أو ركّز عليه بلوحة المفاتيح والأسهم لعرض القيم. الحالات المحفوظة تظهر كمنحنيات متقطعة.'],
  ['sc', '#bSave2', 'مقارنة الحالات', 'احفظ حتى ست حالات، ثم أعد تسميتها أو احذفها أو حمّلها في المحاكاة. يمكنك تصدير المقارنة بصيغة CSV، وتبقى الحالات محفوظة في المتصفح.'],
  ['mech', '#panel-mech .eq', 'الآلية والنموذج', 'رسم تخطيطي للخلية الكهروكيميائية، والمعادلة d(t) = d₀ + K·tⁿ، والافتراضات وحدود النموذج التعليمي.'],
  ['rep', '#bPdf', 'التقرير', 'اطبع التقرير الهندسي أو احفظه PDF، ونزّل CSV، أو افتح التقرير الأكاديمي الكامل بالعربية أو الإنجليزية.']
];

let tourIndex = -1;
let tourFocusPending = false;
function tour(i) {
  if (i < 0 || i >= TOUR.length) { endTour(); return; }
  closeGuide(false);
  closeSidebar(false);
  tourIndex = i;
  tourFocusPending = true;
  const step = TOUR[i];
  go(step[0]);
  const selector = typeof step[1] === 'function' ? step[1]() : step[1];
  const target = document.querySelector(selector);
  if (!target || !target.getClientRects().length) { tour(i + 1); return; }
  setTimeout(() => {
    const el = document.querySelector(selector);
    if (!el || tourIndex !== i) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(() => { if (tourIndex === i) placeTour(el, step); }, 240);
  }, 60);
}

function placeTour(el, step) {
  const h = $('th'), c = $('tc');
  if (!h || !c || tourIndex < 0) return;
  const i = tourIndex;
  h.style.display = c.style.display = 'block';
  if (c.dataset.step !== String(i)) {
    c.dataset.step = String(i);
    c.innerHTML = '<div dir="rtl" lang="ar"><b><bdi dir="ltr">' + (i + 1) + ' / ' + TOUR.length + '</bdi> · ' + esc(step[2]) + '</b>' +
      '<p>' + step[3] + '</p>' +
      '<div class="tour-card__actions">' +
      '<button type="button" class="btn btn--sm" id="tP"' + (i ? '' : ' disabled') + '>السابق</button>' +
      '<button type="button" class="btn btn--sm btn--primary" id="tN">' + (i === TOUR.length - 1 ? 'إنهاء' : 'التالي') + '</button>' +
      '<button type="button" class="btn btn--sm btn--ghost" id="tX">إغلاق</button></div></div>';
    $('tP').onclick = () => tour(tourIndex - 1);
    $('tN').onclick = () => (tourIndex === TOUR.length - 1 ? endTour() : tour(tourIndex + 1));
    $('tX').onclick = endTour;
  }
  const r = el.getBoundingClientRect();
  const pad = 6;
  h.style.left = Math.max(4, r.left - pad) + 'px';
  h.style.top = Math.max(4, r.top - pad) + 'px';
  h.style.width = Math.min(window.innerWidth - 8, r.width + pad * 2) + 'px';
  h.style.height = Math.min(window.innerHeight - 8, r.height + pad * 2) + 'px';
  const cw = Math.min(350, window.innerWidth - 20);
  c.style.width = cw + 'px';
  const ch = c.offsetHeight;
  let top = r.bottom + 14;
  if (top + ch > window.innerHeight - 10) {
    top = r.top - ch - 14;
    if (top < 10) top = Math.max(10, window.innerHeight - ch - 10);
  }
  c.style.top = top + 'px';
  c.style.left = clamp(r.left + r.width / 2 - cw / 2, 10, window.innerWidth - cw - 10) + 'px';
  if (tourFocusPending) {
    tourFocusPending = false;
    const next = $('tN');
    if (next) next.focus({ preventScroll: true });
  }
}

function endTour() {
  tourIndex = -1;
  tourFocusPending = false;
  const h = $('th'), c = $('tc');
  if (h) h.style.display = 'none';
  if (c) { c.style.display = 'none'; c.innerHTML = ''; c.dataset.step = ''; }
}

function wireGuide() {
  buildGuideSelect();
  $('bGuide').addEventListener('click', () => (guideOpen ? closeGuide(true) : openGuide()));
  $('gX').addEventListener('click', () => closeGuide(true));
  $('gScrim').addEventListener('click', () => closeGuide(true));
  $('gP').addEventListener('click', () => gShow(gi - 1));
  $('gN').addEventListener('click', () => gShow(gi + 1));
  $('gR').addEventListener('click', () => gShow(0));
  $('gT').addEventListener('click', () => tour(0));
  $('gs').addEventListener('change', (e) => gShow(Number(e.target.value)));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (tourIndex >= 0) { endTour(); }
      if (guideOpen) closeGuide(true);
      const bar = $('sidebar');
      if (bar && bar.classList.contains('is-on')) closeSidebar(true);
    }
    if (guideOpen && e.key === 'Tab') trapFocus($('gp'), e);
  });

  window.addEventListener('resize', () => {
    if (tourIndex >= 0) {
      const step = TOUR[tourIndex];
      const el = document.querySelector(typeof step[1] === 'function' ? step[1]() : step[1]);
      if (el) placeTour(el, step);
    }
  });
  window.addEventListener('scroll', () => {
    if (tourIndex < 0) return;
    const step = TOUR[tourIndex];
    const el = document.querySelector(typeof step[1] === 'function' ? step[1]() : step[1]);
    if (el) placeTour(el, step);
  }, true);
}

/* --------------------------------------------------------------------------
   11. Self-tests (open the page with #selftest to run in the console)
   -------------------------------------------------------------------------- */
function selfTest() {
  const results = [];
  const ok = (name, cond, detail) => results.push({ test: name, result: cond ? 'PASS' : 'FAIL', detail: detail == null ? '' : String(detail) });
  const near = (a, b, eps) => Math.abs(a - b) <= (eps == null ? 1e-9 : eps);

  ok('chloride factor is 1 at 20 000 mg/L', near(fac(DEF).Cl, 1), fac(DEF).Cl);
  ok('temperature factor is 1 at 25 °C', near(fac(Object.assign({}, DEF, { T: 25 })).T, 1, 1e-12));
  ok('pH factor is 1 at pH 7', near(fac(DEF).pH, 1), fac(DEF).pH);
  ok('pH factor rises below pH 7', fac(Object.assign({}, DEF, { pH: 5 })).pH > 1);
  ok('oxygen factor is 0.2 at zero oxygen', near(fac(Object.assign({}, DEF, { o2: 0 })).O2, 0.2, 1e-12));
  ok('depth at t=0 equals initial depth', near(dAt(DEF, 0), DEF.d0));
  ok('depth increases with time', dAt(DEF, 5) > dAt(DEF, 1));
  ok('depth is capped at wall thickness', near(dAt(DEF, 1000), DEF.w0, 1e-9), dAt(DEF, 1000));
  ok('rate is zero after through-wall', rAt(Object.assign({}, DEF, { d0: DEF.w0 }), 1) === 0);
  ok('rate is positive before through-wall', rAt(DEF, 1) > 0, rAt(DEF, 1));
  const tp = perfTime(DEF);
  ok('perforation time solves d(t)=w0', tp > 0 && near(dAt(DEF, tp), DEF.w0, 1e-6), tp);
  ok('perforation time is finite for positive K', Number.isFinite(tp), tp);
  ok('mean rate matches endpoints', near(meanRate(DEF), (dAt(DEF, DEF.tx) - DEF.d0) / DEF.tx), meanRate(DEF));
  ok('CSV contains the time-series header', csv().indexOf('time_yr,pit_depth_mm') !== -1);
  ok('CSV reports the growth coefficient', csv().indexOf('Growth coefficient K') !== -1);
  ok('scenario export header is present', scenariosCSV().indexOf('Scenario,Chloride') !== -1);
  ok('definition object is frozen', Object.isFrozen(DEF) && Object.isFrozen(MODEL));

  const fails = results.filter((r) => r.result === 'FAIL');
  if (console && console.table) console.table(results);
  toast(fails.length ? fails.length + ' test(s) failed — see the console' : results.length + ' tests passed', fails.length ? 'error' : 'ok');
  announce(fails.length ? 'Self-tests found failures.' : 'All self-tests passed.');
  return results;
}

/* --------------------------------------------------------------------------
   12. Startup
   -------------------------------------------------------------------------- */
function startup() {
  buildInputs();
  buildMetrics();
  loadScenarios();
  updateScenarioCount();
  wireUI();
  wireGuide();
  syncInputs();
  setView('iso');
  updateSim();
  init3d();
  go('sim');
  requestAnimationFrame(loop);

  // Preserve the reasons behind the current result in one accessible place.
  const note = document.querySelector('.disclaimer');
  if (note) note.title = 'The model is educational. Outputs are not measurements and are not a fitness-for-service assessment.';

  window.PITX = {
    model: { fac, Kf, dAt, rAt, perfTime, meanRate, MODEL, DEF },
    test: selfTest,
    get state() { return { P: Object.assign({}, P), tc, st, tab, scenarios: SC.map((s) => ({ name: s.name, p: Object.assign({}, s.p) })) }; },
    setInputs(values) {
      Object.keys(DEF).forEach((k) => { if (Number.isFinite(Number(values[k]))) P[k] = Number(values[k]); });
      syncInputs(); tc = 0; st = 'Ready'; updateSim();
    },
    openReport: () => { if (window.__pitxOpenReport) window.__pitxOpenReport(); }
  };

  if (/(?:^|[?#&])selftest\b/.test(location.hash + location.search) || location.hash.indexOf('selftest') >= 0) {
    setTimeout(selfTest, 500);
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startup);
else startup();
