const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

const pairs=[
  ['','light','dark'],['china','china','china-dark'],['japan','japan','japan-dark'],
  ['korea','korea','korea-dark'],['viet','viet-light','viet']
];

function luminance(hex){
  if(hex.length===4)hex=hex.replace(/[\da-f]/gi,c=>c+c);
  const rgb=hex.match(/[\da-f]{2}/gi).map(s=>parseInt(s,16)/255)
    .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
function checkContrast(name,colors,fg,bg){
  const a=luminance(colors[fg]),b=luminance(colors[bg]);
  const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  assert.ok(ratio>=4.5,name+' '+fg+' on '+bg+' '+ratio.toFixed(2));
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1366,height:900},offline:true});
  const errors=[],samples=[],backgrounds=new Set();
  p.on('pageerror',e=>errors.push(String(e)));
  const settings=()=>p.locator('[data-a=page][data-v=settings]:visible').click();
  const colors=()=>p.locator('html').evaluate(el=>{
    const css=getComputedStyle(el);
    return Object.fromEntries(['text','sub','a','bg','card','tint','paper'].map(k=>[k,css.getPropertyValue('--'+k).trim()]));
  });
  const reload=async()=>{await p.reload();await p.waitForSelector('.hero')};
  await p.goto(pathToFileURL(path.resolve('Siyu.html')).href);
  for(const [culture,light,dark] of pairs){
    for(const id of [light,dark]){
      await p.locator('[data-a=palette]').click();
      const choices=p.locator('dialog .themeChoice');
      assert.equal(await choices.count(),10);
      assert.equal(await choices.locator('[aria-hidden=true]:first-child use').count(),10);
      const button=p.locator('dialog [data-v="'+id+'"]');
      const label=await button.getAttribute('aria-label');
      await button.click();
      const palette=await colors();
      backgrounds.add(palette.bg);
      for(const bg of ['bg','card','tint']){
        for(const fg of ['text','sub','a'])checkContrast(id,palette,fg,bg);
      }
      if(culture){
        for(const fg of ['text','a'])checkContrast(id,palette,fg,'paper');
        assert.equal(await p.locator('.scene use').getAttribute('href'),'#'+culture+'-scene');
        assert.ok(await p.locator('.scene use').isVisible());
        if(process.env.SCREENSHOT){
          const image=await p.locator('.hero').screenshot();
          samples.push('<section style="background:'+palette.bg+';color:'+palette.text+'">'+label+
            '<img src="data:image/png;base64,'+image.toString('base64')+'"></section>');
        }
      }
      await reload();
      const root=p.locator('html');
      assert.equal(await root.getAttribute('data-theme'),id);
      assert.equal(await root.getAttribute('data-culture'),culture||null);
      assert.equal(await root.evaluate(el=>getComputedStyle(el).colorScheme),id===dark?'dark':'light');
      assert.equal(await p.locator('.ribbon').isVisible(),!!culture);
      assert.equal(await p.locator('.hero .scene').isVisible(),!!culture);
      assert.equal(await p.locator('.hero>svg:visible').count(),1);
    }
  }
  assert.equal(backgrounds.size,10);

  // The old Vietnam preset was stored with dark=false. A dark-only preference predates named themes.
  for(const [prefs,expected] of [[{theme:'viet',dark:false},'viet'],[{dark:true},'dark']]){
    await p.evaluate(data=>localStorage.setItem('siyu1',JSON.stringify(data)),prefs);
    await reload();
    assert.equal(await p.locator('html').getAttribute('data-theme'),expected);
  }
  await settings();
  await p.locator('main [data-v=japan-dark]').click();
  assert.equal(await p.locator('main .themeChoice[aria-pressed=true]').getAttribute('data-v'),'japan-dark');
  await p.locator('[data-pref=size]').selectOption('130');
  for(const width of [320,375,430,740,960,1280]){
    await p.setViewportSize({width,height:820});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'settings '+width);
    assert.ok(await p.locator('main .themeChoice').evaluateAll(all=>all.every(e=>e.scrollWidth<=e.clientWidth)),'tiles '+width);
  }
  await p.locator('[data-pref=decor]').uncheck();
  await reload();
  assert.equal(await p.locator('html').getAttribute('data-theme'),'japan-dark');
  assert.equal(await p.locator('.ornament:visible,.ribbon:visible,.fabric:visible,.hero>svg:visible').count(),0);
  await settings();
  await p.locator('[data-pref=decor]').check();
  await reload();
  assert.ok(await p.locator('.scene').isVisible());

  // Exercise the standalone WebView asset with the Flutter channel contract.
  await p.setViewportSize({width:390,height:844});
  await p.addInitScript(records=>{
    window.Siyu={postMessage(message){
      const {action,uid,body,id,rgb,dark}=JSON.parse(message);
      if(action==='appearance'){window.appearance={rgb,dark};return}
      if(action==='init')return window.receive(uid,{body:sessionStorage.profile,count:records.length});
      if(action==='get')return window.receive(uid,records.find(d=>d.id===id));
      if(action==='save'){sessionStorage.profile=body;return window.receive(uid,true)}
      throw Error('Unexpected message '+action);
    }};
  },await p.evaluate(()=>initialData));
  await p.goto(pathToFileURL(path.resolve('mobile/assets/view.html')).href);
  await p.waitForSelector('.hero');
  for(const id of ['viet','korea','china-dark']){
    await p.locator('[data-a=palette]').click();
    await p.locator('dialog [data-v="'+id+'"]').click();
    const rgb=parseInt((await colors()).bg.slice(1),16);
    assert.deepEqual(await p.evaluate(()=>window.appearance),{rgb,dark:id!=='korea'});
    await reload();
    assert.equal(await p.locator('html').getAttribute('data-theme'),id);
    if(process.env.SCREENSHOT&&id==='viet')await p.screenshot({path:'docs/mobile.png'});
  }
  assert.deepEqual(errors,[]);
  if(samples.length){
    const sheet=await browser.newPage({viewport:{width:1080,height:800},offline:true});
    await sheet.setContent('<style>body{margin:0;display:grid;grid-template-columns:1fr 1fr;font:600 19px "Segoe UI",sans-serif}section{padding:16px 19px 19px}img{margin-top:12px;display:block;width:100%}</style>'+samples.join(''));
    await sheet.screenshot({path:'docs/themes.png',fullPage:true});
  }
  console.log('Ten palettes, scene switching, contrast, persistence, large text, decorations and WebView messages passed.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
