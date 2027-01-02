'use strict';
const $=s=>document.querySelector(s), main=$('#main'), modal=$('#modal');
const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const glyph=s=>[...s][0]||'', code=g=>'U+'+g.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
const langs={z:'Китайский',j:'Японский',k:'Корейский',v:'Вьетнамский'};
const tags={z:'zh-CN',j:'ja',k:'ko',v:'vi'};
const regions={c:['Китай','Упрощённое','zh-CN'],t:['Тайвань','Традиционное','zh-TW'],h:['Гонконг','Традиционное','zh-HK'],j:['Япония','Современное','ja'],o:['Япония','Кюдзитай','ja'],k:['Корея','Ханча','ko'],v:['Вьетнам','Chữ Hán','vi'],n:['Вьетнам','Chữ Nôm','vi'],u:['Unicode','Без региона','und']};
const names={same:'Совпадение',partial:'Частичное совпадение',false:'Возможные ложные друзья',unknown:'Не проверено'};
const icons={
 palette:'M12 3a9 9 0 1 0 0 18c1.7 0 2.4-1.6 1.4-3-1.4-2 .2-3.8 2.3-3.8H18C24 14.2 21.3 3 12 3Z M7 11h.5M10 7.7h.5M15 8h.5M17.5 11h.5',
 sound:'M4 10v4m4-8v12m4-15v18m4-14v10m4-7v4',
 search:'M21 21l-5-5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 compare:'M3 7h17l-5-5 M21 17H4l5 5',
 book:'M4 20V5q0-2 2-2h14v14H7q-3 0-3 2.5T7 22h13M9 3v14',
 settings:'M9.5 4l.6-2h3.8l.6 2 2.4 1.4 2.3-.4 2 3.4-1.6 1.8v3.6l1.6 1.8-2 3.4-2.3-.4-2.4 1.4-.6 2h-3.8l-.6-2-2.4-1.4-2.3.4-2-3.4 1.6-1.8v-3.6L2.8 8.4l2-3.4 2.3.4z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 heart:'M6 3h12v18l-6-4-6 4z', back:'M20 12H4m7-7-7 7 7 7', right:'M9 5l7 7-7 7',
 filter:'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 close:'M6 6l12 12M6 18 18 6',history:'M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v5l3 2',
 play:'M7 4v16l13-8z', pause:'M8 5v14 M16 5v14',check:'M4 13l5 5L20 6',
 pen:'M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4',sun:'M3 17h18M6 20h12M6 14a6 6 0 0 1 12 0M12 2v3M3 6l2 2m16-2-2 2',
 plus:'M4 12h16M12 4v16',prev:'M17 5l-8 7 8 7M5 5v14',next:'M7 5l8 7-8 7M19 5v14',
 trash:'M3 6h18M6 6l1 15h10l1-15M10 6V3h4v3M10 10v7m4-7v7',
};
const icon=(k,fill=false)=>'<svg width="22" height="22" viewBox="0 0 24 24" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
const btn=(a,txt,v='',cl='',title='')=>'<button type="button" class="'+cl+'" data-a="'+a+'" data-v="'+esc(v)+'"'+(title?' aria-label="'+esc(title)+'" title="'+esc(title)+'"':'')+'>'+txt+'</button>';
const ib=(a,k,title,v='',cl='')=>btn(a,icon(k,cl.includes('saved')),v,'icon '+cl,title);
const chip=(a,v,txt,on)=>btn(a,esc(txt),v,'chip'+(on?' active':''));
const han=(g,r='u',cl='')=>'<span class="han '+cl+(privateNom(g)?' privateNom':'')+'" lang="'+(regions[r]?.[2]||'und')+'">'+esc(privateNom(g)?nomCode(g):g)+'</span>';
const strip=s=>s.trim().normalize('NFC').toLowerCase().replace(/[\s'’\-]/gu,'').replace(/./gu,c=>{
  const b=c.normalize('NFD')[0];
  return /[a-z]/.test(b)?b:c==='đ'?'d':c==='ё'?'е':/[ァ-ヶ]/.test(c)?String.fromCodePoint(c.codePointAt(0)-96):c;
});
function norm(q){
  if(/^U\+[0-9a-f]{4,6} U\+[0-9a-f]{4,6}$/i.test(q.trim())){
    const parts=q.trim().split(' ').map(s=>parseInt(s.slice(2),16));
    if(parts.every(n=>n<=0x10ffff))return String.fromCodePoint(...parts);
  }
  const m=/^U\+([a-f0-9]{1,6})$/i.exec(q.trim());
  if(!m)return q.trim();
  const cp=parseInt(m[1],16);
  return cp>0x10ffff||cp<32||cp>=0xd800&&cp<=0xdfff?'':String.fromCodePoint(cp);
}
const isHan=g=>/^\p{Script=Han}$/u.test(g);
const pending=new Map();let seq=0;
function native(action,args={}){
  return new Promise((resolve,reject)=>{
    const uid=++seq;
    pending.set(uid,{resolve,reject});
    window.Siyu.postMessage(JSON.stringify({uid,action,...args}));
  });
}
window.receive=(uid,value,error)=>{
  const p=pending.get(uid); if(!p)return;
  pending.delete(uid); if(error)p.reject(Error(error));else p.resolve(value);
};
const local=initialData&&new Map(initialData.map(d=>[d.id,d]));
const desktop=document.documentElement.dataset.desktop==='true';
let installed;
async function request(action,args={}){
  const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...args,action})});
  if(!res.ok)throw Error('Siyu '+action+': '+res.status);
  return res.json();
}
async function get(id){
  if(id.startsWith('c:reference:'))return glyphDoc(id.slice(12));
  if(id.startsWith('u:'))return glyphs[id.slice(2)]?glyphDoc(id.slice(2)):unknown(id.slice(2));
  if(!local){const d=await native('get',{id});return d&&prepareForms(d)}
  if(local.has(id)||!desktop)return local.get(id);
  const d=await request('get',{id});return d&&prepareForms(d);
}
function unknown(g){
  return {id:'u:'+g,kind:'c',ru:'Нет данных',en:'',read:['','','',''],forms:[{g,r:'u',keys:[],n:0,parts:''}],source:'Unicode · код символа',paths:{}};
}
function matches(f,o){
  return (!o.rad||f.keys.some(k=>k[0]===o.rad||k[1]===keyNumber(o.rad)))&&(!o.n||f.n===o.n)&&(!o.part||partTokens(o.part).every(g=>containsPart(f,g)))&&(!o.region||f.r===o.region);
}
async function find(o={}){
  const {q='',lang='',kind='',rad='',n=0,part='',region='',member='',min=0,limit=60}=o;
  const term=strip(q);
  if(!nativeQuery(lang,q))return [];
  const result=[];
  const shape=rad||part||region||n;
  const near=(!shape&&!member&&!min&&kind!=='c')?readingGlyphs(q,lang):[];
  if(n&&!q)return kind==='w'||min?[]:referenceSearch(o,[]).map(x=>x.d);
  if(!local){
    const docs=await native('find',{term,lang,kind,rad,n,part,region,member,min,limit:o.continuous?-1:limit});
    for(const d of docs){
      prepareForms(d);
      if(!shape||d.forms?.some(f=>matches(f,o)))result.push({d,rank:d.rank||0});
    }
  }
  for(const d of initialData||[]){
    if(lang&&!d.langs.includes(lang)||kind&&kind!==d.kind||min>d.langs.length||member&&![...member].some(c=>d.members?.includes(c)))continue;
    if((n||rad||part||region)&&!d.forms?.some(f=>matches(f,o)))continue;
    if(lang&&term&&!isHan(q)&&!/[а-яё]/i.test(q)){
      const candidates=d.forms?[d.read['zjkv'.indexOf(lang)],lang==='z'?glyphs[d.head]?.[4]:'']:
        d.items.filter(i=>i.lang===lang).flatMap(i=>[i.text,i.reading,i.han]);
      if(!candidates.filter(Boolean).some(s=>s.split(/[\/ ·]+/).concat(s).some(v=>strip(v).startsWith(term)))&&
         !d.items?.some(i=>i.lang===lang&&writtenForms(i).some(s=>[...s].some(c=>near.includes(c)))))continue;
    }
    const rank=term?(Object.hasOwn(d.terms,term)?d.terms[term]:null)??(Object.keys(d.terms).some(k=>k.startsWith(term))?4:9):0;
    if(rank<9)result.push({d,rank});
    else if(near.length&&d.items?.some(i=>(!lang||i.lang===lang)&&writtenForms(i).some(s=>[...s].length>1&&[...s].some(c=>near.includes(c)))))result.push({d,rank:1});
  }
  if(desktop&&!part){
    const external=await request('find',{q,lang,kind,rad,n,part,region,member,min,limit,readGlyphs:near.slice(0,12).join('')});
    // Supplement starter pronunciations only when both spellings match.
    const phonetics=new Map();
    const soundKey=i=>[i.lang,i.text,i.han].join('|');
    for(const d of external)for(const i of d.items||[]){
      if(i.ipa&&i.han)phonetics.set(soundKey(i),i.ipa);
    }
    for(const {d} of result)for(const i of d.items||[]){
      if(!i.ipa&&i.han)i.ipa=phonetics.get(soundKey(i));
    }
    for(const d of external){
      const curated=d.id.startsWith('w:shared:')&&local.get('w:'+d.base);
      if(curated&&[...d.langs].every(l=>curated.langs.includes(l))&&result.some(x=>x.d===curated))continue;
      prepareForms(d);
      if(!shape||d.forms?.some(f=>matches(f,o)))result.push({d,rank:d.rank});
    }
  }
  result.push(...referenceSearch(o,result.map(x=>x.d)));
  const sorted=result.sort((a,b)=>a.rank-b.rank).map(x=>x.d);
  const hits=lang&&term&&!isHan(q)&&!/[а-яё]/i.test(q)?sorted.filter(d=>!d.forms||
    [d.read['zjkv'.indexOf(lang)],lang==='z'?glyphs[d.head]?.[4]:''].filter(Boolean).some(s=>s.split(/\s+/).some(v=>strip(v).startsWith(term)))||near.includes(d.head)):sorted;
  const end=o.continuous?hits.length:limit;
  if(near.length){
    const chars=hits.filter(d=>d.forms&&d.forms.some(f=>near.includes(f.g))).slice(0,4);
    const words=hits.filter(d=>d.items?.some(i=>writtenForms(i).some(s=>[...s].length>1&&[...s].some(c=>near.includes(c))))).slice(0,5);
    return [...new Set([...hits.slice(0,1),...chars,...words,...hits])].slice(0,end);
  }
  return hits.slice(0,end);
}
let user={theme:'light',dark:false,size:100,scale:100,decor:true,history:[],stars:[],notes:{},groups:{},votes:{},order:'zjkv',readings:true,meaningLang:'ru'};
let st={page:'home',q:'',lang:'',filters:{}},stack=[], current, day, playTimer, tick=0, toastTimer;
const ref=(d,f)=>[d.id,f?.g||'',f?.r||''];
const pack=x=>JSON.stringify(x);
const key=x=>pack(x.slice(0,2));
const starred=x=>user.stars.some(s=>key(s)===key(x));
const star=x=>ib('star','heart',starred(x)?'Убрать из избранного':'В избранное',pack(x),starred(x)?'saved':'');
const section=(label,content='',tail='')=>'<section><div class="section"><h2>'+ornament('mark')+esc(label)+'</h2>'+tail+'</div>'+content+'</section>';
const empty=(text,sub='')=>'<div class="empty"><b>'+esc(text)+'</b><p>'+esc(sub)+'</p></div>';
function toast(s){$('#toast').textContent=s;$('#toast').className='show';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').className='',2100)}
function fail(e){console.error(e);toast('Не удалось выполнить действие. Проверьте данные.')}
function save(){
  if(!local)return native('save',{body:JSON.stringify(user)}).catch(fail);
  try{localStorage.setItem('siyu1',JSON.stringify(user))}catch{toast('Память браузера недоступна. Настройки действуют до закрытия.')}
}
function style(){
  const root=document.documentElement;
  applyTheme(root);
  root.style.fontSize=user.size+'%';root.style.setProperty('--scale',user.scale/100);
  const meta=document.querySelector('meta[name=theme-color]');
  const background=getComputedStyle(root).getPropertyValue('--bg').trim();
  if(meta.content!==background){
    meta.content=background;
    if(!local)window.Siyu.postMessage(JSON.stringify({action:'appearance',rgb:parseInt(background.slice(1),16),dark:user.dark}));
  }
}
const pages={home:['search','Поиск'],catalog:['grid','Знаки'],compare:['compare','Сравнение'],library:['book','Библиотека'],settings:['settings','Настройки']};
function chrome(){
  const p=st.page, active=p==='detail'?stack[0]?.page||'home':p;
  const nav=Object.entries(pages).map(([v,[k,t]])=>btn('page',icon(k)+'<span>'+t+'</span>',v,active===v?'on':'')).join('');
  const brand='<div class="brand"><svg viewBox="0 0 40 40" width="38" height="38"><rect x="1" y="1" width="38" height="38" rx="10" fill="var(--a)"/><g stroke="white" fill="none" stroke-width="2.1" stroke-linejoin="round"><path d="M7 11Q16 10 20 15Q24 10 33 11V28Q25 27 20 31Q15 27 7 28Z M20 15V31 M11 16Q14 16 16 18 M24 18Q26 16 29 16 M11 21Q14 21 16 23M24 23Q26 21 29 21"/></g></svg><strong lang="zh">四语</strong><span>Словарь</span></div>';
  $('#head').innerHTML='<svg class="ribbon" aria-hidden="true"><rect width="100%" height="100%"/></svg><div class="bar">'+(p==='detail'?'<div class="row">'+ib('back','back','Назад')+'<b>'+(st.x[0].startsWith('w:')?'Слово':'Иероглиф')+'</b></div>':brand)+'<div class="desktop">'+nav+'</div><div class="row">'+ib('palette','palette','Оформление')+(p==='detail'?ib('note','pen','Заметка и коллекции')+star(st.x):ib('history','history','История')+ib('favorites','heart','Избранное'))+'</div></div>';
  $('#nav').innerHTML=nav;
}
function go(state,push=true){
  if(push)stack.push({...st,y:scrollY});
  else stack=[];
  st=state;render();window.scrollTo(0,0);
}
function back(){
  if(modal.open){modal.close();return}
  if(stack.length){st=stack.pop();render().then(()=>window.scrollTo(0,st.y||0));return}
  if(st.page!=='home'||st.q)go({page:'home',q:'',filters:{}},false);
  else if(!local)native('exit');
}
window.appBack=back;
function openCard(x,compare=false){
  if(st.page==='detail'&&key(st.x)===key(x)){st.x=x;render();return}
  user.history=[x,...user.history.filter(s=>key(s)!==key(x))].slice(0,50);save();
  go({page:'detail',x,compare,tab:'info'});
}
const languageBar=()=>'<div class="chips">'+chip('lang','','Все',!st.lang&&!st.shared)+Object.entries(langs).map(([l,s])=>chip('lang',l,s,st.lang===l)).join('')+chip('shared','','Совпадения',st.shared)+'</div>';
function searchBox(){
  return '<div class="search"><label>'+icon('search')+'<input autocomplete="off" type="text" enterkeyhint="search" autocapitalize="off" id="q" maxlength="100" placeholder="Иероглиф, слово или перевод" aria-label="Поиск" value="'+esc(st.q)+'"></label>'+ib('clear','close','Очистить запрос','','clear'+(st.q?'':' hidden'))+(st.page==='home'?ib('filter','filter','Фильтры','',Object.keys(st.filters||{}).length?'tinted':''):'')+'</div>';
}
function chooseForm(d,q='',o={},r=''){
  const candidates=d.forms.filter(f=>matches(f,o));
  if(d.head&&!q&&(o.part||o.region||o.rad||o.n))return candidates.find(f=>f.g===d.head&&f.r===r)||candidates.find(f=>f.g===d.head)||candidates[0]||d.forms[0];
  return candidates.find(f=>f.g===q&&f.r===r)||candidates.find(f=>f.g===q)||candidates.find(f=>f.r===r)||candidates[0]||d.forms[0];
}
function result(d,q='',o={},x=null){
  const ch=d.kind==='c', lang=st.lang||'', preferred=lang||user.order[0];
  const compact=!q&&!lang&&st.page==='home'&&!Object.keys(o).length;
  const f=ch?chooseForm(d,d.matchedGlyph||x?.[1]||q,o,x?.[2]||({j:'j',k:'k',v:'v'}[lang]||'')):null;
  const items=ch?[]:[...user.order].map(l=>d.items.find(i=>i.lang===l)).filter(Boolean);
  const item=items.find(i=>i.lang===lang)||items.find(i=>i.text.split('/').includes(q))||
    items.find(i=>q&&[i.text,i.reading].some(s=>s&&strip(s)===strip(q)))||items[0];
  const multi=!ch&&!lang&&!compact&&items.length>1;
  const readings=[];
  let title, label, meaning;
  function line(l,text){
    if(text)readings.push('<span lang="'+tags[l]+'"><b>'+shortLang[l]+'</b>'+esc(text)+'</span>');
  }
  if(ch){
    title=han(f.g,f.r);
    meaning=gloss(d);
    label=nomCode(f.g);
    const languages=lang?[lang]:compact?[preferred]:[...user.order];
    if(user.readings)for(const l of languages){
      if(l==='v'){
        const words=vietnameseReadings(f.g,d.read[3]).slice(0,4);
        line(l,words.join(', '));
      }else line(l,d.read['zjkv'.indexOf(l)]);
    }
  }else{
    const forms=item.text.split('/');
    const head=forms.find(s=>s===q)||forms[0];
    const native=item.lang==='k'||item.lang==='v';
    const written=(item.han||'').split('/').filter(Boolean);
    const matched=items.some(i=>writtenForms(i).includes(q));
    const spelling=multi?(matched?q:d.base):native?written.find(s=>[...s].some(isHan))||head:head;
    let variants=multi?items.flatMap(i=>[...i.text.split('/'),...(i.han||'').split('/')]).filter(s=>s&&[...s].every(isHan)):
      native?written:[...forms,...written];
    variants=[...new Set(variants)].filter(v=>v!==spelling);
    title='<span class="han" lang="'+(multi?'zh-Hant':tags[item.lang])+'">'+esc(spelling)+'</span>'+
      (variants.length?'<span class="resultVariants" lang="'+tags[item.lang]+'">'+esc(variants.join(' / '))+'</span>':'');
    meaning=multi?(d.ru||d.en?gloss(d):[...new Set(items.map(i=>gloss(i,d)))].join(' · ')):gloss(item,d);
    label=multi?items.map(i=>shortLang[i.lang]).join(' · '):langs[item.lang];
    for(const i of multi?items:[item]){
      const localForm=i.text.split('/')[0];
      const nativeText=multi&&![...localForm].every(isHan)?localForm:'';
      const sounds=user.readings?[nativeReading(i.lang,i.reading),i.lang==='k'?i.text:i.lang==='j'?'':i.ipa]:[];
      if(i.lang==='v'&&user.readings){
        line('v',[...new Set([localForm,...sounds].filter(s=>s&&s!==spelling))].join(' · '));
        continue;
      }
      line(i.lang,[...new Set([nativeText,...sounds].filter(s=>s&&(s!==spelling||i.lang==='k')))].join(' · '));
    }
  }
  const source=compact?'':item?.source||d.source||'';
  const meta=(multi||ch?'':flag(item.lang))+esc(label)+(source&&!multi?' · '+esc(source):'');
  return btn('open','<span class="resultText"><span class="resultHead">'+title+'</span><small>'+meta+'</small><strong>'+esc(meaning)+'</strong></span>'+
    '<span class="resultForms">'+
    (readings.length?'<span class="resultReadings">'+readings.join('')+'</span>':'')+'</span>'+icon('right'),
    pack(ref(d,f)),'result'+(multi?' multilingual':''));
}
function hero(){
  const f=day.forms[0];
  return '<div class="hero">'+$('#art').innerHTML+ornament('scene')+btn('open','<span class="eyebrow">'+icon('sun')+' Иероглиф дня</span>'+han(f.g,f.r,'daily')+'<span class="daycaption">'+esc(day.read[0].split(' ')[0])+' <em>·</em> '+esc(day.ru)+'</span>',pack(ref(day,f)),'dayButton')+star(ref(day,f))+'</div>';
}
async function home(){
  const cmp=st.page==='compare';
  main.innerHTML='<div class="searchArea">'+(cmp?'<h1>Сравнение языков</h1>':'')+searchBox()+(cmp?'<div class="chips"><span>Языков</span>'+[2,3,4].map(n=>chip('min',n,n===4?'Все 4':'От '+n,(st.min||2)===n)).join('')+'</div>':languageBar())+'</div><div id="results"></div>';
  await results();
}
function compoundResults(list,q){
  const exact=d=>d.items?.some(i=>[i.text,i.han,i.reading].some(s=>s?.split('/').some(t=>t===q)));
  const words=list.filter(exact);
  const text=[...q].some(isHan)?q:words.flatMap(d=>d.items.flatMap(writtenForms)).find(s=>[...s].length>1)||'';
  if([...text].length<2||nomKey(text))return list;
  const chars=[...new Set([...text].filter(isHan))].map(g=>{
    const d=initialData?.find(d=>d.forms?.some(f=>f.g===g))||glyphDoc(g);
    return {...d,matchedGlyph:g};
  });
  // Many dictionaries can describe the same word. Keep the breakdown visible before duplicates.
  return [...words.slice(0,1),...chars,...words.slice(1),...list.filter(d=>!exact(d)&&!chars.some(c=>c.id===d.id))];
}
let loading;
async function* scan(options,signal){
  const {q='',lang=''}=options;
  const readGlyphs=readingGlyphs(q,lang).join('');
  const res=await fetch('/api',{method:'POST',signal,headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...options,action:'scan',readGlyphs})});
  if(!res.ok)throw Error('Siyu scan: '+res.status);
  const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer='';
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      const lines=(buffer+value).split('\n');
      buffer=lines.pop();
      for(const line of lines)yield JSON.parse(line);
    }
  }finally{reader.cancel().catch(()=>{})}
}
// Keep large indexes incremental. Stop reading ahead when many screens are already available.
async function fillList(grid,opts,first,draw){
  loading?.abort();
  const controller=loading=new AbortController(), {signal}=controller;
  const seen=new Set(first.map(d=>d.id));
  const tail=document.createElement('div');
  grid.after(tail);
  async function append(rows){
    if(signal.aborted)return;
    const batch=[];
    for(const d of rows){
      if(seen.has(d.id))continue;
      const curated=d.id.startsWith('w:shared:')&&local?.get('w:'+d.base);
      if(curated&&seen.has(curated.id)&&[...d.langs].every(l=>curated.langs.includes(l)))continue;
      if(d.forms){
        if(!d.id.startsWith('c:reference:'))prepareForms(d);
        if(!d.forms.some(f=>matches(f,opts)))continue;
      }
      seen.add(d.id);batch.push(draw(d));
    }
    if(!batch.length)return;
    grid.insertAdjacentHTML('beforeend',batch.join(''));
    await new Promise(resolve=>setTimeout(resolve,0));
    if(!signal.aborted&&seen.size>2000&&tail.getBoundingClientRect().top>innerHeight*5){
      await new Promise(resolve=>{
        const finish=()=>{observer.disconnect();signal.removeEventListener('abort',finish);resolve()};
        const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting)finish()},{rootMargin:'3200px'});
        observer.observe(tail);signal.addEventListener('abort',finish);
      });
    }
  }
  try{
    if(!nativeQuery(opts.lang,opts.q))return;
    if(desktop&&!opts.part&&!(opts.n&&!opts.q)){
      for await(const rows of scan(opts,signal)){
        if(signal.aborted)return;
        await append(rows);
      }
    }
    let batch=[];
    for(const {d} of references({...opts,limit:Infinity},first)){
      if(signal.aborted)return;
      batch.push(d);
      if(batch.length===96){await append(batch);batch=[]}
    }
    await append(batch);
  }catch(error){
    if(!signal.aborted)fail(error);
  }finally{tail.remove()}
}
async function results(){
  loading?.abort();
  const id=++tick,q=norm(st.q||''),cmp=st.page==='compare'||st.shared,o=st.filters||{},limit=desktop?96:1000;
  const active=Object.values(o).some(Boolean);
  if(!st.q&&!cmp&&!active&&!st.lang){
    const popular=await Promise.all(['w:學生','c:水','w:漢字','c:學','c:龍'].map(get));
    const history=await Promise.all(user.history.slice(0,5).map(x=>get(x[0])));
    if(id!==tick)return;
    const recent=user.history.length?section('Недавние',history.map((d,i)=>d?result(d,'',{},user.history[i]):'').join(''),btn('history','Все','','action')):'';
    $('#results').innerHTML='<div class="homegrid"><div>'+hero()+section('Попробуйте найти','<div class="wrap">'+['學','学生','がくせい','학생','học sinh','水','U+5B78'].map(q=>chip('try',q,q)).join('')+'</div>')+'</div><div>'+recent+section('Популярные запросы',popular.map(d=>result(d)).join(''))+'</div></div>';
    return;
  }
  if(desktop)$('#results').innerHTML='<p role="status">Поиск…</p>';
  const opts={...o,q,continuous:true,lang:st.lang,kind:cmp?'w':o.kind,min:cmp?st.min||2:0,limit};
  let list=st.q&&!q?[]:await find(opts);
  if(id!==tick)return;
  if(!cmp&&!active&&q&&nativeQuery(st.lang,q))list=compoundResults(list,q);
  if(isHan(q)&&active)list=list.filter(d=>!d.forms||d.forms.some(f=>f.g===q&&matches(f,o)));
  if(!cmp&&!active&&!st.lang&&[...q].length===1&&(isHan(q)||!list.length||/^U\+/i.test(st.q))&&!list.some(d=>d.forms?.some(f=>f.g===q)))list.unshift(unknown(q));
  const summary=[o.rad&&'Ключ '+o.rad,o.n&&o.n+' черт',o.part&&'Состав '+o.part,o.region&&regions[o.region][0],o.kind==='c'?'Иероглифы':o.kind==='w'?'Слова':''].filter(Boolean).join(' · ');
  $('#results').innerHTML=(active?'<div class="section"><b>'+esc(summary)+'</b>'+btn('reset','Сбросить','','action')+'</div>':'')+section(cmp?'Общие слова':'Результаты',list.length?'<div class="listgrid">'+list.map(d=>result(d,q,o)).join('')+'</div>':empty('Ничего не найдено','Попробуйте другое написание или снимите фильтры.'));
  if(list.length)fillList($('#results .listgrid'),opts,list,d=>result(d,q,o));
}
function options(map,selected){return Object.entries(map).map(([v,t])=>'<option value="'+esc(v)+'" '+(selected===v?'selected':'')+'>'+esc(t)+'</option>').join('')}
function popup(title,body){
  modal.innerHTML='<div class="section"><h2>'+esc(title)+'</h2>'+ib('dismiss','close','Закрыть')+'</div>'+body;
  modal.showModal();
}
function filters(){
  const o=st.filters||{};
  popup('Фильтры','<form id="filters"><label>Тип статьи<select name="kind">'+options({'':'Все',c:'Иероглифы',w:'Слова'},o.kind)+'</select></label><div class="pair"><label>Ключ<input name="rad" placeholder="Например, 木" maxlength="2" value="'+esc(o.rad)+'"></label><label>Число черт<input type="number" min="1" max="200" name="n" placeholder="Любое" value="'+esc(o.n)+'"></label></div><label>Компоненты<input name="part" placeholder="Например, 日月" maxlength="16" value="'+esc(o.part)+'"></label><label>Регион и система<select name="region">'+options({'':'Все',...Object.fromEntries(Object.entries(regions).map(([k,r])=>[k,r[0]+' · '+r[1]]))},o.region)+'</select></label><p>Ключ, черты и компоненты относятся к конкретной форме иероглифа.</p><div class="pair">'+btn('reset','Сбросить','','secondary')+'<button class="primary">Применить</button></div></form>');
}
function componentTiles(){
  const mode=user.script||'t', input=$('#componentQuery').value.trim();
  const groups=new Set();
  for(const g of componentMap().keys()){
    const label=partForm(g,mode);
    if(input&&!partGroup(g).some(c=>input.includes(c)))continue;
    groups.add(label);
  }
  const strokes=g=>Number(glyphs[g]?.[1]?.split(' ')[0])||Infinity;
  const list=[...groups].sort((a,b)=>strokes(a)-strokes(b)||a.codePointAt(0)-b.codePointAt(0));
  $('#components').innerHTML='<div class="radgrid">'+list.map(g=>
    btn('facet',han(g,mode)+'<small>'+(Number.isFinite(strokes(g))?strokes(g):'—')+'</small>',g,'tile')).join('')+'</div>';
  $('#componentGo').disabled=!input;
}
async function catalog(){
  const tab=st.tab||'rad', mode=user.script||'t';
  const selector=tab==='n'?'':'<div class="segmented scripts" aria-label="Начертание">'+choices({c:'简',t:'繁'},'script',mode)+'</div>';
  main.innerHTML='<div class="section"><h1>Иероглифы</h1>'+selector+'</div><div class="chips">'+
    [['rad','Ключи'],['part','Графемы'],['n','Черты']].map(([k,t])=>chip('tab',k,t,tab===k)).join('')+'</div><div id="catalog"></div>';
  const id=++tick;
  if(tab==='part'){
    $('#catalog').innerHTML=section('Компоненты','<div class="componentEntry"><input id="componentQuery" aria-label="Графемы" placeholder="Например, 日月" maxlength="32" value="'+esc(st.parts)+'"><button type="button" class="primary" data-a="components" id="componentGo">Найти</button></div>'+
      '<p class="hint">Выберите одну графему или введите несколько, чтобы найти их вместе.</p><div id="components"></div>');
    componentTiles();return;
  }
  if(tab==='rad'){
    const counts=[6,23,31,34,23,29,20,9,11,8,6,4,4,2,1,2,1];
    let start=0;
    $('#catalog').innerHTML='<h2>214 ключей Канси</h2>'+counts.map((n,i)=>{
      const offset=start;start+=n;
      return section(strokeCount(i+1),'<div class="radgrid">'+[...radicals.slice(offset,start)].map((g,j)=>
        btn('facet',han(mode==='c'?simpleKeys[g]||g:g,mode)+'<small>№ '+(offset+j+1)+'</small>',g,'tile')).join('')+'</div>');
    }).join('');
    return;
  }
  const values=local?initialData.flatMap(d=>d.forms?.map(f=>f.n)||[]):await native('facets',{tab});
  if(id!==tick)return;
  const counts=new Set([...values,...installed?.n||[]]);
  for(const g of glyphOrder)for(const n of glyphs[g][1].split(' '))counts.add(Number(n));
  $('#catalog').innerHTML=section('Количество черт','<div class="radgrid">'+[...counts].filter(Boolean).sort((a,b)=>a-b).map(n=>btn('facet',String(n),n,'tile',strokeCount(n))).join('')+'</div>');
}
function sources(d){
  return section('Источник статьи','<p>'+esc(d.source)+'</p><p>'+esc(d.license||'Авторская учебная подборка. Данные неполные и требуют словарной сверки.')+'</p>'+(d.forms?.some(f=>f.g==='竜')?'<p>Дополнительная классификация 竜 по ключу 立 — 漢典, раздел 康熙字典.</p>':'')+(d.forms?.some(f=>f.g==='𡨸')?'<p>Chunom.org · U+21A38, ⿰宁字.</p>':''));
}
function writtenForms(i){
  return [i.text,i.han].filter(Boolean).flatMap(s=>s.split('/')).filter(s=>[...s].some(isHan));
}
async function relatedReadings(d){
  const item=d.items[0], forms=writtenForms(item);
  if(!forms.length||(!desktop&&d.items.length>1))return [];
  const q=[...d.base].every(isHan)?d.base:forms[0];
  const matches=await find({q,kind:'w',limit:35});
  const candidates=matches.filter(m=>m.id!==d.id&&m.items.some(i=>writtenForms(i).some(s=>forms.includes(s))));
  // Only complete a word from an explicit spelling group. Never concatenate isolated character readings.
  const group=candidates.find(m=>m.items.length>1&&m.items.some(i=>i.lang===item.lang&&
    i.text.split('/').some(s=>item.text.split('/').includes(s))));
  const extra=group&&d.items.length===1?[...group.items]:[];
  for(const other of candidates.flatMap(m=>m.items)){
    const base=d.items.find(i=>i.lang===other.lang)||extra.find(i=>i.lang===other.lang);
    if(!base||!other.text.split('/').some(s=>base.text.split('/').includes(s)))continue;
    if(other.lang==='j'&&other.reading&&base.reading){
      const kana=s=>s.split(/[\s/·]+/).filter(t=>/^[ぁ-ゖァ-ヺー]+$/.test(t)).map(strip);
      if(kana(other.reading).some(v=>kana(base.reading).includes(v))&&/[a-z]/i.test(other.reading))extra.push(other);
    }
    if(other.ipa&&other.han&&other.han===base.han)extra.push(other);
    if(other.reading?.includes('粵 ')&&other.reading.includes('普通话 ')){
      const pin=other.reading.split('普通话 ')[1].split(' · ')[0];
      if(strip(pin.replace(/[0-6]/g,''))===strip(base.reading||''))extra.push(other);
    }
  }
  return extra;
}
function wordFacts(d){
  const all=d.items.flatMap(writtenForms);
  const formsList=[...new Set([d.base,...all].filter(s=>[...s].some(isHan)))];
  const primary=formsList[st.spelling||0]||formsList[0]||d.base;
  const selector=formsList.length>1?'<div class="wrap">'+formsList.map((s,i)=>chip('spelling',i,s,i===(st.spelling||0))).join('')+'</div>':'';
  const chars=[...new Set([...primary].filter(isHan))];
  const content=chars.map(g=>{
    const row=glyphs[g];
    const head=btn('glyph',han(g)+'<span>'+code(g)+'</span>'+icon('right'),g,'glyphLink');
    if(!row)return head;
    const preferred={z:'c',j:'j',k:'k',v:'v'}[d.items[0].lang];
    const forms=regionalForms(g).filter(f=>f.g===g);
    const f=enrichForm(forms.find(f=>f.g===g&&f.r===preferred)||forms.find(f=>f.g===g)||{g,r:'u'});
    const keys=f.keys.map(([k,n])=>btn('rad',han(k)+' № '+n,k,'action')).join(' · ');
    const parts=[...new Set(partTokens(f.parts))].map(c=>btn('part',han(c),c,'piece')).join('');
    return '<div class="wordGlyph">'+head+'<div class="glyphStats">'+keys+'<small>'+strokeCount(f.n)+'</small></div>'+
      idsLine(f)+'<div>'+parts+'</div></div>';
  }).join('');
  return '<aside class="facts rail" id="facts"><div class="paperPanel"><h2>'+icon('grid')+'Разбор слова</h2>'+
    selector+(content||'<small>В записи нет иероглифов</small>')+'</div><details class="references"><summary>Источники</summary>'+sources(d)+'</details></aside>';
}
function word(d,extra=[]){
  const status=user.votes[d.id]||d.status, single=d.items.length===1;
  const order=single?[...new Set([d.items[0].lang,...user.order])]:[...user.order];
  const rows=order.map(l=>{
    const item=d.items.find(i=>i.lang===l)||extra.find(i=>i.lang===l);
    const heading='<h3><span class="langTag">'+shortLang[l]+'</span>'+langs[l]+'</h3>';
    if(!item)return '<div class="readingBlock">'+heading+'<small>Нет данных</small></div>';
    const ideographs=['k','v'].includes(l)?writtenForms(item):[];
    const spellings=[...new Set(ideographs.length?ideographs:[item.text,item.han].filter(Boolean).flatMap(s=>s.split('/')))];
    const related=extra.filter(i=>i.lang===l&&i!==item);
    const sounds=[item,...related].flatMap(i=>[nativeReading(l,i.reading),l==='k'?i.text:l==='j'?'':i.ipa,l==='z'?zhuyin(i.reading):'']).filter(Boolean);
    const source=item.source?'<small>'+esc(item.source)+'</small>':'';
    const link=item.uid&&item.uid!==d.id?btn('open','Открыть статью',pack([item.uid,'','']),'action'):'';
    return '<div class="readingBlock language">'+heading+'<div class="han" lang="'+tags[l]+'">'+esc(spellings.join(' / '))+'</div>'+
      (user.readings&&sounds.length?'<div class="pron">'+esc([...new Set(sounds)].join(' · '))+'</div>':'')+
      (l==='v'&&user.readings?'<div class="viWord"><small>Quốc ngữ</small>'+esc(viText(item))+qattLine(viText(item))+'</div>':'')+
      (!d.items.includes(item)?'<small>По написанию</small>':'')+source+link+(l==='j'?jitenWord(item.text):'')+'</div>';
  }).join('');
  const comparison=single?'':section('Соответствие','<b class="badge '+esc(status)+'">'+esc(status==='confirmed'?'Ложные друзья · подтверждено':names[status]||names.unknown)+'</b><p>'+esc(d.note)+'</p>'+(d.status==='false'?btn('confirm',user.votes[d.id]?'Снять подтверждение':'Подтвердить различие','','secondary'):''));
  const grouped=new Map();
  for(const i of d.items){
    const value='<div class="meaning">'+formattedMeaning(gloss(i,d))+'</div>'+original(i);
    grouped.set(value,[...grouped.get(value)||[],shortLang[i.lang]]);
  }
  const meanings=[...grouped].map(([value,labels])=>'<div class="sense">'+
    (single?'':'<span class="langTag">'+labels.join(' · ')+'</span>')+'<div>'+value+'</div></div>').join('');
  const japanese=d.items.find(i=>i.lang==='j');
  const kolobok=japanese?(d.article?.japanese||[]).filter(([t,r,m,uid])=>uid!==japanese.uid&&
    japanese.text.split('/').includes(t)&&(!japanese.reading||japanese.reading.split(/[ ·/]+/).some(k=>strip(k)===strip(r)))):[];
  const supplement=kolobok.map(([t,r,m,uid])=>'<div class="sense"><div><small>Колобок · '+esc(t)+' '+esc(r)+'</small><div class="sampleText">'+formattedMeaning(m)+'</div>'+
    btn('open','Открыть статью',pack([uid,'','']),'action')+'</div></div>').join('');
  const first=d.items[0];
  const title=single&&['k','v'].includes(first.lang)&&writtenForms(first)[0]||d.base;
  const aliases=[...new Set(d.items.flatMap(writtenForms))].filter(s=>s!==title);
  const plate='<div class="plate wordTitle">'+ornament('left')+ornament('right')+
    '<h1 class="han" lang="'+(single?tags[d.items[0].lang]:'zh-Hant')+'">'+esc(title)+'</h1>'+
    (user.readings&&single&&title!==first.text&&['k','v'].includes(first.lang)?'<small class="nativeForm">'+esc(first.text)+'</small>':'')+
    (aliases.length?'<div class="plateLabel">'+esc(aliases.join(' / '))+'</div>':'')+'<small>'+esc(d.pos)+'</small></div>';
  return '<article class="folio wordFolio">'+wordFacts(d)+'<div class="centerpiece">'+plate+
    detailBody('<section class="senses"><h2>'+ornament('mark')+'Переводы</h2>'+languageSwitch(d)+meanings+supplement+'</section>'+comparison)+'</div>'+
    '<aside class="readings rail" id="readings"><div class="paperPanel"><h2>'+icon('sound')+'Чтения</h2>'+
    rows+(!user.readings?btn('showReadings','Показать чтения','','action'):'')+'</div></aside></article>';
}
async function detail(){
  const id=++tick,x=st.x,d=await get(x[0]);
  if(id!==tick)return;
  if(!d){main.innerHTML=empty('Статья недоступна');return}
  if(desktop){
    d.article=await request('article',{terms:articleTerms(d).slice(0,48)});
    if(id!==tick)return;
  }
  current=d;
  const f=d.forms&&chooseForm(d,x[1],{},x[2]);
  main.classList.add('hasFolio');
  let extra=[];
  if(f){
    main.innerHTML=details(d,f);
    centerGlyph();
  }else{
    extra=await relatedReadings(d);
    if(id!==tick)return;
    main.innerHTML='<div class="wordPage">'+word(d,extra)+'</div>'+section('Моя заметка','<p class="note">'+esc(user.notes[key(x)]||'')+'</p>'+btn('note',icon('pen')+'Заметка и коллекции','','secondary'));
  }
  if(id!==tick)return;
  if(f||st.panel)await showPanel(d,id);
  if(installed?.translator&&(!f||!d.article?.bkrs.length)&&!d.id.startsWith('c:reference:')&&current===d&&user.meaningLang==='ru'&&[d,...d.items||[]].some(i=>i.en&&!i.ru)){
    try{
      const translated=await request('translate',{id:d.id});
      if(current!==d||st.page!=='detail'||user.meaningLang!=='ru'||st.x[0]!==d.id)return;
      translated.article=d.article;
      current=prepareForms(translated);
      if(f){if(!st.panel||st.panel==='meaning')await showPanel(current,id)}
      else {$('.wordPage').innerHTML=word(translated,extra);await showPanel(translated,id)}
    }catch{
      if(st.page==='detail'&&current===d&&$('.translation small'))$('.translation small').textContent='Перевод недоступен. Показан оригинал.';
    }
  }
}
function strokes(){
  const paths=current.paths[st.x[1]];
  let step=0,running=false,speed=1;
  popup('Порядок черт','<svg class="strokeBoard" viewBox="0 0 100 100"><path d="M50 0V100M0 50H100M0 0L100 100M100 0L0 100" stroke="var(--line)" stroke-width=".6" stroke-dasharray="3" /><g fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">'+paths.map(p=>'<path pathLength="1" d="'+esc(p)+'"/>').join('')+'</g></svg><div class="section"><b id="counter"></b><div class="row">'+ib('prev','prev','Предыдущая черта')+ib('play','play','Пуск или пауза')+ib('next','next','Следующая черта')+'</div><select id="speed" aria-label="Скорость"><option value=".5">0.5×</option><option selected value="1">1×</option><option value="2">2×</option></select></div><small>Учебная схема · '+esc(st.x[1])+'</small>');
  function draw(){
    clearTimeout(playTimer);
    modal.querySelectorAll('g path').forEach((el,i)=>{
      el.getAnimations().forEach(a=>a.cancel());
      el.style.stroke=i===step-1?'var(--a)':i<step?'var(--text)':'var(--line)';
      if(i===step-1&&running){el.style.strokeDasharray='1';el.animate([{strokeDashoffset:1},{strokeDashoffset:0}],{duration:480/speed})}
    });
    $('#counter').textContent=step+' / '+paths.length;
    if(running)playTimer=setTimeout(()=>{if(step>=paths.length)running=false;else step++;draw()},720/speed);
    modal.querySelector('[data-a=play]').innerHTML=icon(running?'pause':'play');
  }
  modal.querySelector('[data-a=play]').onclick=()=>{running=!running;if(running&&(step===0||step===paths.length))step=1;draw()};
  modal.querySelector('[data-a=prev]').onclick=()=>{running=false;step=Math.max(step-1,0);draw()};
  modal.querySelector('[data-a=next]').onclick=()=>{running=false;step=Math.min(step+1,paths.length);draw()};
  $('#speed').onchange=e=>speed=Number(e.target.value);
  running=true;step=1;draw();
}
modal.onclose=()=>clearTimeout(playTimer);
async function library(){
  const id=++tick,tab=st.tab||'stars';
  const data=tab==='groups'?user.groups[st.group]||[]:user[tab];
  const cards=await Promise.all(data.map(x=>get(x[0])));
  if(id!==tick)return;
  main.innerHTML='<h1>Библиотека</h1><div class="chips">'+[['stars','Избранное'],['history','История'],['groups','Коллекции']].map(([k,t])=>chip('tab',k,t,tab===k)).join('')+'</div>'+
    (tab==='groups'?'<div class="wrap">'+Object.keys(user.groups).map(g=>chip('group',g,g,g===st.group)).join('')+'</div>':'')+
    (cards.length?'<div class="listgrid">'+cards.map((d,i)=>d?result(d,'',{},data[i]):'').join('')+'</div>':empty(tab==='groups'?'Выберите или создайте коллекцию':'Здесь пока пусто',tab==='history'?'Здесь будут открытые статьи.':tab==='stars'?'Нажмите на закладку в карточке.':'Откройте статью и нажмите на карандаш.'))+
    (tab==='history'&&cards.length?btn('purge','Очистить историю','','secondary'):'');
}
function note(){
  popup('Заметка и коллекции','<form id="note"><textarea name="body" maxlength="4000" rows="4" placeholder="Напишите заметку…">'+esc(user.notes[key(st.x)])+'</textarea>'+Object.entries(user.groups).map(([g,list])=>'<label class="info">'+esc(g)+'<input type="checkbox" name="groups" value="'+esc(g)+'" '+(list.some(x=>key(x)===key(st.x))?'checked':'')+'></label>').join('')+'<input name="name" maxlength="40" placeholder="Новая коллекция"><button class="primary">Сохранить</button></form>');
}
function settings(){
  const toggle=(k,t)=>'<label class="info">'+t+'<input data-pref="'+k+'" type="checkbox" '+(user[k]?'checked':'')+'></label>';
  const size=(k,t)=>'<label class="info">'+t+'<select data-pref="'+k+'">'+options(Object.fromEntries([85,100,110,120,130].map(n=>[n,n+'%'])),String(user[k]))+'</select></label>';
  const count=installed?(initialData.length+installed.count).toLocaleString('ru-RU'):
    (glyphOrder.length+(initialData?.filter(d=>d.kind==='w').length||0)).toLocaleString('ru-RU');
  main.innerHTML='<h1>Настройки</h1><div class="detailgrid"><div>'+section('Оформление',themeChoices()+toggle('decor','Декоративные элементы')+size('size','Размер текста')+size('scale','Размер иероглифов'))+'</div><div>'+section('Языки',toggle('readings','Показывать чтения')+'<p>Нажмите на язык, чтобы переместить его вверх.</p>'+[...user.order].map((l,i)=>btn('order',(i+1)+'　'+langs[l]+' ↑',l,'order')).join(''))+section('Словари','<b>'+count+' статей · офлайн</b><p>Unihan · 102 999 знаков, BabelStone IDS · 97 680 знаков. Чтения и значения доступны по мере наличия в источниках.</p>'+btn('sources','Источники и лицензии','','secondary'))+'</div></div>';
  $('[data-pref="readings"]').closest('label').insertAdjacentHTML('beforebegin',
    '<div class="info">Язык толкований<div class="segmented">'+choices({ru:'Русский',en:'English'},'meaningLang',user.meaningLang)+'</div></div>');
  if(installed){
    const stats=$('[data-a="sources"]').closest('section').querySelector('p');
    stats.textContent=(installed.names?.join(', ')||'БКРС, НЯРС, Wiktionary, Unihan')+'. '+installed.shared.toLocaleString('ru-RU')+' сопоставлений по написанию. '+(installed.translator?'Английские значения переводятся на этом компьютере при открытии статьи.':'Модель EN → RU не установлена. Доступны исходные значения.');
  }
}
async function render(){
  loading?.abort();tick++;style();chrome();
  if(st.page!=='detail')main.classList.remove('hasFolio');
  if(st.page==='detail')await detail();
  else if(st.page==='catalog')await catalog();
  else if(st.page==='library')await library();
  else if(st.page==='settings')settings();
  else await home();
}
async function action(a,v){
  switch(a){
    case 'page':go({page:v,q:'',filters:{}},false);break;
    case 'favorites':case 'history':go({page:'library',tab:a==='history'?'history':'stars'});break;
    case 'back':back();break;
    case 'open':openCard(JSON.parse(v));break;
    case 'star':{
      const x=JSON.parse(v);
      user.stars=starred(x)?user.stars.filter(s=>key(s)!==key(x)):[x,...user.stars];
      save();if(st.page==='detail')chrome();else render();toast(starred(x)?'Добавлено в избранное':'Удалено из избранного');break;
    }
    case 'note':note();break;
    case 'group':st.group=v;render();break;
    case 'purge':popup('Очистить историю?',btn('remove','Очистить','','primary')+btn('dismiss','Отмена','','secondary'));break;
    case 'remove':user.history=[];save();modal.close();render();break;
    case 'spelling':st.spelling=Number(v);$('#facts').outerHTML=wordFacts(current);break;
    case 'form':st.x=ref(current,current.forms[Number(v)]);user.history=[st.x,...user.history.filter(x=>key(st.x)!==key(x))].slice(0,50);save();st.tab='info';render();window.scrollTo(0,0);break;
    case 'script':user.script=v;save();render();break;
    case 'components':if(st.parts?.trim())go({page:'home',q:'',filters:{part:st.parts.trim()}});break;
    case 'tab':st.tab=v;render();break;
    case 'relation':{
      const [lang,q]=JSON.parse(v);
      go({page:'home',q,lang,filters:{}});break;
    }
    case 'detailTab':st.panel=v;st.exampleLimit=15;await showPanel(current,tick);break;
    case 'moreExamples':st.exampleLimit=(st.exampleLimit||15)+25;await showPanel(current,tick);break;
    case 'jump':{
      const selector={facts:'#facts',readings:'#readings',variants:'.variants',words:'#words'}[v];
      $(selector).scrollIntoView({block:'start'}); break;
    }
    case 'sectionLang':
      st.languages={...st.languages,[st.panel||'meaning']:v};
      await showPanel(current,tick);break;
    case 'showReadings':user.readings=true;save();render();break;
    case 'meaningLang':user.meaningLang=v;save();await render();break;
    case 'nomGlyph':openCard(['c:reference:'+v,v,nomType[v]==='nom'?'n':'v']);break;
    case 'glyph':{
      const d=(await find({q:v,kind:'c'})).filter(d=>d.forms.some(f=>f.g===v));
      if(d.length>1)go({page:'home',q:v,filters:{kind:'c'}});
      else openCard(d.length?ref(d[0],chooseForm(d[0],v)):['u:'+v,v,'u']);break;
    }
    case 'rad':case 'part':case 'facet':{
      const k=a==='facet'?st.tab||'rad':a;
      go({page:'home',q:'',filters:{[k]:k==='n'?Number(v):v}});break;
    }
    case 'min':st.min=Number(v);render();break;
    case 'shared':st.shared=!st.shared;st.lang='';st.filters={};render();break;
    case 'lang':st.shared=false;st.lang=v;render();break;
    case 'try':go({page:'home',q:v,filters:{}});break;
    case 'filter':filters();break;
    case 'dismiss':modal.close();break;
    case 'clear':st.q='';await render();$('#q').focus();break;
    case 'reset':modal.close();st.shared=false;st.filters={};st.lang='';render();break;
    case 'palette':popup('Оформление',themeChoices());break;
    case 'theme':
      if(!Object.hasOwn(themes,v))break;
      user.theme=v;user.dark=themes[v].dark;save();modal.close();
      if(st.page==='settings')render();else style();
      break;
    case 'order':user.order=v+user.order.replace(v,'');save();render();break;
    case 'confirm':user.votes[current.id]=user.votes[current.id]?'':'confirmed';save();render();break;
    case 'strokes':strokes();break;
    case 'sources':{
      const all=local?[...new Set(initialData.map(d=>d.source+' · '+(d.license||'встроенные примеры')))]:await native('sources');
      all.push('Nôm Na Việt · nomnaviet-contrib · чтения, типы и варианты','Nguyễn Quang Hồng · Tự Điển Chữ Nôm Dẫn Giải (2014) · Digitizing Vietnam · локальная классификация','English Wiktionary contributors · Kaikki.org · вьетнамские чтения и толкования, переработаны для Siyu · CC BY-SA 4.0 · https://kaikki.org/dictionary/Vietnamese/','Quốc Âm Tân Tự · qatt.org/style-guide.html · Pen © 2026 qatt.org');
      all.push('BabelStone IDS · Andrew West · 27.06.2025 · 97 680 знаков','Unihan · Unicode 18 · Unicode License v3');
      if(installed)all.push(...installed.sources,...(installed.translator?['Машинный перевод · Argos Translate EN → RU 1.9.']:[]),'Jiten Online · внешний справочник по японским иероглифам и словам.');
      popup('Источники и лицензии',all.map(t=>'<p>'+esc(t)+'</p>').join('')+'<p>Справочная сверка отдельных знаков — Kanjipedia, 漢典, Chunom.org. Схемы черт нарисованы для проекта.</p>');break;
    }
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-a]');
  if(b)action(b.dataset.a,b.dataset.v).catch(fail);
});
function searchInput(e){
  if(e.target.id==='componentQuery'&&!e.isComposing){st.parts=e.target.value;componentTiles();return}
  if(e.target.id!=='q'||e.isComposing)return;
  st.q=e.target.value;$('.clear').classList.toggle('hidden',!st.q);results().catch(fail);
}
document.addEventListener('input',searchInput);
document.addEventListener('compositionend',searchInput);
document.addEventListener('change',e=>{
  const t=e.target,k=t.dataset.pref;
  if(k){user[k]=t.type==='checkbox'?t.checked:Number(t.value);style();save()}
});
document.addEventListener('keydown',e=>{
  if(e.isComposing||modal.open)return;
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyK'){
    e.preventDefault();
    if(st.page!=='home')go({page:'home',q:'',filters:{}});
    $('#q').focus();$('#q').select();
  }
  if(e.key==='Escape'||(e.altKey&&e.key==='ArrowLeft')){e.preventDefault();back()}
  if(e.key==='Enter'&&e.target.id==='componentQuery')$('#componentGo').click();
  if(e.key==='Enter'&&e.target.id==='q'){$('#results .result')?.click()}
});
document.addEventListener('submit',e=>{
  e.preventDefault();const fd=new FormData(e.target);
  if(e.target.id==='filters'){
    const o={kind:fd.get('kind'),region:fd.get('region'),n:Number(fd.get('n')),rad:fd.get('rad').trim(),part:fd.get('part').trim()};
    if(o.kind==='w'&&(o.n||o.region||o.rad||o.part)){e.target.querySelector('p').textContent='Для поиска по форме выберите «Иероглифы» или «Все».';return}
    st.shared=false;
    st.filters=Object.fromEntries(Object.entries(o).filter(([,v])=>v));
  }else if(e.target.id==='note'){
    const name=fd.get('name').trim(),groups=new Set(fd.getAll('groups'));
    if(name)groups.add(name);
    user.notes[key(st.x)]=fd.get('body').trim();
    user.groups=Object.fromEntries([...new Set([...Object.keys(user.groups),...groups])].map(g=>{
      const list=(Object.hasOwn(user.groups,g)?user.groups[g]:[]).filter(x=>key(x)!==key(st.x));
      if(groups.has(g))list.push(st.x);return [g,list];
    }).filter(([,l])=>l.length));
    save();toast('Сохранено');
  }
  modal.close();render();
});
async function start(){
  await loadGlyphs();
  if(desktop){
    installed=await request('info');
    setInterval(()=>fetch('/status').catch(()=>{}),60000);
  }else if(document.documentElement.dataset.portable){
    setInterval(()=>fetch('/status').catch(()=>{}),60000);
  }else if(local&&/^https?:$/.test(location.protocol)){
    for(const [rel,href] of [['manifest','./manifest.webmanifest'],['icon','./icon.svg']]){
      document.head.append(Object.assign(document.createElement('link'),{rel,href}));
    }
    if(window.isSecureContext&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);
  }
  let stored;
  if(local){try{stored=localStorage.getItem('siyu1')}catch{}}
  else {const info=await native('init');stored=info.body;window.recordCount=info.count}
  if(stored)Object.assign(user,JSON.parse(stored));
  if(!Object.hasOwn(themes,user.theme)||(user.theme==='light'&&user.dark)){
    user.theme=user.dark?'dark':'light';
  }
  const today=new Date();
  const dayIndex=Math.floor(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())/86400000);
  day=await get('c:'+['山','月','學','龍','日','風','水','火','森','花','心','雪','木','海'][dayIndex%14]);
  await render();
}
start().catch(e=>{fail(e);main.innerHTML=empty('Словарь не загрузился','Проверьте установку приложения и файл базы.')});
