// Convert marked pinyin one syllable at a time. Leave unsupported readings as supplied.
const initials=Object.fromEntries('b p m f d t n l g k h j q x zh ch sh r z c s'.split(' ').map((s,i)=>[s,'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ'[i]]));
const finals={a:'ㄚ',o:'ㄛ',e:'ㄜ',ai:'ㄞ',ei:'ㄟ',ao:'ㄠ',ou:'ㄡ',an:'ㄢ',en:'ㄣ',ang:'ㄤ',eng:'ㄥ',er:'ㄦ',
  i:'ㄧ',ia:'ㄧㄚ',io:'ㄧㄛ',ie:'ㄧㄝ',iao:'ㄧㄠ',iu:'ㄧㄡ',ian:'ㄧㄢ',in:'ㄧㄣ',iang:'ㄧㄤ',ing:'ㄧㄥ',
  u:'ㄨ',ua:'ㄨㄚ',uo:'ㄨㄛ',uai:'ㄨㄞ',ui:'ㄨㄟ',uan:'ㄨㄢ',un:'ㄨㄣ',uang:'ㄨㄤ',ueng:'ㄨㄥ',ong:'ㄨㄥ',
  ü:'ㄩ',üe:'ㄩㄝ',üan:'ㄩㄢ',ün:'ㄩㄣ',iong:'ㄩㄥ'};
function bopomofo(s){
  if(/^y/.test(s))s=s.replace(/^yu/,'ü').replace(/^yi/,'i').replace(/^you$/,'iu').replace(/^y/,'i');
  if(/^w/.test(s))s=s.replace(/^wu/,'u').replace(/^w/,'u').replace('uei','ui').replace('uen','un');
  const initial=s.match(/^(?:[zcs]h|[bpmfdtnlgkhjqxrzcs])/)?.[0]||'';
  let tail=s.slice(initial.length);
  if(/^[jqx]$/.test(initial))tail=tail.replace(/^u/,'ü');
  if(tail==='i'&&/^(?:[zcs]h?|r)$/.test(initial))return initials[initial];
  return Object.hasOwn(finals,tail)?(initials[initial]||'')+finals[tail]:'';
}
function zhuyin(pinyin){
  if(!pinyin||pinyin.length>120)return '';
  if(pinyin.includes('普通话 '))pinyin=pinyin.split('普通话 ')[1].split(' · ')[0];
  const result=[];
  for(const word of pinyin.toLowerCase().split(/[\s'’-]+/u)){
    const numbered=/^([a-zü:]+)([1-5])$/.exec(word);
    if(numbered){
      const sound=bopomofo(numbered[1].replace('u:','ü'));
      if(!sound)return '';
      result.push(numbered[2]==='5'?'˙'+sound:sound+['','','ˊ','ˇ','ˋ'][Number(numbered[2])]);
      continue;
    }
    const chars=[...word].map(c=>c.normalize('NFD'));
    for(let i=0;i<chars.length;){
      let matched=false;
      for(let n=Math.min(6,chars.length-i);n>0;n--){
        const syllable=chars.slice(i,i+n).join('');
        const tones=syllable.match(/[\u0304\u0301\u030c\u0300]/gu)||[];
        if(tones.length>1)continue;
        const sound=bopomofo(syllable.replace(/[\u0304\u0301\u030c\u0300]/gu,'').normalize('NFC'));
        if(!sound)continue;
        const tone={'\u0304':'','\u0301':'ˊ','\u030c':'ˇ','\u0300':'ˋ'}[tones[0]];
        result.push(tone===undefined?'˙'+sound:sound+tone);
        matched=true;i+=n;break;
      }
      if(!matched)return '';
    }
  }
  return result.join(' ');
}
function pronunciation(i){
  if(!user.readings)return '';
  const read=i.reading||'';
  if(i.lang==='z'){
    const phonetic=zhuyin(read);
    return [read,phonetic].filter(Boolean).join(' · ');
  }
  if(i.lang==='j'){
    const kana=read.split(/[\s/·]+/).filter(s=>/^[ぁ-ゖァ-ヺー]+$/.test(s));
    return kana.length?kana.join(' / '):read;
  }
  return i.text.split('/')[0];
}
function gloss(i,d=i){
  if(user.meaningLang==='en'&&i.en)return i.en;
  return i.ru||i.gloss||i.en||i.zh||d.ru||d.en||d.zh||(i.han||i.reading?'В источнике нет перевода':'Нет данных');
}
function canTranslate(d){
  return [d,...d.items||[]].some(i=>i.en&&(i.ru||installed?.translator));
}
function original(i){
  return i.machine&&i.en&&user.meaningLang==='ru'?'<div class="original" lang="en"><b>EN</b> '+esc(i.en)+'</div>':'';
}
function flag(l){
  const star='<path d="M0 -1 .224 -.309 .951 -.309 .363 .118 .588 .809 0 .382 -.588 .809 -.363 .118 -.951 -.309 -.224 -.309Z" fill="#ffdf29"/>';
  const designs={
    j:'<circle cx="15" cy="10" r="6" fill="#bc002d"/>',
    v:'<path fill="#da251d" d="M0 0h30v20H0z"/><g transform="translate(15 10) scale(6)">'+star+'</g>',
    z:'<path fill="#de2910" d="M0 0h30v20H0z"/><g transform="translate(5 5) scale(3)">'+star+'</g>'+
      [[10,2,23],[12,4,46],[12,7,9],[10,9,30]].map(([x,y,a])=>'<g transform="translate('+x+' '+y+') rotate('+a+')">'+star+'</g>').join(''),
    k:'<g transform="translate(15 10) rotate(33.69)"><circle r="5" fill="#cd2e3a"/>'+
      '<path d="M-5 0A5 5 0 0 0 5 0a2.5 2.5 0 0 0-5 0 2.5 2.5 0 0 1-5 0" fill="#0047a0"/>'+
      '<path stroke="#151515" stroke-width=".87" d="M-9.5 -2.5v5m1.3 -5v5m1.3 -5v5M9.5 -2.5v5m-1.3 -5v5m-1.3 -5v5M7 0h3"/>'+
      '<path stroke="white" stroke-width=".55" d="M6 0h4"/><g transform="rotate(-67.38)"><path stroke="#151515" stroke-width=".87" d="M-9.5 -2.5v5m1.3 -5v5m1.3 -5v5M9.5 -2.5v5m-1.3 -5v5m-1.3 -5v5"/>'+
      '<path stroke="white" stroke-width=".55" d="M-8.7 0h1M6.4 0h1m1.6 0h1"/></g></g>'
  };
  return '<svg class="flag" aria-hidden="true" viewBox="0 0 30 20">'+designs[l]+'</svg>';
}
function languageSwitch(d){
  if(!canTranslate(d))return '';
  const machine=[d,...d.items||[]].some(i=>i.machine);
  const pending=installed?.translator&&user.meaningLang==='ru'&&[d,...d.items||[]].some(i=>i.en&&!i.ru);
  const text=pending?'Переводим на русский…':machine&&user.meaningLang==='ru'?'Машинный перевод':'';
  return '<div class="translation"><div class="segmented">'+choices({ru:'RU',en:'EN'},'meaningLang',user.meaningLang)+
    '</div><small role="status">'+text+'</small></div>';
}
function dictionaryLink(g){
  if(!local||!isHan(g)||nomType[g]==='nom')return '';
  return '<a class="sourceLink" href="https://jitenon.com/kanji/'+encodeURIComponent(g)+'" rel="noopener noreferrer" target="_blank">Jiten Online · '+esc(g)+' ↗</a>';
}
function jitenWord(text){
  if(!local)return '';
  const spelling=text.split('/')[0];
  if([...spelling].length===1&&isHan(spelling))return dictionaryLink(spelling);
  return '<a class="sourceLink" href="https://jitenon.com/search/['+encodeURIComponent(spelling)+']%20%23words" rel="noopener noreferrer" target="_blank">Jiten Online · '+esc(spelling)+' ↗</a>';
}
