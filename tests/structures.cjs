// Portable data must work without the user's private SQLite files.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
 try{
  const p=await browser.newPage({viewport:{width:1366,height:900},offline:true});
  const errors=[];
  p.on('pageerror',err=>errors.push(String(err)));
  p.setDefaultTimeout(10000);
  const click=(a,v)=>p.locator('[data-a="'+a+'"]'+(v?'[data-v="'+v+'"]':'')+':visible').first().click();
  const rect=s=>p.locator(s).first().boundingBox();
  const find=async q=>{await click('page','home');await p.fill('#q',q);await p.locator('.listgrid .result').first().click()};
  await p.goto(pathToFileURL(path.resolve(process.env.SIYU_PAGE||'Siyu.html')).href);
  await p.waitForSelector('.hero');
  const codes=await p.evaluate(()=>['học sinh Việt Nam','chữ Nôm','quốc','nước','người','trời','tiếng','mẹ']
    .map(w=>qatt(w.normalize('NFD')).split(' ').map(v=>Array.from(v,x=>x.codePointAt(0)-0xf0000))));
  assert.deepEqual(codes,[
    [[16,154,14,163],[115],[140,154,103,163],[56,154,13]],
    [[84,154,42,159],[56,154,132]],[[28,154,66,162]],[[56,154,52,162]],
    [[7,154,53,157]],[[42,154,40,157]],[[63,154,101,160]],[[126,154,21,161]]
  ]);
  assert.equal(await p.evaluate(()=>qatt('123')), '');
  await find('𡗶');
  assert.match(await p.innerText('.readings'),/trời/);
  assert.equal(await p.locator('.nomPanel').count(),0);
  await click('sectionLang','v');
  assert.match(await p.innerText('.nomPanel'),/sky/);
  assert.match(await p.innerText('.variants'),/Тьы-ном/);
  assert.ok(await p.locator('.nomPanel [data-a="nomGlyph"]').count()>0);
  const rare=await p.evaluate(()=>Object.keys(nomExtra).find(privateNom));
  await find('U+'+rare.codePointAt(0).toString(16).toUpperCase());
  assert.match(await p.innerText('.big'),/U\+F/);
  await click('page','catalog');await click('tab','n');await click('facet','8');
  assert.match(await p.innerText('#results'),/8 черт/);
  const checks=await p.evaluate(async()=>{
    const hits=await find({n:8,limit:70});
    return [hits.length,hits.every(d=>chooseForm(d,'',{n:8}).n===8),
      (await find({lang:'k',q:'hak'})).length,(await find({lang:'j',q:'gaku'})).length,
      (await find({lang:'j',q:'がく'})).some(d=>d.forms?.some(f=>f.g==='学')),
      (await find({lang:'k',q:'학'})).some(d=>d.items?.some(i=>i.text==='학생'))];
  });
  assert.deepEqual(checks,[70,true,0,0,true,true]);
  await click('page','catalog');
  assert.equal(await p.locator('#catalog .tile').count(),214);
  const dragon=p.locator('#catalog [data-v="龍"]');
  assert.match(await dragon.innerText(),/龍/);
  await click('script','c');
  assert.match(await dragon.innerText(),/龙/);
  await dragon.click();
  assert.match(await p.innerText('#results'),/龍|龙/);
  await click('page','catalog');await click('tab','part');
  for(const mode of ['c','t']){
    await click('script',mode);
    const counts=await p.locator('#components .tile small').allTextContents();
    assert.ok(counts.length>180&&counts.every((v,i)=>!i||(+v||Infinity)>=(+counts[i-1]||Infinity)));
  }
  await click('script','c');
  await p.fill('#componentQuery','讠');
  assert.match(await p.innerText('#components'),/讠/);
  await click('script','t');
  assert.match(await p.innerText('#components'),/訁/);
  await p.fill('#componentQuery','日月');await click('components');
  assert.match(await p.innerText('#results'),/明/);
  await find('龍');
  assert.equal(await p.locator('.variant').count(),5);
  assert.doesNotMatch(await p.innerText('.variants'),/Кюдзитай|Гонконг/);
  await p.locator('.variant').filter({hasText:'Тайвань'}).click();
  assert.equal(await p.locator('.facts .ids').first().innerText(),'⿰⿱立⺼{12}');
  await p.locator('.variant').filter({hasText:'Китай'}).click();
  assert.equal(await p.innerText('.big'),'龙');
  await find('鯨');
  assert.match(await p.innerText('.facts'),/魚/);
  await find('學生');
  const left=await rect('.facts'),center=await rect('.wordTitle'),right=await rect('.readings');
  assert.ok(left.x+left.width<center.x&&center.x+center.width<right.x);
  assert.equal(await p.locator('.glyphLink .han').first().innerText(),'學');
  assert.equal(await p.locator('.wordGlyph').count(),2);
  assert.equal(await p.locator('.readingBlock').count(),4);
  assert.ok((await rect('.senses')).y>=center.y+center.height);
  for(const width of [320,375,720,960,1280]){
    await p.setViewportSize({width,height:820});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'width '+width);
  }
  await click('page','home');
  await p.fill('#q','학');await p.fill('#q','학생');await click('shared');
  assert.match(await p.innerText('#results'),/學生/);
  assert.equal(await p.locator('.listgrid .result:not(.multilingual)').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Portable IDS, variants, keys, components, word layout and live matches passed.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
