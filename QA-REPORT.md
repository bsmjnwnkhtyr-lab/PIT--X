# PIT-X — QA Report

**Build under test:** `index.html`, 890,620 bytes (UTF-8 with BOM)
**Date:** 25 November 2026
**Tester:** Automated browser checks plus scripted model assertions

---

## 1. Summary

| Area | Result |
| --- | --- |
| Model self-tests | **17 / 17 passed** |
| Runtime console errors | **0** |
| Duplicate element IDs | **0** |
| Missing accessible names (visible controls) | **0** |
| External network requests | **0** (document + embedded logo data URI only) |
| Lighthouse — Accessibility | **1.00** |
| Lighthouse — Best Practices | **1.00** |
| Lighthouse — SEO | **0.83** (only `robots.txt`, not applicable to a local file) |
| Functional smoke tests | **Passed**, except items listed in §8 |
| Unresolved functional defects | **None identified** |

The deliverable is a single self-contained file. The original source file on the Desktop was not modified.

---

## 2. Environment and method

- Windows desktop; in-app Chromium preview of the workspace file (`file://` document).
- Desktop viewport (≥ 1200 px) and emulated 320 px viewport.
- Tests driven through the page's real DOM and event handlers: clicks, keyboard events, slider `input` events, tab navigation, dialog open/close, and `window.PITX` APIs.
- Model assertions run through the built-in suite (`PITX.test()` / `#selftest`).
- Lighthouse executed against the same tab after the final build.
- Console inspected at `error` level; page network log inspected after load.

---

## 3. Build and loading

| # | Check | Result |
| --- | --- | --- |
| B1 | `index.html` opens directly with no server | Pass |
| B2 | All CSS, JS and Three.js are inline; no CDN or external URL | Pass — 2 requests total: the document and a `data:image/jpeg` logo |
| B3 | Content Security Policy blocks remote content (`default-src 'none'`, `connect-src 'none'`) | Pass — no violations in console |
| B4 | Rebuild from `_dev` is reproducible | Pass — `build.ps1` → 890,620 bytes; logo now read from `_dev/logo.txt` |
| B5 | Startup without JavaScript errors | Pass — 0 console errors |
| B6 | Document metadata: title, description, author, theme colour, viewport | Pass |
| B7 | DOM size and load | 965 elements, 3 inline scripts; DOMContentLoaded ≈ 0.78 s in the preview harness |

---

## 4. Model and numerical behavior

Built-in suite result: **17 passed, 0 failed**.

| # | Check | Result |
| --- | --- | --- |
| M1 | `f_Cl = 1` at 20,000 mg/L | Pass |
| M2 | `f_T = 1` at 25 °C | Pass |
| M3 | `f_pH = 1` at pH 7; greater than 1 below pH 7 | Pass |
| M4 | `f_O₂ = 0.2` at zero dissolved oxygen | Pass |
| M5 | `d(0) = d₀` | Pass |
| M6 | Depth increases monotonically with time | Pass |
| M7 | Depth is capped at wall thickness | Pass |
| M8 | Rate is positive before through-wall and zero after | Pass |
| M9 | Perforation time inverts `d(t) = w₀` | Pass |
| M10 | Perforation time is finite for positive `K` | Pass |
| M11 | Mean rate matches endpoint calculation | Pass |
| M12 | CSV contains the time-series header and growth coefficient | Pass |
| M13 | Scenario CSV header present | Pass |
| M14 | Model and default objects are frozen | Pass |
| M15 | Through-wall status and notification (depth reaches wall) | Pass |
| M16 | Input clamping at range limits | Pass |
| M17 | Preset A/B/C apply the documented values | Pass |

No hardcoded result values are displayed: every metric, chart, CSV value and report figure is computed from the current inputs through `MODEL`/`fac`/`Kf`/`dAt`/`rAt`.

---

## 5. Functional UI checks

### Simulation
| # | Check | Result |
| --- | --- | --- |
| F1 | Five tabs switch by click; arrow keys, `Home`, `End` move and activate tabs | Pass |
| F2 | Slider ↔ number field synchronization and clamping | Pass |
| F3 | Inline validation messages for out-of-range/empty input | Pass |
| F4 | Run → Running; Pause → Paused; Reset → Idle and timeline 0 | Pass |
| F5 | Play button updates `aria-label` and icon between play/pause | Pass |
| F6 | Timeline scrub pauses animation and updates all metrics | Pass |
| F7 | Status pill and live-region announcements update | Pass |
| F8 | Depth, wall, rate and perforation-time metrics update consistently | Pass |
| F9 | Integrity signal changes with wall-loss thresholds and states it is model-derived | Pass |
| F10 | Narrow-aspect 3D camera fit on mobile width | Pass (visual) |

### 3D
| # | Check | Result |
| --- | --- | --- |
| F11 | Isometric / cross-section / pit close-up / top views | Pass |
| F12 | Cutaway toggle and reset view | Pass |
| F13 | Orbit/zoom via pointer and touch gestures | Pass (pointer simulation) |
| F14 | Non-linear depth disclosure (γ = 0.35) visible on screen | Pass |
| F15 | WebGL-unavailable fallback | **Not exercised** — code path inspected only |

### Charts
| # | Check | Result |
| --- | --- | --- |
| F16 | Three charts render at container width | Pass |
| F17 | Pointer tooltip shows time, value and units; hides on leave | Pass |
| F18 | Keyboard exploration with arrow keys and `Home`/`End` | Pass |
| F19 | Charts resize with viewport (no fixed-width overflow at 320 px) | Pass |
| F20 | Tornado sensitivity chart reflects ±20 % inputs | Pass |

### Scenarios
| # | Check | Result |
| --- | --- | --- |
| F21 | Save current inputs; duplicate and six-scenario limits explained | Pass |
| F22 | Inline rename, load, and two-step delete confirmation | Pass |
| F23 | Delete last scenario restores the empty state and clears stale DOM | Pass |
| F24 | Comparison summary and bar chart update | Pass |
| F25 | CSV export (download) | Pass |
| F26 | Table becomes cards below 700 px; actions remain visible | Pass |
| F27 | `localStorage` write and in-page re-read | Pass |
| F28 | Invalid stored entries rejected on load | Pass |
| F29 | Persistence across a full page reload | **Not verifiable in this harness** — see §8 |

### Report, guide and tour
| # | Check | Result |
| --- | --- | --- |
| F30 | Report opens from header and Results tab | Pass |
| F31 | Language picker: Arabic/English, cancel and `Escape` | Pass |
| F32 | Switches RTL/LTR content; 5 tables, 4 figures, 30 TOC entries | Pass |
| F33 | Focus is trapped while open; background becomes `inert` | Pass |
| F34 | Focus returns to the opener after close | Pass |
| F35 | Report toolbar wraps at 320 px without horizontal scrolling | Pass |
| F36 | Guide opens/closes; background inert; focus trapped/restored | Pass |
| F37 | Guided tour completes all 9 steps; `Escape` ends it | Pass |
| F38 | Print / save PDF | **Partial** — print styles and report render verified; native print dialog not automatable |
| F39 | Copy CSV to clipboard | **Not exercised** — depends on clipboard permission |

### Responsive and content
| # | Check | Result |
| --- | --- | --- |
| F40 | 320 px layout: icon-only tabs, stacked cards, no page-level horizontal scroll | Pass |
| F41 | Long labels, button rows and tables wrap correctly | Pass |
| F42 | Single `h1`, one `main` landmark, logical heading order | Pass |
| F43 | 34 visible controls on the Simulation view all have accessible names | Pass |
| F44 | Images include `alt`; decorative SVGs are `aria-hidden` | Pass |

---

## 6. Lighthouse (Chromium, final build)

| Category | Score | Notes |
| --- | --- | --- |
| Accessibility | **1.00** | No failing audits |
| Best Practices | **1.00** | No failing audits |
| SEO | **0.83** | Sole failure: `robots-txt` |

`robots-txt` is a Lighthouse artifact when auditing a local file without a `robots.txt`. PIT-X is an offline document, so publishing a robots file would not improve the product; this is documented as a non-issue rather than suppressed.

---

## 7. Privacy and security

| # | Check | Result |
| --- | --- | --- |
| S1 | No outbound requests after load (network log) | Pass — 2 entries: document + logo data URI |
| S2 | No cookies, analytics, remote fonts, or third-party scripts | Pass |
| S3 | CSP restricts default, connect, object, base and form targets | Pass |
| S4 | Scenario names escaped before insertion into HTML | Pass (code review + quotes in saved names) |
| S5 | Storage payload validated (type, finiteness, range, count) before use | Pass |
| S6 | No credentials, API keys or personal data embedded | Pass |
| S7 | No fake accounts, simulated live data, or placeholder dashboards | Pass — all displayed values are computed from inputs |

---

## 8. Known limitations and unresolved items

1. **Cross-reload scenario persistence — unverified in the test harness.** The preview origin changes between reloads, so `localStorage` is isolated and a reload test cannot prove persistence here. Writes, reads, validation and deletion were verified in-page; the mechanism is standard `localStorage`. Manual verification: open the file from the same path, save a scenario, close the tab, reopen the file, and confirm the scenario remains.
2. **SEO score 0.83.** Only `robots-txt` fails, which is inherent to auditing a local, offline file. Not a functional defect.
3. **Cross-browser coverage.** Verified in a Chromium-based browser only. Firefox and Safari were not available in this environment; the code uses standard DOM, SVG, WebGL and `localStorage` APIs.
4. **WebGL fallback.** The fallback message and the "metrics still work" path exist, but WebGL could not be disabled in the test harness, so this branch was not executed end-to-end.
5. **Real mobile hardware.** Responsive behavior was verified at 320 px emulation, not on a physical device; touch gestures were simulated.
6. **Native print dialog and clipboard.** Print CSS, report rendering and CSV download were verified; the OS print dialog and permission-gated clipboard write were not automated.
7. **Model validity.** `K₀`, `n` and `EA` are educational assumptions. The model excludes flow, scale, inhibitors, CO₂/H₂S, microbial and stress effects, repassivation and pit statistics. It must not be used for integrity decisions. This is stated in the app, the report and the README.
8. **3D display scale.** Pit depth is exaggerated at low values (γ = 0.35) to stay visible; the geometry is schematic and not a measured profile. The disclosure is shown in the 3D card.
9. **Performance budget.** No formal Lighthouse performance score was recorded. The page is a single 0.87 MB document with no blocking network requests; the 3D scene renders on demand rather than continuously when idle.

---

## 9. Defects found and fixed during QA

- Report language-picker did not restore focus to the opener reliably → focus restoration fixed and retested.
- Play/pause `aria-label` and icon could disagree with the run state → synchronized.
- Chart tooltip handlers were bound to stale nodes after re-render → rebound on every mount.
- Tour step could lose its highlighted target after layout changes → re-resolved per step; focus moved to Next.
- Guide left background content focusable → `inert`/focus trap applied.
- Mobile: tab labels overflowed, scenario table overflowed, actions scrolled away → icon tabs, card layout, sticky action bar, container-sized charts.
- Scenario empty state left stale rows/chart markup in the hidden DOM → cleared.
- Build depended on the previous `index.html` for the logo → logo now stored in `_dev/logo.txt` with fallback.

---

## 10. How to reproduce the core checks

1. Open `index.html`.
2. Open DevTools → Console; confirm no errors.
3. Run `PITX.test()`; expect 17 passes.
4. Visit `index.html#selftest` for the automatic run.
5. Set chloride to 20,000 mg/L, temperature 40 °C, pH 7, oxygen 4 mg/L, exposure 10 yr, wall 12.7 mm, initial depth 0.2 mm; run and confirm finite, monotonic metrics and chart updates.
6. Drag the timeline to the maximum; confirm through-wall status and the wall-loss warning.
7. Save two scenarios, rename one, load it, delete one (confirm twice), export the CSV.
8. Open the report, switch languages, press `Escape`; confirm focus returns to the Report button.
9. Resize to 320 px; confirm icon tabs, single-column cards and no horizontal page scroll.

**Result:** all checks above passed on the final build, with the exceptions explicitly listed in §8.
