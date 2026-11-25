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
<p>ويُحسب المعدل المنمذج من ${L('dd/dt = n·K·t<sup>n−1</sup>')}، مع تثبيت حدٍّ أدنى للزمن ${L('t')} مقداره ${L('0.05 yr')}. والمعاملات افتراضات تعليمية، وعامل المعايرة توضيحي؛ وهي غير مضبوطة بالتجارب. والنموذج أداة تعليمية مبسّطة، وليس طريقة تنبؤ صناعية مُصادَقاً عليها.</p>
<h2 data-toc="7. تكامل المحاكاة التفاعلية PIT-X" id="ar-s7">7. تكامل المحاكاة التفاعلية ${L('PIT-X')}</h2>
<p>يوفّر ${L('PIT-X')} تمثيلاً ثلاثي الأبعاد لخط الأنابيب مع منظر مقطعي للحفرة، وظروف تشغيل قابلة للتعديل (تركيز الكلوريد، ودرجة الحرارة، و${L('pH')}، والأكسجين المذاب، وزمن التعرّض، وسماكة الجدار، وعمق الحفرة الابتدائي)، ويعرض عمق الحفرة وسماكة الجدار المتبقية ومعدل التآكل المنمذج. كما يدعم مقارنة السيناريوهات وتحليل حساسية بتغيير معامل واحد في كل مرة بمقدار ${L('±20 %')}. وهذا يتيح للقارئ تغيير شرط واحد في كل مرة ومراقبة استجابة النموذج.</p>
<p>لم تُضمَّن لقطات شاشة للعرض ثلاثي الأبعاد، لأن لوحة ${L('WebGL')} لا يمكن التقاطها هنا من دون خطر تغيير المحاكاة. وتُرسَم جميع الأشكال في هذا التقرير مباشرة من دوال نموذج ${L('PIT-X')}.</p>
<h2 data-toc="8. النتائج والمناقشة الهندسية" id="ar-s8">8. النتائج والمناقشة الهندسية</h2>
<p>بالنسبة للسيناريو المرجعي يعطي النموذج عمق حفرة مقداره ${L(f2(dr)+' mm')} بعد ${REF.tx} سنوات، أي نحو ${L((dr/REF.w0*100).toFixed(0)+' %')} من الجدار، مع بقاء ${L(f2(rem)+' mm')}. وبما أن ${L('d')} تتناسب مع ${L('t<sup>0.5</sup>')}، فإن النمو المنمذج يتباطأ مع الزمن (الأشكال 1–3). وفي النموذج يؤدي ارتفاع الكلوريد وارتفاع درجة الحرارة وارتفاع الأكسجين المذاب وانخفاض ${L('pH')} (دون 7) إلى زيادة ${L('K')}، وتعمل العوامل بصورة ضربية؛ وهذا يعكس فرضيات النموذج لا سلوكاً مقيساً.</p>
<div id="ar-charts"></div>
<h3 data-toc="8.1 نتائج المحاكاة الحيّة الحالية" id="ar-s81">8.1 نتائج المحاكاة الحيّة الحالية</h3>
<p>يميّز الجدول أدناه بين الحالة المرجعية الثابتة والمدخلات الحالية في ${L('PIT-X')}، ويتحدّث تلقائياً من النموذج القائم دون تغيير المحاكاة.</p>
<div id="ar-live"></div>
<h3 data-toc="8.2 مقارنة السيناريوهات" id="ar-s82">8.2 مقارنة السيناريوهات</h3><div id="ar-scen"></div>
<h2 data-toc="9. الانعكاسات الهندسية وسلامة خطوط الأنابيب" id="ar-s9">9. الانعكاسات الهندسية وسلامة خطوط الأنابيب</h2>
<p>قد يتسبب الاختراق الموضعي للجدار في تسرب قليل الإنذار، ولذلك لا تكفي معدلات التآكل المتوسطة وحدها لتقييم سلامة خطوط الأنابيب. وتجمع إدارة السلامة العملية عادةً بين الفحص والمراقبة، والحد من التآكل (مثل الطلاءات والمثبطات والتحكم في البيئة)، واختيار المواد المناسبة. وتُعد معايير مثل ${L('ASTM G46')} لتقييم الحفر و${L('ASME B31G')} لتقييم الأنابيب المتآكلة ذات صلة بهذه التقييمات.</p>
<p class="ar-note">استنتاجات هذا التقرير تعليمية. وهي ليست توصيات تصميمية، وأي قرار فعلي بشأن خط أنابيب يتطلب بيانات مقيسة وتقييماً هندسياً مؤهلاً.</p>
<h2 data-toc="10. حدود النموذج" id="ar-s10">10. حدود النموذج</h2>
<p>${L('PIT-X')} محاكاة تعليمية. وأُسُّه وطاقة التنشيط فيه وصيغ عوامله افتراضات، وعامل المعايرة فيه توضيحي. ولا يُدَّعى أي تحقق تجريبي. وإلى جانب التأثيرات المستبعدة في القسم 3 (الجريان والقشور والمثبطات و${L('CO₂/H₂S')} والنشاط الميكروبي والإجهاد)، يُغفل النموذج إعادة الخمول (إعادة التخميل) وإحصاءات كثافة الحفر، ولذلك لا يستطيع التنبؤ بالعمر الخدمي الفعلي لخطوط الأنابيب.</p>
<h2 data-toc="11. الخاتمة" id="ar-s11">11. الخاتمة</h2>
<p>يحكم التآكل النقري عمليات كهروكيميائية موضعية يمكنها أن تُديم نفسها وتُركّز الضرر في مواضع صغيرة. وفي ظل الفرضيات المذكورة يعطي نموذج ${L('PIT-X')} عمق حفرة مقداره ${L(f2(dr)+' mm')} وسماكة جدار متبقية مقدارها ${L(f2(rem)+' mm')} لحالة ${L('X65')}. ويوضح ذلك الآلية وتأثير ظروف التشغيل، لكنه نتيجة منمذجة لم تُثبَّت دقتها تجريبياً.</p>
</section></div></article>`;
  root.innerHTML=html;built=true;wire();
}
function setLang(l){
  if(l===lang||swapping||closing||!root.classList.contains('ar-on'))return;
  swapping=true;root.classList.add('ar-swap');
  setTimeout(()=>{
    try{
      if(root.classList.contains('ar-on')){
        setL(l);build();dyn(true);root.scrollTop=0;
        root.setAttribute('aria-label',T.dlg);
        const b=document.getElementById('ar-l-'+l);if(b)b.focus({preventScroll:true});
      }
    }finally{root.classList.remove('ar-swap');swapping=false}
  },170);
}
/* ---- language selection screen ---- */
const lg=document.createElement('div');
lg.id='lg-root';lg.setAttribute('role','dialog');lg.setAttribute('aria-modal','true');lg.setAttribute('aria-labelledby','lg-title');
lg.innerHTML=`<div class="lg-bg"></div><div class="lg-grid"></div>
<button type="button" class="lg-x" id="lg-x" aria-label="Back to simulation — العودة إلى المحاكاة"><span aria-hidden="true">✕</span><span class="lg-xt">BACK TO SIMULATION</span></button>
<div class="lg-wrap">
<div class="lg-globe" aria-hidden="true"><svg viewBox="0 0 140 140"><defs><radialGradient id="lg-g1" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#2dd4f0" stop-opacity=".55"/><stop offset=".55" stop-color="#0b4a80" stop-opacity=".6"/><stop offset="1" stop-color="#06203a" stop-opacity=".92"/></radialGradient><clipPath id="lg-clip"><circle cx="70" cy="70" r="50"/></clipPath></defs>
<circle cx="70" cy="70" r="62" fill="none" stroke="#22d3ee" stroke-opacity=".28" stroke-dasharray="2 6"/>
<circle cx="70" cy="70" r="50" fill="url(#lg-g1)" stroke="#67e8f9" stroke-opacity=".85" stroke-width="1.4"/>
<g clip-path="url(#lg-clip)" fill="none" stroke="#a5f3fc" stroke-opacity=".55" stroke-width="1"><ellipse class="lg-mer" cx="70" cy="70" rx="50" ry="50"/><ellipse class="lg-mer" cx="70" cy="70" rx="50" ry="50" style="animation-delay:-2s"/><ellipse class="lg-mer" cx="70" cy="70" rx="50" ry="50" style="animation-delay:-4s"/><path d="M20 70H120"/><path d="M24 48Q70 58 116 48"/><path d="M24 92Q70 82 116 92"/><path d="M36 30Q70 38 104 30"/><path d="M36 110Q70 102 104 110"/></g>
<g class="lg-b1"><circle cx="118" cy="34" r="15" fill="#0a2a4d" stroke="#67e8f9" stroke-width="1.2"/><text x="118" y="41" text-anchor="middle" font-size="19" fill="#e6fbff" font-family="Tahoma,'Segoe UI',sans-serif">ع</text></g>
<g class="lg-b2"><circle cx="22" cy="106" r="15" fill="#0a2a4d" stroke="#67e8f9" stroke-width="1.2"/><text x="22" y="112" text-anchor="middle" font-size="17" font-weight="700" fill="#e6fbff" font-family="Georgia,serif">A</text></g></svg></div>
<p class="lg-eyebrow">PIT-X · ACADEMIC REPORT</p>
<h2 class="lg-h" id="lg-title"><span>Select Report Language</span><span class="lg-ar" lang="ar" dir="rtl">اختر لغة التقرير</span></h2>
<p class="lg-sub">Pitting Corrosion in Oil and Gas Pipelines<br><bdi lang="ar" dir="rtl">التآكل النقري في خطوط أنابيب النفط والغاز</bdi></p>
<div class="lg-cards">
<button type="button" class="lg-card lg-card-ar" data-l="ar" lang="ar" dir="rtl"><span class="lg-glyph" aria-hidden="true">ع</span><h3 class="lg-t">التقرير باللغة العربية</h3><p class="lg-d">ترجمة أكاديمية كاملة للتقرير، بتخطيط من اليمين إلى اليسار، مع بقاء المعادلات والرموز والوحدات كما هي.</p><span class="lg-chips"><span class="lg-chip">RTL</span><span class="lg-chip">11 قسماً</span><span class="lg-chip">5 جداول</span><span class="lg-chip">4 أشكال</span></span><span class="lg-go"><span>فتح التقرير</span><i aria-hidden="true">←</i></span></button>
<button type="button" class="lg-card lg-card-en" data-l="en" lang="en" dir="ltr"><span class="lg-glyph" aria-hidden="true">Aa</span><h3 class="lg-t">ENGLISH REPORT</h3><p class="lg-d">The original academic report with its equations, tables and live simulation-linked charts, in a left-to-right layout.</p><span class="lg-chips"><span class="lg-chip">LTR</span><span class="lg-chip">11 sections</span><span class="lg-chip">5 tables</span><span class="lg-chip">4 figures</span></span><span class="lg-go"><span>OPEN REPORT</span><i aria-hidden="true">→</i></span></button>
</div>
<p class="lg-foot">The PIT-X simulation interface stays in English · <bdi lang="ar" dir="rtl">تبقى واجهة المحاكاة بالإنجليزية</bdi></p>
</div>`;
document.body.appendChild(lg);
function lock(){[...document.body.children].forEach(c=>{if(c!==root&&c!==lg&&c.tagName!=='SCRIPT'&&!c.inert){c.inert=true;inerted.push(c)}})}
function unlock(){inerted.forEach(c=>{c.inert=false});inerted=[]}
function openPicker(){
  if(pickerOpen||picking||closing||root.classList.contains('ar-on'))return;
  lastFocus=document.activeElement;lock();pickerOpen=true;
  lg.classList.remove('lg-out','lg-pick');lg.querySelectorAll('.lg-card').forEach(c=>c.classList.remove('lg-sel'));
  lg.classList.add('lg-on');lg.scrollTop=0;
  setTimeout(()=>{const c=lg.querySelector('.lg-card');if(c&&pickerOpen)c.focus({preventScroll:true})},80);
}
function hidePicker(){
  pickerOpen=false;lg.classList.add('lg-out');
  setTimeout(()=>{lg.classList.remove('lg-on','lg-out','lg-pick')},290);
}
function closePicker(){
  if(!pickerOpen||picking)return;
  hidePicker();unlock();
  const f=lastFocus;lastFocus=null;if(f&&f.focus)try{f.focus()}catch(e){}
}
function choose(l){
  if(!pickerOpen||picking)return;
  picking=true;lg.classList.add('lg-pick');
  lg.querySelectorAll('.lg-card').forEach(c=>c.classList.toggle('lg-sel',c.dataset.l===l));
  setTimeout(()=>{
    try{const origin=lastFocus;setL(l);hidePicker();lastFocus=origin;open()}finally{picking=false}
  },340);
}
lg.querySelectorAll('.lg-card').forEach(c=>c.addEventListener('click',()=>choose(c.dataset.l)));
document.getElementById('lg-x').addEventListener('click',closePicker);
lg.addEventListener('click',e=>{if(e.target===lg||e.target.classList.contains('lg-wrap'))closePicker()});
function build(){
  if(lang==='ar')return buildAr();
  const logo=document.getElementById('logo');
  const eq=(s)=>`<div class="ar-eq">${s}</div>`;
  const reproduce=`${f2(REF.w0)} − ${f2(dAt(REF,REF.tx))} = ${f2(REF.w0-dAt(REF,REF.tx))} mm`;
  const html=`${toolbar('en')}
<article class="ar-doc" lang="en" id="ar-top">
<section class="ar-cover" aria-label="Cover page"><div><img id="ar-logo" alt="College of Petroleum and Gas Engineering logo" src="${logo?logo.src:''}"><div class="ar-inst" style="margin-top:10px">University of Zawia<small>College of Petroleum and Gas Engineering</small><small>Department of Petroleum Engineering</small></div><div class="ar-rule"></div></div>
<div><h1 class="ar-title" id="ar-h1">PITTING CORROSION IN OIL AND GAS PIPELINES</h1><p class="ar-subt" style="text-align:center">Mechanism, Growth Behavior, Engineering Risks, and Interactive Simulation Using PIT-X</p><div class="ar-rule"></div></div>
<dl class="ar-id"><dt>Prepared by:</dt><dd>Anas Abdel Hakim Al-Misaawi</dd><dt>Student Registration Number:</dt><dd>2317201480</dd><dt>Supervisor:</dt><dd>Ms. Lotfia Haddoud</dd><dt>Department:</dt><dd>Department of Petroleum Engineering</dd><dt>College:</dt><dd>College of Petroleum and Gas Engineering</dd><dt>University:</dt><dd>University of Zawia</dd><dt>Course:</dt><dd>Corrosion Engineering</dd><dt>Academic Semester:</dt><dd>Fall 2026</dd></dl></section>
<div class="ar-body">
<section class="ar-front"><h2 data-toc="Abstract" id="ar-abs">Abstract</h2>
<p>Pitting corrosion is a localized form of attack in which small, isolated cavities penetrate a metal while most of the surface remains largely unaffected. In oil and gas pipelines this is significant because a small surface opening can conceal deep penetration and may lead to leakage before general wall loss becomes apparent. The report reviews the electrochemical mechanism—breakdown of the protective film, formation of anodic and cathodic regions, metal dissolution, hydrolysis, chloride migration, and autocatalytic growth—and applies it to an engineering case study of an API 5L X65 pipeline in a chloride-rich environment (20,000 mg/L Cl⁻, 40 °C, pH 7.0, 4 mg/L dissolved O₂, 10 years, initial pit depth 0.2 mm). The case study is explored with PIT-X, an interactive educational simulation based on the power-law relation d(t) = d₀ + K·tⁿ. Under these assumptions the current PIT-X model gives a final pit depth of ${f2(dAt(REF,REF.tx))} mm and a remaining wall thickness of ${f2(REF.w0-dAt(REF,REF.tx))} mm from 12.7 mm. These are model outputs, not experimental or field measurements; the model is uncalibrated against experiments and must not be used for integrity or fitness-for-service decisions.</p>
<p><b>Keywords:</b> Pitting Corrosion, Localized Corrosion, Chloride Ions, API 5L X65, Pipeline Integrity, PIT-X Simulation.</p></section>
<section class="ar-front"><h2 data-toc="Table of Contents" id="ar-tocH">Table of Contents</h2><nav class="ar-toc" id="ar-toc" aria-label="Table of contents"></nav><h2 data-toc="List of Figures" id="ar-lofH">List of Figures</h2><nav class="ar-toc" id="ar-lof"></nav><h2 data-toc="List of Tables" id="ar-lotH">List of Tables</h2><nav class="ar-toc" id="ar-lot"></nav></section>
<section class="ar-pb"><h2 data-toc="1. Introduction" id="ar-s1">1. Introduction</h2>
<p>Corrosion is a persistent threat in the petroleum industry because production, gathering, and transport systems combine carbon steel, water, dissolved gases, and salts. Of the forms it takes, localized corrosion deserves special attention: material loss is concentrated at a few sites, so the average metal loss can be small while local penetration is large.</p>
<p>For pipeline integrity management, pitting is important because it can reduce the local wall thickness faster than uniform corrosion estimates suggest and can end in through-wall perforation. This report explains the mechanism, applies it to a defined case study, and uses the PIT-X educational simulation to explore how operating conditions influence modeled pit growth.</p>
<h2 data-toc="2. Definition and Characteristics of Pitting Corrosion" id="ar-s2">2. Definition and Characteristics of Pitting Corrosion</h2>
<p>Pitting corrosion is a localized corrosion process that produces cavities (pits) in a metal surface. Pits are often small at the surface, may be covered by corrosion products, and can be deeper than they are wide.</p>
<p>In uniform corrosion, metal loss is spread over the exposed surface and can be estimated from average thickness reduction. In pitting, the anodic area is very small relative to the cathodic area, so the local penetration rate can greatly exceed the average rate. A small opening can therefore conceal substantial penetration, and the main hazard is perforation of the pipe wall, which causes leakage of the contained fluid.</p>
<h2 data-toc="3. Pitting Corrosion in the Oil and Gas Industry" id="ar-s3">3. Pitting Corrosion in the Oil and Gas Industry</h2>
<p><b>General background.</b> Produced water is commonly saline, and chloride ions are widely recognized as promoting localized breakdown of protective films. Stainless steels depend on a thin passive film whose local breakdown by chloride initiates pits. Carbon steel pipelines do not rely on a robust passive film in the same way but can still suffer localized attack under deposits, scale, or non-uniform films. Dissolved oxygen supports the cathodic reaction; temperature generally accelerates kinetics but also affects oxygen solubility; and CO₂ and H₂S, where present, introduce additional corrosion mechanisms that are outside the scope of this report.</p>
<p><b>Assumptions of this case study.</b> The case study considers only a carbon-steel (API 5L X65) line in a neutral (pH 7.0), chloride-rich, oxygen-containing water at 40 °C. CO₂, H₂S, flow, scale, inhibitors, microbial activity, and stress are not modeled.</p>
<h2 data-toc="4. Electrochemical Mechanism of Pitting Corrosion" id="ar-s4">4. Electrochemical Mechanism of Pitting Corrosion</h2>
<h3 data-toc="4.1 Passive Film Breakdown" id="ar-s41">4.1 Passive Film Breakdown</h3><p>Aggressive ions such as chloride locally destabilize the protective surface film at weak points (inclusions, defects, or deposits), exposing bare metal to the electrolyte.</p>
<h3 data-toc="4.2 Formation of Local Electrochemical Cells" id="ar-s42">4.2 Formation of Local Electrochemical Cells</h3><p>The exposed site becomes a small anode, while the surrounding film-covered surface acts as a large cathode. Electrons flow through the metal and ionic current flows through the electrolyte, completing the cell.</p>
<h3 data-toc="4.3 Anodic Dissolution" id="ar-s43">4.3 Anodic Dissolution</h3><p>Inside the pit, iron dissolves:</p>${eq('Fe → Fe²⁺ + 2e⁻')}
<h3 data-toc="4.4 Cathodic Reaction" id="ar-s44">4.4 Cathodic Reaction</h3><p>In neutral or alkaline, oxygen-containing water the electrons are consumed on the surrounding surface by oxygen reduction:</p>${eq('O₂ + 2H₂O + 4e⁻ → 4OH⁻')}
<h3 data-toc="4.5 Hydrolysis and Local Acidification" id="ar-s45">4.5 Hydrolysis and Local Acidification</h3><p>Dissolved metal ions hydrolyze, releasing hydrogen ions and lowering the local pH inside the pit:</p>${eq('Fe²⁺ + 2H₂O → Fe(OH)₂ + 2H⁺')}
<h3 data-toc="4.6 Chloride Migration" id="ar-s46">4.6 Chloride Migration</h3><p>The excess positive charge in the pit is balanced by migration of negatively charged chloride ions into it, maintaining electroneutrality and concentrating an aggressive acidic chloride solution.</p>
<h3 data-toc="4.7 Autocatalytic Pit Growth" id="ar-s47">4.7 Autocatalytic Pit Growth</h3><p>Once this local chemistry is established it can sustain itself: dissolution produces acidity and attracts chloride, which keeps the pit active and allows it to deepen, even when the bulk environment is near neutral. The process is gradual electrochemical propagation, not an explosive event.</p>
<h2 data-toc="5. Engineering Case Study — API 5L X65 Pipeline" id="ar-s5">5. Engineering Case Study — API 5L X65 Pipeline</h2>
<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">Table 1. Case-study assumptions — ${TAG.f}</div><div class="ar-scroll"><table><thead><tr><th>Parameter</th><th>Value</th></tr></thead><tbody><tr><td>Pipeline material</td><td>API 5L X65</td></tr><tr><td>Nominal wall thickness</td><td>12.7 mm</td></tr><tr><td>Chloride concentration</td><td>20,000 mg/L</td></tr><tr><td>Temperature</td><td>40 °C</td></tr><tr><td>pH</td><td>7.0</td></tr><tr><td>Dissolved oxygen</td><td>4 mg/L</td></tr><tr><td>Exposure period</td><td>10 years</td></tr><tr><td>Initial pit depth</td><td>0.2 mm</td></tr></tbody></table></div></div>
<p>The reference scenario evaluated with the current PIT-X model gives the following results.</p>
<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">Table 2. Reference scenario results — ${TAG.m}</div><div class="ar-scroll"><table><thead><tr><th>Quantity</th><th>Value</th></tr></thead><tbody><tr><td>Growth coefficient K</td><td>${f3(Kf(REF))} mm·yr<sup>−0.5</sup></td></tr><tr><td>Final pit depth</td><td>${f2(dAt(REF,REF.tx))} mm</td></tr><tr><td>Remaining wall thickness</td><td>${f2(REF.w0-dAt(REF,REF.tx))} mm</td></tr></tbody></table></div></div>
${eq('Remaining Wall Thickness = Initial Wall Thickness − Pit Depth')}${eq(reproduce)}
<p class="ar-note"><b>Scientific integrity.</b> These values are outputs of the current PIT-X model under the stated assumptions. They are not experimentally verified measurements or independently validated industrial field data, and no inspection records, laboratory results, or failure events are claimed.</p>
<h2 data-toc="6. Mathematical Model and Simulation Methodology" id="ar-s6">6. Mathematical Model and Simulation Methodology</h2>
<p>PIT-X represents pit depth by a power law:</p>${eq('d(t) = d₀ + K × tⁿ')}
<p>where d(t) is the pit depth at time t, d₀ the initial pit depth, K the growth coefficient, t the exposure time, and n the growth exponent. The remaining wall thickness is limited by the pit:</p>${eq('w<sub>rem</sub> = max(0, w₀ − d)')}
<p>In the PIT-X source code, K is the product of a calibration constant and four dimensionless factors:</p>${eq('K = K₀ · f<sub>Cl</sub> · f<sub>T</sub> · f<sub>pH</sub> · f<sub>O₂</sub>')}
<div class="ar-tblw"><div class="ar-cap" data-kind="tbl">Table 3. Model constants and factors as implemented in PIT-X — ${TAG.m}</div><div class="ar-scroll"><table><thead><tr><th>Term</th><th>Expression / value</th></tr></thead><tbody><tr><td>K₀ (calibration factor)</td><td>${K0} mm·yr<sup>−n</sup></td></tr><tr><td>n (assumed exponent)</td><td>${N}</td></tr><tr><td>E<sub>a</sub> (assumed apparent activation energy)</td><td>${EA} kJ/mol</td></tr><tr><td>f<sub>Cl</sub></td><td>(C / 20000)<sup>0.35</sup></td></tr><tr><td>f<sub>T</sub></td><td>exp[ E<sub>a</sub>/R · (1/298.15 − 1/T<sub>K</sub>) ]</td></tr><tr><td>f<sub>pH</sub></td><td>1 + 0.25(7 − pH) for pH &lt; 7; 1 for 7 ≤ pH ≤ 9; 1/[1 + 0.4(pH − 9)] for pH &gt; 9</td></tr><tr><td>f<sub>O₂</sub></td><td>0.2 + 0.8·√(c<sub>O₂</sub>/8)</td></tr></tbody></table></div></div>
<p>The modeled rate is dd/dt = n·K·t<sup>n−1</sup>, with t floored at 0.05 yr. The coefficients are teaching assumptions and the calibration factor is illustrative; they are not fitted to experiments. The model is a simplified educational tool, not a validated industrial prediction method.</p>
<h2 data-toc="7. PIT-X Interactive Simulation Integration" id="ar-s7">7. PIT-X Interactive Simulation Integration</h2>
<p>PIT-X provides a 3D pipeline visualization with a cutaway view of the pit, adjustable operating conditions (chloride concentration, temperature, pH, dissolved oxygen, exposure time, wall thickness, and initial pit depth), and reported pit depth, remaining wall thickness, and modeled corrosion rate. It also supports scenario comparison and a ±20 % one-parameter sensitivity analysis. This lets the reader change one condition at a time and observe the model response.</p>
<p>No screenshots of the 3D view are embedded, because the WebGL canvas cannot be captured here without risk of altering the simulation. All figures in this report are drawn directly from the PIT-X model functions.</p>
<h2 data-toc="8. Results and Engineering Discussion" id="ar-s8">8. Results and Engineering Discussion</h2>
<p>For the reference scenario the model gives a pit depth of ${f2(dAt(REF,REF.tx))} mm after ${REF.tx} years, about ${(dAt(REF,REF.tx)/REF.w0*100).toFixed(0)} % of the wall, with ${f2(REF.w0-dAt(REF,REF.tx))} mm remaining. Because d is proportional to t<sup>0.5</sup>, the modeled growth decelerates with time (Figures 1–3). In the model, higher chloride, higher temperature, higher dissolved oxygen, and lower pH (below 7) increase K, and the factors act multiplicatively; this reflects the model's assumptions, not measured behavior.</p>
<div id="ar-charts"></div>
<h3 data-toc="8.1 Current Live Simulation Results" id="ar-s81">8.1 Current Live Simulation Results</h3>
<p>The table below distinguishes the fixed reference case from the current PIT-X inputs and updates from the existing model without altering the simulation.</p>
<div id="ar-live"></div>
<h3 data-toc="8.2 Scenario Comparison" id="ar-s82">8.2 Scenario Comparison</h3><div id="ar-scen"></div>
<h2 data-toc="9. Engineering Implications and Pipeline Integrity" id="ar-s9">9. Engineering Implications and Pipeline Integrity</h2>
<p>Localized wall penetration can cause leakage with little warning, so average corrosion rates alone are insufficient for pipeline integrity assessment. Practical integrity management typically combines inspection and monitoring, corrosion mitigation (for example coatings, inhibitors, and control of the environment), and appropriate material selection. Standards such as ASTM G46 for evaluating pits and ASME B31G for assessing corroded pipe are relevant to such assessments.</p>
<p class="ar-note">The conclusions of this report are educational. They are not design recommendations, and any real pipeline decision requires measured data and qualified engineering assessment.</p>
<h2 data-toc="10. Limitations of the Model" id="ar-s10">10. Limitations of the Model</h2>
<p>PIT-X is an educational simulation. Its exponent, activation energy, and factor forms are assumptions, and its calibration factor is illustrative. No experimental validation is claimed. Beyond the effects excluded in Section 3 (flow, scale, inhibitors, CO₂/H₂S, microbial activity, and stress), it omits repassivation and pit-density statistics, and therefore cannot predict real pipeline service life.</p>
<h2 data-toc="11. Conclusion" id="ar-s11">11. Conclusion</h2>
<p>Pitting is governed by local electrochemical processes that can sustain themselves and concentrate damage at small sites. Under the stated assumptions the PIT-X model gives ${f2(dAt(REF,REF.tx))} mm of pit depth and ${f2(REF.w0-dAt(REF,REF.tx))} mm of remaining wall for the X65 case. This illustrates the mechanism and the influence of operating conditions, but it is a modeled result whose accuracy has not been experimentally established.</p>
</section></div></article>`;
  root.innerHTML=html;built=true;wire();
}
function dyn(force){
  const sig=JSON.stringify([P,tc,st,(typeof SC!=='undefined'?SC.map(s=>[s.name,s.p]):[])]);
  if(force||sig!==lastSig){lastSig=sig;
    document.getElementById('ar-charts').innerHTML=chart(T.c1[0],T.c1[1],dAt,0,1)+chart(T.c2[0],T.c2[1],(p,t)=>p.w0-dAt(p,t),REF.w0*1.05,2)+chart(T.c3[0],T.c3[1],rAt,0,3);
    document.getElementById('ar-scen').innerHTML=scenHTML();
    document.getElementById('ar-live').innerHTML=liveHTML();
    if(force)fill();}
}
function fill(){
  const hs=[...root.querySelectorAll('[data-toc]')];
  const tt=(sel,arr,kind)=>{document.getElementById(sel).innerHTML='<ol>'+arr.map(a=>`<li><a href="#${a.id}" data-j="${a.id}">${esc(a.t)}</a></li>`).join('')+'</ol>'};
  const toc=hs.filter(h=>!/^(Table of|List of|جدول المحتويات|قائمة)/.test(h.dataset.toc)).map(h=>({id:h.id,t:h.dataset.toc,sub:h.tagName==='H3'}));
  document.getElementById('ar-toc').innerHTML='<ol>'+toc.map(a=>`<li style="margin-${lang==='ar'?'right':'left'}:${a.sub?22:0}px"><a href="#${a.id}" data-j="${a.id}">${esc(a.t)}</a></li>`).join('')+'</ol>';
  [['ar-lof','fig'],['ar-lot','tbl']].forEach(([id,k])=>{const caps=[...root.querySelectorAll('.ar-cap[data-kind="'+k+'"]')];caps.forEach((c,i)=>{if(!c.id)c.id='ar-'+k+i});document.getElementById(id).innerHTML='<ol>'+caps.map(c=>`<li><a href="#${c.id}" data-j="${c.id}">${esc(c.textContent.replace(/ — (CASE|LIVE|MODEL|فرضية|محاكاة|مشتق).*$/,''))}</a></li>`).join('')+'</ol>'});
  const sel=document.getElementById('ar-jump');sel.innerHTML='<option value="">'+T.jump+'</option>'+toc.map(a=>`<option value="${a.id}">${esc(a.t)}</option>`).join('');
  sel.onchange=()=>{const e=document.getElementById(sel.value);if(e)e.scrollIntoView({behavior:'smooth',block:'start'});sel.value=''};
  root.querySelectorAll('[data-j]').forEach(a=>a.onclick=ev=>{ev.preventDefault();const e=document.getElementById(a.dataset.j);if(e)e.scrollIntoView({behavior:'smooth',block:'start'})});
}
function open(){
  if(!lastFocus)lastFocus=document.activeElement;
  build();dyn(true);lock();
  root.classList.remove('ar-out','ar-swap');root.classList.add('ar-on');document.body.classList.add('ar-open');root.scrollTop=0;
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',T.dlg);
  document.getElementById('ar-close').focus({preventScroll:true});clearInterval(timer);timer=setInterval(()=>{try{dyn(false)}catch(e){}},1500);
}
function close(){
  if(closing)return;closing=true;
  clearInterval(timer);root.classList.add('ar-out');
  setTimeout(()=>{
    root.classList.remove('ar-on','ar-out','ar-swap');document.body.classList.remove('ar-open');
    unlock();root.innerHTML='';closing=false;swapping=false;
    const f=lastFocus;lastFocus=null;if(f&&f.focus)try{f.focus()}catch(e){}
  },200);
}
function trap(box,e){
  const f=[...box.querySelectorAll('button,select,a[href]')].filter(x=>x.offsetParent!==null||x.getClientRects().length);if(!f.length)return;
  const a=f[0],z=f[f.length-1];
  if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}
}
document.addEventListener('keydown',e=>{
  if(pickerOpen){
    if(e.key==='Escape'){e.preventDefault();closePicker();return}
    if(e.key==='Tab')trap(lg,e);
    return;
  }
  if(!root.classList.contains('ar-on')||closing)return;
  if(e.key==='Escape'){e.preventDefault();close();return}
  if(e.key==='Tab')trap(root,e);
});
/* Expose the language picker to the host application. The two header/report-tab
   buttons are wired in the main script, which may run before this one. */
window.__pitxOpenReport=openPicker;
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!document.getElementById('ar-root').classList.contains('ar-on'))closePicker()});
})();
