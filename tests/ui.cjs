// Run from the project root with Node and Playwright installed.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},offline:true});
  p.setDefaultTimeout(4000);
  const errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  const l=s=>p.locator(s).first();
  const click=async(a,v)=>l('[data-a="'+a+'"]'+(v===undefined?'':'[data-v="'+v+'"]')+':visible').click();
  async function search(q){
    await l('#q').fill(q);
    await l('#results .result').waitFor();
    await l('#results .result').click();
  }
  async function width(){
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout overflow');
  }
  await p.goto(pathToFileURL(path.resolve('Siyu.html')).href);
  await l('.hero').waitFor(); await width();
  for(const g of ['學','学','龙','龍','竜','体','國','国','𡨸','𠀀','U+5B78']){
    await search(g);
    assert.equal(await l('.big').innerText(),g==='U+5B78'?'學':g);
    await width();
    await click('back');
  }
  for(const [q,expected] of [['學生',['學生','學','生']],['龍水',['龍','水']]]){
    await l('#q').fill(q);
    assert.deepEqual((await p.locator('.listgrid .resultHead .han').allInnerTexts()).slice(0,expected.length),expected);
  }
  await l('#q').fill('发');
  assert.equal(await p.locator('.result .resultHead').count(),2);
  assert.equal(await p.locator('.result .sample').count(),0);
  for(const w of [320,390,1280]){
    await p.setViewportSize({width:w,height:820});
    const rows=await p.locator('.listgrid .result').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect()));
    assert.ok(rows[0].bottom<=rows[1].top&&rows[0].left===rows[1].left);
    for(const [lang,q] of [['k','학생'],['v','học sinh']]){
      await click('page','home');
      await click('lang',lang);
      await l('#q').fill(q);
      const row=l('.listgrid .result');
      assert.equal(await row.locator('.resultHead .han').innerText(),'學生');
      assert.equal(await row.locator('.qatt').count(),0);
      const left=await row.locator('.resultText').boundingBox();
      const right=await row.locator('.resultReadings').boundingBox();
      const title=await row.locator('.resultHead').boundingBox();
      assert.ok(title.y+title.height<=(await row.locator('.resultText strong').boundingBox()).y);
      assert.ok(left.x+left.width<=right.x);
      if(lang==='k'){
        const read=row.locator('.resultReadings');
        assert.match(await read.innerText(),/학생/);
        assert.doesNotMatch(await read.innerText(),/haksaeng/);
      }
      await width();
    }
    await click('page','home');
    await l('#q').fill('发');
  }
  await p.setViewportSize({width:390,height:844});
  await search('竜');
  await click('jump','variants');
  assert.match(await l('main').innerText(),/立\s+№ 117/);
  if(process.env.SCREENSHOT)await p.screenshot({path:'detail.png',fullPage:true});
  await l('.variant:has-text("Китай")').click();
  assert.equal(await l('.big').innerText(),'龙');
  await click('strokes');await click('next');
  assert.match(await l('#counter').innerText(),/\/ 5/);
  await click('dismiss');await click('star');await click('note');
  await l('textarea').fill('<исследование>');await l('[name=name]').fill('Мои знаки');
  await l('#note .primary').click();await p.reload();
  await click('favorites');await click('open');
  assert.equal(await l('.note').innerText(),'<исследование>');
  await click('page','library');await click('tab','groups');await click('group','Мои знаки');
  assert.equal(await l('.result .han').innerText(),'龙');
  await click('page','home');
  for(const q of ['xuesheng','xué shēng','學生','学生','학생','hoc sinh','học sinh','がくせい','ガクセイ','gakusei','студент','student']){
    await search(q);
    assert.equal(await l('.wordTitle .han').innerText(),'學生',q);
    assert.equal(await p.locator('.language').count(),4);await click('back');
  }
  await click('clear');await click('filter');await l('[name=rad]').fill('木');await l('[name=n]').fill('8');await l('#filters .primary').click();
  assert.match(await l('#results').innerText(),/林/);
  await click('page','catalog');await click('tab','part');await click('facet','日');
  assert.match(await l('#results').innerText(),/明/);
  await click('page','compare');await search('小心');await click('confirm');
  assert.match(await l('.badge').innerText(),/подтверждено/);
  await click('page','settings');await click('theme','korea');assert.equal(await l('html').getAttribute('data-theme'),'korea');await click('theme','dark');await p.reload();
  await l('.hero').waitFor();
  assert.equal(await l('html').getAttribute('data-theme'),'dark');
  assert.equal(await l('html').getAttribute('class'),'dark');
  for(const w of [320,375,430,768,1280]){
    await p.setViewportSize({width:w,height:820});
    for(const v of ['catalog','library','settings','compare','home']){
      await click('page',v);await width();
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Offline UI passed: Unicode, variants, radicals, readings, filters, notes, animation, comparison, themes, five viewports.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
