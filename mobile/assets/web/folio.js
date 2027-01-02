// Character page. Keep exact glyphs separate from the language used to search for words.
const regionLanguage={c:'z',t:'z',h:'z',j:'j',o:'j',k:'k',v:'v',n:'v'};
const shortLang={z:'ZH',j:'JA',k:'KO',v:'VI'};
const formTitle=(d,f)=>({j:'Синдзитай',c:'Упрощённое',t:'Традиционное',k:'Ханча',v:'Тьы-хан',n:'Тьы-ном'}[f.r]||regions[f.r][1]);
function strokeCount(n){
  if(!n)return '—';
  const unit=n%10,teens=n%100>=11&&n%100<=14;
  return n+' '+(!teens&&unit===1?'черта':!teens&&unit>=2&&unit<=4?'черты':'черт');
}
function choices(items,action,selected,cl=''){
  return Object.entries(items).map(([v,label])=>btn(action,esc(label),v,cl+(selected===v?' selected':'')))
    .join('');
}
function readingRows(d,f){
  return [...user.order].map(l=>{
    const reading=d.read['zjkv'.indexOf(l)],pieces=reading.split(/\s+/).filter(Boolean);
    if(l==='v')return '<div class="readingBlock"><h3><span class="langTag">VI</span>Вьетнамский</h3>'+vietnamesePanel(f.g,reading)+'</div>';
    const pairs=[];
    if(l==='z'){
      const pin=pieces.filter(t=>!/[ㄅ-ㄩ]/.test(t));
      const phon=pieces.filter(t=>/[ㄅ-ㄩ]/.test(t));
      const yue=[...new Set(d.forms.flatMap(a=>glyphs[a.g]?.[4].split(' ')||[]).filter(Boolean))];
      pairs.push(['Пиньинь',pin.join(', ')],['Чжуинь',phon.join(', ')||zhuyin(pin.join(' '))],['Ютпхин',yue.join(', ')]);
    }else if(l==='j'){
      pairs.push(['Онъёми',pieces.filter(s=>/[ァ-ヿ]/.test(s)).join(', ')],
                 ['Кунъёми',pieces.filter(s=>!/[ァ-ヿ]/.test(s)).join(', ')]);
    }else{
      const sounds=new Set(pieces.filter(s=>/^[가-힣]$/.test(s)));
      const hints=new Set();
      for(const [meaning,sound] of [...d.eumhun||[],...d.article?.eumhun||[]]){
        if(!pieces.length||sounds.has(sound)){
          sounds.add(sound);hints.add(meaning);
        }
      }
      pairs.push(['음독 · ымдок',[...sounds].join(', ')||'—'],['훈독 · хундок',[...hints].join(', ')||'—']);
    }
    return '<div class="readingBlock"><h3><span class="langTag">'+shortLang[l]+'</span>'+langs[l]+'</h3>'+
      (pairs.some(p=>p[1])?pairs.filter(([,v])=>v).map(([label,v])=>'<div class="readLine"><span>'+label+'</span><strong lang="'+tags[l]+'">'+esc(v)+'</strong></div>').join(''):'<small>Нет данных</small>')+'</div>';
  }).join('');
}
function idsLine(f){
  if(!f.ids)return '<small>Нет описания в IDS</small>';
  const all=glyphs[f.g][6];
  const areas={G:'Китай',T:'Тайвань',H:'Гонконг',M:'Макао',J:'Япония',K:'Корея',P:'КНДР',V:'Вьетнам',U:'Unicode',X:'Альтернатива',Z:'Вариант'};
  const line=([s,r])=>{
    const names=[...r].map(code=>areas[code]).filter(Boolean).join(', ');
    return '<span class="ids" lang="'+regions[f.r][2]+'">'+esc(s)+'</span> <small title="'+esc(names)+'">'+esc(r)+'</small>';
  };
  const others=all.filter(([s])=>s!==f.ids);
  return line([f.ids,f.scope])+(others.length?'<details><summary>Другие IDS</summary>'+others.map(v=>'<div>'+line(v)+'</div>').join('')+'</details>':'');
}
function information(d,f){
  const priority=a=>({j:0,o:1,c:2,t:3,h:4,k:5,v:6,n:7}[a.r]??8);
  const variants=d.forms.map((a,i)=>({a,i})).filter(({a})=>'ctjkvn'.includes(a.r)).sort((x,y)=>priority(x.a)-priority(y.a)).map(({a,i})=>{
    const label=regions[a.r];
    return btn('form',han(a.g,a.r)+'<span><b>'+label[0]+'</b><small>'+formTitle(d,a)+'</small></span>'+
      '<span class="stats">'+esc(a.keys.map(k=>k[0]).join(' / ')||'—')+'<small>'+strokeCount(a.n)+'</small></span>',
      i,'variant'+(a===f?' chosen':''));
  }).join('');
  const keys=f.keys.map(([g,num,sys])=>'<div class="keyItem">'+btn('rad',han(g)+' № '+num,g,'action',sys)+
    (f.keys.length>1?'<small>'+esc(sys)+'</small>':'')+'</div>').join('');
  const parts=[...new Set(partTokens(f.parts))].map(g=>btn('part',han(g,f.r),g,'piece','Найти по компоненту '+g)).join('');
  const fact=(l,v)=>'<div class="fact"><dt>'+l+'</dt><dd>'+(v||'Нет данных')+'</dd></div>';
  return '<aside class="facts rail" id="facts"><div class="paperPanel"><h2>'+icon('grid')+'Сведения</h2><dl>'+
    fact(privateNom(f.g)?'Частный код':'Unicode','<code>'+nomCode(f.g)+'</code>')+fact(f.keys.length>1?'Ключи':'Ключ',keys)+fact('Число черт',f.n)+
    (f.r==='j'&&adobe[f.g]?fact('Adobe Japan1',esc(adobe[f.g])):'')+
    fact('Состав (IDS)',idsLine(f)+(parts?'<div class="componentButtons">'+parts+'</div>':''))+'</dl></div><div class="paperPanel variants"><h2>'+ornament('mark')+'Варианты написания</h2>'+
    (variants||'<small>Регион не указан</small>')+'</div>'+dictionaryLink((f.r==='o'?f:d.forms.find(x=>x.r==='j')||f).g)+'<details class="references"><summary>Источники и этимология</summary>'+sources(d)+
    '<p>Состав — BabelStone IDS, 27.06.2025. Числа в фигурных скобках обозначают компоненты без отдельного кода Unicode. Ключи — Unihan и данные статьи.</p>'+
    '<p>Этимология — '+esc(d.etymology||'нет данных')+'</p></details></aside>';
}
function formattedMeaning(text){
  return String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(s=>{
    if(/^[IVX]+(?:[.)]?\s|$)/.test(s))return '<div class="senseTitle">'+esc(s)+'</div>';
    const match=s.match(/^(\d+[.)]|[а-яёa-z]\))\s*(.+)$/i);
    const body=esc((match?match[2]:s).replace(/\s+([,;.])/g,'$1'))
      .replace(/^(сущ\.|гл\.|прил\.|нареч\.|перен\.|уст\.|книжн\.|разг\.|букв\.)(\s|$)/,'<em>$1</em>$2');
    return match?'<div class="numbered"><b>'+esc(match[1])+'</b><span>'+body+'</span></div>':'<div>'+body+'</div>';
  }).join('');
}
function senses(d,f,l){
  const bk=l==='z'?d.article?.bkrs||[]:[];
  const defs=bk.length?bk.map(row=>['БКРС',...row]):d.article?.definitions?.[l]||[];
  const nom=l==='v'?[...new Set([f.g,...d.forms.map(a=>a.g)])].map(nomFacts).join(''):'';
  let contents=defs.map(([source,g,reading,meaning])=>
    '<div class="dictionarySense"><small>'+esc(source)+'</small><h3>'+esc([g,reading].filter(Boolean).join(' · '))+
    '</h3><div class="bkrsText">'+formattedMeaning(meaning)+'</div></div>').join('');
  if(!contents&&!nom){
    const lines=(l==='z'&&user.meaningLang!=='en'&&d.senses)||[{meaning:gloss(d)}];
    contents=(l==='z'?'':'<small>Общее значение знака · отдельной статьи нет</small>')+languageSwitch(d)+
      lines.map(({meaning},i)=>'<div class="sense"><span class="number">'+(i+1)+'</span><div>'+formattedMeaning(meaning)+'</div></div>').join('')+original(d);
  }
  return '<section class="senses">'+nom+contents+'</section>';
}
function charBody(){
  return '<div class="detailTabs characterTabs">'+choices({meaning:'Значения',words:'Слова',examples:'Примеры',common:'Общие слова'},
    'detailTab',st.panel||'meaning','chip')+'</div><div id="charBody" aria-live="polite"></div>';
}
async function charPanel(d,id){
  loading?.abort();
  const panel=st.panel||'meaning', common=panel==='common', l=st.languages?.[panel]||'z';
  const f=chooseForm(d,st.x[1],{},st.x[2]);
  const host=$('#charBody');
  host.innerHTML=(common?'':'<div class="sectionLanguages">'+choices(shortLang,'sectionLang',l,'chip')+'</div>')+
    '<div class="panelContent"></div>';
  const box=host.lastElementChild;
  if(panel==='meaning'){
    box.innerHTML=senses(d,f,l);
  }else if(panel==='examples'){
    const examples=new Set(d.article?.examples?.[l]||[]);
    for(const s of d.senses||[])for(const e of s.examples||[])if(e.lang===l)
      examples.add(e.forms.join(' / ')+' — '+e.translation);
    box.innerHTML=[...examples].map(s=>'<p class="sampleText">'+esc(s)+'</p>').join('')||'<p class="hint">Для этого языка примеров нет.</p>';
  }else{
    const opts={continuous:true,member:articleTerms(d).map(t=>t[0]).join(''),kind:'w',lang:common?'':l,min:common?2:0,limit:96};
    box.innerHTML='<p role="status">Ищу слова…</p>';
    const words=await find(opts);
    if(id!==tick||!box.isConnected)return;
    const draw=w=>common?sharedWord(w,f):regionWord(w,l,f);
    box.innerHTML=words.map(draw).join('')||'<p class="hint">В словарях нет подходящих слов.</p>';
    if(words.length)fillList(box,opts,words,draw);
  }
}
function detailsTabs(){
  return '<div class="detailTabs">'+choices({meaning:'Значения',examples:'Примеры',links:'Связанные'},'detailTab',st.panel||'meaning','chip')+'</div>';
}
function detailBody(body){
  return detailsTabs()+'<div id="primaryBody"'+(st.panel&&st.panel!=='meaning'?' hidden':'')+'>'+body+'</div><div id="moreBody"></div>';
}
// Small offline set of common lexical pairs. Never infer equivalence from similar glosses.
const lexicalPairs={
  z:{syn:'学 学习|學 學習|大 巨|小 微|美 丽|爱 喜爱|好 优良|学习 研习|學習 研習|学生 学员|學生 學員|高兴 开心|高興 開心|快乐 愉快|迅速 快速|开始 起始|结束 终结|非常 十分|漂亮 美丽|困难 艰难|购买 买',
     ant:'大 小|多 少|好 坏|好 壞|高 低|长 短|長 短|上 下|左 右|生 死|开 关|開 關|新 旧|新 舊|冷 热|冷 熱|快 慢|明 暗|爱 恨|愛 恨|东 西|南 北|男 女|强 弱|日 夜|高兴 难过|高興 難過|快乐 悲伤|开始 结束|開始 結束|成功 失败|成功 失敗|容易 困难|安全 危险|喜欢 讨厌'},
  j:{syn:'大きい 大きな|小さい 小さな|学ぶ 勉強する|始める 開始する|終わる 終了する|美しい 綺麗|高い 高価|速い 素早い|学校 学び舎',
     ant:'大 小|上 下|右 左|高い 低い|高い 安い|大きい 小さい|良い 悪い|新しい 古い|始める 終える|好き 嫌い'},
  k:{syn:'학교 학당|사랑 애정|공부 학습',ant:'크다 작다|높다 낮다|좋다 나쁘다|시작 끝|사랑 증오'},
  v:{syn:'đẹp xinh|nhanh mau|lớn to',ant:'lớn nhỏ|cao thấp|tốt xấu|yêu ghét|ngày đêm'}
};
function articleTerms(d){
  return d.forms?[...new Set(d.forms.map(f=>f.g))].map(g=>[g,'']):
    d.items.flatMap(i=>[...new Set([...i.text.split('/'),...writtenForms(i)])].map(t=>[t,i.lang]));
}
async function showPanel(d,id){
  const panel=st.panel||'meaning', box=$('#moreBody');
  if(id!==tick)return;
  document.querySelectorAll('.detailTabs button').forEach(b=>b.classList.toggle('selected',b.dataset.v===panel));
  if(d.forms)return charPanel(d,id);
  if(!box)return;
  $('#primaryBody').hidden=panel!=='meaning';
  box.innerHTML='';
  if(panel==='meaning')return;
  const data=d.article||{}, terms=articleTerms(d);
  if(panel==='links'){
    box.innerHTML=['syn','ant'].map(k=>{
      const values=[...data[k]||[]];
      for(const [text,lang] of terms)for(const l of lang||'zjkv'){
        for(const pair of lexicalPairs[l][k].split('|')){
          const [a,b]=pair.split(' '), other=text===a?b:text===b?a:'';
          if(other&&!values.some(([code,t])=>code===l&&t===other))values.push([l,other]);
        }
      }
      return section(k==='syn'?'Синонимы':'Антонимы',values.length?'<div class="wrap">'+values.map(([l,t])=>
        btn('relation',shortLang[l]+' · '+esc(t),pack([l,t]),'chip')).join('')+'</div>':'<p class="hint">В источниках нет данных</p>');
    }).join('')+'<small>Siyu · БКРС · Колобок · Wiktionary (Kaikki) · связи по написанию, значения могут различаться</small>';
    return;
  }
  box.innerHTML='<p role="status">Загружаю примеры…</p>';
  const limit=st.exampleLimit||15;
  const groups=[...'zjkv'].map(l=>{
    const examples=new Set(data.examples?.[l]||[]);
    for(const s of d.senses||[])for(const e of s.examples||[])if(e.lang===l)
      examples.add(e.forms.join(' / ')+' — '+e.translation);
    if(d.example&&d.items?.[0].lang===l)for(const e of d.example.split('\n'))examples.add(e);
    const items=[...examples].map(s=>'<p class="sampleText">'+esc(s)+'</p>');
    return section(langs[l],items.slice(0,limit).join('')||
      '<small>В источниках нет примеров</small>')+(items.length>limit?btn('moreExamples','Ещё примеры','','secondary'):'');
  });
  box.innerHTML=groups.join('');
}
function details(d,f){
  const paths=d.paths?.[f.g];
  const strokesButton=paths?btn('strokes',icon('play')+'Порядок черт','','strokeLink'):'';
  const jumps='<div class="jumps">'+[['readings','Чтения'],['variants','Варианты']].map(([v,t])=>btn('jump',t,v,'chip')).join('')+'</div>';
  const plate='<div class="plate">'+ornament('left')+ornament('right')+
    '<div class="practice"><h1>'+han(f.g,f.r,'big')+'<i aria-hidden="true"></i></h1></div><div class="plateLabel">'+regions[f.r][0]+' · '+formTitle(d,f)+'</div>'+strokesButton+'</div>';
  const readings='<aside class="readings rail" id="readings"><div class="paperPanel"><h2>'+icon('sound')+'Чтения</h2>'+
    (user.readings?readingRows(d,f):btn('showReadings','Показать чтения','','action'))+'</div></aside>';
  const noteText=user.notes[key(st.x)]||'';
  return '<article class="folio">'+information(d,f)+'<div class="centerpiece">'+plate+charBody()+jumps+'</div>'+
    readings+'<div class="continuation">'+
    '<div class="myNote">'+btn('note',icon('pen')+(noteText?'Изменить заметку':'Добавить заметку'),'','action')+
    '<p class="note">'+esc(noteText)+'</p></div></div></article>';
}
function regionWord(w,l,f){
  const item=w.items.find(i=>i.lang===l)||w.items[0];
  const forms=item.text.split('/');
  const title=(['k','v'].includes(l)&&writtenForms(item)[0])||forms.find(x=>x.includes(f.g))||forms[0];
  const wordLang=item.lang===regionLanguage[f.r]?regions[f.r][2]:tags[item.lang];
  return btn('open','<span class="lexeme" lang="'+wordLang+'">'+esc(title)+(item.han&&item.han!==title?'<small>'+esc(item.han)+'</small>':'')+'</span><span class="definition">'+
    esc(gloss(item,w))+(user.readings&&(item.reading||title!==forms[0])?'<small>'+esc(['k','v'].includes(l)?item.text:nativeReading(l,item.reading))+'</small>':'')+
    '</span>'+icon('right'),pack(ref(w)),'wordRow');
}
function sharedWord(w,f,extraClass=''){
  const items=[...user.order].map(l=>w.items.find(i=>i.lang===l)).filter(Boolean);
  const forms=[...new Set([w.base,...items.filter(i=>i.lang==='j'||i.lang==='z').flatMap(i=>i.text.split('/'))])];
  const title=forms.find(s=>s.includes(f.g))||forms[0];
  const other=forms.filter(s=>s!==title);
  const heading='<b class="sharedTitle">'+esc(title)+'</b>'+(other.length?' <span class="aliases">('+esc(other.join(' / '))+')</span>':'');
  return btn('open','<span>'+heading+'<span class="equivalents">'+items.map(i=>{
    const reading=pronunciation(i);
    const label=reading||(user.readings?i.text.split('/')[0]:'');
    return '<span lang="'+tags[i.lang]+'"><small title="'+langs[i.lang]+'">'+flag(i.lang)+shortLang[i.lang]+'</small>'+esc(label)+'</span>';
  }).join('')+'</span></span>'+icon('right'),pack(ref(w)),extraClass+'wordRow commonWord');
}
// Different regional fonts have different baselines, even at the same em size.
function centerGlyph(){
  const target=$('.practice .big');
  if(!target)return;
  const h=target.parentNode, marker=h.querySelector('i');
  const metrics=document.createElement('canvas').getContext('2d');
  const css=getComputedStyle(target);
  metrics.canvas.lang=target.lang;
  metrics.font=css.fontSize+' '+css.fontFamily;
  const box=metrics.measureText(target.textContent);
  if(!Number.isFinite(box.actualBoundingBoxAscent))return;
  const baseline=marker.getBoundingClientRect().top-h.getBoundingClientRect().top;
  const adjustment=h.offsetHeight/2-baseline+(box.actualBoundingBoxAscent-box.actualBoundingBoxDescent)/2;
  h.style.transform='translateY('+Math.round(adjustment)+'px)';
}
window.addEventListener('resize',centerGlyph);

