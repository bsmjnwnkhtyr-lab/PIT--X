/* ==========================================================================
   PIT-X v3 — bilingual academic report (Arabic RTL / English LTR)
   Every number is computed from PXE at render time. Two references only:
   [1] NTSB/PAR-03/01 (case facts)  [2] Papavinasam 2014 (theory).
   ========================================================================== */
(function () {
  'use strict';
  const root = document.getElementById('ar-root');
  if (!root) return;
  let lang = 'ar', opener = null, inerted = [];
  const f = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '—');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const B = (s) => '<bdi class="ltr">' + s + '</bdi>';
  const tr = (ar, en) => (lang === 'ar' ? ar : en);
  const N = (s) => (lang === 'ar' ? B(s) : s);           // numbers / formulas in running text
  let figN = 0, tblN = 0;
  const fig = (svg, capAr, capEn) => { figN++; return '<figure class="ar-fig">' + svg + '<figcaption class="ar-cap" data-kind="fig">' + tr('الشكل', 'Figure') + ' ' + figN + '. ' + tr(capAr, capEn) + '</figcaption></figure>'; };
  const tbl = (head, rows, capAr, capEn) => { tblN++; return '<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">' + tr('الجدول', 'Table') + ' ' + tblN + '. ' + tr(capAr, capEn) + '</div><div class="ar-scroll"><table><thead><tr>' + head.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((c, i) => '<td' + (typeof c === 'string' && /^[\d.,−\-–<>≈ %×]+$/.test(c.replace(/<[^>]+>/g, '')) && i > 0 ? ' class="num"' : '') + '>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></div>'; };
  const TAG = () => ({
    m: '<span class="ar-tag m">' + tr('مُبلَّغ [1]', 'REPORTED [1]') + '</span>',
    a: '<span class="ar-tag a">' + tr('فرضية', 'ASSUMED') + '</span>',
    l: '<span class="ar-tag l">' + tr('محاكاة حيّة', 'LIVE') + '</span>',
    r: '<span class="ar-tag r">' + tr('ناتج النموذج', 'MODEL') + '</span>'
  });

  /* ---------- light SVG charts ---------- */
  function lineSVG(cfg) {
    const W = 640, H = 300, m = { l: 54, r: 16, t: 16, b: 44 };
    const x1 = cfg.xmax, y1 = cfg.ymax;
    const X = (v) => m.l + v / x1 * (W - m.l - m.r), Y = (v) => H - m.b - Math.max(0, Math.min(v, y1)) / y1 * (H - m.t - m.b);
    let g = '';
    for (let i = 0; i <= 5; i++) {
      const yv = y1 * i / 5, xv = x1 * i / 5;
      g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(yv) + '" y2="' + Y(yv) + '" stroke="#e3e8ee"/><text x="' + (m.l - 6) + '" y="' + (Y(yv) + 4) + '" text-anchor="end">' + +yv.toFixed(2) + '</text>';
      g += '<text x="' + X(xv) + '" y="' + (H - m.b + 16) + '" text-anchor="middle">' + +xv.toFixed(1) + '</text>';
    }
    (cfg.bands || []).forEach((b) => {
      const up = Array.from(b.x, (v, i) => X(v) + ',' + Y(b.hi[i])), dn = Array.from(b.x, (v, i) => X(v) + ',' + Y(b.lo[i])).reverse();
      g += '<polygon points="' + up.concat(dn).join(' ') + '" fill="' + b.c + '" opacity=".16"/>';
    });
    (cfg.h || []).forEach((h) => { g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(h.y) + '" y2="' + Y(h.y) + '" stroke="' + h.c + '" stroke-dasharray="6 4" stroke-width="1.4"/><text x="' + (W - m.r - 4) + '" y="' + (Y(h.y) - 5) + '" text-anchor="end" style="fill:' + h.c + ';font-weight:600">' + h.t + '</text>'; });
    cfg.s.forEach((s) => { g += '<polyline fill="none" stroke="' + s.c + '" stroke-width="' + (s.w || 2.2) + '"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : '') + ' points="' + Array.from(s.x, (v, i) => X(v).toFixed(1) + ',' + Y(s.y[i]).toFixed(1)).join(' ') + '"/>'; });
    (cfg.pts || []).forEach((p) => { g += '<circle cx="' + X(p.x) + '" cy="' + Y(p.y) + '" r="6" fill="' + p.c + '" stroke="#fff" stroke-width="2"/><text x="' + (X(p.x) - 9) + '" y="' + (Y(p.y) - 10) + '" text-anchor="end" style="fill:' + p.c + ';font-weight:700">' + p.t + '</text>'; });
    (cfg.v || []).forEach((v) => { if (!Number.isFinite(v.x) || v.x > x1) return; g += '<line x1="' + X(v.x) + '" x2="' + X(v.x) + '" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="' + v.c + '" stroke-dasharray="3 3"/><text x="' + (X(v.x) + 4) + '" y="' + (m.t + 12) + '" style="fill:' + v.c + ';font-weight:600">' + v.t + '</text>'; });
    g += '<line x1="' + m.l + '" x2="' + m.l + '" y1="' + m.t + '" y2="' + (H - m.b) + '" stroke="#5b6b7d"/><line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + (H - m.b) + '" y2="' + (H - m.b) + '" stroke="#5b6b7d"/>';
    g += '<text x="' + ((W + m.l) / 2) + '" y="' + (H - 8) + '" text-anchor="middle" style="font-weight:600">' + cfg.xl + '</text><text transform="translate(14 ' + (H / 2) + ') rotate(-90)" text-anchor="middle" style="font-weight:600">' + cfg.yl + '</text>';
    let lg = '', lx = m.l + 10;
    cfg.s.filter((s) => s.n).forEach((s) => { lg += '<line x1="' + lx + '" x2="' + (lx + 18) + '" y1="' + (m.t + 8) + '" y2="' + (m.t + 8) + '" stroke="' + s.c + '" stroke-width="3"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : '') + '/><text x="' + (lx + 24) + '" y="' + (m.t + 12) + '">' + s.n + '</text>'; lx += 34 + s.n.length * 6.2; });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(cfg.aria || cfg.yl) + '">' + g + lg + '</svg>';
  }
  function barSVG(items, yl, wt) {
    const W = 640, H = 280, m = { l: 54, r: 16, t: 20, b: 70 };
    const ymax = wt * 1.1, bw = Math.min(80, (W - m.l - m.r) / items.length - 18);
    const Y = (v) => H - m.b - v / ymax * (H - m.t - m.b);
    let g = '';
    for (let i = 0; i <= 5; i++) { const v = ymax * i / 5; g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#e3e8ee"/><text x="' + (m.l - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v.toFixed(1) + '</text>'; }
    g += '<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(wt) + '" y2="' + Y(wt) + '" stroke="#c0392b" stroke-dasharray="6 4"/><text x="' + (W - m.r - 4) + '" y="' + (Y(wt) - 5) + '" text-anchor="end" style="fill:#c0392b;font-weight:600">wall ' + wt + ' mm</text>';
    items.forEach((it, i) => {
      const x = m.l + 12 + i * ((W - m.l - m.r) / items.length);
      g += '<rect x="' + x + '" y="' + Y(it.v) + '" width="' + bw + '" height="' + (H - m.b - Y(it.v)) + '" rx="3" fill="' + it.c + '"/><text x="' + (x + bw / 2) + '" y="' + (Y(it.v) - 6) + '" text-anchor="middle" style="font-weight:700">' + it.v.toFixed(2) + '</text>';
      it.l.split('|').forEach((ln, k) => { g += '<text x="' + (x + bw / 2) + '" y="' + (H - m.b + 16 + k * 13) + '" text-anchor="middle">' + ln + '</text>'; });
    });
    g += '<text transform="translate(14 ' + ((H - m.b + m.t) / 2) + ') rotate(-90)" text-anchor="middle" style="font-weight:600">' + yl + '</text>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(yl) + '">' + g + '</svg>';
  }
  function mechanismSVG() {
    return '<svg viewBox="0 0 640 300" role="img" aria-label="Pit cell at the bottom of the pipe">' +
      '<rect width="640" height="300" fill="#f7f9fb"/>' +
      '<rect x="0" y="40" width="640" height="88" fill="#dcecf9"/><text x="14" y="62" style="font-weight:700;fill:#0b4f8a">Free water at 6 o’clock: Cl⁻, CO₂/H₂CO₃, HCO₃⁻, (H₂S, O₂), bacteria</text>' +
      '<path d="M0 128 H220 C228 128 232 120 240 116 L250 112 C262 108 268 128 280 128 H640" fill="none" stroke="#2c1a10" stroke-width="10" opacity=".75"/>' +
      '<text x="14" y="112" style="fill:#5b3a1f;font-weight:600">FeCO₃ / FeS film + sludge deposit</text>' +
      '<rect x="0" y="128" width="640" height="172" fill="#9aa5b2"/>' +
      '<path d="M300 128 C300 200 320 236 345 238 C372 236 390 200 392 128 Z" fill="#6e3519"/>' +
      '<text x="346" y="176" text-anchor="middle" style="fill:#fff;font-weight:700">ANODE</text>' +
      '<text x="346" y="194" text-anchor="middle" style="fill:#ffe9d6">Fe → Fe²⁺ + 2e⁻</text>' +
      '<text x="346" y="212" text-anchor="middle" style="fill:#ffe9d6;font-size:10px">Fe²⁺ + H₂O → FeOH⁺ + H⁺</text>' +
      '<text x="70" y="168" style="fill:#0b2a4a;font-weight:700">CATHODE (large filmed area)</text>' +
      '<text x="70" y="188" style="fill:#0b2a4a">2H₂CO₃ + 2e⁻ → H₂ + 2HCO₃⁻</text>' +
      '<text x="70" y="206" style="fill:#0b2a4a">2H⁺ + 2e⁻ → H₂ · O₂ + 2H₂O + 4e⁻ → 4OH⁻</text>' +
      '<path d="M300 250 C240 280 160 270 120 214" fill="none" stroke="#d97706" stroke-width="2" stroke-dasharray="5 4"/><text x="150" y="282" style="fill:#d97706;font-weight:600">e⁻ through the steel</text>' +
      '<path d="M420 70 C400 90 380 110 360 140" fill="none" stroke="#0891b2" stroke-width="2"/><text x="430" y="76" style="fill:#0891b2;font-weight:600">Cl⁻ migrates in, pH inside the pit drops</text>' +
      '<text x="460" y="168" style="fill:#0b2a4a;font-weight:600">Steel wall (X52)</text>' +
      '<text x="460" y="186" style="fill:#0b2a4a">pit grows toward the outer surface</text>' +
      '</svg>';
  }
  function sectionSVG() {
    let pits = '';
    [150, 162, 172, 180, 188, 197, 208, 220, 140].forEach((a, i) => {
      const r = 110, th = a * Math.PI / 180, x = 160 + r * Math.sin(th), y = 150 - r * Math.cos(th);
      const d = [6, 10, 14, 18, 12, 9, 7, 4, 3][i];
      pits += '<circle cx="' + (160 + (r + d / 2) * Math.sin(th)) + '" cy="' + (150 - (r + d / 2) * Math.cos(th)) + '" r="' + (d / 2 + 1.5) + '" fill="#6e3519"/>';
    });
    return '<svg viewBox="0 0 640 300" role="img" aria-label="Cross-section: water and pits at the bottom of the pipe">' +
      '<rect width="640" height="300" fill="#f7f9fb"/>' +
      '<circle cx="160" cy="150" r="128" fill="#9aa5b2"/><circle cx="160" cy="150" r="110" fill="#f0f4f8"/>' +
      '<path d="M83 228 A110 110 0 0 0 237 228 Z" fill="#9cc8ec"/>' + pits +
      '<text x="160" y="16" text-anchor="middle" style="font-weight:700">12</text><text x="160" y="294" text-anchor="middle" style="font-weight:700">6</text><text x="300" y="154" style="font-weight:700">3</text><text x="14" y="154" style="font-weight:700">9</text>' +
      '<text x="160" y="140" text-anchor="middle">gas</text><text x="160" y="244" text-anchor="middle" style="fill:#0b4f8a;font-weight:600">water + solids</text>' +
      '<text x="330" y="70" style="font-weight:700;fill:#0b2a4a">Why the bottom pits</text>' +
      '<text x="330" y="96">• water and solids settle at a low point</text><text x="330" y="118">• stagnant water: no inhibitor renewal</text>' +
      '<text x="330" y="140">• deposits hide bacteria (SRB / APB)</text><text x="330" y="162">• chloride concentrates as water evaporates</text>' +
      '<text x="330" y="184">• the top (9→3 o’clock) stays dry and intact</text>' +
      '<text x="330" y="220" style="fill:#c0392b;font-weight:600">Carlsbad: no corrosion between 9 and 3 o’clock;</text><text x="330" y="240" style="fill:#c0392b;font-weight:600">severe pitting on the bottom [1]</text>' +
      '</svg>';
  }

  /* ---------- data ---------- */
  function compute() {
    const X = window.PITX, E = window.PXE;
    const live = X.sim, pL = live.p, tL = X.t;
    const SL = E.summary(live, pL.tx);
    const cc = X.caseCompare();
    const base = X.presets.carlsbad.p;
    const what = [
      ['As built (no mitigation)', 'كما كان (دون حماية)', {}],
      ['Cleaning pig every 3 months', 'كشط كل 3 أشهر', { pig: 3 }],
      ['Biocide (MIC → none)', 'مبيد حيوي (إزالة MIC)', { mic: 0 }],
      ['Inhibitor 90 % × 95 %', 'مثبط 90% × 95%', { inhEff: 90, inhAv: 95 }],
      ['All three combined', 'الإجراءات الثلاثة معاً', { pig: 3, mic: 0, inhEff: 90, inhAv: 95 }]
    ].map((w) => {
      const p = X.engineP(Object.assign({}, base, w[2])), s = E.simulate(p, { reps: 40 }), S = E.summary(s, p.tx);
      return { en: w[0], ar: w[1], d: S.d50, pct: S.lossPct, Pf: S.Pf, burst: s.life.burst, H: s.H, PR: s.ch.PR, PF: s.ch.PF };
    });
    return { X, E, live, pL, tL, SL, cc, what, shot: (typeof V3 !== 'undefined' && V3.ok) ? V3.snapshot() : null };
  }

  /* ---------- document ---------- */
  function build() {
    figN = 0; tblN = 0;
    const D = compute(), T = TAG(), cc = D.cc, cs = cc.s, CS = cc.S, cp = cc.p, L = D.live, SL = D.SL, pL = D.pL;
    const ar = lang === 'ar';
    const logo = document.getElementById('logo');
    const yrs = (v, H) => (Number.isFinite(v) ? f(v, 1) : '> ' + Math.round(H));
    const h2 = (id, a, e) => '<h2 id="r-' + id + '" data-toc>' + tr(a, e) + '</h2>';
    const h3 = (id, a, e) => '<h3 id="r-' + id + '" data-toc="3">' + tr(a, e) + '</h3>';
    const P = (a, e) => '<p>' + tr(a, e) + '</p>';
    const eq = (s) => '<div class="ar-eq">' + s + '</div>';
    const caseLoss = f(CS.lossPct, 0), caseBurst = yrs(cs.life.burst, cs.H), pfObs = f(cc.bObs.Pf, 2), dCrit = f(cs.life.dCrit * 100, 0);
    const allW = D.what[4], noneW = D.what[0];

    let html = '<article class="ar-doc" lang="' + lang + '" dir="' + (ar ? 'rtl' : 'ltr') + '" id="ar-top">';
    /* cover */
    html += '<section class="ar-cover"><div><img alt="" src="' + (logo ? logo.src : '') + '"><div class="ar-inst" style="margin-top:12px">' + tr('جامعة الزاوية', 'University of Zawia') + '<small>' + tr('كلية هندسة النفط والغاز — قسم هندسة النفط', 'College of Petroleum &amp; Gas Engineering — Department of Petroleum Engineering') + '</small></div><div class="ar-rule"></div></div>' +
      '<div><h1 class="ar-title">' + tr('التآكل النقري الداخلي في خطوط أنابيب النفط والغاز', 'Internal Pitting Corrosion in Oil and Gas Pipelines') + '</h1>' +
      '<p class="ar-subt">' + tr('الآلية، والعوامل المؤثرة، والنمذجة الاحتمالية، وتقييم السلامة — مع دراسة حالة انفجار خط كارلسباد، نيومكسيكو (2000) باستخدام المحاكي ' + B('PIT-X 3'), 'Mechanism, governing factors, probabilistic modelling and integrity assessment — with a case study of the Carlsbad, New Mexico pipeline rupture (2000) using the PIT-X 3 simulator') + '</p><div class="ar-rule"></div></div>' +
      '<dl class="ar-id"><dt>' + tr('إعداد:', 'Prepared by:') + '</dt><dd>' + tr('أنس عبد الحكيم المساوي', 'Anas Abdel Hakim Al-Misaawi') + '</dd><dt>' + tr('رقم القيد:', 'Student ID:') + '</dt><dd>' + B('2317201480') + '</dd>' +
      '<dt>' + tr('إشراف:', 'Supervisor:') + '</dt><dd>' + tr('أ. لطفية حدّود', 'Ms. Lotfia Haddoud') + '</dd><dt>' + tr('المقرر:', 'Course:') + '</dt><dd>' + tr('هندسة التآكل', 'Corrosion Engineering') + '</dd>' +
      '<dt>' + tr('الفصل:', 'Semester:') + '</dt><dd>' + tr('خريف ' + B('2026'), 'Fall 2026') + '</dd></dl></section>';

    html += '<div class="ar-body">';
    /* abstract */
    html += h2('abs', 'الملخص', 'Abstract') +
      P('التآكل النقري الداخلي هو أخطر أشكال فقد المعدن في خطوط الفولاذ الكربوني، لأنه يُركّز الهجوم في مواضع صغيرة عند قاع الأنبوب حيث يتجمع الماء والرواسب. يشرح هذا التقرير آلية تكوّن الحُفر في بيئات ' + B('CO₂') + ' و' + B('H₂S') + '، ويحلل أربعة عشر عاملاً مؤثراً، ثم يقدّم نموذجاً حسابياً (' + B('PIT-X 3') + ') يربط كيمياء المائع وظروف التشغيل بمعدل التآكل العام (علاقة دي فارد–لوتس–دوغستاد)، ثم بمجتمع عشوائي من الحفر (محاكاة مونت كارلو وتوزيع غمبل للقيم القصوى)، ثم بضغط الانهيار وفق طريقة ' + B('ASME B31G') + ' المعدّلة. وطُبّق النموذج على حادثة حقيقية موثقة: انفجار الخط ' + B('1103') + ' قرب كارلسباد في ' + B('19/8/2000') + ' الذي أودى بحياة ' + B('12') + ' شخصاً [1]. أعطى النموذج — بعد معايرته على هذه الحالة — فقداً أقصى للجدار قدره ' + B(caseLoss + '%') + ' بعد ' + B('50') + ' سنة مقابل ' + B('72%') + ' مُقاسة، وبيّن أن ضغط الانهيار عند العمق المُقاس (' + B(pfObs + ' MPa') + ') أقل من ضغط التشغيل (' + B('4.65 MPa') + ')، أي أن الخط ينفجر قبل أن تنفذ أي حفرة، وهو ما حدث فعلاً. كما أظهر تحليل «ماذا لو» أن الجمع بين الكشط الدوري والمبيد الحيوي والمثبط كان سيخفض أعمق حفرة من ' + B(f(noneW.d, 2) + ' mm') + ' إلى ' + B(f(allW.d, 2) + ' mm') + '. النموذج تعليمي شبه تجريبي ولا يصلح لقرارات السلامة الفعلية.',
        'Internal pitting is the most dangerous form of metal loss in carbon-steel pipelines because it concentrates attack in small sites at the pipe bottom, where water and deposits collect. This report explains how pits form in CO₂ and H₂S environments, analyses fourteen governing factors, and presents a computational model (PIT-X 3) that links fluid chemistry and operating conditions to the general corrosion rate (de Waard–Lotz–Dugstad), then to a stochastic pit population (Monte Carlo with Gumbel extreme values), and finally to the burst pressure by the Modified ASME B31G method. The model is applied to a documented failure: the rupture of Line 1103 near Carlsbad, New Mexico, on 19 August 2000, which killed 12 people [1]. After calibration on this case the model gives a maximum wall loss of ' + caseLoss + ' % after 50 years against the 72 % measured, and shows that the failure pressure at the measured depth (' + pfObs + ' MPa) is below the operating pressure (4.65 MPa) — the line bursts before any pit leaks, as happened. A what-if analysis shows that cleaning pigs, biocide and inhibitor together would have reduced the deepest pit from ' + f(noneW.d, 2) + ' mm to ' + f(allW.d, 2) + ' mm. The model is a semi-empirical teaching tool, not a basis for integrity decisions.') +
      P('<b>' + tr('الكلمات المفتاحية:', 'Keywords:') + '</b> ' + tr('التآكل النقري، تآكل ' + B('CO₂') + '، التآكل الميكروبي، ' + B('B31G') + '، مونت كارلو، كارلسباد، سلامة خطوط الأنابيب.', 'pitting corrosion, CO₂ corrosion, MIC, B31G, Monte Carlo, Carlsbad, pipeline integrity.'));
    html += '<section><h2 id="r-toc">' + tr('المحتويات', 'Contents') + '</h2><nav class="ar-toc" id="ar-toc"></nav></section>';

    /* 1 intro */
    html += '<section class="ar-pb">' + h2('s1', '1. المقدمة', '1. Introduction') +
      P('تنقل خطوط الأنابيب النفط والغاز والماء المصاحب لعشرات السنين، وغالباً ما يحمل المائع ماءً حراً وغازات حمضية (' + B('CO₂') + ' و' + B('H₂S') + ') وأملاحاً وبكتيريا. وفي الفولاذ الكربوني لا يكون التهديد الأكبر هو الترقق المنتظم الذي يمكن تقديره بسهولة، بل الهجوم الموضعي الذي يحفر الجدار في نقاط قليلة بسرعة تفوق المعدل العام بعدة مرات [2].',
        'Pipelines carry oil, gas and produced water for decades, and the fluid often contains free water, acid gases (CO₂ and H₂S), salts and bacteria. In carbon steel the main threat is not uniform thinning, which is easy to estimate, but localised attack that drills through the wall at a few points several times faster than the average rate [2].') +
      P('يهدف التقرير إلى: (1) شرح آلية التآكل النقري الداخلي؛ (2) تحليل العوامل المؤثرة فيه؛ (3) بناء نموذج حسابي شفاف بأرقام واقعية؛ (4) اختبار النموذج على حادثة حقيقية موثقة رسمياً؛ (5) استخلاص توصيات عملية للوقاية.',
        'The report aims to: (1) explain the mechanism of internal pitting; (2) analyse the factors that control it; (3) build a transparent model with realistic numbers; (4) test the model against an officially documented failure; and (5) draw practical recommendations.') + '</section>';

    /* 2 definition */
    html += h2('s2', '2. التآكل النقري: التعريف والخصائص', '2. Pitting corrosion: definition and features') +
      P('التآكل النقري هجوم موضعي يُنتج تجاويف عمقها كبير مقارنة بعرضها، بينما يبقى معظم السطح سليماً تقريباً. تُعرَّف شدته بـ«معامل التنقر»، وهو نسبة أعمق اختراق إلى متوسط الاختراق المحسوب من فقد الوزن:',
        'Pitting is localised attack that produces cavities that are deep relative to their width while most of the surface remains almost intact. Its severity is described by the pitting factor, the ratio of the deepest penetration to the average penetration from weight loss:') +
      eq('PF = d<sub>max</sub> / d<sub>avg</sub> &nbsp;&nbsp; (PF = 1 → uniform corrosion)') +
      P('ومن خصائصه: صعوبة الكشف لأن الحفر صغيرة وقد تغطيها نواتج التآكل؛ وأن العمق الأقصى — لا المتوسط — هو ما يحدد التسرب أو الانفجار؛ وأن الحفر المتجاورة تتّحد في «مستعمرات» طويلة تُضعف مقاومة الأنبوب للضغط. ويُقيَّم معدل التنقر في الصناعة بفئات ' + B('NACE SP0775') + ' (الجدول 1).',
        'Its features: it is hard to detect because pits are small and may be covered by corrosion products; the maximum depth — not the average — decides leak or burst; and neighbouring pits merge into long colonies that reduce the pressure resistance of the pipe. Industry ranks pitting rates with the NACE SP0775 categories (Table 1).') +
      tbl([tr('الفئة', 'Category'), tr('التآكل العام', 'Uniform') + ' [mm/yr]', tr('التآكل النقري', 'Pitting') + ' [mm/yr]'],
        [[tr('منخفض', 'Low'), '< 0.025', '< 0.13'], [tr('متوسط', 'Moderate'), '0.025 – 0.12', '0.13 – 0.20'], [tr('مرتفع', 'High'), '0.13 – 0.25', '0.21 – 0.38'], [tr('شديد', 'Severe'), '> 0.25', '> 0.38']],
        'فئات شدة التآكل وفق NACE SP0775 المستخدمة في المحاكي.', 'NACE SP0775 corrosion-rate categories used in the simulator.');

    /* 3 mechanism */
    html += '<section class="ar-pb">' + h2('s3', '3. الآلية الكهروكيميائية', '3. Electrochemical mechanism') +
      P('يحتاج التآكل الداخلي إلى ماء حر يبلل الجدار؛ فالغاز أو النفط الجافّان لا يسببان تآكلاً. وعندما يبلل الماء القاع تتكوّن خلية كهروكيميائية [2]:', 'Internal corrosion needs free water wetting the wall; dry gas or oil is not corrosive. When water wets the bottom an electrochemical cell forms [2]:') +
      h3('s31', '3.1 التفاعل المصعدي (داخل الحفرة)', '3.1 Anodic reaction (inside the pit)') + eq('Fe → Fe²⁺ + 2e⁻') +
      h3('s32', '3.2 التفاعلات المهبطية (السطح المحيط)', '3.2 Cathodic reactions (surrounding surface)') +
      eq('CO₂ + H₂O ⇌ H₂CO₃ ;  2H₂CO₃ + 2e⁻ → H₂ + 2HCO₃⁻') + eq('2H⁺ + 2e⁻ → H₂ ;  O₂ + 2H₂O + 4e⁻ → 4OH⁻ (oxygen ingress)') +
      h3('s33', '3.3 الأغشية والقشور', '3.3 Films and scales') +
      eq('Fe²⁺ + CO₃²⁻ → FeCO₃ (siderite) ;  Fe + H₂S → FeS + H₂') +
      P('قشرة كربونات الحديد ' + B('FeCO₃') + ' تتكوّن عند الحرارة المرتفعة (فوق نحو ' + B('70–80 °C') + ') والأس الهيدروجيني المرتفع، وغشاء كبريتيد الحديد ' + B('FeS') + ' يتكوّن بوجود ' + B('H₂S') + '. هذه الأغشية تحمي السطح، لكن عندما تكون <b>جزئية</b> أو متشققة يصبح الموضع المكشوف مصعداً صغيراً يقابله مهبط واسع مغطى بالغشاء، فتتركز التيارات فيه — وهذا جوهر التنقر.',
        'Iron carbonate scale (FeCO₃) forms at higher temperature (above about 70–80 °C) and higher pH, and iron sulfide (FeS) forms when H₂S is present. These films protect the surface, but when they are <b>partial</b> or cracked, the exposed spot becomes a small anode facing a large filmed cathode and the current concentrates there — the essence of pitting.') +
      h3('s34', '3.4 النمو ذاتي التحفيز', '3.4 Autocatalytic growth') +
      eq('Fe²⁺ + H₂O → FeOH⁺ + H⁺') +
      P('يتحلل ' + B('Fe²⁺') + ' مائياً داخل الحفرة فيحرر ' + B('H⁺') + ' وينخفض الأس الهيدروجيني المحلي، وتنجذب أيونات الكلوريد لمعادلة الشحنة، فيصبح المحلول داخل الحفرة أكثر عدوانية من المحلول الخارجي ويستمر النمو حتى لو كانت الظروف العامة معتدلة (الشكل 1).',
        'Fe²⁺ hydrolyses inside the pit, releasing H⁺ and lowering the local pH, while chloride migrates in to balance the charge. The pit solution becomes more aggressive than the bulk and growth continues even when the bulk conditions are mild (Figure 1).') +
      fig(mechanismSVG(), 'خلية التنقر في قاع الأنبوب: مصعد صغير داخل الحفرة ومهبط واسع مغطى بالغشاء والرواسب (رسم توضيحي).', 'Pit cell at the pipe bottom: a small anode inside the pit and a large cathode under film and deposit (schematic).') + '</section>';

    /* 4 factors */
    const F = [
      ['درجة الحرارة', 'Temperature', 'تسرّع التفاعلات؛ وفوق ~' + B('70–80 °C') + ' تتكوّن قشرة FeCO₃ فتنخفض السرعة العامة لكن قد يزداد الهجوم الموضعي (mesa attack).', 'Speeds reactions; above ~70–80 °C FeCO₃ scale lowers the general rate but partial scale promotes localised (mesa) attack.', tr('معادلة V<sub>r</sub> + معامل القشرة F<sub>s</sub> + مساهمة c<sub>scale</sub>', 'V<sub>r</sub> + scale factor F<sub>s</sub> + c<sub>scale</sub>')],
      ['ضغط CO₂ الجزئي', 'CO₂ partial pressure', 'المحرك الرئيس للتآكل «الحلو»: حمض الكربونيك يغذي التفاعل المهبطي.', 'Main driver of sweet corrosion: carbonic acid feeds the cathodic reaction.', 'f<sub>CO₂</sub> in V<sub>r</sub>, V<sub>m</sub>'],
      ['ضغط H₂S الجزئي', 'H₂S partial pressure', 'غشاء FeS يقلل المعدل العام، لكن تشققه يولّد حفراً عميقة؛ ويحدد النظام بنسبة pCO₂/pH₂S.', 'FeS film reduces the general rate, but its breakdown creates deep pits; regime set by pCO₂/pH₂S.', 'F<sub>H₂S</sub>, c<sub>H₂S</sub>'],
      ['الكلوريد', 'Chloride', 'يكسر الأغشية الواقية ويهاجر إلى الحفرة ويثبّت كيمياءها الحمضية.', 'Breaks protective films, migrates into the pit and stabilises its acidic chemistry.', 'c<sub>Cl</sub>'],
      ['الأس الهيدروجيني', 'pH', 'كل زيادة بوحدة تقريباً تخفض تآكل CO₂ بشدة وتسهّل تكوّن FeCO₃.', 'Each unit increase strongly lowers CO₂ corrosion and eases FeCO₃ formation.', '−0.34(pH − pH<sub>CO₂</sub>)'],
      ['الأكسجين المذاب', 'Dissolved oxygen', 'مؤكسد قوي حتى بأجزاء من البليون (تسرب هواء، ماء حقن غير منزوع الأكسجين).', 'Strong oxidant even at ppb levels (air ingress, poorly deaerated injection water).', 'V<sub>O₂</sub>'],
      ['سرعة الجريان', 'Flow velocity', 'السرعة العالية تزيد انتقال الكتلة وقد تزيل القشور؛ والمنخفضة (< 1 m/s) تسمح بترسب الماء والرمل في القاع.', 'High velocity raises mass transfer and can strip scales; low velocity (< 1 m/s) lets water and sand settle at the bottom.', 'V<sub>m</sub>, c<sub>flow</sub>'],
      ['نسبة الماء والتبلل', 'Water cut &amp; wetting', 'بدون ماء حر لا تآكل؛ وفي النفط الخام قد يبقى الجدار مبللاً بالزيت عند نسبة ماء منخفضة.', 'No free water, no corrosion; crude oil may keep the wall oil-wet at low water cut.', 'F<sub>w</sub>'],
      ['المناطق المنخفضة والماء الراكد', 'Low points &amp; stagnant water', 'تجمع الماء في انحناءات المسار والمصائد والأرجل الميتة يخلق بيئة دائمة للتآكل.', 'Water trapped in sags, drips and dead legs creates a permanent corrosion cell.', tr('مفتاح «ماء محتجز»', '“trapped water” switch')],
      ['الرواسب والحمأة', 'Deposits &amp; sludge', 'تحجب المثبط وتخلق خلايا تهوية تفاضلية وتؤوي البكتيريا (تآكل تحت الرواسب).', 'Shield the inhibitor, create concentration cells and shelter bacteria (under-deposit corrosion).', 'c<sub>dep</sub>'],
      ['التآكل الميكروبي MIC', 'Microbial corrosion (MIC)', 'بكتيريا اختزال الكبريتات (SRB) والمنتجة للأحماض (APB) تولّد H₂S وأحماضاً تحت الأغشية الحيوية.', 'Sulfate-reducing (SRB) and acid-producing (APB) bacteria generate H₂S and acids under biofilms.', 'c<sub>MIC</sub>, V<sub>MIC</sub>'],
      ['المثبطات', 'Inhibitors', 'تُقاس فعاليتها بالكفاءة × نسبة التوافر؛ ويُضعفها وجود الرواسب.', 'Effectiveness = efficiency × availability; weakened under deposits.', '(1 − ηA)'],
      ['الكشط (Pigging)', 'Pigging', 'يزيل الماء والرواسب ويُخلخل الأغشية الحيوية؛ والأقسام غير القابلة للكشط هي الأخطر.', 'Removes water and solids and disturbs biofilms; unpiggable sections are the most exposed.', tr('خفض الرواسب و MIC', 'reduces deposits &amp; MIC')],
      ['المعدن واللحامات', 'Metallurgy &amp; welds', 'الشوائب ومناطق اللحام قد تبدأ منها الحفر؛ وفي كارلسباد تأثرت اللحامات في النصف السفلي أيضاً [1].', 'Inclusions and weld zones can initiate pits; at Carlsbad bottom-half welds were attacked too [1].', tr('غير منمذج', 'not modelled')]
    ];
    html += '<section class="ar-pb">' + h2('s4', '4. العوامل المؤثرة في التآكل النقري الداخلي', '4. Factors governing internal pitting') +
      P('لا يحدث التآكل النقري بعامل واحد؛ بل بتراكب عوامل كيميائية وتشغيلية وبيولوجية. يلخص الجدول 2 أهمها وكيف تُعالَج في المحاكي [2]. ويوضح الشكل 2 لماذا يتركز الضرر في قاع الأنبوب.',
        'Pitting never comes from a single factor; chemical, operational and biological factors overlap. Table 2 summarises the main ones and how the simulator treats them [2]. Figure 2 shows why damage concentrates at the pipe bottom.') +
      tbl([tr('العامل', 'Factor'), tr('التأثير', 'Effect'), tr('في النموذج', 'In the model')], F.map((x) => [tr(x[0], x[1]), tr(x[2], x[3]), x[4]]), 'العوامل المؤثرة في التآكل النقري الداخلي وطريقة تمثيلها.', 'Factors that govern internal pitting and how they are represented.') +
      fig(sectionSVG(), 'مقطع عرضي يبيّن تجمع الماء والرواسب والحفر عند الساعة 6.', 'Cross-section: water, solids and pits gather at the 6 o’clock position.') +
      P('ومن أهم الملاحظات أن العوامل <b>تتآزر</b>: فالماء الراكد يسمح بتراكم الرواسب، والرواسب تؤوي البكتيريا وتحجب المثبط، والبكتيريا تُحمّض الوسط، والكلوريد يثبت الحفرة. لذلك يستخدم النموذج «معامل تنقر» يجمع مساهمات العوامل بدلاً من ضربها، تجنباً لتضخيم غير واقعي.',
        'A key observation is that the factors <b>act together</b>: stagnant water lets deposits build up, deposits shelter bacteria and shield the inhibitor, bacteria acidify the medium, and chloride stabilises the pit. The model therefore adds the factor contributions in a pitting factor rather than multiplying them, which would inflate the result unrealistically.') + '</section>';

    /* 5 methodology */
    const C = D.E.C;
    html += '<section class="ar-pb">' + h2('s5', '5. المنهجية: نموذج PIT-X 3', '5. Methodology: the PIT-X 3 model') +
      P('يتكوّن النموذج من أربع مراحل متسلسلة، تُحسب كلها داخل المتصفح.', 'The model has four sequential stages, all computed in the browser.') +
      h3('s51', '5.1 معدل التآكل العام بغاز CO₂', '5.1 General CO₂ corrosion rate') +
      P('اعتُمدت الصيغة شبه التجريبية لدي فارد–لوتس–دوغستاد التي تجمع حدّ التفاعل ' + N('V<sub>r</sub>') + ' وحدّ انتقال الكتلة ' + N('V<sub>m</sub>') + ' على التوالي، مع معامل القشرة الواقية [2]:', 'The semi-empirical de Waard–Lotz–Dugstad form is used, combining a reaction limit V<sub>r</sub> and a mass-transfer limit V<sub>m</sub> in series, with a protective-scale factor [2]:') +
      eq('log a = P(0.0031 − 1.4/T) ;  f<sub>CO₂</sub> = a·p<sub>CO₂</sub> ;  pH<sub>CO₂</sub> = 3.71 + 0.00417·t − 0.5·log f<sub>CO₂</sub>') +
      eq('log V<sub>r</sub> = 4.93 − 1119/T + 0.58·log f<sub>CO₂</sub> − 0.34(pH − pH<sub>CO₂</sub>)') +
      eq('V<sub>m</sub> = 2.45·U<sup>0.8</sup>/d<sup>0.2</sup>·f<sub>CO₂</sub> ;  V<sub>CO₂</sub> = F<sub>s</sub> / (1/V<sub>r</sub> + 1/V<sub>m</sub>) ;  log F<sub>s</sub> = 2400/T − 0.6·log f<sub>CO₂</sub> − 6.7') +
      P('ثم يُضاف أثر ' + N('H₂S') + ' والأكسجين وتبلّل الماء والمثبط:', 'H₂S, oxygen, water wetting and inhibition are then applied:') +
      eq('V<sub>u</sub> = (V<sub>CO₂</sub>·F<sub>H₂S</sub> + V<sub>O₂</sub>)·F<sub>w</sub>·(1 − η·A)') +
      h3('s52', '5.2 معامل التنقر وسرعة نمو الحفر', '5.2 Pitting factor and pit growth') +
      eq('PF = ' + C.PF0 + ' + ' + C.W_CL + 'c<sub>Cl</sub> + ' + C.W_DEP + 'c<sub>dep</sub> + ' + C.W_MIC + 'c<sub>MIC</sub> + ' + C.W_H2S + 'c<sub>H₂S</sub> + ' + C.W_SCALE + 'c<sub>scale</sub> + ' + C.W_FLOW + 'c<sub>flow</sub>') +
      eq('k̄ = K<sub>cal</sub>·[V<sub>u0</sub>(1 − ηA(1 − 0.15·dep)) + ' + C.V_MIC + '·MIC]·PF ;  d<sub>j</sub>(t) = k<sub>j</sub>(t − t<sub>i,j</sub>)<sup>ν</sup> + V<sub>u</sub>t') +
      P('كل مساهمة ' + N('c') + ' قيمة بين 0 و1. نمو الحفرة يتبع قانون القوة بأس ' + N('ν < 1') + ' لأن الحفرة تتباطأ كلما تعمّقت وصعب انتقال المادة.', 'Each contribution c lies between 0 and 1. Pit growth follows a power law with ν < 1 because pits slow down as they deepen and transport becomes harder.') +
      h3('s53', '5.3 مجتمع الحفر: مونت كارلو والقيم القصوى', '5.3 Pit population: Monte Carlo and extreme values') +
      P('يُولَّد في كل مقطع أنبوب عدد من الحفر يتناسب مع المساحة المبللة ومعامل التنقر؛ لكل حفرة زمن بدء عشوائي (توزيع أسي)، وثابت نمو عشوائي (توزيع لوغاريتمي طبيعي)، واحتمال أن تتوقف (حفر عابرة تعيد التخميل). يُكرَّر المقطع ' + N(String(C.REPS)) + ' مرة لاستخراج المئينات ' + N('P10/P50/P90') + ' لأعمق حفرة، ثم يُوفَّق توزيع غمبل للقيم القصوى لتقدير أعمق حفرة على طول الخط كله:',
        'Each pipe segment receives a number of pits proportional to the wetted area and the pitting factor; each pit has a random initiation time (exponential), a random growth constant (lognormal) and a chance to stop (metastable pits that repassivate). The segment is replicated ' + C.REPS + ' times to obtain the P10/P50/P90 of the deepest pit, and a Gumbel extreme-value distribution is fitted to estimate the deepest pit along the whole line:') +
      eq('β = s√6/π ;  μ = x̄ − 0.5772β ;  x<sub>line</sub> ≈ μ + β(ln N<sub>seg</sub> + 0.3665)') +
      h3('s54', '5.4 ضغط الانهيار (ASME B31G المعدّلة)', '5.4 Burst pressure (Modified ASME B31G)') +
      eq('σ<sub>f</sub> = SMYS + 68.95 MPa ;  z = L²/(Dt) ;  M = √(1 + 0.6275z − 0.003375z²) (z ≤ 50), else 0.032z + 3.3') +
      eq('P<sub>f</sub> = (2σ<sub>f</sub>t/D)·(1 − 0.85d/t) / (1 − 0.85d/(tM)) ;  P<sub>safe</sub> = P<sub>f</sub>/1.39 ;  ERF = MAOP/P<sub>safe</sub>') +
      P('يُعدّ الخط منفجراً عندما ' + N('P<sub>f</sub> ≤ P<sub>op</sub>') + '، ويلزم الإصلاح أو خفض الضغط عندما ' + N('ERF > 1') + '. واحتمال الانفجار هو نسبة المقاطع المكررة التي تحقق شرط الانفجار.', 'The line is taken to burst when P<sub>f</sub> ≤ P<sub>op</sub>, and repair or de-rating is required when ERF > 1. The burst probability is the share of replicate segments meeting the burst condition.') +
      tbl([tr('المعامل', 'Parameter'), tr('القيمة', 'Value'), tr('الوضع', 'Status')],
        [['K<sub>cal</sub>', String(C.KCAL), tr('مُعايَر على حالة كارلسباد', 'calibrated on the Carlsbad case')], ['PF<sub>0</sub>, ' + tr('أوزان PF', 'PF weights'), C.PF0 + '; ' + [C.W_CL, C.W_DEP, C.W_MIC, C.W_H2S, C.W_SCALE, C.W_FLOW].join(', '), tr('افتراض هندسي', 'engineering assumption')],
          ['V<sub>MIC</sub>', C.V_MIC + ' mm/yr/level', tr('افتراض', 'assumption')], ['K<sub>O₂</sub>', C.K_O2 + ' mm/yr/ppb', tr('افتراض', 'assumption')],
          [tr('كثافة الحفر', 'Pit density'), C.DENS + '·PF /m²', tr('افتراض', 'assumption')], [tr('عامل الأمان', 'Safety factor'), '1.39 (= 1/0.72)', tr('ممارسة صناعية', 'industry practice')]],
        'ثوابت النموذج ووضعها.', 'Model constants and their status.') + '</section>';

    /* 6 case */
    const X = D.X;
    html += '<section class="ar-pb">' + h2('s6', '6. دراسة الحالة: انفجار خط كارلسباد، نيومكسيكو (2000)', '6. Case study: the Carlsbad, New Mexico rupture (2000)') +
      h3('s61', '6.1 وصف الحادثة', '6.1 The accident') +
      P('في الساعة ' + B('5:26') + ' صباح السبت ' + B('19') + ' أغسطس ' + B('2000') + ' انفجر خط الغاز الطبيعي ' + B('1103') + ' التابع لشركة ' + B('El Paso Natural Gas') + '، وقطره ' + B('30 in') + '، قرب معبر نهر بيكوس جنوب شرق كارلسباد. اشتعل الغاز المتسرب واستمر الحريق ' + B('55') + ' دقيقة، ولقي ' + B('12') + ' شخصاً كانوا يخيّمون تحت جسر قريب حتفهم. أحدث الانفجار حفرة عرضها نحو ' + B('51 ft') + ' وطولها ' + B('113 ft') + '، وقُذف ' + B('49 ft') + ' من الأنبوب في ثلاث قطع [1].',
        'At 5:26 a.m. on Saturday 19 August 2000 the 30-inch natural-gas Line 1103 of El Paso Natural Gas Company ruptured near the Pecos River crossing south-east of Carlsbad. The released gas ignited and burned for 55 minutes, killing 12 people who were camping under a nearby bridge. The rupture created a crater about 51 ft wide and 113 ft long, and 49 ft of pipe were ejected in three pieces [1].') +
      tbl([tr('البند', 'Item'), tr('ما أورده التقرير الرسمي', 'Reported'), tr('تفاصيل', 'Detail')], X.caseFacts.facts.map((r) => [r[0], esc(r[1]), esc(r[2])]), 'الحقائق الرئيسة للحادثة كما وردت في تقرير NTSB [1] (بالإنجليزية كما في المصدر).', 'Key facts of the accident as reported by the NTSB [1].') +
      h3('s62', '6.2 ما وُجد داخل الأنبوب', '6.2 What was found inside the pipe') +
      P('أظهر الفحص المعدني تآكلاً داخلياً شديداً على امتداد قاع الأنبوب، دون أي تآكل خارجي أو في النصف العلوي بين الساعتين 9 و3. امتدت منطقة الضرر ' + B('21 ft 5 in') + '، وبلغ أقصى نقص في سماكة الجدار ' + B('72%') + '، وأظهرت جدران كثير من الحفر تخططات حولها. وأكد فحص سطح الكسر أنه انفصال بفرط إجهاد، أي أن الحفرة <b>لم تنفذ</b> عبر الجدار في موقع الكسر — بل انفجر الجدار المُضعَف [1].',
        'Metallurgical examination found severe internal corrosion along the bottom of the pipe, with no external corrosion and none on the top half between 9 and 3 o’clock. The damaged area extended 21 ft 5 in, the maximum wall reduction was 72 %, and many pit walls showed striations. The fracture faces were overstress separation, i.e. corrosion had <b>not</b> penetrated the wall at the rupture point — the weakened wall burst [1].') +
      P('احتوت عينات الرواسب على الكلوريد في جميعها (حتى ' + B('333,000–400,000 ppm') + ')، وعلى بكتيريا لاهوائية في كل العينات، وبكتيريا مختزلة للكبريتات في ' + B('10') + ' من ' + B('11') + ' عينة، وبكتيريا منتجة للأحماض بتركيز يفوق ' + B('10⁴ cells/mL') + ' في ' + B('9') + ' من ' + B('13') + ' عينة من مناطق الحفر؛ وتراوح الأس الهيدروجيني بين ' + B('6.2') + ' و' + B('6.4') + ' [1].',
        'Chloride was present in all deposit samples (up to 333,000–400,000 ppm), anaerobic bacteria in every sample, sulfate-reducing bacteria in 10 of 11 samples, and acid-producing bacteria above 10⁴ cells/mL in 9 of 13 pit-area samples; pH ranged from 6.2 to 6.4 [1].') +
      h3('s63', '6.3 الأسباب الجذرية', '6.3 Root causes') +
      '<ul><li>' + tr('مصيدة سوائل (drip) ومنطقة منخفضة تجمع فيها الماء والرواسب منذ إنشاء الخط عام ' + B('1950') + '.', 'A liquid drip and a low point where water and solids collected since construction in 1950.') + '</li>' +
      '<li>' + tr('القسم المنفجر لم يكن قابلاً للكشط بسبب تصميم المصيدة وصمام مختزل الفتحة.', 'The ruptured section could not be pigged because of the drip design and a reduced-port valve.') + '</li>' +
      '<li>' + tr('إزالة مصيدة الخط المجاور ' + B('1100') + ' عام ' + B('1989') + ' سمحت بدخول سوائل ورواسب إضافية إلى الخط ' + B('1103') + '.', 'Removing the drip on adjacent Line 1100 in 1989 let more liquids and solids enter Line 1103.') + '</li>' +
      '<li>' + tr('لم يُحقن أي مثبط، ولم تُستخدم قسائم مراقبة التآكل لأن الغاز «لم يُعتقد أنه أكّال».', 'No inhibitor was injected and no corrosion coupons were used because the gas was “not believed to be corrosive”.') + '</li>' +
      '<li>' + tr('لم يُطلب فحص بالموجات فوق الصوتية للنقاط المنخفضة في الأجزاء غير القابلة للكشط.', 'Ultrasonic testing of low points in unpiggable sections was not required.') + '</li></ul>' +
      P('وخلص المجلس الوطني لسلامة النقل إلى أن السبب المحتمل هو «انخفاض كبير في سماكة جدار الأنبوب بسبب تآكل داخلي شديد» نتج عن إخفاق برنامج الشركة في منع التآكل الداخلي أو كشفه أو التحكم فيه، وأسهم فيه ضعف التفتيش الحكومي. واقترح مكتب سلامة خطوط الأنابيب غرامة مدنية قدرها ' + B('$2.525 million') + '. وبعد الحادثة فشل الخط نفسه في اختبار هيدروستاتيكي على بعد نحو ' + B('2,097 ft') + ' من موقع الانفجار، حيث وُجد تنقر في القاع ونقص في السماكة نحو ' + B('69%') + ' [1].',
        'The NTSB found the probable cause to be “a significant reduction in pipe wall thickness due to severe internal corrosion”, resulting from the company’s failure to prevent, detect or control internal corrosion, with ineffective federal inspection as a contributing factor. The Office of Pipeline Safety proposed a $2.525 million civil penalty. After the accident the same line failed a hydrostatic test about 2,097 ft downstream, where bottom pitting had reduced the wall by about 69 % [1].') + '</section>';

    /* 7 simulation of the case */
    const ci = cs.p;
    const srcRows = [['OD', '762 mm (30 in)', 'm'], [tr('سماكة الجدار', 'Wall thickness'), '8.51 mm (0.335 in)', 'm'], [tr('الرتبة', 'Grade'), 'X52 — SMYS 359 MPa', 'm'], [tr('ضغط التشغيل / MAOP', 'Operating / MAOP'), '4.65 / 5.77 MPa', 'm'],
      [tr('طول منطقة الضرر L', 'Damaged length L'), '6 528 mm', 'm'], [tr('العمر', 'Age'), '50 yr (1950–2000)', 'm'], ['pH', '6.4', 'm'], [tr('الكلوريد', 'Chloride'), '30 000 mg/L ' + tr('(قيمة مختارة ضمن المدى المُبلَّغ 50 – 400 000 ppm)', '(chosen within the reported 50 – 400 000 ppm range)'), 'a'],
      ['MIC', tr('مرتفع', 'High'), 'm'], [tr('الرواسب', 'Deposits'), tr('كثيفة', 'Heavy'), 'm'], [tr('ماء محتجز', 'Trapped water'), tr('نعم (منطقة منخفضة)', 'Yes (low point)'), 'm'], [tr('مثبط / كشط', 'Inhibitor / pigging'), tr('لا يوجد / غير قابل للكشط', 'none / unpiggable'), 'm'],
      [tr('درجة الحرارة', 'Temperature'), '30 °C', 'a'], ['pCO₂', '0.3 bar (≈ 0.65 mol% at 46.5 bar)', 'a'], ['pH₂S / O₂', '0', 'a'], ['ν, CoV', '0.6, 0.4', 'a']];
    html += '<section class="ar-pb">' + h2('s7', '7. محاكاة الحالة بنموذج PIT-X 3', '7. Simulating the case with PIT-X 3') +
      P('أُدخلت بيانات الحادثة المتاحة في التقرير الرسمي، وأُكملت البيانات غير المذكورة (درجة الحرارة وضغط ' + B('CO₂') + ' الجزئي) بافتراضات معقولة لخط نقل غاز، مع تمييز كل قيمة بمصدرها في الجدول ' + (tblN + 1) + '.',
        'The data available in the official report were entered, and missing data (temperature and CO₂ partial pressure) were completed with reasonable assumptions for a gas transmission line; each value is tagged by its source in Table ' + (tblN + 1) + '.') +
      tbl([tr('المدخل', 'Input'), tr('القيمة', 'Value'), tr('المصدر', 'Source')], srcRows.map((r) => [r[0], r[1], r[2] === 'm' ? T.m : T.a]), 'مدخلات محاكاة حالة كارلسباد ومصدر كل منها.', 'Inputs of the Carlsbad simulation and their source.') +
      fig(lineSVG({ xmax: cs.H, ymax: cp.wt * 1.08, xl: tr('Years in service', 'Years in service'), yl: 'Metal loss [mm]', bands: [{ x: cs.time, lo: cs.P10, hi: cs.P90, c: '#d97706' }],
        s: [{ n: 'Deepest pit P50', c: '#c2410c', x: cs.time, y: cs.P50, w: 2.6 }, { n: 'Uniform loss', c: '#64748b', x: cs.time, y: cs.unif, dash: '6 4', w: 1.5 }],
        h: [{ y: cp.wt, t: 'wall 8.51 mm', c: '#c0392b' }, { y: cp.wt * cs.life.dCrit, t: 'burst depth at 4.65 MPa (' + dCrit + ' %)', c: '#7c3aed' }],
        pts: [{ x: 50, y: 0.72 * cp.wt, c: '#0b2a4a', t: 'NTSB: 72 % at 50 yr' }], v: [{ x: 50, t: 'Aug 2000', c: '#0b2a4a' }] }),
        'أعمق حفرة (الوسيط ونطاق P10–P90) في حالة كارلسباد مقارنة بالقياس الفعلي.', 'Deepest pit (median and P10–P90 band) for the Carlsbad case against the field measurement.') +
      fig(lineSVG({ xmax: cs.H, ymax: Math.max(cs.Pf50[0], 6.5) * 1.05, xl: 'Years in service', yl: 'Pressure [MPa]', bands: [{ x: cs.time, lo: cs.Pf10, hi: cs.Pf90, c: '#0891b2' }],
        s: [{ n: 'Failure pressure Pf (B31G, P50)', c: '#0e7490', x: cs.time, y: cs.Pf50, w: 2.4 }],
        h: [{ y: 4.65, t: 'operating 4.65 MPa', c: '#d97706' }, { y: 5.77, t: 'MAOP 5.77 MPa', c: '#7c3aed' }],
        pts: [{ x: 50, y: 4.65, c: '#c0392b', t: 'rupture' }], v: [{ x: cs.life.burst, t: 'model Pf = Pop', c: '#c0392b' }] }),
        'تناقص ضغط الانهيار مع الزمن حتى يقل عن ضغط التشغيل.', 'Failure pressure falls with time until it drops below the operating pressure.') +
      tbl([tr('المؤشر', 'Indicator'), tr('المُقاس / المُبلَّغ', 'Observed'), tr('النموذج', 'Model'), tr('ملاحظة', 'Note')],
        [[tr('أقصى فقد للجدار بعد 50 سنة', 'Max wall loss at 50 yr'), '72 %', caseLoss + ' % (P10–P90 ' + f(CS.d10 / cp.wt * 100, 0) + '–' + f(CS.d90 / cp.wt * 100, 0) + ' %)', tr('فحص معايرة', 'calibration check')],
          [tr('موقع الضرر', 'Damage location'), tr('قاع الأنبوب فقط', 'bottom only'), tr('الساعة 4–8', '4–8 o’clock'), tr('اتفاق مستقل', 'independent agreement')],
          ['P<sub>f</sub> ' + tr('عند العمق المقاس', 'at measured depth'), tr('انفجر عند 4.65 MPa', 'burst at 4.65 MPa'), pfObs + ' MPa', tr('B31G يؤكد الانفجار', 'B31G confirms burst')],
          [tr('عمر الانفجار', 'Age at burst'), '50 yr', caseBurst + ' yr', tr('B31G محافظة', 'B31G is conservative')],
          [tr('معدل التنقر طويل الأمد', 'Long-term pitting rate'), '≈ ' + f(0.72 * 8.51 / 50, 3) + ' mm/yr', f(CS.pitRate, 3) + ' mm/yr', 'NACE: ' + CS.pitClass]],
        'مقارنة نتائج النموذج بملاحظات الحادثة.', 'Model results compared with the observations.') +
      P('تؤكد النتائج نقطتين مستقلتين عن المعايرة: الأولى أن ضغط الانهيار المحسوب بطريقة ' + B('B31G') + ' المعدلة عند العمق المقاس (' + B(pfObs + ' MPa') + ') أقل من ضغط التشغيل الفعلي، فالانفجار متوقع هندسياً؛ والثانية أن الضرر يتركز عند قاع منطقة منخفضة غير قابلة للكشط. أما أن النموذج يتنبأ بالانفجار عند نحو ' + B(caseBurst) + ' سنة بدلاً من ' + B('50') + ' فيعود إلى أن ' + B('B31G') + ' تفترض أن عمق أعمق حفرة يمتد على كامل طول المستعمرة ' + B('(0.85dL)') + '، وهذا محافظ لمستعمرة طولها ' + B('6.5 m') + ' ذات عمق غير منتظم؛ فالعمق الحرج المحسوب ' + B(dCrit + '%') + ' أقل من ' + B('72%') + '.',
        'Two results are independent of the calibration: first, the Modified B31G failure pressure at the measured depth (' + pfObs + ' MPa) is below the actual operating pressure, so the burst is predicted by mechanics; second, the damage concentrates at the bottom of an unpiggable low point. The model places Pf = Pop at about ' + caseBurst + ' years rather than 50 because B31G assumes the deepest pit extends over the whole colony length (0.85dL), which is conservative for a 6.5 m colony of irregular depth; the computed critical depth (' + dCrit + ' %) is below 72 %.') +
      h3('s71', '7.1 تحليل «ماذا لو»: هل كان يمكن منع الحادثة؟', '7.1 What-if: could the accident have been prevented?') +
      P('أُعيدت المحاكاة بنفس ظروف الحالة مع إضافة إجراءات الحماية واحداً تلو الآخر (الجدول ' + (tblN + 1) + ' والشكل ' + (figN + 1) + ').', 'The case was re-run with mitigation measures added one at a time (Table ' + (tblN + 1) + ' and Figure ' + (figN + 1) + ').') +
      tbl([tr('السيناريو', 'Scenario'), 'PF', tr('أعمق حفرة عند 50 سنة', 'Deepest pit at 50 yr') + ' [mm]', '% ' + tr('من الجدار', 'of wall'), 'P<sub>f</sub> [MPa]', tr('عمر الانفجار', 'Burst age') + ' [yr]'],
        D.what.map((w) => [tr(w.ar, w.en), f(w.PF, 2), f(w.d, 2), f(w.pct, 0), f(w.Pf, 2), yrs(w.burst, w.H)]), 'أثر إجراءات الحماية على حالة كارلسباد (ناتج النموذج).', 'Effect of mitigation on the Carlsbad case (model output).') +
      fig(barSVG(D.what.map((w, i) => ({ v: w.d, c: ['#c0392b', '#d97706', '#0891b2', '#7c3aed', '#059669'][i], l: ['As built', 'Pig|3 months', 'Biocide', 'Inhibitor|90×95 %', 'All|three'][i] })), 'Deepest pit at 50 yr [mm]', cp.wt), 'أعمق حفرة بعد 50 سنة لكل إجراء حماية.', 'Deepest pit after 50 years for each mitigation measure.') +
      P('يبيّن التحليل أن أي إجراء منفرد يؤخر الفشل، لكن الجمع بينها هو ما يُبقي الخط آمناً طوال عمره، لأن العوامل المسببة نفسها كانت متآزرة.', 'Each single measure delays failure, but only their combination keeps the line safe for its whole life, because the causes themselves acted together.') + '</section>';

    /* 8 live simulation */
    const sameCase = X.activePreset === 'carlsbad';
    html += '<section class="ar-pb">' + h2('s8', '8. نتائج المحاكاة الحيّة', '8. Live simulation results') + T.l +
      P(sameCase ? tr('المدخلات الحالية في المحاكي هي حالة كارلسباد نفسها.', 'The current simulator inputs are the Carlsbad case itself.') : tr('يعرض هذا القسم نتائج المدخلات الحالية في المحاكي، ويتغير تلقائياً عند تعديلها.', 'This section shows the results for the inputs currently in the simulator and updates when they change.')) +
      '<div class="ar-kv"><div><b>' + f(SL.d50, 2) + ' mm</b><span>' + tr('أعمق حفرة عند عمر الخدمة', 'Deepest pit at service age') + ' (' + f(SL.lossPct, 0) + ' %)</span></div><div><b>' + f(SL.Pf, 2) + ' MPa</b><span>' + tr('ضغط الانهيار', 'Failure pressure') + ' (P<sub>op</sub> ' + pL.Pop + ')</span></div><div><b>' + yrs(L.life.burst, L.H) + ' yr</b><span>' + tr('عمر الانفجار المتوقع', 'Predicted burst age') + '</span></div></div>' +
      tbl([tr('الكمية', 'Quantity'), tr('القيمة', 'Value')], [
        [tr('معدل CO₂ (غير مُخفَّف)', 'CO₂ rate (unmitigated)'), f(L.ch.Vco2, 3) + ' mm/yr'], [tr('المعدل العام بعد الحماية', 'General rate after mitigation'), f(L.ch.Vu, 3) + ' mm/yr (' + SL.uniClass + ')'],
        [tr('معامل التنقر', 'Pitting factor'), f(L.ch.PF, 2)], [tr('متوسط نمو الحفرة في السنة الأولى', 'Mean first-year pit growth'), f(L.ch.PR, 3) + ' mm'],
        [tr('معدل التنقر طويل الأمد', 'Long-term pitting rate'), f(SL.pitRate, 3) + ' mm/yr (' + SL.pitClass + ')'], ['ERF', f(SL.ERF, 2)],
        [tr('احتمال الانفجار عند عمر الخدمة', 'Burst probability at service age'), f(SL.POFb * 100, 0) + ' %'], [tr('أعمق حفرة على الخط كله (غمبل)', 'Deepest pit along the line (Gumbel)'), f(SL.line, 2) + ' mm (' + f(SL.linePct, 0) + ' %)'],
        [tr('النظام الكيميائي', 'Chemical regime'), L.ch.regime]], 'نتائج المدخلات الحالية.', 'Results for the current inputs.') +
      fig(lineSVG({ xmax: L.H, ymax: pL.wt * 1.08, xl: 'Years in service', yl: 'Metal loss [mm]', bands: [{ x: L.time, lo: L.P10, hi: L.P90, c: '#d97706' }],
        s: [{ n: 'Deepest pit P50', c: '#c2410c', x: L.time, y: L.P50 }, { n: 'Uniform', c: '#64748b', x: L.time, y: L.unif, dash: '6 4', w: 1.5 }],
        h: [{ y: pL.wt, t: 'wall', c: '#c0392b' }, { y: 0.8 * pL.wt, t: '80 %', c: '#d97706' }], v: [{ x: pL.tx, t: 'service age', c: '#0b2a4a' }] }),
        'تطور أعمق حفرة للمدخلات الحالية.', 'Evolution of the deepest pit for the current inputs.') +
      (D.shot ? fig('<img alt="3D view" src="' + D.shot + '">', 'لقطة من المشهد ثلاثي الأبعاد عند ' + B(f(D.tL, 1) + ' yr') + ' (هندسة توضيحية؛ الألوان تمثل نسبة فقد الجدار).', '3D snapshot at ' + f(D.tL, 1) + ' yr (schematic geometry; colour shows wall-loss fraction).') : '') + '</section>';

    /* 9 discussion */
    html += '<section class="ar-pb">' + h2('s9', '9. المناقشة وحدود النموذج', '9. Discussion and limitations') +
      '<ul><li>' + tr('المعايرة أُجريت على حالة واحدة؛ لذا فاتفاق العمق مع ' + B('72%') + ' ليس تحققاً مستقلاً. الاتفاقان المستقلان هما توقع الانفجار ميكانيكياً وموقع الضرر.', 'Calibration used one case, so the depth agreement with 72 % is not independent validation. The independent agreements are the mechanical burst prediction and the damage location.') + '</li>' +
      '<li>' + tr('أوزان معامل التنقر وحدود الأكسجين و' + B('H₂S') + ' و' + B('MIC') + ' افتراضات هندسية مبنية على اتجاهات منشورة، وليست ثوابت مقاسة.', 'Pitting-factor weights and the O₂, H₂S and MIC terms are engineering assumptions following published trends, not measured constants.') + '</li>' +
      '<li>' + tr('لم تُنمذج: التآكل بالتعرية، والتشقق الإجهادي، وتآكل أعلى الخط، وأنظمة الجريان متعددة الأطوار، وتغير التشغيل مع الزمن.', 'Not modelled: erosion-corrosion, stress-corrosion cracking, top-of-line corrosion, multiphase flow regimes, or operation that changes with time.') + '</li>' +
      '<li>' + tr('طريقة ' + B('B31G') + ' المعدلة محافظة للمستعمرات الطويلة؛ وطريقة ' + B('RSTRENG') + ' بملف العمق الفعلي تعطي ضغطاً أعلى وأقرب للواقع.', 'Modified B31G is conservative for long colonies; RSTRENG with the real depth profile gives a higher, more realistic pressure.') + '</li>' +
      '<li>' + tr('الهندسة ثلاثية الأبعاد توضيحية: سماكة الجدار وعرض الحفر مكبّران، أما نسبة العمق ومواقع الحفر فمن النموذج.', 'The 3D geometry is schematic: wall thickness and pit width are exaggerated; depth ratio and pit positions come from the model.') + '</li></ul>' + '</section>';

    /* 10 conclusions */
    html += h2('s10', '10. الخلاصة', '10. Conclusions') + '<ol>' +
      '<li>' + tr('التآكل النقري الداخلي يتطلب ماءً حراً، ويتركز عند قاع الأنبوب في المناطق المنخفضة والراكدة.', 'Internal pitting needs free water and concentrates at the pipe bottom in low, stagnant sections.') + '</li>' +
      '<li>' + tr('الخطر الحقيقي ينشأ من تآزر الكلوريد والرواسب والبكتيريا وغياب الحماية، لا من عامل منفرد.', 'The real hazard comes from chloride, deposits, bacteria and missing mitigation acting together, not from a single factor.') + '</li>' +
      '<li>' + tr('في حالة كارلسباد قدّر النموذج فقداً أقصى ' + B(caseLoss + '%') + ' بعد ' + B('50') + ' سنة (المقاس ' + B('72%') + ')، وأكدت ' + B('B31G') + ' أن الجدار المُضعَف ينفجر عند ضغط التشغيل العادي قبل أن تنفذ أي حفرة.', 'For Carlsbad the model gave ' + caseLoss + ' % maximum loss after 50 years (measured 72 %), and B31G confirmed that the weakened wall bursts at normal operating pressure before any pit leaks.') + '</li>' +
      '<li>' + tr('الجمع بين الكشط والمبيد الحيوي والمثبط كان سيخفض أعمق حفرة إلى نحو ' + B(f(allW.pct, 0) + '%') + ' من الجدار.', 'Pigging, biocide and inhibitor combined would have limited the deepest pit to about ' + f(allW.pct, 0) + ' % of the wall.') + '</li>' +
      '<li>' + tr('تقييم السلامة يجب أن يعتمد على المقاومة المتبقية (ضغط الانهيار) والإحصاء الاحتمالي للحفر، لا على متوسط فقد السماكة.', 'Integrity assessment must rely on remaining strength (burst pressure) and pit statistics, not on average thickness loss.') + '</li></ol>';

    /* 11 recommendations */
    html += h2('s11', '11. التوصيات', '11. Recommendations') + '<ul>' +
      '<li>' + tr('حصر المناطق المنخفضة والمصائد والأرجل الميتة، وفحصها دورياً بالموجات فوق الصوتية أو الفحص الداخلي الذكي (ILI).', 'Map low points, drips and dead legs and inspect them periodically by ultrasonic testing or in-line inspection (ILI).') + '</li>' +
      '<li>' + tr('تعديل الأقسام غير القابلة للكشط، وتشغيل كاشطات تنظيف منتظمة لإزالة الماء والرواسب.', 'Modify unpiggable sections and run cleaning pigs regularly to remove water and solids.') + '</li>' +
      '<li>' + tr('برنامج مراقبة: قسائم ومجسات تآكل، وتحليل دوري للسوائل والرواسب (كلوريد، pH، عدّ بكتيري).', 'A monitoring programme: coupons and probes, and regular analysis of liquids and deposits (chloride, pH, bacterial counts).') + '</li>' +
      '<li>' + tr('حقن مثبط تآكل بتوافر مرتفع (> ' + B('95%') + ')، ومبيد حيوي عند اكتشاف ' + B('SRB/APB') + '.', 'Inject corrosion inhibitor at high availability (> 95 %) and biocide when SRB/APB are detected.') + '</li>' +
      '<li>' + tr('تجفيف الغاز والتحكم في جودة الغاز الوارد من الموردين.', 'Dehydrate the gas and control the quality of gas received from suppliers.') + '</li>' +
      '<li>' + tr('تقييم العيوب المكتشفة بطرق المقاومة المتبقية (' + B('B31G / RSTRENG') + ') وتحديد فترات إعادة الفحص بناءً على معدل النمو المقاس.', 'Assess detected defects with remaining-strength methods (B31G / RSTRENG) and set re-inspection intervals from measured growth rates.') + '</li></ul>';

    /* references */
    html += '<section class="ar-pb">' + h2('ref', 'المراجع', 'References') + '<ol class="ar-refs">' +
      '<li>National Transportation Safety Board (2003). <i>Natural Gas Pipeline Rupture and Fire Near Carlsbad, New Mexico, August 19, 2000</i>. Pipeline Accident Report NTSB/PAR-03/01. Washington, DC: NTSB.</li>' +
      '<li>Papavinasam, S. (2014). <i>Corrosion Control in the Oil and Gas Industry</i>. Oxford: Gulf Professional Publishing (Elsevier).</li></ol>' +
      '<p class="ar-note">' + tr('الطرق القياسية المذكورة بالاسم (' + B('ASME B31G') + ' المعدلة، وفئات ' + B('NACE SP0775') + '، ومعادلات دي فارد) معروفة في الصناعة ومستخدمة هنا بصيغتها المنشورة.', 'Standard methods named in the text (Modified ASME B31G, NACE SP0775 categories, de Waard equations) are industry methods used here in their published form.') + '</p></section>';
    html += '</div></article>';
    return html;
  }

  function toolbar() {
    const ar = lang === 'ar';
    return '<div class="ar-toolbar" role="toolbar" aria-label="' + (ar ? 'أدوات التقرير' : 'Report controls') + '"' + (ar ? ' dir="rtl"' : '') + '>' +
      '<button type="button" id="ar-close">' + (ar ? '✕ العودة إلى المحاكي' : '✕ Back to simulator') + '</button>' +
      '<select id="ar-jump" aria-label="' + (ar ? 'انتقل إلى قسم' : 'Jump to section') + '"></select>' +
      '<div class="ar-lang" role="group" aria-label="Language"><button type="button" data-l="ar" lang="ar" aria-pressed="' + ar + '">العربية</button><button type="button" data-l="en" aria-pressed="' + !ar + '">English</button></div>' +
      '<button type="button" class="ar-pr" id="ar-print">' + (ar ? 'طباعة / حفظ PDF' : 'Print / save PDF') + '</button></div>';
  }
  function render() {
    const y = root.scrollTop;
    root.innerHTML = toolbar() + build();
    const heads = Array.prototype.slice.call(root.querySelectorAll('[data-toc]'));
    root.querySelector('#ar-toc').innerHTML = heads.map((h) => '<a href="#' + h.id + '" class="' + (h.dataset.toc === '3' ? 'l3' : '') + '">' + h.textContent + '</a>').join('');
    const jump = root.querySelector('#ar-jump');
    jump.innerHTML = '<option value="">' + (lang === 'ar' ? 'انتقل إلى…' : 'Jump to…') + '</option>' + heads.filter((h) => h.dataset.toc !== '3').map((h) => '<option value="' + h.id + '">' + esc(h.textContent) + '</option>').join('');
    jump.onchange = () => { const t = document.getElementById(jump.value); if (t) t.scrollIntoView({ behavior: 'smooth' }); };
    root.querySelectorAll('.ar-toc a').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); const t = document.getElementById(a.getAttribute('href').slice(1)); if (t) t.scrollIntoView({ behavior: 'smooth' }); }));
    root.querySelector('#ar-close').onclick = close;
    root.querySelector('#ar-print').onclick = () => { document.body.classList.add('printing-report'); try { window.print(); } catch (e) {} setTimeout(() => document.body.classList.remove('printing-report'), 800); };
    root.querySelectorAll('.ar-lang button').forEach((b) => { b.onclick = () => { lang = b.dataset.l; render(); root.scrollTop = 0; }; });
    root.scrollTop = y;
  }
  function open(from) {
    opener = from || document.activeElement;
    root.hidden = false;
    document.body.style.overflow = 'hidden';
    inerted = Array.prototype.slice.call(document.body.children).filter((el) => el !== root && el.tagName !== 'SCRIPT' && !el.inert);
    inerted.forEach((el) => { el.inert = true; });
    render();
    root.scrollTop = 0;
    root.querySelector('#ar-close').focus();
  }
  function close() {
    root.hidden = true; root.innerHTML = '';
    document.body.style.overflow = '';
    inerted.forEach((el) => { el.inert = false; }); inerted = [];
    if (opener && opener.focus) opener.focus();
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) close(); });
  window.addEventListener('afterprint', () => document.body.classList.remove('printing-report'));
  window.REPORT = { open, close, isOpen: () => !root.hidden, refresh: () => { if (!root.hidden) render(); } };
})();
