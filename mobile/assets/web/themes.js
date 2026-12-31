// The original keys are also persisted by older web and Flutter installations.
const themePairs=[
  ['',      'Обычная', 'light',      'dark'],
  ['china', 'Китай',   'china',      'china-dark'],
  ['japan', 'Япония',  'japan',      'japan-dark'],
  ['korea', 'Корея',   'korea',      'korea-dark'],
  ['viet',  'Вьетнам', 'viet-light', 'viet']
];
const themes=Object.fromEntries(themePairs.flatMap(([culture,label,light,dark])=>
  [[light,{culture,label,dark:false}],[dark,{culture,label,dark:true}]]
));

const artBoxes={scene:'0 0 540 286',mark:'-20 -20 40 40',left:'0 0 120 300',right:'0 0 120 300'};
function ornament(piece){
  const culture=themes[user.theme].culture;
  const align=piece==='scene'?'xMidYMid slice':piece==='left'?'xMinYMax meet':'xMaxYMin meet';
  return '<svg class="ornament '+piece+'" viewBox="'+artBoxes[piece]+'" preserveAspectRatio="'+align+'" aria-hidden="true">'+
    '<use data-piece="'+piece+'"'+(culture?' href="#'+culture+'-'+piece+'"':'')+'/></svg>';
}
function applyTheme(root){
  const {culture,dark}=themes[user.theme];
  user.dark=dark;
  root.dataset.theme=user.theme;
  root.classList.toggle('dark',dark);
  root.toggleAttribute('data-plain',!user.decor);
  if((root.dataset.culture||'')!==culture){
    if(culture)root.dataset.culture=culture;
    else delete root.dataset.culture;
    // Keep focus, scroll, the active word filter and any open search intact.
    for(const node of document.querySelectorAll('use[data-piece]')){
      if(culture)node.setAttribute('href','#'+culture+'-'+node.dataset.piece);
      else node.removeAttribute('href');
    }
  }
}
function themeChoices(){
  return '<div class="themes" role="group" aria-label="Темы оформления">'+
    Object.entries(themes).map(([id,{culture,label,dark}])=>{
      const selected=user.theme===id;
      const tone=dark?'Тёмная':'Светлая';
      const preview='<svg aria-hidden="true" viewBox="242 0 298 286" preserveAspectRatio="xMidYMid slice">'+
        '<use href="#'+(culture||'neutral')+'-scene"/></svg>';
      return '<button type="button" class="themeChoice" data-a="theme" data-v="'+id+'" data-theme="'+id+
        '" aria-pressed="'+selected+'" aria-label="'+label+' — '+tone.toLowerCase()+'">'+
        preview+'<span><b>'+label+'</b><small>'+tone+'</small></span>'+
        (selected?icon('check'):'')+'</button>';
    }).join('')+'</div>';
}
