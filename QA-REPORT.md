# PIT-X 3 — QA Report

**Build under test:** `index.html`, 894,842 bytes (UTF-8 with BOM), built by `_dev/build.ps1`
**Date:** 15 December 2026
**Previous build:** v2 (not included in this repository)

---

## 1. Summary

| Area | Result |
| --- | --- |
| Model self-tests (`PITX.test()`) | **18 / 18 passed** |
| JavaScript syntax (`node --check`, 4 source files) | **OK** |
| Runtime console errors | **0** |
| Duplicate element IDs | **0** |
| External network requests | **0** (works fully offline) |
| Report: figures / tables / references | **7 / 8 / 2** |
| Report: `NaN`, `undefined` or `Infinity` in text | **None** |
| Horizontal overflow at 1440 × 900 | **None** |
| Narrow layout (641 px) | **Readable, no overlap** |

## 2. Validation against the real case (NTSB PAR-03/01, Carlsbad, 2000)

| Quantity | Observed (NTSB) | Model |
| --- | --- | --- |
| Maximum wall loss after 50 years | 72 % | 71 % (P50; P10–P90 66–83 %) |
| Failure pressure at 72 % loss (Modified B31G) | below 4.65 MPa operating | 3.72 MPa (hand check: 3.719) |
| Failure before perforation | yes (overstress, no leak) | yes (critical depth 61 % < leak) |
| Predicted burst age | 50 yr (actual) | 40.8 yr (P50) |

**Caveat:** the calibration constant `KCAL = 0.15` was fitted on this same case, so the
agreement in wall loss is a calibration, not an independent validation. Temperature and CO₂
partial pressure for the case are assumptions (marked "ASSUMED" in the app and the report).

## 3. Preset sanity checks (P50 at the horizon)

| Preset | Max wall loss | Result |
| --- | --- | --- |
| Carlsbad 2000 | 71 % | burst at 40.8 yr |
| Sweet, inhibited | 23 % | ERF 0.46, safe |
| Water-wet low spot | 75 % | burst at 21.0 yr |
| Sour (H₂S) | 75 % | burst at 26.5 yr |
| Water injection (O₂) | 15 % | safe |

## 4. What-if mitigation (Carlsbad inputs)

| Case | Max pit | Burst age |
| --- | --- | --- |
| As built | 6.00 mm (70 %) | 41.3 yr |
| Pigging every 3 months | 5.00 mm (59 %) | 51.8 yr |
| Biocide | 3.73 mm (44 %) | 71.1 yr |
| Inhibitor | 2.96 mm (35 %) | > 80 yr |
| All three | 0.68 mm (8 %) | > 80 yr |

## 5. Defects fixed during this QA pass

1. Report 3D snapshot missing (`window.V3` undefined because `V3` is a `const`): fixed.
2. 3D view overexposed (white pipe, pits not visible): lighting, materials and colour ramp retuned.
3. Overlapping layer toggles and timeline labels on narrow screens: fixed in CSS/JS.
4. Chloride input for the case was labelled "measured" although 30 000 mg/L is a chosen value within the reported range: now labelled "assumed".
5. `build.ps1` pointed at the wrong root folder: now uses `$PSScriptRoot`.

## 6. Known limitations (not defects)

- de Waard–Lotz–Dugstad (1995) equations were coded from their published form; the original paper was not re-checked online.
- Number fields show Arabic-Indic digits when the browser locale is Arabic.
- A run takes about 150–400 ms on a busy machine; inputs are debounced (140 ms).
- The model is a screening tool for teaching, not a substitute for an in-line inspection or a code assessment.
