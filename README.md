# PIT-X 3 — Internal Pitting Corrosion & Pipeline Integrity Simulator

A single-file, offline simulator for **internal pitting corrosion in carbon-steel oil and gas pipelines**. It links fluid chemistry and operating conditions to a general CO₂ corrosion rate, turns that rate into a stochastic population of pits, and evaluates the burst pressure of the corroded pipe. It ships with a real, officially documented failure (Carlsbad, New Mexico, 2000) and a bilingual academic report.

**Author:** Anas Abdel Hakim Al-Misaawi · ID 2317201480
**Supervisor:** Ms. Lotfia Haddoud
**Institution:** University of Zawia, College of Petroleum & Gas Engineering — Fall 2026

> Educational, semi-empirical model calibrated on one documented failure. Not a fitness-for-service assessment.

## Quick start
1. Open `index.html` in Chrome, Edge or Firefox (no server, no internet).
2. Pick a scenario on the left — **Carlsbad 2000 — NTSB case** is loaded by default.
3. Press ▶ to animate the service life, or drag the timeline.
4. Tabs: **Simulator**, **Pit statistics**, **Integrity**, **Case study**, **Scenarios**, **Model**.
5. **Academic report** (top right) opens the full Arabic / English report with live figures; print it or save it as PDF.
6. **دليل الاستخدام** opens the Arabic user guide.

## What the engine does (`_dev/engine.js`)
| Stage | Method |
| --- | --- |
| General CO₂ rate | de Waard–Lotz–Dugstad (1995) form: reaction + mass-transfer limits, fugacity, pH correction, FeCO₃ scale factor |
| Other general terms | H₂S/FeS film factor, O₂ ingress, water wetting / trapped water, inhibitor efficiency × availability |
| Localisation | Pitting factor from chloride, deposits, MIC, H₂S, partial scale and stagnant flow; pigging reduces deposits and MIC |
| Pit population | Monte Carlo: exponential initiation, lognormal growth scatter, metastable repassivation, power law d = k·τ^ν |
| Statistics | 60 replicate segments → P10/P50/P90 of the deepest pit; Gumbel fit and extrapolation to the full line length |
| Integrity | Modified ASME B31G (0.85dL) failure pressure, safe pressure, ERF, probability of burst/leak, remaining-life milestones |
| Rate classes | NACE SP0775 categories for uniform and pitting rates |

Inputs (24): temperature, pCO₂, pH₂S, chloride, in-situ pH, dissolved O₂, liquid velocity, water cut, trapped water, deposits, MIC, inhibitor efficiency and availability, pigging interval, OD, wall, API 5L grade, operating pressure, MAOP, corroded length, line length, age, growth exponent, scatter and seed.

**Calibration.** One constant (`KCAL = 0.15`) was tuned so the Carlsbad preset gives ≈ 72 % maximum wall loss after 50 years (NTSB). All other coefficients are stated engineering assumptions. The independent checks are: (1) Modified B31G with the reported geometry and the observed 72 % depth gives Pf = 3.72 MPa < 4.65 MPa operating pressure, so a burst is predicted; (2) the damage is placed at the 6 o’clock position of a stagnant, unpigged low point, as found.

## Case study — Carlsbad, New Mexico, 19 August 2000
30-in natural-gas Line 1103 (El Paso Natural Gas), X52, 0.335 in wall, built 1950, ruptured at ≈ 675 psig (MAOP 837 psig). 12 people died. Severe internal pitting on the pipe bottom reduced the wall by up to 72 % over 21 ft 5 in; chlorides, SRB and APB were found; the section could not be pigged and no inhibitor was used. Source: NTSB Pipeline Accident Report NTSB/PAR-03/01 (2003).

## References used in the report (two only)
1. National Transportation Safety Board (2003). *Natural Gas Pipeline Rupture and Fire Near Carlsbad, New Mexico, August 19, 2000*. NTSB/PAR-03/01.
2. Papavinasam, S. (2014). *Corrosion Control in the Oil and Gas Industry*. Gulf Professional Publishing (Elsevier).

## Project structure
```
index.html            Final deliverable (generated)
_dev/
  head.html           <head>, metadata, CSP
  styles.css          Design system + report/print styles
  body.html           App markup (__LOGO__ placeholder)
  engine.js           Corrosion & integrity engine (pure, also runs in Node)
  view3d.js           Three.js scene: PBR, image-based lighting, displaced pit surface
  app.js              UI, charts, panels, scenarios, guide, self-tests
  report.js           Bilingual academic report
  three.min.js        Three.js r128 (MIT)
  logo.txt            University logo (data URI)
  build.ps1           Build script
```
Rebuild after editing `_dev`:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\_dev\build.ps1
```

## Verification
Open `index.html#selftest` or run `PITX.test()` in the console: 18 checks (B31G hand calculation, fugacity, scale factor, inhibitor/pH/chloride/pigging directions, Carlsbad calibration, monotonic and ordered percentiles, wall cap, determinism, CSV).

## Privacy
Everything runs locally. The CSP blocks all network requests. Scenarios are stored only in this browser’s `localStorage` (`pitx.v3.scenarios`).

## Third-party
Three.js r128 — MIT License, © Three.js authors.
