(function(){
'use strict';
const REF={cl:20000,T:40,pH:7,o2:4,tx:10,w0:12.7,d0:0.2};
const root=document.getElementById('ar-root');if(!root)return;
const f2=v=>v.toFixed(2),f3=v=>v.toFixed(3);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let lastFocus=null,timer=null,lastSig='',inerted=[],built=false;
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
const setL=l=>{lang=l;T=LANG[l];TAG=TAGS[l]};
function toolbar(l){const a=l==='ar',s=LANG[l];
  return `<div class="ar-toolbar" role="toolbar" aria-label="${s.tb}"${a?' dir="rtl"':''}><button type="button" id="ar-close">${s.close}</button><select id="ar-jump" aria-label="${s.jumpA}"></select><div class="ar-lang" role="group" aria-label="${s.lgA}"><button type="button" id="ar-l-ar" data-l="ar" lang="ar" aria-pressed="${a}">العربية</button><button type="button" id="ar-l-en" data-l="en" lang="en" aria-pressed="${!a}">English</button></div><button type="button" class="ar-pr" id="ar-print">${s.print}</button></div>`}
function wire(){
  document.getElementById('ar-close').onclick=close;
  document.getElementById('ar-print').onclick=()=>{try{window.print()}catch(e){toast(T.pb)}if(window.self!==window.top)toast(T.pw)};
  root.querySelectorAll('.ar-lang button').forEach(b=>b.onclick=()=>setLang(b.dataset.l));
}
const same=(a,b)=>['cl','T','pH','o2','tx','w0','d0'].every(k=>Math.abs(a[k]-b[k])<1e-9);
const mean=(p)=>(dAt(p,p.tx)-p.d0)/p.tx;

function chart(title,yl,fn,y0max,fig){
  const W=620,H=290,m={l:52,r:14,t:14,b:42};
  const S=[{n:T.ref,c:'#0b2a4a',pts:Array.from({length:41},(_,i)=>[REF.tx*i/40,fn(REF,REF.tx*i/40)])}];
  if(!same(P,REF))S.push({n:T.liveL,c:'#d97706',dash:1,pts:Array.from({length:41},(_,i)=>[P.tx*i/40,fn(P,P.tx*i/40)])});
  let x1=0,y1=y0max||0;S.forEach(s=>s.pts.forEach(q=>{x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1])}));y1=(y1||1)*1.08;
  const X=v=>m.l+v/x1*(W-m.l-m.r),Y=v=>H-m.b-v/y1*(H-m.t-m.b);let g='';
  for(let i=0;i<=5;i++){const yv=y1*i/5,xv=x1*i/5;g+=`<line x1="${m.l}" x2="${W-m.r}" y1="${Y(yv)}" y2="${Y(yv)}" stroke="#ccd3dd"/><text x="${m.l-6}" y="${Y(yv)+4}" text-anchor="end">${yv.toFixed(2)}</text><text x="${X(xv)}" y="${H-m.b+15}" text-anchor="middle">${xv.toFixed(1)}</text>`}
  S.forEach((s,i)=>{g+=`<polyline fill="none" stroke="${s.c}" stroke-width="2.2" ${s.dash?'stroke-dasharray="6 4"':''} points="${s.pts.map(q=>X(q[0]).toFixed(1)+','+Y(q[1]).toFixed(1)).join(' ')}"/><text x="${W-m.r-4}" y="${m.t+8+i*14}" text-anchor="end" style="fill:${s.c}">${s.n}</text>`});
  g+=`<line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${H-m.b}" stroke="#555"/><line x1="${m.l}" x2="${W-m.r}" y1="${H-m.b}" y2="${H-m.b}" stroke="#555"/><text x="${(W+m.l)/2}" y="${H-6}" text-anchor="middle">${T.xa}</text><text transform="translate(12 ${H/2}) rotate(-90)" text-anchor="middle">${yl}</text>`;
  return `<figure class="ar-fig"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}</svg><figcaption class="ar-cap" data-kind="fig">${T.fig} ${fig}. ${title}</figcaption></figure>`;
}
function scenItems(){return[{n:T.sRef,p:REF},{n:T.sLive,p:P}].concat((typeof SC!=='undefined'?SC:[]).map(s=>({n:s.name,p:s.p})))}
function scenHTML(){
  const it=scenItems().map(x=>({...x,d:dAt(x.p,x.p.tx)}));
  const rows=it.map(r=>`<tr><td>${esc(r.n)}</td><td>${r.p.cl}</td><td>${r.p.T}</td><td>${r.p.pH}</td><td>${r.p.o2}</td><td>${r.p.tx}</td><td>${f2(r.d)}</td><td>${f2(r.p.w0-r.d)}</td><td>${f3(mean(r.p))}</td></tr>`).join('');
  const W=620,H=260,mx=Math.max(...it.map(r=>r.d),.01)*1.15,bw=Math.min(70,(W-80)/it.length-12),cols=['#0b2a4a','#d97706','#0891b2','#7c3aed','#059669','#be185d','#65a30d','#b45309'];let g='<line x1="50" x2="610" y1="220" y2="220" stroke="#555"/>';
  it.forEach((r,i)=>{const x=60+i*((W-80)/it.length),h=r.d/mx*190;g+=`<rect x="${x}" y="${220-h}" width="${bw}" height="${h}" fill="${cols[i%8]}"/><text x="${x+bw/2}" y="${214-h}" text-anchor="middle">${f2(r.d)}</text><text x="${x+bw/2}" y="238" text-anchor="middle">${esc(r.n.slice(0,12))}</text>`});
  return `<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">${T.tbl} 5. ${T.t5} — ${TAG.m}</div><div class="ar-scroll"><table><thead><tr>${T.h5}</tr></thead><tbody>${rows}</tbody></table></div></div>
  <figure class="ar-fig"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(T.f4a)}">${g}<text x="12" y="${H/2}" transform="rotate(-90 12 ${H/2})" text-anchor="middle">${T.f4y}</text></svg><figcaption class="ar-cap" data-kind="fig">${T.fig} 4. ${T.f4c}</figcaption></figure>`;
}
function liveHTML(){
  const d=dAt(P,P.tx),dc=dAt(P,tc),dr=dAt(REF,REF.tx),k=Kf(P),kr=Kf(REF);
  const r=(a,b,c,t)=>`<tr><td>${a}</td><td>${b}</td><td>${c}</td><td>${t}</td></tr>`;
  const b=T.lb,F=TAG.f+' / '+TAG.l;
  return `<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">${T.tbl} 4. ${T.t4}</div><div class="ar-scroll"><table><thead><tr>${T.h4}</tr></thead><tbody>
${r(b.cl,REF.cl,P.cl,F)}${r(b.T,REF.T,P.T,F)}${r(b.pH,REF.pH,P.pH,F)}${r(b.o2,REF.o2,P.o2,F)}${r(b.tx,REF.tx,P.tx,F)}${r(b.w0,REF.w0,P.w0,F)}${r(b.d0,REF.d0,P.d0,F)}
${r(b.K,f3(kr),f3(k),TAG.m)}${r(b.fd,f2(dr),f2(d),TAG.m)}${r(b.rw,f2(REF.w0-dr),f2(P.w0-d),TAG.m)}${r(b.mr,f3(mean(REF)),f3(mean(P)),TAG.m)}${r(b.er,f3(rAt(REF,REF.tx)),f3(rAt(P,P.tx)),TAG.m)}
${r(T.cur(tc,st),'—',f2(dc),TAG.l)}</tbody></table></div></div>
<p class="ar-note">${same(P,REF)?T.same:T.diff}</p>`;
}
function buildAr(){
  const logo=document.getElementById('logo');
  const L=Lx;
  const eq=(s,rtl)=>`<div class="ar-eq" dir="${rtl?'rtl':'ltr'}">${s}</div>`;
  const dr=dAt(REF,REF.tx),rem=REF.w0-dr;
  const reproduce=`${f2(REF.w0)} − ${f2(dr)} = ${f2(rem)} mm`;
  const html=`${toolbar('ar')}
<article class="ar-doc" lang="ar" dir="rtl" id="ar-top">
<section class="ar-cover" aria-label="صفحة الغلاف"><div><img id="ar-logo" alt="شعار كلية هندسة النفط والغاز" src="${logo?logo.src:''}"><div class="ar-inst" style="margin-top:10px">جامعة الزاوية<small>كلية هندسة النفط والغاز</small><small>قسم هندسة النفط</small></div><div class="ar-rule"></div></div>
<div><h1 class="ar-title" id="ar-h1">التآكل النقري في خطوط أنابيب النفط والغاز</h1><p class="ar-subt" style="text-align:center">الآلية وسلوك النمو والمخاطر الهندسية والمحاكاة التفاعلية باستخدام ${L('PIT-X')}</p><div class="ar-rule"></div></div>
<dl class="ar-id"><dt>إعداد:</dt><dd>أنس عبد الحكيم المساوي ${L('(Anas Abdel Hakim Al-Misaawi)')}</dd><dt>رقم قيد الطالب:</dt><dd>${L('2317201480')}</dd><dt>المشرفة:</dt><dd>أ. لطفية حدّود ${L('(Lotfia Haddoud)')}</dd><dt>القسم:</dt><dd>قسم هندسة النفط</dd><dt>الكلية:</dt><dd>كلية هندسة النفط والغاز</dd><dt>الجامعة:</dt><dd>جامعة الزاوية</dd><dt>المقرر:</dt><dd>هندسة التآكل</dd><dt>الفصل الدراسي:</dt><dd>خريف ${L('2026')}</dd></dl></section>
<div class="ar-body">
<section class="ar-front"><h2 data-toc="الملخص" id="ar-abs">الملخص</h2>
<p>التآكل النقري (${L('Pitting Corrosion')}) شكل موضعي من أشكال التآكل، تخترق فيه تجاويف صغيرة ومعزولة المعدن بينما يبقى معظم السطح دون تأثير يُذكر. وتبرز أهميته في خطوط أنابيب النفط والغاز لأن فتحة سطحية صغيرة قد تخفي اختراقاً عميقاً، وقد تؤدي إلى حدوث تسرب قبل أن يظهر فقدان السماكة العام. ويستعرض هذا التقرير الآلية الكهروكيميائية — انهيار الغشاء الواقي، وتكوّن المناطق المصعدية والمهبطية، وذوبان المعدن، والتحلل المائي، وهجرة أيونات الكلوريد، والنمو ذاتي التحفيز — ويطبّقها على دراسة حالة هندسية لخط أنابيب من النوع ${L('API 5L X65')} في بيئة غنية بالكلوريد (${L('20,000 mg/L')} من ${L('Cl⁻')}، و${L('40 °C')}، و${L('pH 7.0')}، و${L('4 mg/L')} من الأكسجين المذاب، ولمدة 10 سنوات، وعمق ابتدائي للحفرة ${L('0.2 mm')}). وتُستكشف دراسة الحالة باستخدام ${L('PIT-X')}، وهي محاكاة تعليمية تفاعلية تستند إلى علاقة القوة ${L('d(t) = d₀ + K·tⁿ')}. وفي ظل هذه الفرضيات يعطي نموذج ${L('PIT-X')} الحالي عمقاً نهائياً للحفرة مقداره ${L(f2(dr)+' mm')} وسماكة جدار متبقية مقدارها ${L(f2(rem)+' mm')} من أصل ${L('12.7 mm')}. وهذه المخرجات نواتج نموذج وليست قياسات تجريبية أو ميدانية؛ فالنموذج غير معايَر تجريبياً، ولا يجوز استخدامه في قرارات سلامة خطوط الأنابيب أو تقييم صلاحيتها للخدمة.</p>
<p><b>الكلمات المفتاحية:</b> التآكل النقري، التآكل الموضعي، أيونات الكلوريد، ${L('API 5L X65')}، سلامة خطوط الأنابيب، محاكاة ${L('PIT-X')}.</p></section>
<section class="ar-front"><h2 data-toc="جدول المحتويات" id="ar-tocH">جدول المحتويات</h2><nav class="ar-toc" id="ar-toc" aria-label="جدول المحتويات"></nav><h2 data-toc="قائمة الأشكال" id="ar-lofH">قائمة الأشكال</h2><nav class="ar-toc" id="ar-lof"></nav><h2 data-toc="قائمة الجداول" id="ar-lotH">قائمة الجداول</h2><nav class="ar-toc" id="ar-lot"></nav></section>
<section class="ar-pb"><h2 data-toc="1. المقدمة" id="ar-s1">1. المقدمة</h2>
<p>يمثّل التآكل تهديداً مستمراً في صناعة البترول، إذ تجمع منظومات الإنتاج والتجميع والنقل بين الفولاذ الكربوني والماء والغازات الذائبة والأملاح. ومن بين أشكاله يستحق التآكل الموضعي اهتماماً خاصاً: فالفقد في المعدن يتركّز في مواضع قليلة، ومن ثمّ قد يكون متوسط فقد المعدن صغيراً بينما يكون الاختراق الموضعي كبيراً.</p>
<p>وفي إدارة سلامة خطوط الأنابيب تبرز أهمية التآكل النقري لأنه قد يخفّض سماكة الجدار الموضعية بسرعة أكبر مما تشير إليه تقديرات التآكل المنتظم، وقد ينتهي بثقب نافذ عبر الجدار. ويشرح هذا التقرير الآلية، ويطبّقها على دراسة حالة محددة، ويستخدم المحاكاة التعليمية ${L('PIT-X')} لاستكشاف كيفية تأثير ظروف التشغيل في نمو الحفرة المنمذج.</p>
<h2 data-toc="2. تعريف التآكل النقري وخصائصه" id="ar-s2">2. تعريف التآكل النقري وخصائصه</h2>
<p>التآكل النقري عملية تآكل موضعي تُنتج تجاويف (حفراً) في سطح المعدن. وغالباً ما تكون الحفر صغيرة عند السطح، وقد تكون مغطاة بنواتج التآكل، ويمكن أن يكون عمقها أكبر من عرضها.</p>
<p>في التآكل المنتظم يتوزع فقد المعدن على السطح المعرَّض ويمكن تقديره من متوسط النقص في السماكة. أما في التآكل النقري فتكون المساحة المصعدية صغيرة جداً قياساً بالمساحة المهبطية، ولذلك قد يفوق معدل الاختراق الموضعي المعدل المتوسط بكثير. وعليه يمكن لفتحة صغيرة أن تُخفي اختراقاً كبيراً، ويكون الخطر الرئيس هو ثقب جدار الأنبوب، ما يسبب تسرب المائع الذي يحتويه.</p>
<h2 data-toc="3. التآكل النقري في صناعة النفط والغاز" id="ar-s3">3. التآكل النقري في صناعة النفط والغاز</h2>
<p><b>خلفية عامة.</b> المياه المصاحبة للإنتاج مالحة في الغالب، ومن المعروف على نطاق واسع أن أيونات الكلوريد تُسهم في الانهيار الموضعي للأغشية الواقية. وتعتمد الفولاذات المقاومة للصدأ على غشاء خامل رقيق يبدأ انهياره الموضعي بفعل الكلوريد تكوّن الحفر. أما خطوط أنابيب الفولاذ الكربوني فلا تعتمد على غشاء خامل متين بالطريقة نفسها، لكنها قد تتعرض مع ذلك لهجوم موضعي تحت الرواسب أو القشور أو الأغشية غير المنتظمة. ويدعم الأكسجين المذاب التفاعل المهبطي؛ وترفع درجة الحرارة عموماً سرعة التفاعلات لكنها تؤثر أيضاً في ذوبانية الأكسجين؛ أما ${L('CO₂')} و${L('H₂S')}، عند وجودهما، فيُدخلان آليات تآكل إضافية تقع خارج نطاق هذا التقرير.</p>
<p><b>فرضيات دراسة الحالة.</b> تتناول دراسة الحالة خط أنابيب من الفولاذ الكربوني (${L('API 5L X65')}) فقط، في ماء متعادل (${L('pH 7.0')}) غني بالكلوريد ويحتوي على الأكسجين عند ${L('40 °C')}. ولا يشمل النموذج ${L('CO₂')} و${L('H₂S')} والجريان والقشور والمثبطات والنشاط الميكروبي والإجهاد.</p>
<h2 data-toc="4. الآلية الكهروكيميائية للتآكل النقري" id="ar-s4">4. الآلية الكهروكيميائية للتآكل النقري</h2>
<h3 data-toc="4.1 انهيار الغشاء الخامل" id="ar-s41">4.1 انهيار الغشاء الخامل</h3><p>تُزعزع الأيونات العدوانية، مثل الكلوريد، استقرار الغشاء السطحي الواقي موضعياً عند النقاط الضعيفة (الشوائب أو العيوب أو الرواسب)، فيتعرض المعدن العاري للإلكتروليت.</p>
<h3 data-toc="4.2 تكوّن الخلايا الكهروكيميائية الموضعية" id="ar-s42">4.2 تكوّن الخلايا الكهروكيميائية الموضعية</h3><p>يصبح الموضع المكشوف مصعداً (أنوداً) صغيراً، بينما يعمل السطح المحيط المغطى بالغشاء كمهبط (كاثود) كبير. وتتدفق الإلكترونات عبر المعدن ويتدفق التيار الأيوني عبر الإلكتروليت، فتكتمل الخلية.</p>
<h3 data-toc="4.3 الذوبان المصعدي" id="ar-s43">4.3 الذوبان المصعدي</h3><p>داخل الحفرة يذوب الحديد:</p>${eq('Fe → Fe²⁺ + 2e⁻')}
<h3 data-toc="4.4 التفاعل المهبطي" id="ar-s44">4.4 التفاعل المهبطي</h3><p>في الماء المتعادل أو القلوي الحاوي على الأكسجين تُستهلك الإلكترونات على السطح المحيط باختزال الأكسجين:</p>${eq('O₂ + 2H₂O + 4e⁻ → 4OH⁻')}
<h3 data-toc="4.5 التحلل المائي والتحمّض الموضعي" id="ar-s45">4.5 التحلل المائي والتحمّض الموضعي</h3><p>تتحلل أيونات المعدن الذائبة مائياً، فتُحرِّر أيونات الهيدروجين وتخفض ${L('pH')} الموضعي داخل الحفرة:</p>${eq('Fe²⁺ + 2H₂O → Fe(OH)₂ + 2H⁺')}
<h3 data-toc="4.6 هجرة أيونات الكلوريد" id="ar-s46">4.6 هجرة أيونات الكلوريد</h3><p>تُوازَن الشحنة الموجبة الزائدة في الحفرة بهجرة أيونات الكلوريد سالبة الشحنة إليها، ما يحافظ على التعادل الكهربائي ويركّز محلولاً كلوريدياً حمضياً عدوانياً.</p>
<h3 data-toc="4.7 نمو الحفرة ذاتي التحفيز" id="ar-s47">4.7 نمو الحفرة ذاتي التحفيز</h3><p>متى تشكّلت هذه الكيمياء الموضعية أمكنها أن تُديم نفسها: فالذوبان يُنتج الحموضة ويجذب الكلوريد، ما يُبقي الحفرة نشطة ويتيح لها التعمّق، حتى عندما تكون البيئة الكلية قريبة من التعادل. وهذه العملية انتشار كهروكيميائي تدريجي وليست حدثاً انفجارياً.</p>
<h2 data-toc="5. دراسة حالة هندسية — خط أنابيب API 5L X65" id="ar-s5">5. دراسة حالة هندسية — خط أنابيب ${L('API 5L X65')}</h2>
<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">الجدول 1. فرضيات دراسة الحالة — ${TAG.f}</div><div class="ar-scroll"><table><thead><tr><th>المتغيّر</th><th>القيمة</th></tr></thead><tbody><tr><td>مادة خط الأنابيب</td><td>${L('API 5L X65')}</td></tr><tr><td>السماكة الاسمية للجدار</td><td>${L('12.7 mm')}</td></tr><tr><td>تركيز الكلوريد</td><td>${L('20,000 mg/L')}</td></tr><tr><td>درجة الحرارة</td><td>${L('40 °C')}</td></tr><tr><td>الأس الهيدروجيني ${L('(pH)')}</td><td>${L('7.0')}</td></tr><tr><td>الأكسجين المذاب</td><td>${L('4 mg/L')}</td></tr><tr><td>مدة التعرّض</td><td>10 سنوات</td></tr><tr><td>عمق الحفرة الابتدائي</td><td>${L('0.2 mm')}</td></tr></tbody></table></div></div>
<p>يعطي السيناريو المرجعي، الذي جرى تقييمه بنموذج ${L('PIT-X')} الحالي، النتائج الآتية.</p>
<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">الجدول 2. نتائج السيناريو المرجعي — ${TAG.m}</div><div class="ar-scroll"><table><thead><tr><th>الكمية</th><th>القيمة</th></tr></thead><tbody><tr><td>معامل النمو ${L('K')}</td><td>${L(f3(Kf(REF))+' mm·yr<sup>−0.5</sup>')}</td></tr><tr><td>عمق الحفرة النهائي</td><td>${L(f2(dr)+' mm')}</td></tr><tr><td>سماكة الجدار المتبقية</td><td>${L(f2(rem)+' mm')}</td></tr></tbody></table></div></div>
${eq('سماكة الجدار المتبقية = سماكة الجدار الابتدائية − عمق الحفرة',true)}${eq(reproduce)}
<p class="ar-note"><b>النزاهة العلمية.</b> هذه القيم مخرجات نموذج ${L('PIT-X')} الحالي في ظل الفرضيات المذكورة. وهي ليست قياسات مُتحقَّقاً منها تجريبياً، ولا بيانات ميدانية صناعية مُصادَقاً عليها بصورة مستقلة، ولا يُدَّعى وجود سجلات فحص أو نتائج مخبرية أو وقائع فشل.</p>
<h2 data-toc="6. النموذج الرياضي ومنهجية المحاكاة" id="ar-s6">6. النموذج الرياضي ومنهجية المحاكاة</h2>
<p>يمثّل ${L('PIT-X')} عمق الحفرة بعلاقة قوة:</p>${eq('d(t) = d₀ + K × tⁿ')}
<p>حيث ${L('d(t)')} عمق الحفرة عند الزمن ${L('t')}، و${L('d₀')} عمق الحفرة الابتدائي، و${L('K')} معامل النمو، و${L('t')} زمن التعرّض، و${L('n')} أُسّ النمو. وتتحدد سماكة الجدار المتبقية بعمق الحفرة:</p>${eq('w<sub>rem</sub> = max(0, w₀ − d)')}
<p>وفي الشيفرة المصدرية لـ ${L('PIT-X')} يكون ${L('K')} حاصل ضرب ثابت معايرة وأربعة عوامل عديمة الأبعاد:</p>${eq('K = K₀ · f<sub>Cl</sub> · f<sub>T</sub> · f<sub>pH</sub> · f<sub>O₂</sub>')}
<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">الجدول 3. ثوابت النموذج وعوامله كما هي منفَّذة في ${L('PIT-X')} — ${TAG.m}</div><div class="ar-scroll"><table><thead><tr><th>الحد</th><th>العبارة / القيمة</th></tr></thead><tbody><tr><td>${L('K₀')} (عامل المعايرة)</td><td>${L(K0+' mm·yr<sup>−n</sup>')}</td></tr><tr><td>${L('n')} (الأُسّ المفترض)</td><td>${L(String(N))}</td></tr><tr><td>${L('E<sub>a</sub>')} (طاقة التنشيط الظاهرية المفترضة)</td><td>${L(EA+' kJ/mol')}</td></tr><tr><td>${L('f<sub>Cl</sub>')}</td><td>${L('(C / 20000)<sup>0.35</sup>')}</td></tr><tr><td>${L('f<sub>T</sub>')}</td><td>${L('exp[ E<sub>a</sub>/R · (1/298.15 − 1/T<sub>K</sub>) ]')}</td></tr><tr><td>${L('f<sub>pH</sub>')}</td><td>${L('1 + 0.25(7 − pH)')} عندما ${L('pH &lt; 7')}<br>${L('1')} عندما ${L('7 ≤ pH ≤ 9')}<br>${L('1/[1 + 0.4(pH − 9)]')} عندما ${L('pH &gt; 9')}</td></tr><tr><td>${L('f<sub>O₂</sub>')}</td><td>${L('0.2 + 0.8·√(c<sub>O₂</sub>/8)')}</td></tr></tbody></table></div></div>
