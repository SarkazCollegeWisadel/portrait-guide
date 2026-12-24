// Optional browser checks. Run with a local Playwright and matching browser.
'use strict';
const {chromium,webkit}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const dir=path.resolve(__dirname,'..');
const at=f=>pathToFileURL(path.join(dir,f)).href;
const downloads=process.env.PROOF_DIR;
async function take(t,selector,name,all=false){
  const pending=t.waitForEvent('download',{timeout:22000});
  await t.click(selector);
  if(selector==='#psd'){
    assert.equal(await t.isChecked('#keep'),false);
    if(all)await t.check('#keep');
    await t.click('#confirm');
  }
  const d=await pending,bin=fs.readFileSync(await d.path());
  if(downloads)fs.writeFileSync(path.join(downloads,name),bin,{flag:'wx'});
  return bin;
}
async function pixels(t){
  // The union mask is a real paint of the old and new layer in isolation.
  const proof=await t.evaluate(()=>{
    const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const draw=(m,one=false)=>{const c=document.createElement('canvas');Paper.paint(c,m,one);return rgba(c)};
    let cases=0,changedOutside=0,restored=0,checked=0;
    for(const code of Paper.examples){
      const m=Paper.make(code);
      for(const layer of m.layers.filter(l=>l.kind==='actor')){
        m.focus=layer.id;const k=layer.sel,one=draw(m),maskA=draw(m,true);
        layer.sel=1-k;const two=draw(m),maskB=draw(m,true);
        layer.sel=k;const back=draw(m);
        let changed=0;
        for(let i=0;i<one.length;i+=4){
          let same=true,reset=true;
          for(let n=i;n<i+4;n++){same=one[n]===two[n]&&same;reset=one[n]===back[n]&&reset}
          if(!reset)restored++;
          if(!same)changed++;
          if(!maskA[i+3]&&!maskB[i+3]){checked++;if(!same)changedOutside++}
        }
        if(changed<5000)throw Error('Layer is occluded or did not change');
        cases++;
      }
    }
    return {cases,changedOutside,restored,checked};
  });
  assert.equal(proof.cases,5);assert.equal(proof.changedOutside,0);assert.equal(proof.restored,0);
  console.log('Pixels',JSON.stringify(proof));
}
async function check(){
  const wk=process.argv.includes('--webkit');
  const launch=wk?webkit:chromium;
  const browser=await launch.launch({headless:true,executablePath:wk?undefined:process.env.CHROMIUM_PATH});
  const errors=[];
  try{
    const fresh=async(code='CS10')=>{
      const t=await browser.newPage({offline:true,acceptDownloads:true,viewport:{width:390,height:844}});
      t.on('pageerror',e=>errors.push(e.message));t.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('remote request')});
      t.setDefaultTimeout(6300);await t.goto(at('layers.html')+'#'+code);await t.waitForSelector('[data-ready=yes]');
      return t;
    };
    const t=await fresh();
    if(!wk)await pixels(t);
    const route=async code=>{await t.selectOption('#cases',code);await t.waitForFunction(k=>document.querySelector('#back').textContent===k,code)};
    for(const k of await t.evaluate(()=>Object.keys(CATALOG))){
      await route(k);
      const v=await t.evaluate(()=>[document.getElementById('empty').hidden,document.documentElement.scrollWidth<=innerWidth+1]);
      assert.equal(v[0],['CS10','HR12','CO01','EX03'].includes(k));assert(v[1]);
    }
    await route('EX03');
    const order=()=>t.locator('#roles button').evaluateAll(xs=>xs.map(x=>x.textContent.split('　')[0]));
    await t.click('#adjust summary');await t.click('#far');
    assert.deepEqual(await order(),['左边','右边'],'depth must not change the location assigned to each button');
    await t.click('#undo');await t.click('#adjust summary');
    const focus=t.locator('#roles [aria-pressed=true]');
    assert.deepEqual(await t.locator('#roles button').allTextContents(),['左边　霜序','右边　丹青']);
    assert.deepEqual(await t.locator('#casts button:not(.own)').allTextContents(),['霜序','丹青']);
    await t.locator('#plate').click({position:{x:86,y:185}});assert.equal(await focus.textContent(),'左边　霜序');
    await t.click('#line summary');
    const phrase=async s=>{await t.fill('#words',s);await t.click('#request button')};
    await phrase('把 EX03 左边换成丹青');
    assert.equal(await t.locator('#casts [aria-pressed=true]').textContent(),'丹青');
    assert.equal(await focus.textContent(),'左边　丹青');
    assert.deepEqual(await t.locator('#casts button:not(.own)').allTextContents(),['霜序','丹青']);
    await t.locator('#plate').evaluate(c=>{window.beforeFrame=c.toDataURL()});
    await phrase('左边换成没有的版');assert.match(await t.textContent('#signal'),/还没有/);
    await phrase('换成霜序');assert.match(await t.textContent('#signal'),/请写出/);
    await phrase('CS10 左边换成霜序');assert.match(await t.textContent('#signal'),/另一幅/);
    assert(await t.locator('#plate').evaluate(c=>c.toDataURL()===window.beforeFrame));
    await t.click('#undo');assert.equal(await t.locator('#casts [aria-pressed=true]').textContent(),'霜序');
    await t.click('#redo');await t.click('#undo');
    await t.click('#adjust summary');await t.click('#isolate');
    const one=await take(t,'#png','one.png');assert.equal(one.toString('hex',0,8),'89504e470d0a1a0a');
    await t.click('#isolate');await t.click('#far');await t.click('#near');
    await t.focus('#plate');await t.keyboard.press('Shift+ArrowRight');
    assert.equal(await t.inputValue('#x'),'1');await t.click('#realign');assert.equal(await t.inputValue('#x'),'0');
    await t.click('#add');assert.equal(await focus.textContent(),'同行1　空位');
    const bad=fs.readFileSync(path.join(dir,'plates/CS10.jpg'));
    await t.setInputFiles('#image',{name:'opaque.jpg',mimeType:'image/jpeg',buffer:bad});
    await t.waitForFunction(()=>document.querySelector('#signal').textContent.includes('透明背景'));
    await t.setInputFiles('#image',{name:'no-filename.png',mimeType:'image/png',buffer:one});
    await t.waitForFunction(()=>document.querySelector('#alias').value==='自备1');
    await t.fill('#alias','新客');await t.press('#alias','Tab');
    await t.click('#adjust summary');await t.click('#work summary');await t.fill('#memo','PRIVATE_SAMPLE_NOTE');
    const json=await take(t,'#save','test.json');
    assert(!json.includes('no-filename.png'));
    const art=await take(t,'#png','two.png');
    const psd=await take(t,'#psd','two.psd');
    const all=await take(t,'#psd','two-all.psd',true);
    for(const bin of [psd,all]){
      assert.equal(bin.toString('ascii',0,4),'8BPS');
      assert(!bin.includes('PRIVATE_SAMPLE_NOTE')&&!bin.includes('no-filename.png'));
      let j=26;for(let i=0;i<2;i++)j+=4+bin.readUInt32BE(j);
      assert.equal(-bin.readInt16BE(j+8),bin===psd?5:7);
    }
    const r=await fresh('HR12');await r.click('#work summary');
    const put=async data=>r.setInputFiles('#restore',{name:'return.json',mimeType:'application/json',buffer:data});
    await put(json);await r.waitForFunction(()=>document.getElementById('back').textContent==='EX03');
    assert.equal(await r.inputValue('#memo'),'PRIVATE_SAMPLE_NOTE');
    assert.deepEqual(await take(r,'#png','after.png'),art);
    await r.click('#work summary');
    const obj=JSON.parse(json.toString());obj.page.layers[0].items[0].data='https://invalid.invalid/pic.png';
    await put(Buffer.from(JSON.stringify(obj)));
    await r.waitForFunction(()=>document.getElementById('signal').textContent.includes('保留'));
    assert.deepEqual(await take(r,'#png','refused.png'),art);
    await route('HR06');await t.setInputFiles('#start',{name:'background.jpg',mimeType:'image/jpeg',buffer:bad});
    await t.waitForFunction(()=>document.getElementById('empty').hidden);
    assert.equal(await t.locator('#plate').evaluate(c=>c.width),1440);
    await route('EX03');assert.equal(await t.inputValue('#memo'),'PRIVATE_SAMPLE_NOTE');
    assert.deepEqual(errors,[]);console.log('OK',wk?'WebKit':'Chromium','36 routes, editing, masked layer, private draft, PNG + PSD');
  }finally{await browser.close()}
}
check().catch(e=>{console.error(e.message.slice(0,320));console.error(e.stack?.split('\n').slice(-4).join('\n').slice(-420));process.exitCode=1});
