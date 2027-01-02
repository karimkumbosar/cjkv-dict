// Portable Unihan + BabelStone index. Row fields follow tools/structures.py.
let glyphs={}, glyphOrder=[], componentIndex, readingIndex, readingTerms;
const regionCodes={c:'G',t:'T',j:'J',k:'K',v:'V',n:'V',o:'J',h:'H'};
const regionalOrder=['c','t','j','k','v'];
const simpleKeys=Object.fromEntries('戶户 糸纟 艸艹 見见 言讠 貝贝 車车 金钅 長长 門门 靑青 韋韦 頁页 風风 飛飞 食饣 馬马 魚鱼 鳥鸟 鹵卤 麥麦 黃黄 黽黾 齊齐 齒齿 龍龙 龜龟'.split(' ').map(s=>[...s]));
const keyAliases={竜:'龍',爫:'爪',乛:'乙',氵:'水',忄:'心',扌:'手',亻:'人',灬:'火',犭:'犬',礻:'示',衤:'衣',辶:'辵',訁:'言',釒:'金',飠:'食',糹:'糸',刂:'刀',
  ...Object.fromEntries(Object.entries(simpleKeys).map(([a,b])=>[b,a]))};
const keyNumber=g=>radicals.indexOf(keyAliases[g]||g)+1;
const simpleParts={訁:'讠',釒:'钅',飠:'饣',糹:'纟'};
const traditionalParts=Object.fromEntries(Object.entries(simpleParts).map(([a,b])=>[b,a]));
function partForm(g,mode){
  const options=(mode==='c'?simpleParts[g]:traditionalParts[g])||glyphs[g]?.[mode==='c'?8:9];
  return options&&[...options].length===1?options:g;
}
const formLinks=new Map();
function joinForms(a,b){
  if(!a||!b||a===b)return;
  if(!formLinks.has(a))formLinks.set(a,new Set());
  formLinks.get(a).add(b);
}
function family(g){
  const found=new Set([g]);
  for(const a of found){
    // Avoid joining two unrelated traditional characters through a common simplification.
    if(a!==g&&[...(glyphs[a]?.[9]||'')].length>1)continue;
    for(const b of formLinks.get(a)||[])found.add(b);
  }
  return [...found];
}
function nativeReading(lang,s){
  if(!s||!['j','k'].includes(lang))return s||'';
  return s.split(/[\s/·,]+/).filter(t=>!/[a-z]/i.test(t)&&(lang==='j'?/[ぁ-ヿ]/:/[가-힣]/).test(t)).join(' ');
}
function nativeQuery(l,q){
  if(!l||!q||/[а-яё]/i.test(q))return true;
  const rest=q.normalize('NFC').replace(/[\p{Script=Han}\s'’.-]/gu,'');
  return !rest||({j:/^[ぁ-ヿ]+$/,k:/^[가-힣ㄱ-ㆎᄀ-ᇿ]+$/,v:/^\p{Script=Latin}+$/u,z:/^[\p{Script=Latin}ㄅ-ㄩˊˋˇ˙0-6]+$/u})[l].test(rest);
}
function readingGlyphs(q,lang){
  if(isHan(q))return [q];
  const key=strip(q);
  if(!key)return [];
  const found=new Set();
  for(const d of initialData||[])if(d.forms&&d.read.some((s,i)=>(!lang||lang==='zjkv'[i])&&s.split(/\s+/).some(t=>strip(t)===key)))
    d.forms.forEach(f=>found.add(f.g));
  if(!lang||lang==='v')for(const g of exactNom.get(q.toLowerCase())||[])found.add(g);
  for(const [,l,g] of (readingIndex[key]||'').matchAll(/([zjkv])(.)/gu))
    if((!lang||lang===l)&&nativeQuery(l,q))found.add(g);
  return [...found];
}
async function loadGlyphs(){
  const el=document.getElementById('glyphData');
  const bytes=Uint8Array.from(atob(el.textContent),c=>c.charCodeAt(0));
  el.remove();
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  [glyphs,readingIndex]=await new Response(stream).json();
  readingTerms=Object.keys(readingIndex).sort();
  await loadNom();
  glyphOrder=[...new Set([...(initialData||[]).flatMap(d=>d.forms?.map(f=>f.g).filter(g=>glyphs[g])||[]),...Object.keys(glyphs)])];
  for(const g of glyphOrder)for(const h of glyphs[g].slice(8,12).join('')){
    joinForms(g,h);joinForms(h,g);
  }
  for(const d of initialData||[])if(d.forms)prepareForms(d);
}
function description(g,r){
  const all=glyphs[g]?.[6]||[], code=regionCodes[r];
  return (code&&all.find(([,regions])=>regions.includes(code)))||all[0]||[];
}
// Keep unencoded component IDs intact. A subtracted stroke is not present in the glyph.
function components(ids){
  const tokens=ids?.match(/\{\d+\}|./gu)||[], found=[];
  let i=0;
  function walk(keep){
    const t=tokens[i++];
    if(!t)return;
    if('⿾⿿〾'.includes(t))walk(keep);
    else if(/^[⿰-⿽㇯]$/u.test(t)){
      walk(keep);walk(keep&&t!=='㇯');
      if(t==='⿲'||t==='⿳')walk(keep);
    }else if(keep&&t!=='？')found.push(t);
  }
  while(i<tokens.length)walk(true);
  return found;
}
function enrichForm(f){
  const row=glyphs[f.g];
  if(!row)return f;
  const [ids,scope]=description(f.g,f.r);
  f.ids=ids||'';f.scope=scope||'';
  f.parts=components(ids).filter(c=>c!==f.g).join('');
  f.keys=f.keys||[];
  for(const n of row[0])if(!f.keys.some(k=>k[1]===n))f.keys.push([radicals[n-1],n,'Unihan · kRSUnicode']);
  const strokes=row[1].split(' ');
  f.n=f.n||Number(f.r==='t'?strokes.at(-1):strokes[0]);
  return f;
}
function regionalForms(g){
  const row=glyphs[g];
  if(!row)return [];
  if(nomKey(g)||nomType[g]==='nom'&&!row.slice(8,12).some(Boolean))return [{g,r:'n'}];
  const traditional=row[9]||row[11]||g;
  const base=[...traditional].map(t=>glyphs[t]).filter(Boolean);
  const variants={
    c:row[8]||(row[9]?g:base.map(t=>t[8]).join(''))||(row[7].includes('c')?g:''),
    t:row[9]||row[11]||(row[8]||row[7].includes('t')?g:''),
    j:row[10]||(row[11]?g:base.map(t=>t[10]).join(''))||
      (row[7].includes('j')?g:([...traditional].filter(t=>glyphs[t]?.[7].includes('j')).join(''))),
  };
  for(const [r,i] of [['k',2],['v',3]]){
    variants[r]=[...traditional].filter(t=>glyphs[t]?.[2][i]||glyphs[t]?.[7].includes(r)).join('')||
      (row[2][i]||row[7].includes(r)?g:'');
  }
  const forms=regionalOrder.flatMap(r=>[...new Set(variants[r])].map(g=>({g,r})));
  if(!forms.some(f=>f.g===g))forms.unshift({g,r:'u'});
  return forms;
}
function prepareForms(d){
  if(!d.forms)return d;
  const head=d.head||d.forms[0].g;
  if(d.source?.startsWith('Стартовая')&&!d.eumhun){
    const [meaning,sound]=d.read[2].split(' ');
    d.eumhun=sound?sound.split('·').map(s=>[meaning,s]):[];
    if(sound)d.read=[d.read[0],d.read[1],sound,d.read[3]];
  }
  if(!d.source?.startsWith('Стартовая')){
    const variants=regionalForms(head);
    if(variants.length===1&&variants[0].r==='n')d.forms=d.forms.filter(f=>f.g!==head||f.r==='n');
    for(const f of variants)if(!d.forms.some(a=>a.r===f.r&&a.g===f.g))d.forms.push(f);
    if(d.forms.some(f=>f.r!=='u'&&f.g===head))d.forms=d.forms.filter(f=>f.r!=='u'||f.g!==head);
  }
  if(nomSenses[head]||nomType[head]){
    const r=nomType[head]==='nom'?'n':'v';
    if(!d.forms.some(f=>'nv'.includes(f.r)))d.forms.push({g:head,r});
    if(!d.langs.includes('v'))d.langs+='v';
    d.read=[...d.read];
    d.read[3]=vietnameseReadings(head,d.read[3]).join(' ');
    if(!d.ru&&!d.en)d.en=Object.values(nomSenses[head]||{}).flatMap(([m])=>m).find(v=>v)||'';
  }
  const group=[...new Set([...d.forms.map(f=>f.g),...family(head)])];
  if(!d.source?.startsWith('Стартовая')&&group.length>1){
    for(const g of group)for(const f of regionalForms(g))
      if(group.includes(f.g)&&'ctjkvn'.includes(f.r)&&!d.forms.some(a=>a.r===f.r&&a.g===f.g)&&
        (!d.forms.some(a=>a.r===f.r)||!d.forms.some(a=>a.g===f.g)))d.forms.push(f);
  }
  if(!d.forms.some(f=>'nv'.includes(f.r))){
    const g=group.find(t=>nomSenses[t]||nomType[t]);
    if(g)d.forms.push({g,r:nomType[g]==='nom'?'n':'v'});
  }
  d.read=d.read.map((s,i)=>{
    const values=[s,...group.map(g=>glyphs[g]?.[2][i])];
    if(i===3)for(const g of group)values.push(...vietnameseReadings(g));
    return [...new Set(values.filter(Boolean).flatMap(v=>nativeReading('zjkv'[i],v).split(/\s+/)).filter(Boolean).map(t=>i===3?t.toLowerCase():t))].join(' ');
  });
  d.langs=[...'zjkv'].filter((l,i)=>d.read[i]||d.langs.includes(l)).join('');
  d.forms.forEach(enrichForm);
  return d;
}
function glyphDoc(g){
  const row=glyphs[g];
  if(!row)return unknown(g);
  return prepareForms({id:'c:reference:'+g,head:g,kind:'c',read:row[2],en:row[3],ru:'',
    langs:[...'zjkv'].filter((l,i)=>row[2][i]||(!i&&row[4])).join(''),
    source:nomKey(g)?'Nôm Na Việt':'Unicode · Unihan',license:'Unicode License v3 · Unicode, Inc. · Nôm Na Việt · Wiktionary (Kaikki)',forms:regionalForms(g),paths:{}});
}
function partTokens(s){return s.match(/\{\d+\}|./gu)||[]}
function partGroup(g){return [...new Set([g,partForm(g,'c'),partForm(g,'t')])]}
function containsPart(f,target){
  const seen=new Set([f.g]), wanted=new Set(partGroup(target));
  function visit(parts){
    for(const p of parts){
      if(wanted.has(p))return true;
      if(seen.has(p))continue;
      seen.add(p);
      if(visit(components(description(p,f.r)[0])))return true;
    }
    return false;
  }
  return visit(partTokens(f.parts||''));
}
function componentMap(){
  if(componentIndex)return componentIndex;
  componentIndex=new Map();
  for(const g of glyphOrder){
    for(const [ids] of glyphs[g][6]){
      for(const p of components(ids)){
        if(p===g)continue;
        if(!componentIndex.has(p))componentIndex.set(p,new Set());
        componentIndex.get(p).add(g);
      }
    }
  }
  return componentIndex;
}
function withParts(input){
  const index=componentMap();
  let set;
  for(const p of new Set(partTokens(input))){
    const found=new Set();
    function collect(c){
      for(const g of index.get(c)||[])if(!found.has(g)){found.add(g);collect(g)}
    }
    for(const c of partGroup(p))collect(c);
    set=set?new Set([...set].filter(g=>found.has(g))):found;
  }
  return [...set||[]].sort((a,b)=>Number(glyphs[a][1].split(' ')[0])-Number(glyphs[b][1].split(' ')[0]));
}
function referenceSearch(o,existing){
  return [...references(o,existing)];
}
function* references(o,existing){
  const {q='',lang='',limit=60,rad,n,part,region,min,kind,member}=o;
  if(min||member||kind==='w')return [];
  const filter=rad||n||part||region, term=strip(q);
  if(!filter&&!term)return [];
  if(!nomKey(q)&&!isHan(q)&&/\p{Script=Han}/u.test(q))return [];
  let count=0;
  const seen=new Set(existing.flatMap(d=>n?[d.head||d.forms?.[0]?.g]:d.forms?.map(f=>f.g)||[]));
  function* add(g,rank){
    if(seen.has(g)||!glyphs[g])return;
    const d=glyphDoc(g);
    if(lang&&!d.langs.includes(lang))return;
    if(n&&glyphs[g][1].split(' ').includes(String(n))&&!d.forms.some(f=>f.g===g&&f.n===n)){
      d.forms=d.forms.map(f=>f.g===g?{...f,n}:f);
    }
    if(filter&&!d.forms.some(f=>f.g===g&&matches(f,o)))return;
    if(filter)d.forms.sort((a,b)=>Number(b.g===g)-Number(a.g===g));
    seen.add(g);count++;yield {d,rank};
  }
  if(isHan(q)||nomKey(q)){yield* add(q,0);return}
  if(term&&(!lang||lang==='v')){
    for(const g of exactNom.get(q.toLowerCase().normalize('NFC'))||[])if(count<limit)yield* add(g,1);
    for(const g of nomSearch.get(term)||[])if(count<limit)yield* add(g,2);
  }
  if(term){
    let low=0,high=readingTerms.length;
    while(low<high){
      const mid=(low+high)>>1;
      if(readingTerms[mid]<term)low=mid+1;else high=mid;
    }
    for(let i=low;i<readingTerms.length&&count<limit;i++){
      const token=readingTerms[i];
      if(!token.startsWith(term))break;
      for(const [,l,g] of readingIndex[token].matchAll(/([zjkv])(.{1})/gu)){
        if(!lang||lang===l)yield* add(g,token===term?1:4);
        if(count>=limit)break;
      }
    }
    if(!desktop&&term.length>=3&&/^[a-z]+$/.test(term)){
      for(const g of glyphOrder){
        if(count>=limit)break;
        if(glyphs[g][3].toLowerCase().startsWith(term))yield* add(g,3);
      }
    }
  }else if(filter){
    for(const g of part?withParts(part):glyphOrder){
      const row=glyphs[g];
      if(rad&&!row[0].includes(keyNumber(rad))||n&&!row[1].split(' ').includes(String(n)))continue;
      yield* add(g,0);
      if(count>=limit)break;
    }
  }
}
