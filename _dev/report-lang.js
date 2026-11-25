const TAGS={en:{f:'<span class="ar-tag f">CASE-STUDY ASSUMPTION</span>',l:'<span class="ar-tag l">LIVE SIMULATION</span>',m:'<span class="ar-tag m">MODEL-DERIVED</span>'},
  ar:{f:'<span class="ar-tag f">فرضية دراسة الحالة</span>',l:'<span class="ar-tag l">محاكاة حيّة</span>',m:'<span class="ar-tag m">مشتق من النموذج</span>'}};
let TAG=TAGS.en;
/* ---- bilingual report state (the simulation UI itself always stays English) ---- */
let lang='en',pickerOpen=false,closing=false,swapping=false,picking=false;
const Lx=s=>`<bdi dir="ltr">${s}</bdi>`;
const STA={Idle:'خامل',Ready:'جاهز',Running:'قيد التشغيل',Paused:'متوقف مؤقتاً',Complete:'مكتمل','Through-wall':'ثقب نافذ'};
const LANG={
en:{fig:'Figure',tbl:'Table',ref:'Reference case study',liveL:'Live simulation',xa:'Exposure time [years]',sRef:'Reference',sLive:'Live',
  t4:'Reference case study versus current live PIT-X simulation',
  h4:'<th>Quantity</th><th>Reference case</th><th>Live simulation</th><th>Type</th>',
  lb:{cl:'Chloride, mg/L',T:'Temperature, °C',pH:'pH',o2:'Dissolved O₂, mg/L',tx:'Exposure time, yr',w0:'Initial wall, mm',d0:'Initial pit depth, mm',K:'Growth coefficient K, mm·yr<sup>−n</sup>',fd:'Final pit depth, mm',rw:'Remaining wall, mm',mr:'Mean growth rate, mm/yr',er:'Modeled rate at end of exposure, mm/yr'},
  cur:(t,s)=>'Pit depth at current simulation time (t = '+t.toFixed(2)+' yr, status: '+esc(s)+')',
  same:'The live inputs currently equal the reference case, so both columns agree.',
  diff:'The live inputs differ from the reference case; the reference column remains fixed.',
  t5:'Scenario comparison (reference, live inputs, and any scenarios saved in PIT-X)',
  h5:'<th>Scenario</th><th>Cl⁻ mg/L</th><th>T °C</th><th>pH</th><th>O₂ mg/L</th><th>Time yr</th><th>Pit depth mm</th><th>Remaining wall mm</th><th>Mean rate mm/yr</th>',
  f4a:'Final pit depth by scenario',f4y:'Final pit depth [mm]',f4c:'Scenario comparison of final modeled pit depth (values from the PIT-X model).',
  c1:['Pit depth vs. exposure time (reference case; live curve dashed when inputs differ)','Pit depth [mm]'],
  c2:['Remaining wall thickness vs. exposure time','Remaining wall [mm]'],
  c3:['Modeled corrosion rate (dd/dt) vs. exposure time','Modeled rate [mm/yr]'],
  jump:'Jump to section…',dlg:'Academic report: Pitting Corrosion in Oil and Gas Pipelines',
  pb:'Printing is blocked here — open the page in its own tab',pw:'If nothing opens, open the page in its own tab, then print',
  tb:'Report controls',close:'✕ RETURN TO SIMULATION',jumpA:'Jump to section',lgA:'Report language',print:'PRINT / SAVE REPORT AS PDF'},
ar:{fig:'الشكل',tbl:'الجدول',ref:'حالة الدراسة المرجعية',liveL:'المحاكاة الحيّة',xa:'زمن التعرّض [years]',sRef:'المرجعية',sLive:'الحيّة',
  t4:'حالة الدراسة المرجعية مقابل محاكاة PIT-X الحيّة الحالية',
  h4:'<th>الكمية</th><th>الحالة المرجعية</th><th>المحاكاة الحيّة</th><th>النوع</th>',
  lb:{cl:'الكلوريد، '+Lx('mg/L'),T:'درجة الحرارة، '+Lx('°C'),pH:'الأس الهيدروجيني '+Lx('pH'),o2:'الأكسجين المذاب، '+Lx('mg/L'),tx:'زمن التعرّض، '+Lx('yr'),w0:'سماكة الجدار الابتدائية، '+Lx('mm'),d0:'عمق الحفرة الابتدائي، '+Lx('mm'),K:'معامل النمو '+Lx('K')+'، '+Lx('mm·yr<sup>−n</sup>'),fd:'عمق الحفرة النهائي، '+Lx('mm'),rw:'سماكة الجدار المتبقية، '+Lx('mm'),mr:'متوسط معدل النمو، '+Lx('mm/yr'),er:'المعدل المنمذج عند نهاية التعرّض، '+Lx('mm/yr')},
  cur:(t,s)=>'عمق الحفرة عند زمن المحاكاة الحالي ('+Lx('t = '+t.toFixed(2)+' yr')+'، الحالة: '+esc(STA[s]||s)+')',
  same:'تساوي مدخلات المحاكاة الحيّة حالياً الحالة المرجعية، ولذلك يتطابق العمودان.',
  diff:'تختلف مدخلات المحاكاة الحيّة عن الحالة المرجعية؛ ويبقى عمود الحالة المرجعية ثابتاً.',
  t5:'مقارنة السيناريوهات (الحالة المرجعية والمدخلات الحيّة وأي سيناريوهات محفوظة في PIT-X)',
  h5:'<th>السيناريو</th><th>'+Lx('Cl⁻ mg/L')+'</th><th>'+Lx('T °C')+'</th><th>'+Lx('pH')+'</th><th>'+Lx('O₂ mg/L')+'</th><th>الزمن '+Lx('yr')+'</th><th>عمق الحفرة '+Lx('mm')+'</th><th>الجدار المتبقي '+Lx('mm')+'</th><th>متوسط المعدل '+Lx('mm/yr')+'</th>',
  f4a:'عمق الحفرة النهائي بحسب السيناريو',f4y:'عمق الحفرة النهائي [mm]',f4c:'مقارنة السيناريوهات من حيث عمق الحفرة النهائي المنمذج (القيم من نموذج PIT-X).',
  c1:['عمق الحفرة مقابل زمن التعرّض (الحالة المرجعية؛ ويظهر منحنى المحاكاة الحيّة متقطعاً عند اختلاف المدخلات)','عمق الحفرة [mm]'],
  c2:['سماكة الجدار المتبقية مقابل زمن التعرّض','الجدار المتبقي [mm]'],
  c3:['معدل التآكل المنمذج (dd/dt) مقابل زمن التعرّض','المعدل المنمذج [mm/yr]'],
  jump:'انتقل إلى القسم…',dlg:'تقرير أكاديمي: التآكل النقري في خطوط أنابيب النفط والغاز',
  pb:'الطباعة محظورة هنا — افتح الصفحة في تبويب مستقل',pw:'إن لم يحدث شيء، افتح الصفحة في تبويب مستقل ثم اطبع',
  tb:'أدوات التقرير',close:'✕ العودة إلى المحاكاة',jumpA:'الانتقال إلى قسم',lgA:'لغة التقرير',print:'طباعة / حفظ التقرير بصيغة PDF'}
};
let T=LANG.en;
