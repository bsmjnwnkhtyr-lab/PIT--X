/* ==========================================================================
   PIT-X v3 — corrosion & integrity engine
   1. CO2 uniform rate        de Waard–Lotz–Dugstad (1995) semi-empirical form
   2. Other uniform terms     H2S film, O2 ingress, water wetting, inhibitor
   3. Localisation            pitting factor from Cl, deposits, MIC, H2S, partial
                              scale, stagnant flow (+ pigging mitigation)
   4. Pit population          Monte Carlo: initiation, metastable repassivation,
                              lognormal growth scatter, power-law growth d = k·τ^ν
   5. Statistics              replicate segments → P10/P50/P90 of max loss,
                              Gumbel (EV-I) fit and extrapolation to line length
   6. Integrity               Modified ASME B31G (0.85dL) failure pressure, ERF,
                              probability of burst / leak, remaining life
   Pure functions, no DOM. Usable in the browser (window.PXE) and in Node.
   ========================================================================== */
(function (root) {
  'use strict';

  const ENGINE_VERSION = '3.0';
  const PSI = 0.00689476;          // MPa per psi
  const IN = 25.4;                 // mm per inch
  const LOG10 = Math.log10;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* Calibration constants. KCAL is the only constant tuned to field data:
     it was set so the Carlsbad 2000 preset reproduces the 72 % maximum wall
     loss reported by the NTSB after ~50 years. Everything else is a stated
     engineering assumption (see report, section 5). */
  const C = Object.freeze({
    KCAL: 0.15,       // global calibration on mean first-year pit growth
    PF0: 1.5,          // pitting factor floor (localised/uniform) — mild conditions
    W_CL: 1.2, W_DEP: 1.0, W_MIC: 1.2, W_H2S: 0.8, W_SCALE: 1.5, W_FLOW: 0.6,
    V_MIC: 0.03,       // mm/yr per MIC level (0–3) — microbially driven dissolution
    K_O2: 0.0015,     // mm/yr per ppb O2 at 1 m/s (mass-transfer limited)
    DENS: 15,          // pits per m² of wetted area per unit pitting factor
    NMAX: 600, NMIN: 25,
    REPS: 60,          // replicate segments for statistics
    NT: 121,           // time steps
    SF: 1 / 0.72       // safety factor for safe pressure (design factor 0.72)
  });

  const GRADES = Object.freeze({
    'X42': 290, 'X46': 317, 'X52': 359, 'X56': 386, 'X60': 414, 'X65': 448, 'X70': 483
  });

  /* ---------- seeded random numbers ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) {
    let u = 0; while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  }

  /* ---------- 1–3. chemistry, uniform rate and localisation ---------- */
  function chemistry(p) {
    const TK = p.T + 273.15;
    const Pbar = Math.max(p.Pop, 0.1) * 10;                     // total pressure, bar
    const pCO2 = Math.max(p.pCO2, 1e-4);
    const loga = Pbar * (0.0031 - 1.4 / TK);                    // fugacity coefficient
    const a = Math.pow(10, loga);
    const fCO2 = a * pCO2;
    const pHCO2 = 3.71 + 0.00417 * p.T - 0.5 * LOG10(fCO2);    // pH of CO2-saturated water
    const accum = !!p.accum;
    const Uloc = accum ? 0.05 : Math.max(p.U, 0.05);           // local liquid velocity, m/s
    const Dm = Math.max(p.OD - 2 * p.wt, 20) / 1000;            // hydraulic diameter, m

    // de Waard–Lotz–Dugstad: reaction (Vr) and mass-transfer (Vm) limits in series
    const logVr = 4.93 - 1119 / TK + 0.58 * LOG10(fCO2) - 0.34 * (p.pH - pHCO2);
    const Vr = Math.pow(10, logVr);
    const Vm = 2.45 * Math.pow(Uloc, 0.8) / Math.pow(Dm, 0.2) * fCO2;
    let Vco2 = 1 / (1 / Vr + 1 / Vm);
    // protective FeCO3 scale factor
    const logFs = 2400 / TK - 0.6 * LOG10(fCO2) - 6.7;
    const Fs = Math.min(1, Math.pow(10, logFs));
    Vco2 *= Fs;
    if (p.pCO2 <= 0) Vco2 = 0;

    // H2S: thin FeS film lowers the uniform rate but promotes localised attack
    const pH2S = Math.max(p.pH2S, 0);
    const FH2S = 1 / (1 + 10 * Math.sqrt(pH2S));
    const ratio = pH2S > 0 ? p.pCO2 / pH2S : Infinity;
    const regime = pH2S <= 0 ? 'CO₂ (sweet)' : ratio > 500 ? 'CO₂-dominated' : ratio >= 20 ? 'Mixed CO₂/H₂S' : 'H₂S-dominated (sour)';

    // oxygen ingress: cathodic O2 reduction, mass-transfer limited
    const Vo2 = C.K_O2 * Math.max(p.o2, 0) * Math.sqrt(Math.max(Uloc, 0.3));

    // water wetting — free water at the 6 o'clock position drives internal attack
    let Fw;
    if (accum) Fw = 1;
    else {
      Fw = clamp(0.05 + p.wc / 40, 0.05, 1);
      if (p.U < 1 && p.wc > 0.5) Fw = Math.max(Fw, clamp(0.4 + 0.6 * (1 - p.U), 0, 1)); // stratified water
    }

    // mitigation
    const pigK = p.pig > 0 ? Math.exp(-p.pig / 6) : 0;          // 1 ≈ frequent pigging, 0 = never
    const depEff = p.dep * (1 - 0.75 * pigK);
    const micEff = p.mic * (1 - 0.4 * pigK);
    const inh = clamp(p.inhEff / 100, 0, 0.99) * clamp(p.inhAv / 100, 0, 1);
    const inhPit = inh * (1 - 0.15 * depEff);                   // deposits shield the surface

    const Vu0 = (Vco2 * FH2S + Vo2) * Fw;                       // unmitigated uniform
    const Vu = Vu0 * (1 - inh);                                  // general (uniform) rate
    const Vmic = C.V_MIC * micEff;

    // localisation (pitting factor) — additive contributions, each 0…1
    const cCl = clamp(LOG10(1 + p.cl / 1000) / LOG10(301), 0, 1);
    const cDep = clamp(depEff / 3, 0, 1);
    const cMic = clamp(micEff / 3, 0, 1);
    const cH2S = clamp(pH2S / 0.05, 0, 1);
    const cScale = Fs < 1 ? 4 * Fs * (1 - Fs) : 0;              // partially protective scale → mesa attack
    const cFlow = Uloc < 1 ? 1 - Uloc : 0;
    const contrib = [
      ['Chloride', C.W_CL * cCl], ['Deposits / solids', C.W_DEP * cDep], ['MIC (SRB/APB)', C.W_MIC * cMic],
      ['H₂S / FeS film', C.W_H2S * cH2S], ['Partial FeCO₃ scale', C.W_SCALE * cScale], ['Stagnant / low flow', C.W_FLOW * cFlow]
    ];
    const PF = C.PF0 + contrib.reduce((s, c) => s + c[1], 0);
    const PR = C.KCAL * ((Vu0 * (1 - inhPit)) + Vmic) * PF;      // mean first-year pit growth, mm

    return {
      TK, Pbar, a, fCO2, pHCO2, Vr, Vm, Fs, FH2S, regime, ratio, Vco2, Vo2, Fw, Uloc,
      pigK, depEff, micEff, inh, inhPit, Vu0, Vu, Vmic, PF, PR, contrib,
      cls: { uni: classUniform(Vu) }
    };
  }

  /* NACE SP0775 qualitative categorisation (mm/yr) */
  function classUniform(v) { return v < 0.025 ? 'Low' : v <= 0.12 ? 'Moderate' : v <= 0.25 ? 'High' : 'Severe'; }
  function classPitting(v) { return v < 0.13 ? 'Low' : v <= 0.20 ? 'Moderate' : v <= 0.38 ? 'High' : 'Severe'; }

  /* ---------- 6. Modified B31G (0.85dL, RSTRENG simplified) ---------- */
  function b31g(p, d) {
    const t = p.wt, D = p.OD, L = Math.max(p.L, 1);
    const sflow = p.smys + 68.95;                       // MPa
    const z = L * L / (D * t);
    const M = z <= 50 ? Math.sqrt(1 + 0.6275 * z - 0.003375 * z * z) : 0.032 * z + 3.3;
    const x = clamp(d / t, 0, 1);
    const P0 = 2 * sflow * t / D;
    const Pf = x >= 1 ? 0 : P0 * (1 - 0.85 * x) / (1 - 0.85 * x / M);
    return { Pf, P0, M, z, Psafe: Pf / C.SF, ERF: p.maop / Math.max(Pf / C.SF, 1e-9) };
  }
  /* depth ratio at which Pf falls to pressure P (bisection) */
  function criticalDepth(p, P) {
    let lo = 0, hi = 1;
    if (b31g(p, 0).Pf <= P) return 0;
    for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (b31g(p, m * p.wt).Pf > P) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  /* ---------- 4–5. Monte Carlo pit population ---------- */
  function horizonOf(p) { return Math.min(100, Math.max(p.tx * 1.6, p.tx + 10)); }

  function simulate(p, opts) {
    opts = opts || {};
    const ch = chemistry(p);
    const H = opts.horizon || horizonOf(p);
    const NT = opts.nt || C.NT;
    const REPS = opts.reps || C.REPS;
    const Lseg = clamp(p.L / 1000, 1, 12);                       // simulated segment length, m
    const arc = p.accum ? 100 / 360 : clamp(0.25 + 0.75 * (ch.Fw - 0.05) / 0.95, 0.25, 1);
    const area = arc * Math.PI * p.OD / 1000 * Lseg;            // wetted area, m²
    const N = clamp(Math.round(C.DENS * ch.PF * area), C.NMIN, C.NMAX);
    const nu = clamp(p.nu, 0.2, 1);
    const sig = Math.sqrt(Math.log(1 + p.cv * p.cv));          // lognormal shape for growth scatter
    const mu = -0.5 * sig * sig;                                 // mean of multiplier = 1
    const tauInit = 4 / ch.PF;                                   // mean initiation time, yr
    const pMeta = clamp(0.6 - 0.1 * (ch.PF - 1.5), 0.1, 0.6);   // share of pits that repassivate
    const sigTheta = p.accum ? 22 : 30 + 150 * (arc - 0.25) / 0.75; // degrees around 6 o'clock

    const time = new Float64Array(NT);
    for (let i = 0; i < NT; i++) time[i] = H * i / (NT - 1);
    const unif = new Float64Array(NT);
    for (let i = 0; i < NT; i++) unif[i] = ch.Vu * time[i];
    const tnu = new Float64Array(NT);
    for (let i = 0; i < NT; i++) tnu[i] = Math.pow(time[i], nu);

    const maxLoss = []; // per replicate
    let pits0 = null;
    for (let r = 0; r < REPS; r++) {
      const rnd = mulberry32((p.seed | 0) * 7919 + r * 104729 + 17);
      const k = new Float64Array(N), ti = new Float64Array(N), ts = new Float64Array(N);
      for (let j = 0; j < N; j++) {
        k[j] = ch.PR * Math.exp(mu + sig * gauss(rnd));
        ti[j] = -tauInit * Math.log(1 - rnd() * 0.999999);
        ts[j] = rnd() < pMeta ? ti[j] + (-0.4 * Math.log(1 - rnd() * 0.999999)) : Infinity;
      }
      // sort pits by growth constant so the max search can stop early (d_j ≤ k_j·t^ν)
      const ord = Array.from({ length: N }, (_, j) => j).sort((a, b) => k[b] - k[a]);
      const m = new Float64Array(NT);
      for (let i = 0; i < NT; i++) {
        const t = time[i];
        const tn = tnu[i];
        let best = 0;
        for (let q = 0; q < N; q++) {
          const j = ord[q];
          if (k[j] * tn <= best) break;
          if (t <= ti[j]) continue;
          const tau = Math.min(t, ts[j]) - ti[j];
          const d = k[j] * Math.exp(nu * Math.log(tau));
          if (d > best) best = d;
        }
        m[i] = Math.min(p.wt, best + unif[i]);
      }
      maxLoss.push(m);
      if (r === 0) {
        const theta = new Float64Array(N), z = new Float64Array(N), w = new Float64Array(N);
        for (let j = 0; j < N; j++) {
          theta[j] = 180 + clamp(gauss(rnd) * sigTheta, -180, 180);  // deg, 0 = 12 o'clock
          z[j] = rnd();                                               // 0…1 along segment
          w[j] = 0.8 + 0.8 * rnd();                                   // mouth width / depth ratio
        }
        pits0 = { N, k, ti, ts, theta, z, w };
      }
    }

    // percentiles of segment maximum and integrity measures over time
    const pctSorted = (s, q) => { const x = (s.length - 1) * q; const i = Math.floor(x); return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (x - i); };
    const P10 = new Float64Array(NT), P50 = new Float64Array(NT), P90 = new Float64Array(NT);
    const Pf50 = new Float64Array(NT), Pf10 = new Float64Array(NT), Pf90 = new Float64Array(NT);
    const POFb = new Float64Array(NT), POFl = new Float64Array(NT), POF80 = new Float64Array(NT);
    const dCrit = criticalDepth(p, p.Pop);              // ratio d/t where Pf = Pop
    const dERF = criticalDepth(p, p.maop * C.SF);       // ratio where ERF = 1
    const col = new Float64Array(REPS);
    for (let i = 0; i < NT; i++) {
      let nb = 0, nl = 0, n8 = 0;
      for (let r = 0; r < REPS; r++) {
        const v = maxLoss[r][i]; col[r] = v;
        if (v / p.wt >= dCrit) nb++;
        if (v >= p.wt - 1e-9) nl++;
        if (v >= 0.8 * p.wt) n8++;
      }
      col.sort();
      P10[i] = pctSorted(col, 0.1); P50[i] = pctSorted(col, 0.5); P90[i] = pctSorted(col, 0.9);
      Pf50[i] = b31g(p, P50[i]).Pf; Pf10[i] = b31g(p, P90[i]).Pf; Pf90[i] = b31g(p, P10[i]).Pf;
      POFb[i] = nb / REPS; POFl[i] = nl / REPS; POF80[i] = n8 / REPS;
    }
    // first crossing time of a threshold on the P50 curve (linear interpolation)
    const cross = (lim) => {
      if (P50[0] >= lim) return 0;
      for (let i = 1; i < NT; i++) if (P50[i] >= lim) {
        const f = (lim - P50[i - 1]) / Math.max(P50[i] - P50[i - 1], 1e-12);
        return time[i - 1] + f * (time[i] - time[i - 1]);
      }
      return Infinity;
    };
    const life = {
      erf: cross(dERF * p.wt - 1e-9),
      burst: cross(dCrit * p.wt - 1e-9),
      leak: cross(p.wt - 1e-6),
      lim80: cross(0.8 * p.wt),
      dCrit, dERF
    };

    return { p, ch, H, NT, time, unif, maxLoss, P10, P50, P90, Pf50, Pf10, Pf90, POFb, POFl, POF80,
      N, Lseg, area, arc, nu, tauInit, pMeta, pits0, life, REPS };
  }

  /* index of time ≤ t */
  function idxAt(sim, t) { return clamp(Math.round(t / sim.H * (sim.NT - 1)), 0, sim.NT - 1); }
  function interp(sim, arr, t) {
    const x = clamp(t / sim.H * (sim.NT - 1), 0, sim.NT - 1), i = Math.floor(x), f = x - i;
    return i >= sim.NT - 1 ? arr[sim.NT - 1] : arr[i] * (1 - f) + arr[i + 1] * f;
  }

  /* depths of displayed pit population at time t (mm, pit only, without uniform) */
  function pitDepths(sim, t) {
    const P = sim.pits0, out = new Float64Array(P.N);
    for (let j = 0; j < P.N; j++) {
      if (t <= P.ti[j]) { out[j] = 0; continue; }
      const tau = Math.min(t, P.ts[j]) - P.ti[j];
      out[j] = Math.min(sim.p.wt, P.k[j] * Math.pow(tau, sim.nu));
    }
    return out;
  }

  /* Gumbel (EV-I) fit by method of moments on segment maxima at time t */
  function gumbel(sim, t) {
    const i = idxAt(sim, t);
    const x = sim.maxLoss.map((m) => m[i]).sort((a, b) => a - b);
    const n = x.length, mean = x.reduce((s, v) => s + v, 0) / n;
    const sd = Math.sqrt(x.reduce((s, v) => s + (v - mean) * (v - mean), 0) / Math.max(n - 1, 1));
    const beta = Math.max(sd * Math.sqrt(6) / Math.PI, 1e-6);
    const mu = mean - 0.5772 * beta;
    const T = Math.max(1, sim.p.lineKm * 1000 / sim.Lseg);       // number of segments in line
    const lineMedian = Math.min(sim.p.wt, mu + beta * (Math.log(T) + 0.3665));
    const pts = x.map((v, k) => [-Math.log(-Math.log((k + 0.5) / n)), v]);
    return { mu, beta, T, lineMedian, pts, n };
  }

  function summary(sim, t) {
    const p = sim.p;
    const d50 = interp(sim, sim.P50, t);
    const b = b31g(p, d50);
    const g = gumbel(sim, t);
    const pitRate = t > 0 ? d50 / t : 0;
    return {
      t, d50, d10: interp(sim, sim.P10, t), d90: interp(sim, sim.P90, t),
      uni: interp(sim, sim.unif, t), rem: Math.max(0, p.wt - d50), lossPct: d50 / p.wt * 100,
      Pf: b.Pf, P0: b.P0, Psafe: b.Psafe, ERF: b.ERF, M: b.M,
      POFb: interp(sim, sim.POFb, t), POFl: interp(sim, sim.POFl, t),
      pitRate, pitClass: classPitting(pitRate), uniClass: classUniform(sim.ch.Vu),
      line: g.lineMedian, linePct: g.lineMedian / p.wt * 100, lineB: b31g(p, g.lineMedian)
    };
  }

  /* one-at-a-time sensitivity of P50 max loss at service age */
  function sensitivity(p, keys) {
    const base = simulate(p, { reps: 24, nt: 41 });
    const b0 = interp(base, base.P50, p.tx);
    return keys.map((k) => {
      const lo = Object.assign({}, p), hi = Object.assign({}, p);
      const v = p[k.key];
      const dv = k.abs != null ? k.abs : Math.abs(v) * 0.2;
      lo[k.key] = clamp(v - dv, k.min, k.max); hi[k.key] = clamp(v + dv, k.min, k.max);
      const sl = simulate(lo, { reps: 24, nt: 41 }), sh = simulate(hi, { reps: 24, nt: 41 });
      return { key: k.key, label: k.label, lo: interp(sl, sl.P50, p.tx) - b0, hi: interp(sh, sh.P50, p.tx) - b0, vlo: lo[k.key], vhi: hi[k.key] };
    }).sort((a, b) => (Math.abs(b.hi) + Math.abs(b.lo)) - (Math.abs(a.hi) + Math.abs(a.lo)));
  }

  const API = { ENGINE_VERSION, C, GRADES, PSI, IN, chemistry, b31g, criticalDepth, simulate, summary, gumbel,
    pitDepths, interp, idxAt, sensitivity, classUniform, classPitting, horizonOf, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.PXE = API;
})(typeof window !== 'undefined' ? window : globalThis);
