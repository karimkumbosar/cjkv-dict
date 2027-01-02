// Optional desktop smoke test. Requires the private index and the EN→RU model.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const assert=require('node:assert/strict');

(async()=>{
  const server=spawn(process.env.PYTHON||'python',['-m','tools.desktop','--port','0'],{stdio:['ignore','pipe','inherit']});
  let b;
  try{
    const url=(await once(server.stdout,'data'))[0].toString().trim();
    assert.equal((await fetch(url+'data/raw/siyu.db')).status,404);
    assert.equal((await fetch(url+'api',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:'{"action":"info"}'})).status,403);
    b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
    const p=await b.newPage({viewport:{width:1366,height:900}});
    p.setDefaultTimeout(15000);
    const errors=[];
    p.on('pageerror',err=>errors.push(String(err)));
    p.on('request',req=>{if(!req.url().startsWith(url))errors.push(req.url())});
    p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
    const click=(a,v)=>p.locator('[data-a="'+a+'"]'+(v?'[data-v="'+v+'"]':'')+':visible').first().click();
    const text=sel=>p.locator(sel).first().innerText();
    const width=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout overflow');
    async function search(q,lang=''){
      await click('page','home');
      if(lang)await click('lang',lang);
      await p.fill('#q',q);
      await p.locator('#results .result').first().click();
      await p.locator('.wordTitle,.big').first().waitFor();
    }
    await p.goto(url);
    await p.waitForSelector('.hero');
    await p.fill('#q','学生');
    await p.waitForSelector('.listgrid .result');
    assert.deepEqual((await p.locator('.listgrid .resultHead .han').allInnerTexts()).slice(0,3),['学生','学','生']);
    await p.fill('#q','水');
    await p.waitForFunction(()=>document.querySelectorAll('.listgrid .result').length>1000);
    assert.equal(await p.locator('.listgrid .qatt,[data-a="more"]').count(),0);
    await click('open');
    await p.waitForSelector('.numbered');
    assert.match(await text('.senseTitle'),/сущ/);
    await click('sectionLang','j');
    assert.match(await text('#charBody'),/みず/);
    await click('sectionLang','k');
    assert.match(await text('#charBody'),/수/);
    await click('page','settings');
    assert.match(await text('main'),/БКРС, НЯРС/);
    if((await text('main')).includes('CC-Canto')){
      for(const [lang,q] of [['k','학생'],['v','học sinh']]){
        await click('page','home');
        await click('lang',lang);
        await p.fill('#q',q);
        await p.waitForSelector('.listgrid .result');
        assert.equal(await text('.resultHead .han'),'學生');
        assert.match(await text('.resultReadings'),lang==='k'?/학생/:/\[/);
      }
      await click('page','settings');
    }
    await click('meaningLang','en');
    await search('도서관','k');
    assert.match(await text('.meaning'),/library/);
    assert.equal(await text('.wordTitle .han'),'圖書館');
    assert.equal(await text('.nativeForm'),'도서관');
    await click('meaningLang','ru');
    await p.waitForSelector('.original');
    assert.match(await text('.meaning'),/библиотек/i);
    assert.match(await text('.original'),/library/);
    await click('star');
    await p.reload();
    await click('favorites');
    await click('open');
    await p.waitForSelector('.original');
    assert.match(await text('.meaning'),/библиотек/i);
    await search('thu vien','v');
    assert.equal(await text('.wordTitle .han'),'書院');
    assert.match(await text('.nativeForm'),/thư viện/i);
    await p.waitForSelector('.original');
    assert.match(await text('.original'),/library/);
    await search('tushuguan','z');
    assert.match(await text('.meaning'),/библиотека/);
    assert.match(await text('.pron'),/ㄊㄨˊ ㄕㄨ ㄍㄨㄢˇ/);
    await search('としょかん','j');
    assert.match(await text('.meaning'),/библиотека/);
    assert.match(await text('.pron'),/としょかん/);
    assert.equal(await p.locator('.sourceLink').first().getAttribute('href'),'https://jitenon.com/search/['+encodeURIComponent('図書館')+']%20%23words');
    await search('桜');
    assert.equal(await text('.big'),'桜');
    assert.match(await text('.variant'),/桜.*|Синдзитай/s);
    assert.match(await text('.variant'),/Синдзитай/);
    assert.match(await p.locator('.sourceLink').first().getAttribute('href'),/jitenon\.com\/kanji\/%E6%A1%9C/);
    await search('學');
    await click('detailTab','common');
    const card=p.locator('.commonWord').filter({hasText:'học sinh'}).first();
    await card.waitFor();
    const readings=await card.innerText();
    assert.match(readings,/學生/);
    assert.match(readings,/学生/);
    assert.match(readings,/ㄒㄩㄝˊ/);
    assert.match(readings,/がくせい/);
    assert.match(readings,/학생/);
    assert.equal(await card.locator('.flag').count(),4);
    for(const w of [360,960,1366]){
      await p.setViewportSize({width:w,height:820});
      await width();
    }
    await click('page','compare');
    await click('min','4');
    await p.fill('#q','銀行');
    await p.locator('.result').first().click();
    await p.waitForSelector('.wordTitle');
    assert.equal(await p.locator('.language').count(),4);
    assert.match(await text('main'),/ngân hàng/);
    assert.match(await text('main'),/은행/);
    await p.waitForSelector('.original');
    await search('鯨');
    assert.equal(await text('.big'),'鯨');
    assert.match(await text('.senses'),/БКРС|whale/i);
    await click('page','catalog');
    await p.locator('#catalog .tile').first().waitFor();
    assert.ok(await p.locator('#catalog .tile').count()>=214);
    await search('𡗶','v');
    assert.match(await text('.senses'),/небо/);
    await click('sectionLang','v');
    assert.match(await text('.nomPanel'),/sky/);
    await click('detailTab','examples');
    assert.deepEqual(await p.locator('.sectionLanguages button').allInnerTexts(),['ZH','JA','KO','VI']);
    assert.equal(await text('.sectionLanguages .selected'),'ZH');
    await click('detailTab','meaning');
    if(await p.evaluate(()=>document.documentElement.dataset.pen)){
      await p.locator('.readings .qatt').first().waitFor();
      assert.ok(await p.evaluate(()=>penReady&&document.fonts.check('30px SiyuPen')));
      await search('học sinh','v');
      await p.locator('.viWord .qatt').first().waitFor();
    }
    if(await p.evaluate(()=>installed.names.includes('Колобок'))){
      await search('学生','j');
      assert.match(await text('.senses'),/Колобок/);
      await search('高い','j');
      await click('detailTab','links');
      assert.match(await text('#moreBody'),/低い/);
    }
    assert.deepEqual(errors,[]);
    console.log('Full desktop integration passed: local API, installed sources, search, shared forms, language switch, cached translation, bookmarks, and Unihan.');
  }finally{if(b)await b.close();server.kill()}
})().catch(err=>{console.error(err);process.exitCode=1});
