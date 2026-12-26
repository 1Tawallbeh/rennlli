/* Rennlli landing: live card demos, register interest, Arabic / English.
   The demos run entirely in the browser. Only the register-interest form talks to the server. */
(function(){
  var $=function(id){ return document.getElementById(id); };
  var all=function(q,root){ return Array.prototype.slice.call((root||document).querySelectorAll(q)); };
  var reduce=matchMedia('(prefers-reduced-motion: reduce)');
  function tr(v){ return (v||'').trim(); }
  var AR=/[\u0600-\u06FF]/;

  // ---------- language ----------
  var lang='ar';
  try{ var q=new URLSearchParams(location.search).get('lang'); lang=(q==='en'||q==='ar')?q:(localStorage.getItem('rn-lang')||(location.pathname.indexOf('/en')===0?'en':'ar')); }catch(e){}
  if(lang!=='en') lang='ar';
  function T(ar,en){ return lang==='en'?en:ar; }

  // sample details in both languages; a field still holding the other language's sample switches with the page
  var DEF={name:['فلان الفلاني','Fulan Al-Fulani'],name2:['Fulan Al-Fulani','فلان الفلاني'],title:['مستشار تسويق','Marketing consultant'],
           company:['رنلّي','Rennlli'],address:['شارع مكة، عمّان، الأردن','Mecca St, Amman, Jordan']};

  // ---------- photo cards from the template ----------
  var tpl=$('tpl-pc');
  all('[data-pc]').forEach(function(el){ el.appendChild(tpl.content.cloneNode(true)); });

  var D={color:'',back:'',qr:true,photo:null};
  // published card (owner side): {id, slug, url}; what is public on the page and the Wallet pass
  var PUB=null, VIS={photo:true,phone:true,email:true,linkedin:true,website:true};
  all('[data-k]').forEach(function(i){ D[i.dataset.k]=i.value; });

  // ---------- toast ----------
  var tt;
  function toast(msg){ var t=$('toast'); t.textContent=msg; t.classList.add('in'); clearTimeout(tt); tt=setTimeout(function(){ t.classList.remove('in'); },3400); }
  document.addEventListener('click',function(e){ var b=e.target.closest('[data-toast]'); if(b) toast(b.getAttribute('data-toast')); });

  // ---------- derived values ----------
  function latinName(){ var a=tr(D.name), b=tr(D.name2); return !AR.test(a)&&a?a:(!AR.test(b)?b:''); }
  function slugPart(){ var s=latinName().toLowerCase().split(/\s+/)[0]||''; s=s.normalize('NFD').replace(/[^a-z0-9]/g,''); return s||'you'; }
  function liPath(){ return tr(D.linkedin).replace(/^https?:\/\//,'').replace(/^(www\.)?linkedin\.com\/?/,'').replace(/^\/+/,''); }
  function webUrl(){ var w=tr(D.website); if(!w) return ''; return /^https?:\/\//i.test(w)?w:'https://'+w; }
  function cardDir(){ return AR.test(tr(D.name)||DEF.name[lang==='en'?1:0])?'rtl':'ltr'; }
  function C(){
    var name=tr(D.name)||T('اسمك','Your name'), sl=$('p-slug'), want=(sl&&sl.value.trim())||slugPart(), link='rennlli.com/'+(PUB?PUB.slug:want);
    return {
      name:name, name2:tr(D.name2), title:tr(D.title), company:tr(D.company), address:tr(D.address),
      phone:tr(D.phone)||'—', email:tr(D.email)||'—', website:tr(D.website).replace(/^https?:\/\//,'').replace(/\/$/,''),
      link:link, linkedinShow:liPath()?'/'+liPath():'—', initial:name.charAt(0), first:name.split(/\s+/)[0],
      coSep:(tr(D.title)&&tr(D.company))?' · ':'', sheetSub:[tr(D.title),tr(D.company)].filter(Boolean).join(' · '),
      number:PUB?'RN-'+PUB.id.slice(0,4).toUpperCase():'RN-0428'
    };
  }

  // ---------- vCard + real QR codes ----------
  function ve(v){ return String(v||'').replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/([,;])/g,'\\$1'); }
  // photo is only added to the downloaded .vcf file (a QR code can't hold an image)
  // pub: only the details ticked as public (what the card's QR holds)
  function vcard(photoB64,pub){
    var ok=function(k){ return !pub || VIS[k]!==false; };
    var L=['BEGIN:VCARD','VERSION:3.0','N:'+ve(tr(D.name))+';;;;','FN:'+ve(tr(D.name)||tr(D.name2))];
    if(photoB64){ var line='PHOTO;ENCODING=b;TYPE=JPEG:'+photoB64, out=line.slice(0,75); for(var i=75;i<line.length;i+=74) out+='\r\n '+line.slice(i,i+74); L.push(out); }
    if(tr(D.company)) L.push('ORG:'+ve(D.company));
    if(tr(D.title)) L.push('TITLE:'+ve(D.title));
    if(tr(D.phone)&&ok('phone')) L.push('TEL;TYPE=CELL:'+tr(D.phone).replace(/[^\d+]/g,''));
    if(tr(D.email)&&ok('email')) L.push('EMAIL;TYPE=INTERNET:'+tr(D.email));
    if(webUrl()&&ok('website')) L.push('URL:'+webUrl());
    if(liPath()&&ok('linkedin')) L.push('URL;TYPE=LinkedIn:https://www.linkedin.com/'+liPath());
    L.push('END:VCARD');
    return L.join('\r\n');
  }
  var hasQR=typeof qrcode==='function';
  if(hasQR) qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];
  function qrMatrix(text){ var q=qrcode(0,'L'); q.addData(text,'Byte'); q.make(); return q; }
  function paintQR(cv,q,margin){
    var n=q.getModuleCount(), N=n+margin*2; cv.width=N; cv.height=N;
    var g=cv.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,N,N); g.fillStyle='#2F2629';
    for(var r=0;r<n;r++) for(var c=0;c<n;c++) if(q.isDark(r,c)) g.fillRect(c+margin,r+margin,1,1);
  }
  // What the card's QR holds: the contact itself (public details only), so scanning saves it straight away,
  // with no internet and no website in between.
  function qrText(){ return vcard(null,true); }
  function drawQRs(){
    if(!hasQR) return; var q=qrMatrix(qrText());
    all('canvas[data-qr]').forEach(function(cv){ paintQR(cv,q,1); });
    all('canvas[data-qr-pass]').forEach(function(cv){ paintQR(cv,q,1); });
  }
  var qt; function queueQR(){ clearTimeout(qt); qt=setTimeout(drawQRs,200); }

  function downloadBlob(blob,name){
    var a=document.createElement('a'), u=URL.createObjectURL(blob); a.href=u; a.download=name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); },1500);
  }
  // contact photo for the .vcf: a small square JPEG cut from the middle-top of the card photo
  function contactPhoto(){
    return new Promise(function(res){
      if(!D.photo) return res('');
      var im=new Image();
      im.onload=function(){
        var S=360, cv=document.createElement('canvas'); cv.width=S; cv.height=S;
        var side=Math.min(im.naturalWidth,im.naturalHeight), sx=(im.naturalWidth-side)/2, sy=Math.max(0,(im.naturalHeight-side)*.25);
        cv.getContext('2d').drawImage(im,sx,sy,side,side,0,0,S,S);
        res(cv.toDataURL('image/jpeg',.85).split(',')[1]);
      };
      im.onerror=function(){ res(''); };
      im.src=D.photo;
    });
  }
  document.addEventListener('click',function(e){
    if(!e.target.closest('[data-vcf]')) return;
    contactPhoto().then(function(b64){
      downloadBlob(new Blob([vcard(b64)],{type:'text/vcard;charset=utf-8'}),'rennlli-'+slugPart()+'.vcf');
      toast(b64?T('نزّلنا جهة الاتصال مع صورتك. افتح الملف على جوالك وبتنحفظ.','Contact downloaded with your photo. Open the file on your phone to save it.')
               :T('نزّلنا جهة الاتصال. افتح الملف على جوالك وبتنحفظ.','Contact downloaded. Open the file on your phone to save it.'));
    });
  });

  // the full Rennlli logo at the bottom centre of the digital card: Arabic logo on an Arabic card, light on the dark panel
  function logoSrc(dir){ return '/assets/logo-h-'+(dir==='rtl'?'ar':'en')+'-'+(D.color==='ink'?'reversed':'color')+'.svg'; }
  // ---------- render everything bound to the visitor's details ----------
  function render(){
    var c=C(), dir=cardDir();
    all('[data-b]').forEach(function(el){ var k=el.dataset.b; if(k in c) el.textContent=c[k]; });
    all('[data-show]').forEach(function(el){
      var k=el.dataset.show, inPass=!!el.closest('#applePass');
      if(k==='photo'){ el.hidden=!VIS.photo; return; }
      el.hidden=!tr(D[k]) || (inPass && VIS[k]===false); // the pass preview shows only what will be public
    });
    var ap=$('applePass'); if(ap){ ap.classList.remove('paper','sand','ink'); ap.classList.add(D.color||'paper'); }
    all('[data-thumb]').forEach(function(el){ el.style.backgroundImage=D.photo?'url("'+D.photo+'")':''; el.classList.toggle('has-img',!!D.photo); });
    all('[data-pc]').forEach(function(el){
      el.classList.remove('sand','ink'); if(D.color) el.classList.add(D.color);
      el.classList.toggle('has-img',!!D.photo); el.setAttribute('dir',dir);
      var ph=el.querySelector('.photo'); if(ph) ph.style.backgroundImage=D.photo?'url("'+D.photo+'")':'';
      var lg=el.querySelector('.ft .lg'); if(lg){ var src=logoSrc(dir); if(lg.getAttribute('src')!==src) lg.setAttribute('src',src); }
    });
    all('.cf').forEach(function(el){ el.setAttribute('dir',dir); });
    var th=$('phTh'); if(th){ th.style.backgroundImage=D.photo?'url("'+D.photo+'")':''; th.style.backgroundSize='cover'; th.style.backgroundPosition='center'; th.classList.toggle('has-img',!!D.photo); }
    queueQR(); saveDraft();
  }

  // inputs: both demos share one set of details, like one Rennlli profile
  all('[data-k]').forEach(function(inp){
    inp.addEventListener('input',function(){
      var k=inp.dataset.k; D[k]=inp.value; inp.classList.remove('bad');
      all('[data-k="'+k+'"]').forEach(function(o){ if(o!==inp) o.value=inp.value; });
      render();
    });
  });

  function pick(attr,key,after){
    all('['+attr+']').forEach(function(b){ b.addEventListener('click',function(){
      D[key]=b.getAttribute(attr);
      all('['+attr+']').forEach(function(x){ x.setAttribute('aria-pressed',x===b?'true':'false'); });
      after();
    }); });
  }
  pick('data-color','color',function(){ render(); showPSide('front'); });
  pick('data-back','back',function(){ $('cBack').className='face cb'+(D.back?' '+D.back:'')+(D.qr?' withqr':''); showSide('back'); saveDraft(); });

  // photo: decoded and resized in the browser (nothing is uploaded), so any image the browser can open works
  var MAXPX=900;
  function loadPhoto(f){
    if(!f) return;
    var heic=/hei[cf]$/i.test(f.type||'')||/\.hei[cf]$/i.test(f.name||'');
    if(f.type && !/^image\//.test(f.type) && !heic){ $('phIn').value=''; toast(T('اختار صورة (JPG أو PNG).','Choose an image (JPG or PNG).')); return; }
    if(f.size>20*1024*1024){ $('phIn').value=''; toast(T('الصورة كبيرة كثير. اختار صورة أصغر من 20MB.','That image is too large. Choose one under 20 MB.')); return; }
    var drop=$('phDrop'); drop.classList.add('busy');
    var url=URL.createObjectURL(f), im=new Image();
    im.onload=function(){
      // the original (up to 1600 px) is kept on this page, so the photo can be adjusted again later
      var s=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)), w=Math.round(im.naturalWidth*s), h=Math.round(im.naturalHeight*s);
      var cv=document.createElement('canvas'); cv.width=w; cv.height=h; cv.getContext('2d').drawImage(im,0,0,w,h);
      var src=cv.toDataURL('image/jpeg',.9); URL.revokeObjectURL(url); drop.classList.remove('busy'); $('phIn').value='';
      editPhoto(src,true);
    };
    im.onerror=function(){
      URL.revokeObjectURL(url); drop.classList.remove('busy'); $('phIn').value='';
      toast(heic?T('هاي صورة HEIC من آيفون وهالمتصفح ما بيفتحها. جرّب من Safari، أو حوّلها لـ JPG.','That’s an iPhone HEIC photo this browser can’t open. Try Safari, or convert it to JPG.')
                :T('ما قدرنا نفتح هاي الصورة. جرّب صورة JPG أو PNG.','We couldn’t open that image. Try a JPG or PNG.'));
    };
    im.src=url;
  }
  // ---- photo editor: zoom, drag and rotate inside the card's photo frame (600 x 630, the photo area of the card) ----
  var PE=null;
  function editPhoto(src,isNew){
    img(src).then(function(im){
      if(!PE) PE=buildPhotoEditor();
      PE.im=im; PE.src=src; PE.isNew=isNew; PE.rot=0; PE.z=1; PE.x=0; PE.y=0; PE.zoom.value=1;
      PE.el.hidden=false; PE.draw(); setTimeout(function(){ PE.done.focus(); },30);
    }).catch(function(){ toast(T('ما قدرنا نفتح هاي الصورة. جرّب صورة JPG أو PNG.','We couldn’t open that image. Try a JPG or PNG.')); });
  }
  function buildPhotoEditor(){
    var el=document.createElement('div'); el.className='phed'; el.hidden=true; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true');
    el.innerHTML='<div class="phed-box" dir="'+(lang==='en'?'ltr':'rtl')+'"><h4></h4><p></p><div class="phed-frame"><canvas></canvas></div>'+
      '<div class="phed-row"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M8 11h6M20 20l-4.5-4.5"/></svg><input type="range" min="1" max="4" step="0.01" value="1"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M8 11h6M11 8v6M20 20l-4.5-4.5"/></svg></div>'+
      '<div class="phed-acts"><button type="button" class="b s" data-a="rot"></button><button type="button" class="b s" data-a="reset"></button><span class="grow"></span><button type="button" class="b s" data-a="cancel"></button><button type="button" class="b p s" data-a="done"></button></div></div>';
    document.body.appendChild(el);
    el.querySelector('h4').textContent=T('ظبّط صورتك','Adjust your photo');
    el.querySelector('p').textContent=T('اسحب الصورة لتحرّكها، وكبّر أو صغّر من الشريط. هيك رح تطلع على بطاقتك.','Drag to move, use the slider to zoom. This is how it shows on your card.');
    var by=function(a){ return el.querySelector('[data-a="'+a+'"]'); };
    by('rot').textContent=T('لفّ ↻','Rotate ↻'); by('reset').textContent=T('رجّعها','Reset'); by('cancel').textContent=T('إلغاء','Cancel'); by('done').textContent=T('تمام','Done');
    var frame=el.querySelector('.phed-frame'), cv=el.querySelector('canvas'), zoom=el.querySelector('input'), FW=600, FH=630;
    var P={el:el,zoom:zoom,done:by('done')};
    function dims(){ var r=P.rot%180!==0; return {w:r?P.im.naturalHeight:P.im.naturalWidth, h:r?P.im.naturalWidth:P.im.naturalHeight}; }
    function clamp(){ var d=dims(), sc=Math.max(FW/d.w,FH/d.h)*P.z, mx=Math.max(0,(d.w*sc-FW)/2), my=Math.max(0,(d.h*sc-FH)/2); P.x=Math.max(-mx,Math.min(mx,P.x)); P.y=Math.max(-my,Math.min(my,P.y)); return sc; }
    function paint(ctx,W,H){
      var sc=clamp(), k=W/FW; ctx.fillStyle='#E6D5C2'; ctx.fillRect(0,0,W,H);
      ctx.save(); ctx.translate(W/2+P.x*k,H/2+P.y*k); ctx.rotate(P.rot*Math.PI/180); ctx.scale(sc*k,sc*k);
      ctx.imageSmoothingQuality='high'; ctx.drawImage(P.im,-P.im.naturalWidth/2,-P.im.naturalHeight/2); ctx.restore();
    }
    P.draw=function(){ cv.width=FW; cv.height=FH; paint(cv.getContext('2d'),FW,FH); };
    zoom.addEventListener('input',function(){ P.z=+zoom.value; P.draw(); });
    frame.addEventListener('wheel',function(e){ e.preventDefault(); P.z=Math.max(1,Math.min(4,P.z*(e.deltaY<0?1.08:1/1.08))); zoom.value=P.z; P.draw(); },{passive:false});
    // drag with one finger or the mouse; pinch with two fingers
    var pts={}, last=null, pinch=null;
    frame.addEventListener('pointerdown',function(e){ frame.setPointerCapture(e.pointerId); pts[e.pointerId]={x:e.clientX,y:e.clientY}; last=null; pinch=null; });
    frame.addEventListener('pointermove',function(e){
      if(!pts[e.pointerId]) return; pts[e.pointerId]={x:e.clientX,y:e.clientY};
      var ids=Object.keys(pts), k=FW/frame.clientWidth;
      if(ids.length===1){ if(last){ P.x+=(e.clientX-last.x)*k; P.y+=(e.clientY-last.y)*k; P.draw(); } last={x:e.clientX,y:e.clientY}; }
      else if(ids.length===2){ var a=pts[ids[0]], b=pts[ids[1]], d=Math.hypot(a.x-b.x,a.y-b.y); if(pinch){ P.z=Math.max(1,Math.min(4,P.z*d/pinch)); zoom.value=P.z; P.draw(); } pinch=d; }
    });
    function up(e){ delete pts[e.pointerId]; last=null; pinch=null; }
    frame.addEventListener('pointerup',up); frame.addEventListener('pointercancel',up);
    by('rot').addEventListener('click',function(){ P.rot=(P.rot+90)%360; P.x=0; P.y=0; P.draw(); });
    by('reset').addEventListener('click',function(){ P.rot=0; P.z=1; P.x=0; P.y=0; zoom.value=1; P.draw(); });
    function close(){ el.hidden=true; }
    by('cancel').addEventListener('click',close);
    el.addEventListener('keydown',function(e){ if(e.key==='Escape') close(); });
    el.addEventListener('click',function(e){ if(e.target===el) close(); });
    by('done').addEventListener('click',function(){
      var out=document.createElement('canvas'); out.width=900; out.height=945; paint(out.getContext('2d'),900,945);
      D.photo=out.toDataURL('image/jpeg',.88); D.photoSrc=P.src; photoDirty=true; close();
      $('phDel').hidden=false; $('phEdit').hidden=false; render(); showPSide('front');
      if(PUB) savePhotoNow(); else toast(P.isNew?T('حطّينا صورتك على البطاقة.','Your photo is on the card.'):T('ظبّطنا صورتك.','Photo adjusted.'));
    });
    return P;
  }
  $('phEdit').addEventListener('click',function(){ if(D.photo) editPhoto(D.photoSrc||D.photo,false); });
  $('phIn').addEventListener('change',function(e){ loadPhoto(e.target.files&&e.target.files[0]); });
  $('phDel').addEventListener('click',function(){ D.photo=null; D.photoSrc=null; photoDirty=true; $('phIn').value=''; $('phDel').hidden=true; $('phEdit').hidden=true; render(); if(PUB) savePhotoNow(); });
  ['phDrop','pflip'].forEach(function(id){
    var z=$(id);
    z.addEventListener('dragover',function(e){ if(e.dataTransfer&&Array.prototype.indexOf.call(e.dataTransfer.types,'Files')>-1){ e.preventDefault(); z.classList.add('over'); } });
    z.addEventListener('dragleave',function(){ z.classList.remove('over'); });
    z.addEventListener('drop',function(e){ e.preventDefault(); z.classList.remove('over'); loadPhoto(e.dataTransfer.files&&e.dataTransfer.files[0]); });
  });

  // ---------- digital card: flip ----------
  var pflip=$('pflip');
  function showPSide(side){
    pflip.classList.toggle('back',side==='back');
    all('[data-pside]').forEach(function(b){ b.setAttribute('aria-pressed',b.dataset.pside===side?'true':'false'); });
  }
  function togglePFlip(){ showPSide(pflip.classList.contains('back')?'front':'back'); }
  pflip.addEventListener('click',togglePFlip);
  pflip.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); togglePFlip(); } });
  all('[data-pside]').forEach(function(b){ b.addEventListener('click',function(){ showPSide(b.dataset.pside); }); });

  // ---------- digital card: steps ----------
  var tried={digital:false,classic:false};
  var step=1;
  function label(n){ return n===1?T('تابع','Continue'):n===2?T('جهّز بطاقتي','Make my card'):T('سجّل اهتمامك بالتطبيق','Register interest in the app'); }
  function bad(id,msg){ var el=$(id); el.classList.add('bad'); el.focus(); toast(msg); return false; }
  function valid(n){
    if(n===1 && !tr(D.name)) return bad('d-name',T('اكتب اسمك عشان يطلع على البطاقة.','Type your name so it shows on the card.'));
    if(n===2){
      if(!tr(D.phone) && !tr(D.email)) return bad('d-phone',T('ضيف رقم هاتف أو إيميل على الأقل.','Add at least a phone number or an email.'));
      if(tr(D.phone) && !/^\+?[\d\s()-]{6,}$/.test(tr(D.phone))) return bad('d-phone',T('رقم الهاتف مش مزبوط. مثال: ‎+962 79 000 0000','That phone number looks wrong. Example: +962 79 000 0000'));
      if(tr(D.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tr(D.email))) return bad('d-email',T('الإيميل مش مزبوط.','That email looks wrong.'));
    }
    return true;
  }
  function go(n){
    if(n>step){ for(var i=step;i<n;i++) if(!valid(i)){ n=i; break; } }
    step=n;
    all('#dForm fieldset').forEach(function(f){ f.hidden=+f.dataset.step!==n; });
    all('[data-go]').forEach(function(b){ var k=+b.dataset.go; if(k===n) b.setAttribute('aria-current','step'); else b.removeAttribute('aria-current'); b.classList.toggle('done',k<n); });
    $('dBack').hidden=n===1; $('dNext').textContent=label(n);
    if(n===3){ tried.digital=true; drawQRs(); showPSide('back'); }
  }
  all('[data-go]').forEach(function(b){ b.addEventListener('click',function(){ go(+b.dataset.go); }); });
  $('dBack').addEventListener('click',function(){ go(step-1); });
  $('dForm').addEventListener('submit',function(e){
    e.preventDefault();
    if(step<3) go(step+1); else $('interest').scrollIntoView({behavior:reduce.matches?'auto':'smooth'});
  });

  // ---------- classic card ----------
  var flip=$('flip');
  function showSide(side){
    flip.classList.toggle('back',side==='back');
    all('[data-side]').forEach(function(b){ b.setAttribute('aria-pressed',b.dataset.side===side?'true':'false'); });
  }
  flip.addEventListener('click',function(){ tried.classic=true; showSide(flip.classList.contains('back')?'front':'back'); });
  all('[data-side]').forEach(function(b){ b.addEventListener('click',function(){ showSide(b.dataset.side); }); });
  $('cQr').addEventListener('click',function(){
    D.qr=!D.qr; this.setAttribute('aria-checked',D.qr?'true':'false');
    $('cBack').classList.toggle('withqr',D.qr); showSide('back'); saveDraft();
  });
  $('cForm').addEventListener('submit',function(e){ e.preventDefault(); });
  $('cForm').addEventListener('input',function(){ tried.classic=true; });

  // print files: 3.5 x 2 in at 300 dpi, drawn to the same proportions as the card on screen
  var W=1050,H=600,U=W/100,FONT='"Rennlli Baloo","Baloo Bhaijaan 2",Tahoma,sans-serif';
  var INK='#2F2629',UMBER='#5E4E43',PAPER='#F7F2EB';
  function img(src){ return new Promise(function(res,rej){ var i=new Image(); i.onload=function(){ res(i); }; i.onerror=rej; i.src=src; }); }
  function fit(g,text,max,weight,size,min){ var s=size; g.font=weight+' '+s+'px '+FONT; while(g.measureText(text).width>max && s>min){ s-=2; g.font=weight+' '+s+'px '+FONT; } return s; }
  function clip(g,text,max){ if(g.measureText(text).width<=max) return text; while(text.length>1 && g.measureText(text+'…').width>max) text=text.slice(0,-1); return text+'…'; }
  function rr(g,x,y,w,h,r){ g.beginPath(); if(g.roundRect) g.roundRect(x,y,w,h,r); else g.rect(x,y,w,h); g.fill(); }
  function front(g,mk){
    var c=C(), rtl=cardDir()==='rtl';
    // in Arabic the mark sits on the right and the name on the left; English mirrors it
    var near=7*U, far=W-7*U, nameX=rtl?near:far, nameAlign=rtl?'left':'right', markX=rtl?W-7*U-15*U:7*U;
    g.fillStyle='#FBF9F6'; g.fillRect(0,0,W,H);
    var mw=15*U, mh=mw*613.5/773.5; g.drawImage(mk,markX,.09*H,mw,mh);
    g.direction=rtl?'rtl':'ltr'; g.textBaseline='top'; g.textAlign=nameAlign; g.fillStyle=INK;
    var ns=fit(g,c.name,.52*W,700,7*U,44); g.fillText(c.name,nameX,.30*H);
    if(c.title){ g.font='500 '+(3.7*U)+'px '+FONT; g.fillStyle=UMBER; g.fillText(clip(g,c.title,.52*W),nameX,.30*H+ns*1.15+U); }
    g.fillStyle='#E8DED2'; g.fillRect(7*U,.62*H,W-14*U,2);
    var aw=.11*(W-14*U); g.fillStyle='#EE7828'; rr(g,rtl?7*U:W-7*U-aw,.62*H-2,aw,6,3);
    var fs=3.3*U, lh=fs*1.45, bottom=.9*H; g.textBaseline='bottom';
    g.direction='ltr'; g.textAlign=nameAlign; g.fillStyle=INK; g.font='400 '+fs+'px '+FONT;
    var lines=[tr(D.phone),tr(D.email)].filter(Boolean);
    lines.forEach(function(t,i){ g.fillText(clip(g,t,.46*W),nameX,bottom-(lines.length-1-i)*lh); });
    var ad=[]; if(c.company) ad.push(['700',3.7*U,INK,c.company]); if(c.address) ad.push(['400',fs,UMBER,c.address]); if(c.website) ad.push(['400',fs,INK,c.website]);
    g.textAlign=rtl?'right':'left';
    ad.forEach(function(a,i){ g.font=a[0]+' '+a[1]+'px '+FONT; g.fillStyle=a[2]; g.direction=AR.test(a[3])?'rtl':'ltr'; g.fillText(clip(g,a[3],.44*W),rtl?far:near,bottom-(ad.length-1-i)*lh); });
  }
  function back(g,imgs){
    var bg=D.back==='clay'?'#7A5F4C':D.back==='sand'?'#E4D3C1':INK, light=D.back==='sand', fg=light?INK:PAPER;
    g.fillStyle=bg; g.fillRect(0,0,W,H);
    var lw=.62*W, lh2=lw*613.5/773.5; g.globalAlpha=.07; g.drawImage(light?imgs.black:imgs.white,-.14*W,1.38*H-lh2,lw,lh2); g.globalAlpha=1;
    var cx=D.qr?W-.08*W-(W*.84)/4:W/2, mw=(D.qr?14:17)*U, mh=mw*613.5/773.5, ws=(D.qr?9:11)*U, ts=2.5*U, gap=2.6*U;
    var total=mh+gap+ws*.9+(D.qr?0:gap+ts), y=(H-total)/2;
    g.drawImage(light?imgs.color:imgs.rev,cx-mw/2,y,mw,mh);
    g.fillStyle=fg; g.textAlign='center'; g.textBaseline='top'; g.direction='ltr';
    g.font='700 '+ws+'px '+FONT; g.fillText('Rennlli',cx,y+mh+gap-ws*.08);
    if(!D.qr){ g.globalAlpha=.75; g.font='400 '+ts+'px '+FONT; if('letterSpacing' in g) g.letterSpacing=(.42*ts)+'px';
      g.fillText('BUSINESS CARDS. CONNECT PEOPLE.',cx+(('letterSpacing' in g)?.21*ts:0),y+mh+gap+ws*.9+gap); g.globalAlpha=1; if('letterSpacing' in g) g.letterSpacing='0px'; }
    if(D.qr && hasQR){
      var q=qrMatrix(qrText()), qc=document.createElement('canvas'); paintQR(qc,q,0);
      var qs=22*U, pad=2*U, cap=2.4*U, bw=qs+pad*2, bh=qs+pad*2+cap+U*1.6, qx=.08*W+(W*.84)/4-bw/2, qy=(H-bh)/2;
      g.fillStyle='#fff'; rr(g,qx,qy,bw,bh,2.4*U);
      g.imageSmoothingEnabled=false; g.drawImage(qc,qx+pad,qy+pad,qs,qs); g.imageSmoothingEnabled=true;
      g.fillStyle=INK; g.font='500 '+cap+'px '+FONT; g.direction=lang==='en'?'ltr':'rtl'; g.textAlign='center'; g.textBaseline='top';
      g.fillText(T('صوّر لحفظ رقمي','Scan to save my number'),qx+bw/2,qy+pad+qs+U*.9);
    }
  }
  all('[data-png]').forEach(function(b){ b.addEventListener('click',function(){
    var side=b.dataset.png; b.disabled=true; tried.classic=true;
    Promise.all([document.fonts.load('700 40px "Rennlli Baloo"'),document.fonts.load('400 40px "Rennlli Baloo"'),
      img('assets/rennlli-mark-color.svg'),img('assets/rennlli-mark-reversed.svg'),img('assets/rennlli-mark-white.svg'),img('assets/rennlli-mark-black.svg')])
    .then(function(r){
      var cv=document.createElement('canvas'); cv.width=W; cv.height=H; var g=cv.getContext('2d');
      if(side==='front') front(g,r[2]); else back(g,{color:r[2],rev:r[3],white:r[4],black:r[5]});
      showSide(side);
      cv.toBlob(function(blob){
        downloadBlob(blob,'rennlli-classic-'+side+'-'+slugPart()+'.png');
        toast(side==='front'?T('نزّلنا الوجه، جاهز للطباعة.','Front downloaded, ready to print.'):T('نزّلنا الظهر، جاهز للطباعة.','Back downloaded, ready to print.'));
        b.disabled=false;
      },'image/png');
    }).catch(function(){ b.disabled=false; toast(T('ما زبط التنزيل. جرّب مرة ثانية.','The download didn’t work. Please try again.')); });
  }); });

  // ---------- digital (photo) card as an image ----------
  // Same proportions as .pc on screen (54:86), drawn at 1080 px wide with the visitor's photo.
  var PCOL={'':{pnl:'#F7F2EB',txt:INK,sub:'#5E4E43'},sand:{pnl:'#E4D3C1',txt:INK,sub:'#5E4E43'},ink:{pnl:INK,txt:PAPER,sub:'#CAB39E'}};
  var IC_PHONE='M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2';
  var IC_MAIL='M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l9 6 9-6';
  function portraitImg(w,h){
    var sym=$('portrait'); if(!sym) return Promise.reject();
    var svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 330" preserveAspectRatio="xMidYMin slice" width="'+w+'" height="'+h+'">'+sym.innerHTML+'</svg>';
    return img('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg));
  }
  function wrapLines(g,text,max){
    var words=text.split(/\s+/), lines=[], cur='';
    words.forEach(function(w){ var t=cur?cur+' '+w:w; if(g.measureText(t).width<=max||!cur) cur=t; else { lines.push(cur); cur=w; } });
    if(cur) lines.push(cur); return lines;
  }
  function photoCard(g,PW,PH,photo,logo){
    var c=C(), col=PCOL[D.color]||PCOL[''], rtl=cardDir()==='rtl', u=PW/100;
    var X=function(x,w){ return rtl?x:PW-x-(w||0); }; // layout is drawn for Arabic; English mirrors it
    g.save(); g.beginPath(); if(g.roundRect) g.roundRect(0,0,PW,PH,PW*20/300); else g.rect(0,0,PW,PH); g.clip();
    g.fillStyle='#E4D3C1'; g.fillRect(0,0,PW,PH);
    // photo (cover, centred) or the illustrated portrait
    var ph=PH*.66;
    if(photo.nat){ var s=Math.max(PW/photo.naturalWidth,ph/photo.naturalHeight), w=photo.naturalWidth*s, h=photo.naturalHeight*s; g.drawImage(photo,(PW-w)/2,(ph-h)/2,w,h); }
    else g.drawImage(photo,0,0,PW,ph);
    // name panel: full-width strip + raised lip with the curved step between them
    var r=PW*22/300, lipW=PW*.66, lipH=PH*.44, pnlH=PH*.34;
    g.fillStyle=col.pnl;
    g.fillRect(0,PH-pnlH,PW,pnlH);
    g.beginPath();
    if(rtl){ g.moveTo(PW-lipW,PH); g.lineTo(PW-lipW,PH-lipH+r); g.arcTo(PW-lipW,PH-lipH,PW-lipW+r,PH-lipH,r); g.lineTo(PW,PH-lipH); g.lineTo(PW,PH); }
    else { g.moveTo(lipW,PH); g.lineTo(lipW,PH-lipH+r); g.arcTo(lipW,PH-lipH,lipW-r,PH-lipH,r); g.lineTo(0,PH-lipH); g.lineTo(0,PH); }
    g.closePath(); g.fill();
    var cx=rtl?PW-lipW:lipW, cy=PH-pnlH; // concave corner where the lip meets the strip
    g.beginPath();
    if(rtl){ g.moveTo(cx,cy-r); g.arc(cx-r,cy-r,r,0,Math.PI/2,false); g.lineTo(cx,cy); }
    else { g.moveTo(cx,cy-r); g.arc(cx+r,cy-r,r,Math.PI,Math.PI/2,true); g.lineTo(cx,cy); }
    g.closePath(); g.fill();
    // text block
    var padX=7*u, x0=rtl?PW-padX:padX, top=PH-lipH+7*u, bottom=PH-6*u, align=rtl?'right':'left';
    g.direction=rtl?'rtl':'ltr'; g.textAlign=align; g.textBaseline='top';
    var nameMax=(PW-2*padX)*.62, ns=9.2*u, lines;
    do { g.font='800 '+ns+'px '+FONT; lines=wrapLines(g,c.name,nameMax); ns-=2; } while(lines.length>2 && ns>5*u);
    ns+=2; g.fillStyle=col.txt; lines.slice(0,2).forEach(function(l,i){ g.fillText(l,x0,top+i*ns*1.02); });
    var y=top+Math.max(2,lines.length)*ns*1.02+3*u;
    var rs=4.4*u; g.font='500 '+rs+'px '+FONT; g.fillStyle=col.sub;
    var role=[c.title,c.company].filter(Boolean).map(function(t){ return '\u2068'+t+'\u2069'; }).join(' · '); // each part keeps its own direction if(role) g.fillText(clip(g,role,PW-2*padX),x0,y);
    // footer: company · Rennlli logo in the middle · card number, with a rule above
    var fs=3.4*u, fH=fs*1.5, fy=bottom-fH;
    var lh2=fs*3, lw2=lh2*logo.naturalWidth/logo.naturalHeight; g.drawImage(logo,(PW-lw2)/2,fy+fs*.62-lh2/2,lw2,lh2);
    g.textBaseline='top'; g.font='700 '+(fs*1.12)+'px '+FONT; g.fillStyle=col.txt; g.textAlign=align;
    if(c.company){ g.direction=AR.test(c.company)?'rtl':'ltr'; g.fillText(clip(g,c.company,(PW-lw2)/2-padX-3*u),x0,fy); }
    g.font='400 '+fs+'px '+FONT; g.fillStyle=col.sub; g.direction='ltr'; g.textAlign=rtl?'left':'right'; g.fillText('RN-0428',rtl?padX:PW-padX,fy+fs*.1);
    var ruleY=fy-3.5*u; g.globalAlpha=.35; g.fillStyle=col.sub; g.fillRect(padX,ruleY,PW-2*padX,Math.max(1,u*.15)); g.globalAlpha=1;
    // contact lines, sitting just above the rule
    var cs=3.9*u, lh=cs*1.55, rows=[[IC_PHONE,tr(D.phone)],[IC_MAIL,tr(D.email)]].filter(function(r){ return r[1]; });
    var ys=ruleY-3.5*u-rows.length*lh, isz=cs*1.15;
    rows.forEach(function(rw,i){
      var yy=ys+i*lh, ix=rtl?PW-padX-isz:padX;
      g.save(); g.translate(ix,yy+(lh-isz)/2-cs*.12); g.scale(isz/24,isz/24); g.strokeStyle=col.sub; g.lineWidth=2; g.lineCap='round'; g.lineJoin='round'; g.stroke(new Path2D(rw[0])); g.restore();
      g.font='400 '+cs+'px '+FONT; g.fillStyle=col.txt; g.direction='ltr'; g.textAlign=rtl?'right':'left'; g.textBaseline='top';
      g.fillText(clip(g,rw[1],PW-2*padX-isz-6*u/3),rtl?PW-padX-isz-u*1.6:padX+isz+u*1.6,yy+(lh-cs*1.2)/2);
    });
    g.restore();
  }
  all('[data-pcpng]').forEach(function(b){ b.addEventListener('click',function(){
    b.disabled=true; tried.digital=true;
    var PW=1080, PH=Math.round(PW*86/54);
    var photoP=D.photo?img(D.photo).then(function(i){ i.nat=true; return i; }):portraitImg(PW,Math.round(PH*.66));
    Promise.all([document.fonts.load('800 40px "Rennlli Baloo"'),document.fonts.load('500 40px "Rennlli Baloo"'),document.fonts.load('400 40px "Rennlli Baloo"'),photoP,img(logoSrc(cardDir()))])
    .then(function(r){
      var cv=document.createElement('canvas'); cv.width=PW; cv.height=PH; photoCard(cv.getContext('2d'),PW,PH,r[3],r[4]);
      cv.toBlob(function(blob){
        downloadBlob(blob,'rennlli-card-'+slugPart()+'.png');
        toast(D.photo?T('نزّلنا بطاقتك مع صورتك.','Your card downloaded with your photo.'):T('نزّلنا بطاقتك. ارفع صورتك عشان تطلع عليها.','Your card downloaded. Upload your photo to put it on the card.'));
        b.disabled=false;
      },'image/png');
    }).catch(function(){ b.disabled=false; toast(T('ما زبط التنزيل. جرّب مرة ثانية.','The download didn’t work. Please try again.')); });
  }); });

  // ---------- pick which card to try ----------
  function showTry(kind,scrollTo){
    all('[data-try]').forEach(function(b){ b.setAttribute('aria-selected',b.dataset.try===kind?'true':'false'); });
    all('[data-trypanel]').forEach(function(p){ p.hidden=p.dataset.trypanel!==kind; });
    if(kind==='classic') showSide('front');
    if(scrollTo) document.querySelector('[data-trypanel="'+kind+'"]').scrollIntoView({behavior:reduce.matches?'auto':'smooth',block:'start'});
  }
  all('[data-try]').forEach(function(b){ b.addEventListener('click',function(){ showTry(b.dataset.try,false); }); });
  // any link to #start / #classic / #try opens the right card first
  document.addEventListener('click',function(e){
    var a=e.target.closest('a[href="#start"],a[href="#classic"],a[href="#try"]'); if(!a) return;
    e.preventDefault();
    var h=a.getAttribute('href');
    if(h==='#try'){ showTry(document.querySelector('[data-try][aria-selected="true"]').dataset.try,false); $('try').scrollIntoView({behavior:reduce.matches?'auto':'smooth'}); }
    else showTry(h==='#classic'?'classic':'digital',true);
    try{ history.replaceState(null,'',h); }catch(err){}
  });
  if(location.hash==='#classic') showTry('classic',false);

  // ---------- publish the card + Apple Wallet ----------
  // The demo stays on the device until the visitor chooses "Publish". Publishing stores the card on Rennlli's
  // server and returns a private owner key (kept on this device and as an edit link). Only the owner can update,
  // delete or get the Wallet pass. Only the details ticked as public reach the page, the vCard and the pass.
  var OWN_KEY=null, WALLET_READY=false, photoDirty=false, synced='';
  function store(k,v){ try{ if(v==null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){} }
  function stored(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function api(method,action,body){
    var h={'Content-Type':'application/json'}; if(OWN_KEY) h.Authorization='Bearer '+OWN_KEY;
    return fetch('/api/cards'+(action?'?action='+action:''),{method:method,headers:h,body:body?JSON.stringify(body):undefined})
      .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ j._status=r.status; return j; }); });
  }
  function squarePng(src,size){
    return img(src).then(function(im){
      var cv=document.createElement('canvas'); cv.width=size; cv.height=size;
      var s=Math.min(im.naturalWidth,im.naturalHeight), sx=(im.naturalWidth-s)/2, sy=Math.max(0,(im.naturalHeight-s)*.2);
      cv.getContext('2d').drawImage(im,sx,sy,s,s,0,0,size,size); return cv.toDataURL('image/png');
    });
  }
  function profileJpg(src){
    return img(src).then(function(im){
      var w=Math.min(600,im.naturalWidth), h=Math.round(im.naturalHeight*w/im.naturalWidth), cv=document.createElement('canvas'); cv.width=w; cv.height=h;
      cv.getContext('2d').drawImage(im,0,0,w,h); return cv.toDataURL('image/jpeg',.82);
    });
  }
  function photoPayload(){
    if(!photoDirty) return Promise.resolve(undefined);
    if(!D.photo) return Promise.resolve(null);
    return Promise.all([profileJpg(D.photo),squarePng(D.photo,180),squarePng(D.photo,270)]).then(function(r){ return {profile:r[0],thumb2:r[1],thumb3:r[2]}; });
  }
  function cardBody(){
    var c={}; ['phone','email','website','linkedin'].forEach(function(k){ c[k]={value:tr(D[k]),public:VIS[k]!==false}; });
    return {name:tr(D.name),name2:tr(D.name2),title:tr(D.title),company:tr(D.company),color:D.color||'',lang:lang,contacts:c,showPhoto:VIS.photo,slug:$('p-slug').value.trim()};
  }
  function snapshot(){ return JSON.stringify(cardBody())+(photoDirty?'#p':''); }
  var ERRS={name:['اكتب اسمك (حرفين على الأقل).','Type your name (at least 2 letters).'],phone:['رقم الهاتف مش مزبوط.','That phone number looks wrong.'],
    email:['الإيميل مش مزبوط.','That email looks wrong.'],website:['رابط الموقع مش مزبوط.','That website link looks wrong.'],
    linkedin:['رابط لينكدإن لازم يكون مثل in/your-name.','The LinkedIn link should look like in/your-name.'],slug:['هالرابط مأخوذ. جرّب غيره.','That link is taken. Try another.'],
    photo:['ما زبط رفع الصورة. جرّب صورة ثانية.','The photo didn’t upload. Try another one.'],owner:['انتهت صلاحية رابط التعديل.','This edit link is no longer valid.'],
    'email-required':['ضيف إيميلك بخطوة معلومات التواصل، لازم نأكّده قبل النشر.','Add your email in the contact step; we confirm it before publishing.'],
    'email-taken':['هالإيميل عليه بطاقة ثانية. إذا هي إلك، ضيف ‎#edit‎ على آخر رابطها واكبس «عدّل بطاقتك».','This email already has a card. If it’s yours, add #edit to the end of its link and tap “Edit your card”.'],
    otp:['الرمز غلط. تأكد منه وجرّب كمان مرة.','That code is wrong. Check it and try again.'],
    'otp-expired':['الرمز انتهى. اكبس «ابعت الرمز مرة ثانية».','That code has expired. Tap “Send the code again”.'],
    'otp-tries':['جرّبت كثير. اطلب رمز جديد.','Too many tries. Ask for a new code.'],
    'otp-wait':['استنى شوي قبل ما نبعت رمز جديد.','Please wait a little before asking for a new code.'],
    mail:['ما قدرنا نبعت الإيميل هلأ. جرّب كمان شوي.','We couldn’t send the email right now. Please try again shortly.']};
  function errText(code){ var e=ERRS[code]; return e?T(e[0],e[1]):T('صار خطأ. جرّب كمان شوي.','Something went wrong. Please try again shortly.'); }
  function showErr(msg){ var e=$('pubErr'); e.textContent=msg||''; e.hidden=!msg; }

  function setPublished(card){
    PUB=card?{id:card.id,slug:card.slug,url:card.url}:null;
    $('pubBox').hidden=!!PUB; $('ownBox').hidden=!PUB;
    if(PUB){ var u=$('ownUrl'); u.href=PUB.url; u.textContent=PUB.url.replace(/^https:\/\//,''); $('p-slug').value=PUB.slug; }
    synced=PUB?snapshot():''; markDirty(); render(); drawQRs(); loadExchanges();
  }
  // people who shared their details back from the owner's public page
  function xVcf(x){
    var L=['BEGIN:VCARD','VERSION:3.0','N:'+ve(x.name)+';;;;','FN:'+ve(x.name)];
    if(x.company) L.push('ORG:'+ve(x.company)); if(x.title) L.push('TITLE:'+ve(x.title));
    if(x.phone) L.push('TEL;TYPE=CELL:'+x.phone.replace(/[^\d+]/g,'')); if(x.email) L.push('EMAIL;TYPE=INTERNET:'+x.email);
    if(x.note) L.push('NOTE:'+ve(x.note)); L.push('END:VCARD'); return L.join('\r\n');
  }
  function loadExchanges(){
    var box=$('xList'), list=$('xItems'); if(!box) return;
    if(!PUB||!OWN_KEY){ box.hidden=true; list.textContent=''; return; }
    api('GET','exchanges').then(function(j){
      var items=(j&&j.ok&&j.items)||[]; list.textContent=''; box.hidden=!items.length;
      items.forEach(function(x){
        var row=document.createElement('div'); row.className='xi';
        var t=document.createElement('div'); t.className='t';
        var b=document.createElement('b'); b.textContent=x.name; t.appendChild(b);
        var role=[x.title,x.company].filter(Boolean).join(' · '); if(role){ var r=document.createElement('span'); r.textContent=role; t.appendChild(r); }
        var c=document.createElement('span'); c.className='ltr'; c.textContent=[x.phone,x.email].filter(Boolean).join(' · '); t.appendChild(c);
        if(x.note){ var n=document.createElement('span'); n.textContent=x.note; n.title=x.note; t.appendChild(n); }
        var s=document.createElement('button'); s.type='button'; s.className='b s'; s.textContent=T('احفظ','Save');
        s.addEventListener('click',function(){ downloadBlob(new Blob([xVcf(x)],{type:'text/vcard;charset=utf-8'}),(x.name.replace(/[^\w\u0600-\u06FF-]+/g,'-')||'contact')+'.vcf'); });
        row.appendChild(t); row.appendChild(s); list.appendChild(row);
      });
    }).catch(function(){});
  }
  function markDirty(){ var d=!!PUB && snapshot()!==synced; $('ownDirty').hidden=!d; $('updBtn').disabled=!d; }
  document.addEventListener('input',function(e){ if(PUB && e.target.closest('#dForm,#cForm')) markDirty(); });

  // put the current details back into the form fields
  function syncForm(){
    all('[data-k]').forEach(function(i){ var k=i.dataset.k; if(k in D && typeof D[k]==='string') i.value=D[k]; });
    all('[data-vis]').forEach(function(x){ x.checked=VIS[x.dataset.vis]!==false; });
    all('[data-color]').forEach(function(x){ x.setAttribute('aria-pressed',x.getAttribute('data-color')===D.color?'true':'false'); });
  }

  // ---- unpublished draft: kept for this browser tab only, so a refresh doesn't wipe what was typed ----
  var DRAFT='rn-draft', DRAFT_KEYS=['name','name2','title','company','phone','email','website','linkedin','address','color','back','qr','photo'], draftOn=false, draftT;
  function writeDraft(){
    clearTimeout(draftT); if(!draftOn) return;
    try{
      if(PUB||OWN_KEY){ sessionStorage.removeItem(DRAFT); return; }
      var d={vis:VIS,slug:$('p-slug').value}; DRAFT_KEYS.forEach(function(k){ d[k]=D[k]; });
      try{ sessionStorage.setItem(DRAFT,JSON.stringify(d)); }
      catch(e){ d.photo=null; sessionStorage.setItem(DRAFT,JSON.stringify(d)); } // no room for the photo: keep the text
    }catch(e){}
  }
  function saveDraft(){ clearTimeout(draftT); draftT=setTimeout(writeDraft,250); }
  window.addEventListener('pagehide',writeDraft);
  function restoreDraft(){
    var d=null; try{ d=JSON.parse(sessionStorage.getItem(DRAFT)||'null'); }catch(e){}
    if(d && !stored('rn-owner') && !/^#edit/.test(location.hash)){
      DRAFT_KEYS.forEach(function(k){ if(k in d) D[k]=d[k]; });
      Object.keys(VIS).forEach(function(k){ if(d.vis && k in d.vis) VIS[k]=d.vis[k]; });
      $('p-slug').value=d.slug||''; syncForm();
      $('phDel').hidden=$('phEdit').hidden=!D.photo;
      all('[data-back]').forEach(function(x){ x.setAttribute('aria-pressed',x.getAttribute('data-back')===D.back?'true':'false'); });
      $('cQr').setAttribute('aria-checked',D.qr?'true':'false');
      $('cBack').className='face cb'+(D.back?' '+D.back:'')+(D.qr?' withqr':'');
    }
    draftOn=true;
  }

  // ---- team link from /companies: ?team=<company>&web=<site>&c=<colour> starts the card with the company's details ----
  function applyTeam(){
    var p; try{ p=new URLSearchParams(location.search); }catch(e){ return; }
    var co=tr(p.get('team')).slice(0,24); if(!co) return;
    var own=!!stored('rn-owner')||/^#edit/.test(location.hash);
    if(!own){ // someone with a published card keeps it as it is
      D.company=co; D.website=tr(p.get('web')).slice(0,60);
      var c=p.get('c'); D.color=(c==='sand'||c==='ink')?c:'';
      // the sample person goes away, so nobody publishes it by mistake
      ['name','name2','title'].forEach(function(k){ if(tr(D[k])===DEF[k][0]||tr(D[k])===DEF[k][1]) D[k]=''; });
      [['phone','+962 79 000 0000'],['email','fulan@example.com'],['linkedin','in/fulan']].forEach(function(x){ if(tr(D[x[0]])===x[1]) D[x[0]]=''; });
      syncForm();
    }
    all('[data-team]').forEach(function(e){ e.textContent=co; });
    document.querySelector('[data-team-new]').hidden=own; document.querySelector('[data-team-own]').hidden=!own;
    $('teamNote').hidden=false;
    ['team','web','c'].forEach(function(k){ p.delete(k); }); // a refresh keeps what they typed (the draft)
    var qs=p.toString(); try{ history.replaceState(null,'',location.pathname+(qs?'?'+qs:'')+location.hash); }catch(e){}
  }

  // load what the owner published into the editor
  function loadCard(card){
    D.name=card.name||''; D.name2=card.name2||''; D.title=card.title||''; D.company=card.company||''; D.color=card.color||'';
    var c=card.contacts||{}; ['phone','email','website','linkedin'].forEach(function(k){ D[k]=(c[k]&&c[k].value)||''; VIS[k]=!!(c[k]&&c[k].public); });
    VIS.photo=card.showPhoto!==false;
    syncForm();
    photoDirty=false;
    if(card.hasPhoto){
      return fetch('/api/cards?action=photo',{cache:'no-store',headers:{Authorization:'Bearer '+OWN_KEY}}).then(function(r){ return r.ok?r.blob():null; })
        .then(function(b){ if(!b) return; return new Promise(function(res){ var fr=new FileReader(); fr.onload=function(){ D.photo=fr.result; D.photoSrc=null; $('phDel').hidden=false; $('phEdit').hidden=false; res(); }; fr.readAsDataURL(b); }); })
        .catch(function(){});
    }
    return Promise.resolve();
  }
  all('[data-vis]').forEach(function(x){ x.addEventListener('change',function(){ VIS[x.dataset.vis]=x.checked; render(); markDirty(); }); });
  $('p-slug').addEventListener('input',function(){ var v=this.value.toLowerCase().replace(/[^a-z0-9-]/g,'').slice(0,30); if(v!==this.value) this.value=v; render(); });

  // ---- the link: checked as you type (free, taken, or not valid) ----
  var slugT=null;
  function checkSlug(){
    var v=$('p-slug').value.trim(), m=$('slugMsg'); clearTimeout(slugT);
    if(!v){ m.textContent=''; m.className='slugmsg'; return; }
    slugT=setTimeout(function(){
      api('GET','slug-check&slug='+encodeURIComponent(v)).then(function(j){
        if($('p-slug').value.trim()!==v) return;
        if(!j.valid){ m.textContent=T('الرابط لازم يكون حرفين إنجليزي أو أرقام على الأقل.','The link needs at least 2 English letters or numbers.'); m.className='slugmsg no'; }
        else if(PUB && j.slug===PUB.slug){ m.textContent=T('هاد رابطك الحالي.','This is your current link.'); m.className='slugmsg'; }
        else if(j.free){ m.textContent=T('✓ الرابط متاح','✓ This link is free'); m.className='slugmsg ok'; }
        else { m.textContent=T('✗ هالرابط مأخوذ، جرّب غيره.','✗ That link is taken; try another.'); m.className='slugmsg no'; }
      }).catch(function(){});
    },350);
  }
  $('p-slug').addEventListener('input',checkSlug);

  // ---- the email code: sent before publishing; changing the email asks for a new one ----
  var OTP_FOR=null;
  function pubLabel(){ $('pubBtn').textContent=OTP_FOR?T('أكّد وانشر','Confirm and publish'):T('ابعتلي رمز التأكيد','Send me the code'); }
  function resetOtp(){ OTP_FOR=null; $('otpRow').hidden=true; $('p-otp').value=''; pubLabel(); }
  document.addEventListener('input',function(e){ if(e.target.dataset && e.target.dataset.k==='email' && OTP_FOR && tr(D.email).toLowerCase()!==OTP_FOR) resetOtp(); });
  function sendCode(email){
    return api('POST','otp',{email:email,lang:lang,name:tr(D.name)}).then(function(j){
      if(!j.ok){ showErr(errText(j.error)+(j.wait?T(' ('+j.wait+' ثانية)',' ('+j.wait+' s)'):'')); return false; }
      OTP_FOR=email; $('otpRow').hidden=false; $('p-otp').value='';
      $('otpTo').textContent=T('بعتنا الرمز على ','We sent the code to ')+email+T('. شيك الإيميل (وكمان الرسائل غير المرغوبة).','. Check your inbox (and spam).');
      pubLabel(); setTimeout(function(){ $('p-otp').focus(); },50); return true;
    });
  }
  $('otpAgain').addEventListener('click',function(){ var e=OTP_FOR||tr(D.email).toLowerCase(); showErr(''); if(e) sendCode(e).catch(function(){ showErr(errText('mail')); }); });
  $('p-otp').addEventListener('input',function(){ var v=this.value.replace(/\D/g,'').slice(0,6); if(v!==this.value) this.value=v; if(v.length===6) $('pubBtn').click(); });
  pubLabel();

  $('pubBtn').addEventListener('click',function(){
    var b=this; showErr(''); if(!valid(1)||!valid(2)) return;
    var email=tr(D.email).toLowerCase();
    if(!email){ showErr(errText('email-required')); return; }
    if(b.disabled) return;
    b.disabled=true;
    // step 1: the link must be free, then the code goes to the email
    if(OTP_FOR!==email){
      b.textContent=T('لحظة…','One moment…');
      var v=$('p-slug').value.trim();
      api('GET','slug-check&slug='+encodeURIComponent(v)).then(function(j){
        if(v && (!j.valid||!j.free)){ showErr(errText('slug')); checkSlug(); return; }
        return sendCode(email);
      }).catch(function(){ showErr(T('في مشكلة بالاتصال. جرّب مرة ثانية.','Connection problem. Please try again.')); })
      .then(function(){ b.disabled=false; pubLabel(); });
      return;
    }
    // step 2: publish with the code
    var code=$('p-otp').value.trim();
    if(!/^\d{6}$/.test(code)){ b.disabled=false; showErr(T('اكتب الرمز (6 أرقام) اللي وصلك على إيميلك.','Type the 6-digit code from your email.')); $('p-otp').focus(); return; }
    b.textContent=T('عم ننشر…','Publishing…');
    photoDirty=!!D.photo;
    photoPayload().then(function(photo){
      var body=cardBody(); if(photo) body.photo=photo; body.company_site=$('p-site').value; body.otp=code;
      return api('POST','',body);
    }).then(function(j){
      if(j.ok && j.ownerKey){
        OWN_KEY=j.ownerKey; store('rn-owner',OWN_KEY); photoDirty=false; resetOtp(); setPublished(j.card); tried.digital=true;
        toast(T('نشرنا بطاقتك! احفظ رابط التعديل بمكان آمن.','Your card is live! Keep the edit link somewhere safe.'));
      } else {
        if(j.error==='otp-expired'||j.error==='otp-tries'||j.error==='email-taken') resetOtp();
        if(j.error==='slug') checkSlug();
        showErr(errText(j.error));
      }
    }).catch(function(){ showErr(T('في مشكلة بالاتصال. جرّب مرة ثانية.','Connection problem. Please try again.')); })
    .then(function(){ b.disabled=false; pubLabel(); });
  });

  // photoOnly: a new or removed photo on a published card is saved straight away (the rest of the card as last published)
  function publishUpdate(photoOnly,otp){
    var drop=$('phDrop'); if(photoOnly) drop.classList.add('busy');
    var sent=photoOnly?JSON.parse(synced.replace(/#p$/,'')):cardBody();
    return photoPayload().then(function(photo){
      var body=JSON.parse(JSON.stringify(sent)); if(photo!==undefined) body.photo=photo; if(otp) body.otp=otp; return api('PUT','',body);
    }).then(function(j){
      // a new email on the card: confirm it with a code, then send the same changes again
      if(!j.ok && j.error==='otp-needed' && j.email){
        return api('POST','otp',{email:j.email,lang:lang,name:tr(D.name)}).then(function(o){
          if(!o.ok){ toast(errText(o.error)); return; }
          var code=window.prompt(T('غيّرت إيميل البطاقة. بعتنا رمز تأكيد على '+j.email+'، اكتبه هون:','You changed the card’s email. We sent a code to '+j.email+'; type it here:'));
          if(code) return publishUpdate(photoOnly,code.replace(/\D/g,''));
        });
      }
      if(j.ok){
        photoDirty=false; setPublished(j.card);
        // text edits not published yet stay marked as unpublished
        if(photoOnly){ synced=JSON.stringify(sent); markDirty(); }
        toast(photoOnly?(D.photo?T('حفظنا صورتك على بطاقتك المنشورة.','Your photo is saved on your published card.'):T('شلنا الصورة من بطاقتك المنشورة.','Photo removed from your published card.'))
          :(j.walletDevicesNotified?T('نشرنا التعديلات، وبطاقتك بالمحفظة رح تتحدّث.','Changes published; your Wallet pass will update.'):T('نشرنا التعديلات.','Changes published.')));
      }
      else if(j._status===401){ forgetOwner(); toast(errText('owner')); }
      else if(j._status===413) toast(errText('photo'));
      else toast(errText(j.error));
    }).catch(function(){ toast(T('في مشكلة بالاتصال. جرّب مرة ثانية.','Connection problem. Please try again.')); })
    .then(function(){ drop.classList.remove('busy'); markDirty(); });
  }
  function savePhotoNow(){ publishUpdate(true); }
  $('updBtn').addEventListener('click',function(){ if(!valid(1)||!valid(2)) return; this.disabled=true; publishUpdate(false); });

  $('copyEdit').addEventListener('click',function(){
    var link=location.origin+'/#edit='+OWN_KEY;
    (navigator.clipboard?navigator.clipboard.writeText(link):Promise.reject()).then(function(){ toast(T('نسخنا رابط التعديل.','Edit link copied.')); })
      .catch(function(){ window.prompt(T('انسخ رابط التعديل:','Copy your edit link:'),link); });
  });

  function forgetOwner(){ OWN_KEY=null; store('rn-owner',null); setPublished(null); }
  $('delBtn').addEventListener('click',function(){
    if(!window.confirm(T('أكيد بدك تحذف بطاقتك المنشورة؟ صفحتك ورابطك بيوقفوا، والباس بالمحفظة بيوقف يتحدّث. ما في تراجع.','Delete your published card? Your page and link stop working and the Wallet pass stops updating. This can’t be undone.'))) return;
    var b=$('delBtn'), label=b.textContent; b.disabled=true; b.textContent=T('عم نحذف…','Deleting…');
    api('DELETE','').then(function(j){ if(j.ok||j._status===401){ forgetOwner(); toast(T('حذفنا بطاقتك المنشورة.','Your published card was deleted.')); } else toast(errText(j.error)); })
      .catch(function(){ toast(T('في مشكلة بالاتصال. جرّب مرة ثانية.','Connection problem. Please try again.')); })
      .then(function(){ b.disabled=false; b.textContent=label; });
  });

  // Add to Apple Wallet: the server builds and signs the pass from the published card
  var isApple=/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  function addToWallet(btn){
    if(!PUB){
      showTry('digital',true); go(3);
      toast(WALLET_READY?T('انشر بطاقتك أول، وبعدها بتضيفها للمحفظة.','Publish your card first, then add it to Wallet.'):T('إضافة البطاقة لـ Apple Wallet قريباً.','Adding your card to Apple Wallet is coming soon.')); return;
    }
    if(btn) btn.disabled=true;
    api('POST','pass-link').then(function(j){
      if(j.ok && j.url){
        if(!isApple) toast(T('افتح هالصفحة على آيفون أو ماك (Safari) عشان تضيفها للمحفظة.','Open this page on an iPhone or Mac (Safari) to add it to Wallet.'));
        location.href=j.url; // Safari shows Apple's "Add to Wallet" sheet
      } else if(j.status==='setup_pending'){
        toast(T('Apple Wallet قيد التفعيل لرنلّي. الباس جاهز، بس لسا ما بينضاف.','Apple Wallet is being set up for Rennlli. Your pass is ready but can’t be added yet.'));
      } else if(j._status===401){ forgetOwner(); toast(errText('owner')); }
      else toast(errText(j.error));
    }).catch(function(){ toast(T('في مشكلة بالاتصال. جرّب مرة ثانية.','Connection problem. Please try again.')); })
    .then(function(){ if(btn) btn.disabled=false; });
  }
  all('[data-addwallet]').forEach(function(b){ b.addEventListener('click',function(){ addToWallet(b); }); });

  // start: wallet status, an edit link in the address, or a card this device already owns
  fetch('/api/cards?action=status').then(function(r){ return r.json(); }).then(function(j){ WALLET_READY=!!(j&&j.wallet); all('[data-wallet]').forEach(function(el){ el.hidden=(el.dataset.wallet==='on')!==WALLET_READY; }); }).catch(function(){});
  (function start(m){
    // an edit link from the card's email (#edit-token=…): swap it for this phone's own edit key, then go on as #edit=
    var t=!m&&location.hash.match(/^#edit-token=([a-f0-9]{32}\.\d+\.[a-f0-9]{40})$/);
    if(t){
      try{ history.replaceState(null,'',location.pathname+location.search+'#try'); }catch(e){}
      fetch('/api/cards?action=claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:t[1]})})
        .then(function(r){ return r.json(); })
        .then(function(j){ if(j.ok&&j.ownerKey){ store('rn-owner',j.ownerKey); start([null,j.ownerKey]); } else toast(T('رابط التعديل انتهى. ضيف ‎#edit‎ على آخر رابط بطاقتك واطلب واحد جديد.','This edit link has expired. Add #edit to the end of your card link to ask for a new one.')); })
        .catch(function(){ toast(T('في مشكلة بالاتصال. جرّب مرة ثانية.','Connection problem. Please try again.')); });
      return;
    }
    m=m||location.hash.match(/^#edit=([a-f0-9]{32}\.[a-f0-9]{48})$/);
    if(m){ store('rn-owner',m[1]); try{ history.replaceState(null,'',location.pathname+location.search+'#try'); }catch(e){} }
    OWN_KEY=stored('rn-owner'); if(!OWN_KEY) return;
    api('GET','').then(function(j){
      if(j.ok && j.card){ return loadCard(j.card).then(function(){ setPublished(j.card); if(m){ showTry('digital',true); go(3); toast(T('فتحنا بطاقتك المنشورة للتعديل.','Your published card is open for editing.')); } }); }
      if(j._status===401){ forgetOwner(); if(m) toast(errText('owner')); }
    }).catch(function(){});
  })(null);

  // the card on this phone's home screen: opens the card page, which shows how (or asks, on Android)
  $('homeLink').addEventListener('click',function(){ if(PUB) window.open(PUB.url+'#home','_blank','noopener'); });

  // ---------- register interest ----------
  var jCard='both';
  all('[data-jcard]').forEach(function(b){ b.addEventListener('click',function(){
    jCard=b.dataset.jcard; all('[data-jcard]').forEach(function(x){ x.setAttribute('aria-pressed',x===b?'true':'false'); });
  }); });
  function jErr(msg){ var e=$('jErr'); e.textContent=msg||''; e.hidden=!msg; }
  function isSample(k){ return DEF[k] && (tr(D[k])===DEF[k][0]||tr(D[k])===DEF[k][1]); }
  // carry over what the visitor typed in the demos, unless it is still the sample data
  $('interest').addEventListener('focusin',function(){
    var em=$('j-email'), nm=$('j-name');
    if(!em.value && tr(D.email) && tr(D.email)!=='fulan@example.com') em.value=tr(D.email);
    if(!nm.value && tr(D.name) && !isSample('name')) nm.value=tr(D.name);
  });
  $('jForm').addEventListener('submit',function(e){
    e.preventDefault(); jErr('');
    var em=$('j-email'), nm=$('j-name'), email=em.value.trim(), name=nm.value.trim();
    em.classList.remove('bad'); nm.classList.remove('bad');
    if(name.length<2){ nm.classList.add('bad'); nm.focus(); jErr(T('اكتب اسمك.','Please type your name.')); return; }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){ em.classList.add('bad'); em.focus(); jErr(T('اكتب إيميل صحيح، مثال: you@example.com','Please enter a valid email, for example you@example.com')); return; }
    var btn=$('jBtn'); btn.disabled=true; btn.textContent=T('لحظة…','One moment…');
    var t=[]; if(tried.digital) t.push('digital'); if(tried.classic) t.push('classic');
    fetch('/api/interest',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email:email,name:name,card:jCard,tried:t,lang:lang,company_site:$('j-site').value,source:'landing'})})
    .then(function(r){ return r.json().catch(function(){ return {ok:false}; }); })
    .then(function(j){
      if(j && j.ok){ $('jEmail').textContent=email; $('jForm').hidden=true; $('jDone').hidden=false; toast(T('سجّلناك! رح يوصلك إيميل أول ما ينزل التطبيق.','You’re on the list! We’ll email you when the app launches.')); }
      else if(j && j.error==='email'){ em.classList.add('bad'); jErr(T('الإيميل مش مزبوط.','That email looks wrong.')); }
      else if(j && j.error==='name'){ nm.classList.add('bad'); jErr(T('اكتب اسمك.','Please type your name.')); }
      else jErr(T('ما زبط التسجيل هلأ. جرّب كمان شوي.','We couldn’t sign you up just now. Please try again shortly.'));
    })
    .catch(function(){ jErr(T('في مشكلة بالاتصال. تأكد من الإنترنت وجرّب مرة ثانية.','Connection problem. Check your internet and try again.')); })
    .then(function(){ btn.disabled=false; btn.textContent=T('سجّلني','Sign me up'); });
  });
  $('jAgain').addEventListener('click',function(){ $('jForm').reset(); $('jDone').hidden=true; $('jForm').hidden=false; $('j-email').focus(); });

  // ---------- Arabic / English ----------
  var EN=window.RN_EN||{}, ATTR=['aria-label','placeholder','data-toast','title'];
  var nodes=[], attrs=[];
  (function collect(){
    var page=$('page'), w=document.createTreeWalker(page,NodeFilter.SHOW_TEXT,null), n;
    while((n=w.nextNode())){
      if(!AR.test(n.nodeValue)&&n.nodeValue.indexOf('↖')<0) continue;
      if(n.parentNode.closest('script,style,svg,template,[data-b],[data-en],[data-noi18n]')) continue;
      nodes.push({n:n,ar:n.nodeValue,key:n.nodeValue.replace(/\s+/g,' ').trim()});
    }
    all('*',page).forEach(function(el){ ATTR.forEach(function(a){ var v=el.getAttribute(a); if(v&&AR.test(v)) attrs.push({el:el,a:a,ar:v}); }); });
  })();
  var META={title:[document.title,'Rennlli · Digital business card in Arabic and English'],
            desc:[(document.querySelector('meta[name=description]')||{}).content,'1,000 business cards? One is all you need. Your digital business card is always ready. Create it and share it with anyone in a tap or with a QR code. Apple Wallet and Google Wallet are coming soon.']};
  function setLang(l,first){
    lang=l; var en=l==='en', html=document.documentElement, page=$('page');
    html.lang=l; html.dir=en?'ltr':'rtl'; page.lang=l; page.dir=en?'ltr':'rtl';
    nodes.forEach(function(x){
      if(!en){ x.n.nodeValue=x.ar; return; }
      var v=EN[x.key]; if(v==null) return;
      var m=x.ar.match(/^(\s*)[\s\S]*?(\s*)$/); x.n.nodeValue=m[1]+v+m[2];
    });
    attrs.forEach(function(x){ x.el.setAttribute(x.a, en&&EN[x.ar]!=null?EN[x.ar]:x.ar); });
    document.title=META.title[en?1:0];
    var md=document.querySelector('meta[name=description]'); if(md) md.content=META.desc[en?1:0];
    // elements whose English isn't keyed by Arabic text (numbers, mixed brand lines) carry it in data-en
    all('[data-en]',page).forEach(function(el){ if(el.dataset.ar==null) el.dataset.ar=el.textContent; el.textContent=en?el.dataset.en:el.dataset.ar; });
    all('#langSw [data-lang]').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.lang===l)); });
    // swap the sample details if the visitor hasn't changed them
    Object.keys(DEF).forEach(function(k){
      var mine=DEF[k][en?1:0], other=DEF[k][en?0:1];
      all('[data-k="'+k+'"]').forEach(function(i){ if(i.value===other||(first&&i.value===DEF[k][0])) i.value=mine; });
      if(D[k]===other||(first&&D[k]===DEF[k][0])) D[k]=mine;
    });
    $('dNext').textContent=label(step);
    if(!$('jBtn').disabled) $('jBtn').textContent=T('سجّلني','Sign me up');
    try{ localStorage.setItem('rn-lang',l); }catch(e){}
    render();
  }
  all('#langSw [data-lang]').forEach(function(b){ b.addEventListener('click',function(){ if(b.dataset.lang!==lang) setLang(b.dataset.lang); }); });

  restoreDraft(); applyTeam(); setLang(lang,true); drawQRs();
})();
