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
  const row=glyphs[f.g];
  return [...user.order].map(l=>{
    const reading=d.read['zjkv'.indexOf(l)],pieces=reading.split(/\s+/);
    if(l==='v')return '<div class="readingBlock"><h3><span class="langTag">VI</span>Вьетнамский</h3>'+vietnamesePanel(f.g,reading)+'</div>';
    const pairs=[];
    const regional=row?.[2]['zjkv'.indexOf(l)]||'';
    if(reading&&d.source?.startsWith('Стартовая')){
      if(l==='z'){
        const zhuyin=s=>/[ㄅ-ㄩ]/u.test(s);
        pairs.push(['Пиньинь',pieces.filter(s=>!zhuyin(s)).join(' · ')],['Чжуинь',pieces.filter(zhuyin).join(' · ')]);
      }else if(l==='j'){
        const on=s=>/^[ァ-ヿ]/.test(s);
        pairs.push(['Онъёми',pieces.filter(on).join(' · ')],['Кунъёми',pieces.filter(s=>!on(s)).join(' · ')]);
      }else if(l==='k'){
        pairs.push(['Ым',pieces.pop()],['Хун',pieces.join(' ')]);
      }else pairs.push([d.forms.some(x=>x.r==='n')?'Chữ Nôm':'Ханвьет',reading]);
    }else{
      const primary=regional||reading;
      if(primary&&l==='z')pairs.push(['Пиньинь',primary],['Чжуинь',zhuyin(primary)]);
      else if(primary&&l==='j'){
        const words=primary.split(/\s+/);
        pairs.push(['Онъёми',words.filter(s=>/^[ァ-ヿ]/.test(s)).join(' · ')],
          ['Кунъёми',words.filter(s=>/^[ぁ-ゖ]/.test(s)).join(' · ')]);
        if(!pairs.some(p=>p[1]))pairs.push(['Чтение',primary]);
      }else if(primary)pairs.push([l==='k'?'Чтение':'Ханвьет',primary]);
      if(reading&&regional&&reading!==regional)pairs.push(['В статье',reading]);
    }
    if(l==='z'&&row?.[4])pairs.push(['Ютпхин',row[4]]);
    if(l==='k'&&row?.[5]&&row[5]!==regional)pairs.push(['Латиница',row[5]]);
    return '<div class="readingBlock"><h3><span class="langTag">'+shortLang[l]+'</span>'+langs[l]+'</h3>'+
      (pairs.length?pairs.filter(([,v])=>v).map(([label,v])=>'<div class="readLine"><span>'+label+'</span><strong lang="'+tags[l]+'">'+esc(v)+'</strong></div>').join(''):'<small>Нет данных</small>')+'</div>';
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
    fact('Состав (IDS)',idsLine(f))+fact('Компоненты',parts)+'</dl></div><div class="paperPanel variants"><h2>'+ornament('mark')+'Варианты написания</h2>'+
    (variants||'<small>Регион не указан</small>')+'</div>'+dictionaryLink((f.r==='o'?f:d.forms.find(x=>x.r==='j')||f).g)+'<details class="references"><summary>Источники и этимология</summary>'+sources(d)+
    '<p>Состав — BabelStone IDS, 27.06.2025. Числа в фигурных скобках обозначают компоненты без отдельного кода Unicode. Ключи — Unihan и данные статьи.</p>'+
    '<p>Этимология — '+esc(d.etymology||'нет данных')+'</p></details></aside>';
}
function senses(d,f){
  const lines=(user.meaningLang==='en'&&d.en?null:d.senses)||gloss(d).split(/\r?\n/).filter(Boolean).map(meaning=>({meaning,examples:[]}));
  const lang=regionLanguage[f.r];
  return '<section class="senses"><h2>'+ornament('mark')+'Значения и примеры</h2>'+languageSwitch(d)+lines.map(({meaning,examples},i)=>{
    const example=examples.find(e=>e.lang===lang&&e.forms.some(x=>x.includes(f.g)))||
      examples.find(e=>e.lang===lang)||examples.find(e=>e.forms.some(x=>x.includes(f.g)))||examples[0];
    let phrase='';
    if(example){
      const text=example.forms.find(x=>x.includes(f.g))||example.forms[0];
      const marked=[...text].map(g=>g===f.g?'<mark>'+esc(g)+'</mark>':esc(g)).join('');
      phrase='<div class="usage"><span lang="'+(text.includes(f.g)&&example.lang===lang?regions[f.r][2]:tags[example.lang])+'">'+marked+
        '</span><span class="exampleTranslation"> — '+esc(example.translation)+'</span>'+
        (lang!==example.lang?'<small>'+langs[example.lang]+'</small>':'')+'</div>';
    }
    return '<div class="sense"><span class="number">'+(i+1)+'</span><div><h3>'+esc(meaning)+'</h3>'+phrase+'</div></div>';
  }).join('')+original(d)+'</section>';
}
function details(d,f){
  const paths=d.paths?.[f.g];
  const strokesButton=paths?btn('strokes',icon('play')+'Порядок черт','','strokeLink'):'';
  const jumps='<div class="jumps">'+[['readings','Чтения'],['variants','Варианты'],['words','Слова']].map(([v,t])=>btn('jump',t,v,'chip')).join('')+'</div>';
  const plate='<div class="plate">'+ornament('left')+ornament('right')+
    '<div class="practice"><h1>'+han(f.g,f.r,'big')+'<i aria-hidden="true"></i></h1></div><div class="plateLabel">'+regions[f.r][0]+' · '+formTitle(d,f)+'</div>'+strokesButton+'</div>';
  const readings='<aside class="readings rail" id="readings"><div class="paperPanel"><h2>'+icon('sound')+'Чтения</h2>'+
    (user.readings?readingRows(d,f):btn('showReadings','Показать чтения','','action'))+'</div></aside>';
  const noteText=user.notes[key(st.x)]||'';
  return '<article class="folio">'+information(d,f)+'<div class="centerpiece">'+plate+jumps+senses(d,f)+nomFacts(f.g)+'</div>'+
    readings+'<div class="continuation"><section id="words" aria-live="polite"></section>'+
    '<div class="myNote">'+btn('note',icon('pen')+(noteText?'Изменить заметку':'Добавить заметку'),'','action')+
    '<p class="note">'+esc(noteText)+'</p></div></div></article>';
}
function regionWord(w,l,f){
  const item=w.items.find(i=>i.lang===l)||w.items[0];
  const forms=item.text.split('/');
  const title=forms.find(x=>x.includes(f.g))||forms[0];
  const wordLang=item.lang===regionLanguage[f.r]?regions[f.r][2]:tags[item.lang];
  return btn('open','<span class="lexeme" lang="'+wordLang+'">'+esc(title)+(item.han&&item.han!==title?'<small>'+esc(item.han)+'</small>':'')+'</span><span class="definition">'+
    esc(gloss(item,w))+(user.readings&&item.reading?'<small>'+esc(item.reading)+'</small>':'')+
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
async function relatedWords(d,f,id){
  const shared=st.wordMode==='common',lang=st.wordLang||regionLanguage[f.r]||user.order[0];
  const limit=st.limit||12;
  const allForms=[...new Set(d.forms.map(a=>a.g))];
  const member=allForms.join('');
  const words=await find({member,kind:'w',lang:shared?'':lang,min:shared?2:0,limit:limit+1});
  if(id!==tick)return;
  const mode=choices({local:'Региональные',common:'Общие'},'wordMode',shared?'common':'local');
  const selector=shared?'<small class="wordHint">Соответствия в двух и более языках. Значения могут различаться.</small>':
    '<div class="wordLanguages">'+choices(langs,'wordLang',lang)+'</div>';
  $('#words').innerHTML='<div class="wordHeading"><h2>Слова с '+han(f.g,f.r)+'</h2><div class="segmented">'+mode+'</div></div>'+selector+
    (words.length?words.slice(0,limit).map(w=>shared?sharedWord(w,f):regionWord(w,lang,f)).join(''):
      '<p class="wordHint">В подборке пока нет '+(shared?'общих слов.':'слов для этого языка.')+'</p>')+
    (words.length>limit?btn('more','Показать ещё','','secondary'):'');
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

