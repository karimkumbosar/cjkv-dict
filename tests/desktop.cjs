const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1366,height:900},offline:true});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  const click=(a,v)=>p.locator('[data-a="'+a+'"]'+(v?'[data-v="'+v+'"]':'')+':visible').first().click();
  const rect=s=>p.locator(s).first().boundingBox();
  const text=s=>p.locator(s).first().innerText();
  const shot=async n=>{if(process.env.SCREENSHOT)await p.screenshot({path:'docs/'+n+'.png'})};
  const search=async q=>{
    await p.keyboard.press('Control+k');
    await p.fill('#q',q);
    await p.click('.result');
    await p.waitForSelector('.big');
  };
  await p.goto(pathToFileURL(path.resolve('Siyu.html')).href);
  await p.waitForSelector('.hero');
  await shot('desktop');
  await search('學');
  assert.equal(await text('.big'),'學');
  assert.equal(await p.locator('.sense').count(),2);
  assert.deepEqual(await p.locator('.characterTabs button').allInnerTexts(),['Значения','Слова','Примеры','Общие слова']);
  assert.equal(await p.locator('#words,.nomPanel').count(),0);
  assert.match(await text('.readings'),/음독[\s\S]*학[\s\S]*훈독[\s\S]*배울/);
  await click('detailTab','examples');
  assert.match(await text('#charBody'),/學中文/);
  await click('detailTab','meaning');
  await click('sectionLang','v');
  await click('detailTab','words');
  assert.equal(await text('.sectionLanguages .selected'),'ZH');
  assert.match(await text('#charBody'),/學生/);
  await click('detailTab','meaning');
  assert.equal(await text('.sectionLanguages .selected'),'VI');
  await click('sectionLang','z');
  assert.equal(await p.locator('.readingBlock').count(),4);
  for(const w of [1366,960,1024,1180,1440,1920]){
    await p.setViewportSize({width:w,height:900});
    const left=await rect('.facts'),middle=await rect('.practice'),right=await rect('.readings');
    assert.ok(left.x+left.width<middle.x&&middle.x+middle.width<right.x);
    assert.ok(Math.abs((middle.x+middle.width/2)-w/2)<2);
    assert.ok((await rect('.senses')).y>(await rect('.characterTabs')).y);
    const nav=await p.locator('.desktop button').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect()));
    assert.ok(nav.slice(1).every((a,i)=>a.left>nav[i].right));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.setViewportSize({width:1366,height:900});
  const backgrounds=new Set();
  for(const name of ['light','dark','japan','japan-dark','korea','korea-dark','viet-light','viet','china-dark','china']){
    await click('palette');await click('theme',name);
    assert.equal(await p.locator('html').getAttribute('data-theme'),name);
    assert.equal(await text('.big'),'學');
    const culture=await p.locator('html').getAttribute('data-culture');
    for(const side of ['left','right']){
      const ornament=p.locator('.plate .'+side+' use');
      assert.equal(await ornament.isVisible(),!!culture);
      if(culture)assert.equal(await ornament.getAttribute('href'),'#'+culture+'-'+side);
    }
    backgrounds.add(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor));
    if(name==='china')await shot('character');
  }
  assert.equal(backgrounds.size,10);
  await click('detailTab','words');await click('sectionLang','j');
  assert.match(await text('#charBody'),/学割/);
  await click('detailTab','common');
  assert.equal(await p.locator('.sectionLanguages').count(),0);
  assert.doesNotMatch(await text('#charBody'),/学割/);
  assert.match(await text('#charBody'),/học sinh/);
  await p.locator('.commonWord').first().click();
  await p.waitForSelector('.wordTitle');
  await p.keyboard.press('Alt+ArrowLeft');
  await p.waitForSelector('.big');
  assert.match(await text('#charBody'),/học sinh/);
  await p.locator('.variant:has-text("Китай")').first().click();
  assert.equal(await text('.big'),'学');
  await click('detailTab','examples');
  assert.match(await text('#charBody'),/学中文/);
  await click('detailTab','meaning');
  await click('detailTab','words');await click('sectionLang','k');
  assert.match(await text('#charBody'),/학생/);
  await search('竜');
  await click('palette');await click('theme','japan');
  await shot('detail');
  assert.match(await text('.facts'),/№ 117/);
  await click('detailTab','words');await click('sectionLang','j');
  assert.match(await text('#charBody'),/恐竜/);
  await search('𡨸');
  await click('detailTab','words');await click('sectionLang','v');
  assert.match(await text('#charBody'),/chữ Nôm/);
  await search('𠀀');
  assert.match(await text('.senses'),/breathing in/);
  assert.match(await text('.facts'),/Состав \(IDS\)/);
  assert.deepEqual(errors,[]);
  console.log('Desktop layout, themes, examples, regional forms, shared vocabulary and shortcuts passed.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
