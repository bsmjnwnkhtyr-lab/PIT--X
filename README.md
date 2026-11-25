# PIT-X — Pitting Corrosion Simulator

An offline, single-file teaching tool for localized (pitting) corrosion in carbon-steel pipelines. It combines a transparent power-law pit-growth model, an interactive 3D pipe wall, live charts, saved scenarios and a bilingual academic report — all in one HTML file with no server, build step or network access.

**Author:** Anas Abdel Hakim Al-Misaawi · ID 2317201480
**Supervisor:** Ms. Lotfia Haddoud
**Institution:** University of Zawia, College of Petroleum Engineering — Fall 2026

> PIT-X is an **educational model**. Its outputs are not measurements, not a validated industrial prediction, and not a fitness-for-service assessment. See [Model and assumptions](#model-and-assumptions).

---

## Quick start

1. Double-click `index.html` (or open it in any current browser).
2. Adjust the inputs in the left panel, then press **Run simulation**.
3. Explore the **Results**, **Scenarios**, **Mechanism & model** and **Report** tabs.
4. Press **?** in the header for the built-in guide and guided tour.

No installation, internet connection or account is required. The file is fully self-contained (~870 KB), including Three.js r128 vendored inline and the university logo embedded as a data URI.

**Requirements:** a current Chromium, Firefox or Safari release. WebGL is needed for the 3D panel; if it is unavailable, the simulator shows a fallback notice and every metric, chart, scenario and report continues to work. Printing and clipboard access depend on browser permissions, especially when the page is embedded in a preview frame.

---

## Features

### Simulation
- Seven inputs: chloride concentration, temperature, bulk pH, dissolved oxygen, exposure time, wall thickness and initial pit depth.
- Three presets (reference, higher chloride/temperature, more aggressive conditions) and per-field validation with inline messages.
- Linked number fields and sliders, clamped to documented ranges; changes update results immediately.
- Run / pause / reset, a draggable exposure-time timeline and live status (`Ready`, `Running`, `Paused`, `Complete`, `Through-wall`).
- Live metrics: pit depth, remaining wall, modeled rate and modeled time to perforation, plus an integrity signal that is explicitly derived from the model.
- Three responsive SVG charts — depth, remaining wall and rate versus time — with pointer tooltips and keyboard exploration (focus a chart, use arrow keys, `Home`/`End`).

### 3D pipe wall
- Isometric, cross-section, pit close-up and top views; cutaway toggle; reset view.
- Orbiting/zoom with mouse, touch and keyboard-accessible on-screen controls (rendered once, on demand, to keep idle CPU low).
- The displayed pit depth is intentionally **non-linear** (γ = 0.35) so shallow pits remain visible. This is disclosed on screen; the wall and pit geometry are schematic, while all numbers come from the model.

### Results
- Summary cards for final depth, remaining wall, perforation time and rate.
- Factor breakdown (f_Cl, f_T, f_pH, f_O₂) for the current inputs.
- Tornado sensitivity chart: effect of a ±20 % change in each input on final depth.
- CSV download and copy-to-clipboard for the full time series.

### Scenarios
- Save up to six input sets, rename inline, load, and delete (with a two-step confirmation).
- Persisted locally in `localStorage` under `pitx.scenarios.v2`; invalid or out-of-range entries are discarded on load.
- Comparison summary, final-depth bar chart, per-scenario removal and scenario CSV export.
- If storage is blocked, the app explains this and keeps scenarios for the session only.

### Mechanism & model
- Illustrated localized-corrosion cell (schematic), six-step mechanism and the complete model with assumptions and limitations stated in plain language.

### Academic report
- Full bilingual report (Arabic RTL / English LTR) with figures, tables, table of contents, language switcher and print/PDF styling.
- Open from the header or the Report tab; focus is trapped while open, `Escape` closes it, and focus returns to the opener.
- "Print / save PDF" renders the current values first, then opens the browser print dialog.

### Guide
- Contextual user guide plus a nine-step tour that highlights each region, works with keyboard focus and adapts to small screens.

---

## Model and assumptions

The model is a deliberately simple, transparent power law describing one representative pit:

```
K    = K₀ · f_Cl · f_T · f_pH · f_O₂
d(t) = min(w₀, d₀ + K · t^n)          [mm]
r(t) = n · K · t^(n−1)                 [mm/yr]
t_perf = ((w₀ − d₀) / K)^(1/n)         [yr]
```

with `n = 0.5`, `K₀ = 0.5 mm·yr^−0.5` (illustrative calibration) and the factors:

| Factor | Expression | Notes |
| --- | --- | --- |
| `f_Cl` | `(Cl / 20 000)^0.35` | 20 000 mg/L is the reference chloride level |
| `f_T` | `exp(EA/R · (1/298.15 − 1/T_K))` | Arrhenius form, apparent `EA = 25 kJ/mol` |
| `f_pH` | `1 + 0.25(7 − pH)` below 7; `1 / (1 + 0.4(pH − 9))` above 9; `1` otherwise | Acid accelerates, strong alkalinity retards |
| `f_O₂` | `0.2 + 0.8 · √(O₂ / 8)` | Non-zero baseline at zero dissolved oxygen |

`K₀`, `n` and `EA` are **assumptions chosen for teaching**, not experimentally validated constants. The model excludes flow, scale, inhibitors, CO₂/H₂S, microbial effects, stress, repassivation and pit-density statistics. It describes a single pit, not the worst-case distribution in a pipeline. Do not use it for integrity, inspection or design decisions.

---

## Data and privacy

- All computation happens in the page. The Content Security Policy sets `default-src 'none'` and `connect-src 'none'`; the only resource requests are the HTML document itself and the embedded logo data URI.
- No analytics, cookies, telemetry, remote fonts or third-party scripts.
- Scenario names and inputs (maximum six) are stored only in this browser's `localStorage` (`pitx.scenarios.v2`); the guide remembers the last viewed page in `pitx.guide.v2`. Both stay on the device and can be removed with the app's delete/clear controls or the browser's site-data settings.
- CSV export is generated locally; nothing is uploaded.

---

## Accessibility

- Target: WCAG 2.1 AA. Verified with Lighthouse in Chromium: **Accessibility 1.00**, **Best Practices 1.00**.
- Semantic landmarks, skip link, one `h1`, ordered headings, visible focus styles and logical focus order.
- Tabs implement the ARIA tabs pattern with arrow/Home/End keys; dialogs trap focus, restore it on close, and lock the background with `inert`; status changes are announced through a polite live region.
- Charts expose text alternatives, tooltips and keyboard exploration; data tables have captions and scoped headers.
- Respects `prefers-reduced-motion`; supports 320 px viewports, 200 % zoom, and wraps report toolbar/controls without horizontal scrolling.
- All interactive controls have accessible names; duplicate IDs are checked as part of QA.

---

## Project structure

```
index.html          Final deliverable — open this file
README.md           This document
QA-REPORT.md        Test log, results and known limitations
_dev/               Development sources (not needed at runtime)
  head.html         <head>, metadata and CSP
  styles.css        Design system, responsive and print styles
  body.html         App markup (contains the __LOGO__ placeholder)
  app.js            Simulator, charts, 3D, scenarios, guide, self-tests
  report.js         Bilingual academic report
  three.min.js      Vendored Three.js r128
  logo.txt          University logo as a data URI
  build.ps1         Rebuild script (PowerShell)
  orig-*.js/.css    Original single-file reference sources
  report-*-template.html, report-lang.js, guide-data.js
```

`index.html` is generated by concatenating the head, CSS, body, Three.js, app and report sources. Edit files in `_dev/`, then rebuild:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\_dev\build.ps1
```

The script writes UTF-8 with BOM, reads the logo from `_dev\logo.txt` (falling back to an existing `index.html`), and reports the output size. No other tooling is required.

---

## Verification

- Open `index.html#selftest`, or run `PITX.test()` in the console. Seventeen checks cover factor normalization, depth/rate behavior, perforation-time inversion, capped depth, CSV headers and frozen model definitions; results are printed as a console table and a toast.
- `window.PITX` also exposes `PITX.state`, `PITX.setInputs({...})` and `PITX.openReport()` for scripted checks.
- See `QA-REPORT.md` for the full test matrix and the issues that remain environmental rather than functional.

---

## Third-party notices

- **Three.js r128** — © 2010–2021 Three.js Authors, MIT License. Vendored inline from `_dev/three.min.js`; the license header is retained in the file.
- University logo and report content belong to their respective owner and are included for this academic project.

---

## العربية — نظرة سريعة

**PIT-X** محاكٍ تعليمي تفاعلي للتآكل النقري (pitting) في أنابيب النفط والغاز، يعمل بالكامل دون إنترنت من ملف واحد. عدّل المدخلات السبعة ثم شغّل المحاكاة لمشاهدة عمق الحفرة والجدار المتبقي والمعدل والزمن حتى النفاذ، مع رسوم بيانية ومقارنة سيناريوهات وتقرير أكاديمي كامل بالعربية والإنجليزية وإمكانية الطباعة أو حفظ PDF.

النموذج تعليمي ومبسّط: `d(t) = d₀ + K·t^0.5`، ولا يمثل قياسًا فعليًا ولا تقييمًا لقابلية الخدمة. جميع البيانات تُحفظ محليًا في المتصفح فقط، ولا يتم إرسال أي شيء إلى الإنترنت.
