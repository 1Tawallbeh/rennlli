/* /companies: the team link maker, the request form, Arabic / English.
   The team link is the home page's card maker with the company's details in the address (?team=&web=&c=);
   assets/site.js reads them (applyTeam). Nothing is sent to the server until the request form is submitted. */
(function(){
  var $=function(id){ return document.getElementById(id); };
  var all=function(q,root){ return Array.prototype.slice.call((root||document).querySelectorAll(q)); };
  var tr=function(v){ return (v||'').trim(); };
  var AR=/[\u0600-\u06FF]/;
  var lang='ar', color='';
  try{ var q=new URLSearchParams(location.search).get('lang'); lang=(q==='en'||q==='ar')?q:(localStorage.getItem('rn-lang')||'ar'); }catch(e){}
  if(lang!=='en') lang='ar';
  function T(ar,en){ return lang==='en'?en:ar; }

  var tt;
  function toast(msg){ var t=$('toast'); t.textContent=msg; t.classList.add('in'); clearTimeout(tt); tt=setTimeout(function(){ t.classList.remove('in'); },3400); }
  function err(id,msg){ var e=$(id); e.textContent=msg||''; e.hidden=!msg; }

  // ---------- the team's cards ----------
  var CREW=[
    {name:['لينا حداد','Lina Haddad'],title:['مديرة مبيعات','Sales manager'],phone:'+962 79 000 0001',user:'lina',no:'RN-0428'},
    {name:['عمر سعيد','Omar Saeed'],title:['مهندس مشاريع','Project engineer'],phone:'+962 79 000 0002',user:'omar',no:'RN-0429'},
    {name:['رنا عودة','Rana Odeh'],title:['خدمة العملاء','Customer care'],phone:'+962 79 000 0003',user:'rana',no:'RN-0430'}
  ];
  function el(tag,cls,text){ var e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; }
  function icon(id){ var s=document.createElementNS('http://www.w3.org/2000/svg','svg'), u=document.createElementNS('http://www.w3.org/2000/svg','use'); u.setAttribute('href','#'+id); s.appendChild(u); return s; }
  function host(){ return tr($('t-web').value).replace(/^https?:\/\//i,'').replace(/^www\./i,'').split(/[\/?#]/)[0]; }
  function bdi(tag,text){ var e=el(tag,'',text); e.dir='auto'; return e; }
  function card(p){
    var i=lang==='en'?1:0, co=tr($('t-co').value)||T('شركتك','Your company');
    var c=el('div','pc'+(color?' '+color:'')); c.dir=i?'ltr':'rtl';
    c.appendChild(el('div','photo',p.name[i].charAt(0))); c.appendChild(el('div','pnl')); c.appendChild(el('div','lip'));
    var b=el('div','body'); b.appendChild(el('div','nm',p.name[i]));
    var rl=el('div','rl'); rl.appendChild(bdi('span',p.title[i])); rl.appendChild(document.createTextNode(' · ')); rl.appendChild(bdi('b',co)); b.appendChild(rl);
    var ct=el('div','ct');
    [['ic-phone',p.phone],['ic-mail',p.user+'@'+(host()||'example.com')]].forEach(function(r){ var d=el('div'); d.appendChild(icon(r[0])); d.appendChild(el('span','',r[1])); ct.appendChild(d); });
    b.appendChild(ct);
    var ft=el('div','ft'), lg=el('img','lg'); lg.src='/assets/logo-h-'+(i?'en':'ar')+'-'+(color==='ink'?'reversed':'color')+'.svg'; lg.alt='';
    ft.appendChild(bdi('b',co)); ft.appendChild(lg); ft.appendChild(el('span','ltr no',p.no)); b.appendChild(ft);
    c.appendChild(b); return c;
  }

  // ---------- the link ----------
  function link(){
    var p=new URLSearchParams(), co=tr($('t-co').value), web=tr($('t-web').value).replace(/^https?:\/\//i,'').replace(/\/$/,'');
    p.set('team',co); if(web) p.set('web',web); if(color) p.set('c',color); if(lang==='en') p.set('lang','en');
    return location.origin+'/?'+p.toString()+'#start';
  }
  // readable on screen (Arabic letters, not %D8%B4...); what gets copied is the real address
  function shown(u){ try{ return decodeURIComponent(u.replace(/\+/g,' ')).replace(/^https?:\/\//,''); }catch(e){ return u; } }
  function render(){
    var row=$('crew'); row.textContent=''; CREW.forEach(function(p){ row.appendChild(card(p)); });
    $('tLink').textContent=tr($('t-co').value)?shown(link()):T('اكتب اسم الشركة وبيطلع الرابط هون','Type the company name and the link appears here');
    $('tLink').style.cssText=tr($('t-co').value)?'':'direction:inherit;text-align:start;user-select:none';
  }
  function ready(){
    if(tr($('t-co').value)){ err('tErr'); $('t-co').classList.remove('bad'); return true; }
    $('t-co').classList.add('bad'); $('t-co').focus(); err('tErr',T('اكتب اسم الشركة أول.','Type the company name first.')); return false;
  }
  ['t-co','t-web'].forEach(function(id){ $(id).addEventListener('input',function(){ if(tr($('t-co').value)){ err('tErr'); $('t-co').classList.remove('bad'); } render(); }); });
  all('[data-color]').forEach(function(b){ b.addEventListener('click',function(){
    color=b.dataset.color; all('[data-color]').forEach(function(x){ x.setAttribute('aria-pressed',String(x===b)); }); render();
  }); });
  function copy(text){
    if(navigator.clipboard&&navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return Promise.reject();
  }
  $('tForm').addEventListener('submit',function(e){
    e.preventDefault(); if(!ready()) return;
    copy(link()).then(function(){ toast(T('انتسخ الرابط. ابعته لفريقك.','Link copied. Send it to your team.')); })
      .catch(function(){ $('tLink').textContent=link(); var r=document.createRange(); r.selectNodeContents($('tLink')); var s=getSelection(); s.removeAllRanges(); s.addRange(r); toast(T('حدّدنا الرابط، انسخه من عندك.','The link is selected; copy it from here.')); });
  });
  $('tWa').addEventListener('click',function(){
    if(!ready()) return; var co=tr($('t-co').value);
    var msg=T('مرحبا، هاد رابط بطاقات '+co+' الرقمية. افتحه، ضيف اسمك ومسماك وصورتك، وانشر بطاقتك:','Hi, this is the link for our '+co+' digital business cards. Open it, add your name, job title and photo, and publish your card:');
    window.open('https://wa.me/?text='+encodeURIComponent(msg+'\n'+link()),'_blank','noopener');
  });
  $('tOpen').addEventListener('click',function(){ if(ready()) window.open(link(),'_blank','noopener'); });

  // ---------- the request ----------
  var size='1-10', busy=false;
  all('[data-size]').forEach(function(b){ b.addEventListener('click',function(){ size=b.dataset.size; all('[data-size]').forEach(function(x){ x.setAttribute('aria-pressed',String(x===b)); }); }); });
  $('contact').addEventListener('focusin',function(){ if(!$('q-co').value && tr($('t-co').value)) $('q-co').value=tr($('t-co').value); });
  function bad(id,msg){ $(id).classList.add('bad'); $(id).focus(); err('qErr',msg); }
  var MSG={
    name:function(){ bad('q-name',T('اكتب اسمك.','Please type your name.')); },
    company:function(){ bad('q-co',T('اكتب اسم الشركة.','Please type your company name.')); },
    email:function(){ bad('q-email',T('اكتب إيميل صحيح، مثال: you@company.com','Please enter a valid email, for example you@company.com')); },
    phone:function(){ bad('q-phone',T('رقم الهاتف مش مزبوط. صلّحه أو اتركه فاضي.','That phone number looks wrong. Fix it or leave it empty.')); }
  };
  function btn(){ $('qBtn').disabled=busy; $('qBtn').textContent=busy?T('لحظة…','One moment…'):T('ابعت الطلب','Send the request'); }
  $('cForm').addEventListener('submit',function(e){
    e.preventDefault(); if(busy) return;
    err('qErr'); all('.bad',$('cForm')).forEach(function(x){ x.classList.remove('bad'); });
    var d={name:tr($('q-name').value),company:tr($('q-co').value),email:tr($('q-email').value),phone:tr($('q-phone').value),size:size,note:tr($('q-note').value),lang:lang,company_site:$('q-site').value};
    if(d.name.length<2) return MSG.name();
    if(d.company.length<2) return MSG.company();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) return MSG.email();
    if(d.phone && !/^\+?[\d\s()-]{6,}$/.test(d.phone)) return MSG.phone();
    busy=true; btn();
    fetch('/api/company',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})
      .then(function(r){ return r.json().catch(function(){ return {ok:false}; }); })
      .then(function(j){
        if(j.ok){ $('qMail').textContent=d.email; $('cForm').hidden=true; $('qDone').hidden=false; $('qDoneH').focus(); }
        else if(MSG[j.error]) MSG[j.error]();
        else err('qErr',T('ما وصلنا الطلب. جرّب كمان شوي.','Your request didn’t reach us. Please try again shortly.'));
      })
      .catch(function(){ err('qErr',T('في مشكلة بالاتصال. تأكد من الإنترنت وجرّب مرة ثانية.','Connection problem. Check your internet and try again.')); })
      .then(function(){ busy=false; btn(); });
  });

  // ---------- Arabic / English: every piece of text carries its English in data-en ----------
  var desc=document.querySelector('meta[name=description]');
  var META={title:[document.title,'Digital business cards for companies and teams · Rennlli'],
            desc:[desc.content,'Matching digital business cards for all your employees. Type your company name, pick a colour and send the team one link: everyone adds their name and photo and publishes their card.']};
  var ATTR=[['data-en-label','aria-label'],['data-en-ph','placeholder']];
  all('[data-en]').forEach(function(e){ e.dataset.ar=e.textContent; });
  ATTR.forEach(function(a){ all('['+a[0]+']').forEach(function(e){ e.setAttribute(a[0]+'-ar',e.getAttribute(a[1])); }); });
  function setLang(l){
    lang=l; var en=l==='en', h=document.documentElement; h.lang=l; h.dir=en?'ltr':'rtl';
    all('[data-en]').forEach(function(e){ e.textContent=en?e.dataset.en:e.dataset.ar; });
    ATTR.forEach(function(a){ all('['+a[0]+']').forEach(function(e){ e.setAttribute(a[1],e.getAttribute(a[0]+(en?'':'-ar'))); }); });
    document.title=META.title[en?1:0]; desc.content=META.desc[en?1:0];
    all('#langSw [data-lang]').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.lang===l)); });
    err('tErr'); err('qErr'); btn(); render();
    try{ localStorage.setItem('rn-lang',l); }catch(e){}
  }
  all('#langSw [data-lang]').forEach(function(b){ b.addEventListener('click',function(){ if(b.dataset.lang!==lang) setLang(b.dataset.lang); }); });
  setLang(lang);
})();
