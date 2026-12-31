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
const han=(g,r='u',cl='')=>'<span class="han '+cl+'" lang="'+(regions[r]?.[2]||'und')+'">'+esc(g)+'</span>';
const strip=s=>s.trim().normalize('NFC').toLowerCase().replace(/[\s'’\-]/gu,'').replace(/./gu,c=>{
  const b=c.normalize('NFD')[0];
  return /[a-z]/.test(b)?b:c==='đ'?'d':c==='ё'?'е':/[ァ-ヶ]/.test(c)?String.fromCodePoint(c.codePointAt(0)-96):c;
});
function norm(q){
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
  if(id.startsWith('u:'))return unknown(id.slice(2));
  if(!local)return native('get',{id});
  if(local.has(id)||!desktop)return local.get(id);
  return request('get',{id});
}
function unknown(g){
  return {id:'u:'+g,kind:'c',ru:'Нет данных',en:'',read:['','','',''],forms:[{g,r:'u',keys:[],n:0,parts:''}],source:'Unicode · код символа',paths:{}};
}
function matches(f,o){
  return (!o.rad||f.keys.some(k=>k[0]===o.rad))&&(!o.n||f.n===o.n)&&(!o.part||[...o.part].every(g=>f.parts.includes(g)))&&(!o.region||f.r===o.region);
}
async function find(o={}){
  const {q='',lang='',kind='',rad='',n=0,part='',region='',member='',min=0,limit=60}=o;
  const term=strip(q);
  if(!local)return native('find',{term,lang,kind,rad,n,part,region,member,min,limit});
  const result=[];
  for(const d of initialData){
    if(lang&&!d.langs.includes(lang)||kind&&kind!==d.kind||min>d.langs.length||member&&![...member].some(c=>d.members?.includes(c)))continue;
    if((n||rad||part||region)&&!d.forms?.some(f=>matches(f,o)))continue;
    const rank=term?(Object.hasOwn(d.terms,term)?d.terms[term]:null)??(Object.keys(d.terms).some(k=>k.startsWith(term))?4:9):0;
    if(rank<9)result.push({d,rank});
  }
  if(desktop){
    const external=await request('find',{q,lang,kind,rad,n,part,region,member,min,limit});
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
      result.push({d,rank:d.rank});
    }
  }
  return result.sort((a,b)=>a.rank-b.rank).slice(0,limit).map(x=>x.d);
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
const languageBar=()=>'<div class="chips">'+chip('lang','','Все',!st.lang)+Object.entries(langs).map(([l,s])=>chip('lang',l,s,st.lang===l)).join('')+'</div>';
function searchBox(){
  return '<div class="search"><label>'+icon('search')+'<input autocomplete="off" type="text" enterkeyhint="search" autocapitalize="off" id="q" maxlength="100" placeholder="Иероглиф, слово или перевод" aria-label="Поиск" value="'+esc(st.q)+'"></label>'+ib('clear','close','Очистить запрос','','clear'+(st.q?'':' hidden'))+(st.page==='home'?ib('filter','filter','Фильтры','',Object.keys(st.filters||{}).length?'tinted':''):'')+'</div>';
}
function chooseForm(d,q='',o={},r=''){
  const candidates=d.forms.filter(f=>matches(f,o));
  return candidates.find(f=>f.g===q&&f.r===r)||candidates.find(f=>f.g===q)||candidates.find(f=>f.r===r)||candidates[0]||d.forms[0];
}
function result(d,q='',o={},x=null){
  const ch=d.kind==='c', lang=st.lang||'', preferred=lang||user.order[0];
  const compact=!q&&!lang&&st.page==='home'&&!Object.keys(o).length;
  const f=ch?chooseForm(d,x?.[1]||q,o,x?.[2]||({j:'j',k:'k',v:'v'}[lang]||'')):null;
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
    label=code(f.g);
    const languages=lang?[lang]:compact?[preferred]:[...user.order];
    if(user.readings)for(const l of languages)line(l,d.read['zjkv'.indexOf(l)]);
  }else{
    const forms=item.text.split('/');
    const head=forms.find(s=>s===q)||forms[0];
    const native=item.lang==='k'||item.lang==='v';
    const written=(item.han||'').split('/').filter(Boolean);
    const spelling=multi?d.base:head;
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
      const sounds=user.readings?[i.reading,i.ipa]:[];
      line(i.lang,[...new Set([nativeText,...sounds].filter(s=>s&&s!==spelling))].join(' · '));
    }
  }
  const source=compact?'':item?.source||d.source||'';
  const meta=(multi||ch?'':flag(item.lang))+esc(label)+(source&&!multi?' · '+esc(source):'');
  return btn('open','<span class="resultText"><small>'+meta+'</small><strong>'+esc(meaning)+'</strong></span>'+
    '<span class="resultForms"><span class="resultHead">'+title+'</span>'+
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
async function results(){
  const id=++tick,q=norm(st.q||''),cmp=st.page==='compare',o=st.filters||{},limit=st.limit||30;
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
  let list=st.q&&!q?[]:await find({...o,q,lang:st.lang,kind:cmp?'w':o.kind,min:cmp?st.min||2:0,limit:limit+1});
  if(id!==tick)return;
  if(isHan(q)&&active)list=list.filter(d=>!d.forms||d.forms.some(f=>f.g===q&&matches(f,o)));
  if(!cmp&&!active&&!st.lang&&[...q].length===1&&(isHan(q)||!list.length||/^U\+/i.test(st.q))&&!list.some(d=>d.forms?.some(f=>f.g===q)))list.unshift(unknown(q));
  const summary=[o.rad&&'Ключ '+o.rad,o.n&&o.n+' черт',o.part&&'Состав '+o.part,o.region&&regions[o.region][0],o.kind==='c'?'Иероглифы':o.kind==='w'?'Слова':''].filter(Boolean).join(' · ');
  $('#results').innerHTML=(active?'<div class="section"><b>'+esc(summary)+'</b>'+btn('reset','Сбросить','','action')+'</div>':'')+section(cmp?'Общие слова':'Результаты',list.length?'<div class="listgrid">'+list.slice(0,limit).map(d=>result(d,q,o)).join('')+'</div>':empty('Ничего не найдено','Попробуйте другое написание или снимите фильтры.'))+(list.length>limit?btn('more','Показать ещё','','primary'):'');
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
async function catalog(){
  const tab=st.tab||'rad';
  main.innerHTML='<h1>Иероглифы</h1><div class="chips">'+[['rad','Ключи'],['n','Черты'],['part','Компоненты']].map(([k,t])=>chip('tab',k,t,tab===k)).join('')+'</div><div id="catalog"></div>';
  const id=++tick;
  let facets;
  if(local){
    const all=initialData.flatMap(d=>d.forms||[]);
    facets=[...new Set([...all.flatMap(f=>tab==='rad'?f.keys.map(k=>k[0]):tab==='n'?[f.n]:[...f.parts]),...(installed?.[tab]||[])])];
  }else facets=await native('facets',{tab});
  if(id!==tick)return;
  const rank=g=>radicals.indexOf(g)<0?250:radicals.indexOf(g);
  facets=facets.filter(Boolean).sort((a,b)=>tab==='n'?a-b:rank(a)-rank(b));
  $('#catalog').innerHTML=section(tab==='rad'?'Ключи в словаре':tab==='part'?'Выберите компонент':'Количество черт','<div class="radgrid">'+facets.map(g=>btn('facet',han(g)+(rank(g)<214&&tab==='rad'?'<small>№ '+(rank(g)+1)+'</small>':''),g,'tile')).join('')+'</div>');
}
function sources(d){
  return section('Источник статьи','<p>'+esc(d.source)+'</p><p>'+esc(d.license||'Авторская учебная подборка. Данные неполные и требуют словарной сверки.')+'</p>'+(d.forms?.some(f=>f.g==='竜')?'<p>Дополнительная классификация 竜 по ключу 立 — 漢典, раздел 康熙字典.</p>':'')+(d.forms?.some(f=>f.g==='𡨸')?'<p>Chunom.org · U+21A38, ⿰宁字.</p>':''));
}
function word(d){
  const status=user.votes[d.id]||d.status, single=d.items.length===1;
  const rows=[...user.order].map(l=>{
    const item=d.items.find(i=>i.lang===l);
    if(!item)return single?'':'<div class="info"><span>'+langs[l]+'</span>Нет данных</div>';
    const spelling=esc(item.text.replaceAll('/',' / '));
    const hanForms=item.han&&item.han!==item.text?' ('+esc(item.han.split('/').join(' / '))+')':'';
    const read=l==='z'?pronunciation(item):[item.reading,item.ipa].filter(Boolean).join(' · ');
    const source=item.source&&!single?'<small>'+esc(item.source)+'</small>':'';
    const link=item.uid&&!single?btn('open','Открыть статью',pack([item.uid,'','']),'action'):'';
    const refs=l==='j'?jitenWord(item.text):'';
    const mark=item.machine&&user.meaningLang==='ru'&&!single?' · машинный перевод':'';
    return '<div class="language"><small>'+langs[l]+mark+'</small><div class="han" lang="'+tags[l]+'">'+spelling+hanForms+'</div>'+
      (user.readings&&read?'<div class="pron">'+esc(read)+'</div>':'')+'<div class="meaning">'+esc(gloss(item,d))+'</div>'+original(item)+source+link+refs+'</div>';
  }).join('');
  const spellings=new Set([d.base,...d.items.flatMap(i=>[...i.text.split('/'),...(i.han||'').split('/')])]);
  const parts=[...spellings].filter(w=>[...w].some(isHan)).map(w=>'<div class="wrap">'+[...w].map(g=>isHan(g)?btn('glyph',han(g),g,'tile'):esc(g)).join('')+'</div>').join('');
  const heading=d.ru||d.en||d.zh?gloss(d).split('\n')[0]:single?langs[d.items[0].lang]:'Сопоставление по написанию';
  const meaning=heading.length>150?heading.slice(0,147)+'…':heading;
  const comparison=single?'':section('Соответствие','<b class="badge '+esc(status)+'">'+esc(status==='confirmed'?'Ложные друзья · подтверждено':names[status]||names.unknown)+'</b><p>'+esc(d.note)+'</p>'+(d.status==='false'?btn('confirm',user.votes[d.id]?'Снять подтверждение':'Подтвердить различие','','secondary'):''));
  return '<div><div class="wordTitle">'+ornament('mark')+'<div class="han">'+esc(d.base)+'</div><h1>'+esc(meaning)+'</h1><small>'+esc(d.pos)+'</small>'+languageSwitch(d)+'</div>'+
    (parts?section('Разбор слова',parts):'')+comparison+'</div><div>'+section(single?'Словарная статья':'Сравнение языков',rows)+
    (d.example?section('Примеры','<p class="meaning">'+esc(d.example)+'</p>'):'')+sources(d)+'</div>';
}
async function detail(){
  const id=++tick,x=st.x,d=await get(x[0]);
  if(id!==tick)return;
  if(!d){main.innerHTML=empty('Статья недоступна');return}
  current=d;
  const f=d.forms&&chooseForm(d,x[1],{},x[2]);
  main.classList.toggle('hasFolio',Boolean(f));
  if(f){
    main.innerHTML=details(d,f);
    centerGlyph();
    await relatedWords(d,f,id);
  }else{
    main.innerHTML='<div class="detailgrid">'+word(d)+'</div>'+section('Моя заметка','<p class="note">'+esc(user.notes[key(x)]||'')+'</p>'+btn('note',icon('pen')+'Заметка и коллекции','','secondary'));
  }
  if(desktop&&current===d&&user.meaningLang==='ru'&&[d,...d.items||[]].some(i=>i.en&&!i.ru)){
    try{
      const translated=await request('translate',{id:d.id});
      if(current!==d||st.page!=='detail'||user.meaningLang!=='ru'||st.x[0]!==d.id)return;
      current=translated;
      if(f)$('.senses').outerHTML=senses(translated,f);
      else $('.detailgrid').innerHTML=word(translated);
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
  const count=local?(initialData.length+(installed?.count||0)).toLocaleString('ru-RU'):window.recordCount;
  main.innerHTML='<h1>Настройки</h1><div class="detailgrid"><div>'+section('Оформление',themeChoices()+toggle('decor','Декоративные элементы')+size('size','Размер текста')+size('scale','Размер иероглифов'))+'</div><div>'+section('Языки',toggle('readings','Показывать чтения')+'<p>Нажмите на язык, чтобы переместить его вверх.</p>'+[...user.order].map((l,i)=>btn('order',(i+1)+'　'+langs[l]+' ↑',l,'order')).join(''))+section('Словари','<b>'+count+' статей · офлайн</b><p>Базовая подборка 四语. Неполные сведения о чтениях, переводах и региональных формах. Глифы зависят от шрифтов устройства.</p>'+btn('sources','Источники и лицензии','','secondary'))+'</div></div>';
  $('[data-pref="readings"]').closest('label').insertAdjacentHTML('beforebegin',
    '<div class="info">Язык толкований<div class="segmented">'+choices({ru:'Русский',en:'English'},'meaningLang',user.meaningLang)+'</div></div>');
  if(installed){
    const stats=$('[data-a="sources"]').closest('section').querySelector('p');
    stats.textContent=(installed.names?.join(', ')||'БКРС, НЯРС, Wiktionary, Unihan')+'. '+installed.shared.toLocaleString('ru-RU')+' сопоставлений по написанию. Английские значения переводятся на этом компьютере при открытии статьи.';
  }
}
async function render(){
  tick++;style();chrome();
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
    case 'form':st.wordLang='';st.limit=12;st.x=ref(current,current.forms[Number(v)]);user.history=[st.x,...user.history.filter(x=>key(st.x)!==key(x))].slice(0,50);save();st.tab='info';render();window.scrollTo(0,0);break;
    case 'tab':st.tab=v;st.limit=30;render();break;
    case 'jump':{
      const selector={readings:'#readings',variants:'.variants',words:'#words'}[v];
      $(selector).scrollIntoView({block:'start'}); break;
    }
    case 'wordMode':case 'wordLang':{
      st[a]=v;st.limit=12;
      await relatedWords(current,chooseForm(current,st.x[1],{},st.x[2]),++tick);
      break;
    }
    case 'showReadings':user.readings=true;save();render();break;
    case 'meaningLang':user.meaningLang=v;save();await render();break;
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
    case 'lang':st.lang=v;st.limit=30;render();break;
    case 'more':
      if(st.page==='detail'){
        st.limit=(st.limit||12)+12;
        await relatedWords(current,chooseForm(current,st.x[1],{},st.x[2]),++tick);
      }else{st.limit=(st.limit||30)+30;render()}
      break;
    case 'try':go({page:'home',q:v,filters:{}});break;
    case 'filter':filters();break;
    case 'dismiss':modal.close();break;
    case 'clear':st.q='';st.limit=30;await render();$('#q').focus();break;
    case 'reset':modal.close();st.filters={};st.lang='';st.limit=30;render();break;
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
      if(installed)all.push(...installed.sources,'Машинный перевод · Argos Translate EN → RU 1.9.','Jiten Online · внешний справочник по японским иероглифам и словам.');
      popup('Источники и лицензии',all.map(t=>'<p>'+esc(t)+'</p>').join('')+'<p>Справочная сверка отдельных знаков — Kanjipedia, 漢典, Chunom.org. Схемы черт нарисованы для проекта.</p>');break;
    }
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-a]');
  if(b)action(b.dataset.a,b.dataset.v).catch(fail);
});
function searchInput(e){
  if(e.target.id!=='q'||e.isComposing)return;
  st.q=e.target.value;st.limit=30;$('.clear').classList.toggle('hidden',!st.q);results().catch(fail);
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
  if(e.key==='Enter'&&e.target.id==='q'){$('#results .result')?.click()}
});
document.addEventListener('submit',e=>{
  e.preventDefault();const fd=new FormData(e.target);
  if(e.target.id==='filters'){
    const o={kind:fd.get('kind'),region:fd.get('region'),n:Number(fd.get('n')),rad:fd.get('rad').trim(),part:fd.get('part').trim()};
    if(o.kind==='w'&&(o.n||o.region||o.rad||o.part)){e.target.querySelector('p').textContent='Для поиска по форме выберите «Иероглифы» или «Все».';return}
    st.filters=Object.fromEntries(Object.entries(o).filter(([,v])=>v));st.limit=30;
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
  if(desktop){
    installed=await request('info');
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
