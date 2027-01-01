// Modern spelling (qatt.org/style-guide.html), provisional QATT block used by Pen.
// Rows are ordered by Cán. The columns are plain and marks 2 through 6.
const can=['','ng','h','g','c','l','tr','đ','n','t','th','nh','ch','d','x','kh','s','r','m','b','v','ph'];
const chi=new Map();
[
 'uơ - oanh uơn uơi -','a ao ang an ai am','oa oao oang oan oai oam',
 'e eo eng en - em','oe oeo oeng oen - oem','ơ - anh ơn ơi ơm',
 'ư ưu ưng ưi ưn ưm','ươ ươu ương ươi ươn ươm','- âu âng ây ân âm',
 '- uâu uâng uây uân -','- au ăng ay ăn ăm','- oau oăng oay oăn oăm',
 'ê êu ênh - ên êm','uê uêu uênh - uên uêm','iê iêu iêng - iên iêm',
 'uyê - - - uyên -','i iu inh - in im','uy uyu uynh - uyn uym',
 'ô - ôn ôi - ôm','u - un ui - um','o - on oi - om','ua - uôn uôi - uôm'
].forEach((row,i)=>row.split(' ').forEach((s,j)=>{
  if(s!=='-')chi.set(s,i*7+(j?j+1:0));
}));
function qattSyllable(text){
  const accents={'\u0300':157,'\u0309':158,'\u0303':159,'\u0301':160,'\u0323':161};
  let tone=0,marks=0;
  let s=text.toLowerCase().normalize('NFD').replace(/[\u0300\u0309\u0303\u0301\u0323]/gu,c=>{
    marks++;tone=accents[c];return '';
  }).normalize('NFC');
  if(marks>1)return '';
  const onset=s.match(/^(ngh|ng|gh|gi|kh|ch|tr|th|nh|ph|[bcdđghklmnpqrstvx])/)?.[0]||'';
  s=s.slice(onset.length);
  const left=can.indexOf(({ngh:'ng',gh:'g',gi:'d',k:'c',q:'c'})[onset]??onset)*7;
  if(onset==='gi'&&(!s||/^(ê|[nmpt])/.test(s)))s='i'+s;
  if(onset==='q'){
    if(!s.startsWith('u'))return '';
    s=s.replace(/^u([aăe])/,'o$1').replace(/^uô([cn])/,'uâ$1');
  }
  s=s.replace(/^yê/,'iê').replace(/^y$/,'i').replace(/^ia$/,'iê').replace(/^ưa$/,'ươ').replace(/^uya$/,'uyê');
  if(/(ch|[ctp])$/.test(s)){
    if(tone!==160&&tone!==161)return '';
    tone+=2;
    s=s.replace(/(ch|[ctp])$/,c=>({ch:'nh',c:'ng',p:'m',t:'n'})[c]);
  }
  let codes;
  const short=['ông','ong','ung','uông'].indexOf(s);
  if(short===0)codes=[left+1];
  else if(short>0)codes=[left+short+1,154,left];
  else{
    const right=chi.get(s);
    if(right===undefined||left<0)return '';
    codes=right>left&&right<left+7?[right]:[left,154,right];
  }
  if(tone)codes.push(tone);
  return String.fromCodePoint(...codes.map(c=>0xf0000+c));
}
function qatt(text){
  const parts=text.trim().split(/[\s-]+/u).map(qattSyllable);
  return parts.every(Boolean)?parts.join(' '):'';
}
let penReady=false,nomType={},nomExtra={},nomSenses={},nomLinks={},adobe={},nomClasses={};
const nomSearch=new Map(), exactNom=new Map();
const privateNom=g=>g&&g.codePointAt(0)>=0xf0000;
const nomCode=g=>[...g].map(c=>'U+'+c.codePointAt(0).toString(16).toUpperCase()).join(' ');
const nomKey=g=>Object.hasOwn(nomExtra,g);
async function loadNom(){
  const data=$('#nomData');
  const bytes=Uint8Array.from(atob(data.textContent),c=>c.charCodeAt(0));
  data.remove();
  [nomType,nomExtra,nomSenses,nomLinks,adobe]=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  for(const [g,[rad,n]] of Object.entries(nomExtra)){
    const k=keyNumber(rad);
    glyphs[g]=[k?[k]:[],String(n),['','','',''],'','','',[],'v','','','',''];
  }
  for(const [g,senses] of Object.entries(nomSenses)){
    if(!glyphs[g])continue;
    for(const reading of Object.keys(senses)){
      for(const [index,token] of [[nomSearch,strip(reading)],[exactNom,reading.normalize('NFC').toLowerCase()]]){
        if(!index.has(token))index.set(token,new Set());
        index.get(token).add(g);
      }
    }
  }
  if(document.documentElement.dataset.classes){
    nomClasses=await fetch('/nom-classes.json').then(r=>r.json()).catch(()=>({}));
  }
  try{
    const src=document.documentElement.dataset.pen?'url("/pen.ttf")':'local("Pen")';
    const face=await new FontFace('SiyuPen',src).load();
    document.fonts.add(face);penReady=true;
  }catch{ /* Standalone copies can use Pen installed in the operating system. */ }
}
function vietnameseReadings(g,base=''){
  const readings=[base,glyphs[g]?.[2][3],...Object.keys(nomSenses[g]||{})].filter(Boolean).flatMap(v=>v.split(/[\s,;/·]+/));
  return [...new Set(readings.map(s=>s.toLowerCase()).filter(Boolean))];
}
function qattLine(text,small=false){
  if(!user.readings||!text)return '';
  const encoded=qatt(text);
  if(!encoded)return '';
  if(!penReady)return small?'':'<small class="qattHelp">Для QATT нужен шрифт Pen. Запустите Siyu.cmd --install или установите Pen в системе.</small>';
  return '<span class="qattLine"><b>QATT</b><span class="qatt" title="'+esc(text)+'" aria-label="QATT · '+esc(text)+'">'+encoded+'</span></span>';
}
function vietnamesePanel(g,read){
  const readings=vietnameseReadings(g,read);
  if(!readings.length)return '<small>Нет данных</small>';
  return '<div class="viPair"><div class="readLine"><span>Quốc ngữ</span><strong lang="vi">'+esc(readings.join(', '))+'</strong></div>'+qattLine(readings.filter(qatt).join(' '))+'</div>';
}
function nomFacts(g){
  const type=nomType[g], classification=nomClasses[g];
  const types={han:'Chữ Hán',nom:'Chữ Nôm',both:'Chữ Hán / Chữ Nôm'};
  const codes={A1:'Заимствование значения',A2:'Заимствование с изменённым чтением',B:'Вьетнамское чтение по смыслу',
    C1:'Фонетическое заимствование',C2:'Изменённое фонетическое заимствование',
    D1:'Сочетание звуковых компонентов',D2:'Звуковая основа с уточнением',E1:'Сочетание смысловых компонентов',
    E2:'Смысловая основа с уточнением',F1:'Значение и звучание',F2:'Ключ и фонетик',G1:'Фонетический знак',G2:'Смысловой знак'};
  const details=Object.entries(nomSenses[g]||{}).map(([reading,[defs,forms]])=>{
    const useful=defs.filter(d=>!/^chữ Nôm form of /i.test(d));
    const meanings=[...new Set((useful.length?useful:defs).flatMap(d=>d.split('\n')))];
    if(!forms.length&&!meanings.length)return '';
    return '<div class="nomSense"><strong lang="vi">'+esc(reading)+'</strong>'+
      (meanings.length?'<p lang="en">'+esc(meanings.join(' · '))+'</p>':'')+
      (forms.length?'<small>Написания в статье</small><div class="wrap">'+forms.map(nomButton).join('')+'</div>':'')+'</div>';
  }).join('');
  const links=Object.entries(nomLinks[g]||{}).map(([h,key])=>nomButton(h)+' <small>'+esc(({kSemanticVariant:'близкое значение',kSpecializedSemanticVariant:'частное значение',kZVariant:'графический вариант'})[key]||key)+'</small>').join(' ');
  if(!type&&!details&&!links)return '';
  return '<section class="nomPanel paperPanel"><h2>Вьетнам · '+esc(types[type]||'Hán Nôm')+'</h2>'+
    (classification?'<small>'+esc(classification)+' · '+esc(codes[classification])+'</small>':'')+details+
    (links?'<div class="nomLinks">Связанные знаки<br>'+links+'</div>':'')+
    '<small>Nôm Na Việt · Unihan · Wiktionary (Kaikki)</small></section>';
}
function nomButton(g){
  return btn('nomGlyph',han(g,'n'),g,'piece',nomCode(g));
}

function viText(item){
  const first=item.text.split('/')[0];
  return [...first].some(isHan)?(item.reading||vietnameseReadings(first)[0]||''):first;
}
