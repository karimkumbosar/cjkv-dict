const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const {once}=require('node:events');
(async()=>{
  const server=spawn(process.env.PYTHON||'python',['tools/preview.py','--port','0']);
  let b;
  try{
    const url=(await once(server.stdout,'data'))[0].toString().trim();
    assert.equal((await fetch(url+'data/characters.tsv')).status,404);
    b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined});
    const p=await b.newPage();
    p.setDefaultTimeout(6000);
    await p.goto(url);
    await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await p.context().setOffline(true);
    await p.reload();
    await p.locator('#q').fill('xuesheng');
    await p.locator('.result').first().click();
    assert.equal(await p.locator('.wordTitle .han').innerText(),'學生');
    console.log('Offline HTTP reload and route restrictions passed.');
  }finally{if(b)await b.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
