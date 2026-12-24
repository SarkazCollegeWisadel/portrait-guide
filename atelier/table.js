'use strict';
(()=>{
 const $=id=>document.getElementById(id),frame=$('plate'),book=new Map();
 const roles=['a','b'],range=['x','y','scale','alpha'];
 const shorts={
   CS10:'檐下的雨落得慢一些。',
   HR12:'帘边离开手背的那一刻。',
   CO01:'门扇还掩着半边衣领。',
   EX03:'散场前的回廊。'
 };
 let slot,model,solo=false,drag=null,edit=null,working=false;
 const focus=()=>Paper.focused(model),current=()=>Paper.selected(focus());
 const actor=()=>focus().kind==='actor'?focus():model.layers.find(l=>l.id==='primary');
 const notice=(msg='')=>{
    $('signal').textContent=msg;
    const closer=$('closer');
    const top=$('signal').getBoundingClientRect().top;
    if(msg&&(top<0||top>innerHeight)){
       closer.textContent=msg;closer.hidden=false;
       clearTimeout(closer.timer);closer.timer=setTimeout(()=>{closer.hidden=true},5500);
    }else closer.hidden=true;
 };
 function breathe(){frame.setAttribute('aria-label',CATALOG[model.code].title+'。'+model.layers.filter(l=>l.show&&l.items.length).map(l=>l.name+' '+Paper.selected(l).label).join('，'))}
 function stash(){
   slot.state=model;slot.dirty=slot.saved!==slot.rev;
   $('undo').disabled=!slot.prev.length;$('redo').disabled=!slot.next.length;
   $('edited').textContent=slot.dirty?'未存':'';
   const ids=[...book].filter(([key,t])=>t.dirty).map(([key])=>key);
   $('pending').textContent=ids.length?'本次打开还有未存的画幅　'+ids.join('、'):'';
 }
 function checkpoint(reuse=false){
   if(!reuse){
      slot.prev.push({state:Paper.copy(model),rev:slot.rev});
      if(slot.prev.length>24)slot.prev.shift();
      slot.rev=++slot.serial;
   }
   slot.next.length=0;stash();
 }
 function transact(fn,word=''){
    endDrag();edit=null;checkpoint();fn();redraw();notice(word);
 }
 function history(redo){
    endDrag();edit=null;
    const src=redo?slot.next:slot.prev,dst=redo?slot.prev:slot.next;
    if(!src.length)return;
    dst.push({state:model,rev:slot.rev});
    const row=src.pop();model=row.state;slot.rev=row.rev;solo=false;redraw();notice(redo?'已重做。':'已撤回。');
 }
 const button=(label,fn,pressed=undefined)=>{
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.onclick=fn;if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));
    return b;
 };
 function moveFocus(l){
   endDrag();edit=null;model.focus=l.id;solo=false;redraw();
 }
 function choose(l,k){
   if(k===l.sel&&l.show&&model.focus===l.id&&!solo)return;
   if(k===l.sel&&l.show){moveFocus(l);return}
   transact(()=>{model.focus=l.id;l.sel=k;l.show=true;solo=false});
 }
 function portrait(l,v){
   const t=document.createElement('canvas');t.width=108;t.height=132;t.setAttribute('aria-hidden','true');
   const {img,from}=Paper.layout(model.code,l,v);
   const c=t.getContext('2d');let [x,y,w,h]=from;
   const w2=Math.min(w,h*108/132);x+=(w-w2)/2;w=w2;
   const head=roles.includes(v.source);
   if(head){
     const cw=w*.69,ch=h*.69;
     x+=w*(model.code==='CS10' ? .03 : .17);y+=h*.002;w=cw;h=ch;
   }
   c.drawImage(img,x,y,w,h,0,0,108,132);return t;
 }
 function updateNames(){
   // Keep original seats and imported companions stable when the painter's order changes.
   const rank=v=>v.id==='left'?0:v.id==='primary'?1:2+Number(v.id.slice(4));
   const actors=model.layers.filter(l=>l.kind==='actor').sort((a,b)=>rank(a)-rank(b)),l=actor();
   const list=$('roles');list.hidden=actors.length===1;
   list.replaceChildren(...actors.map(v=>{
     const now=!v.items.length?'空位':v.show?Paper.selected(v).label:'已藏';
     const b=button(v.name+'　'+now,()=>moveFocus(v),v===l);
     b.setAttribute('aria-label','选择'+v.name+'，当前'+now);b.title=v.name+'　'+now;
     return b;
   }));
   const cast=$('casts');cast.replaceChildren();
   cast.setAttribute('aria-label','替换'+l.name);
   const entries=[...l.items.entries()];
   // The double portrait is drawn with the second built-in on the left.
   // Do not change storage indices, custom versions or the order after a swap.
   if(model.code==='EX03'&&entries[0]?.[1].source==='a'&&entries[1]?.[1].source==='b'){
     [entries[0],entries[1]]=[entries[1],entries[0]];
   }
   for(const [k,v] of entries){
     const b=button(v.label,()=>choose(l,k),k===l.sel&&l.show);b.prepend(portrait(l,v));cast.append(b);
   }
   const add=button(l.items.length?'另加一版':'导入人物',()=>{
     moveFocus(l);$('adjust').open=true;$('image').click();
   });add.className='own';cast.append(add);
   const n=l.items.length>1?l.items[l.sel?0:1].label:'新角色';
   $('words').placeholder=l.name+'换成'+n;
   $('wordHelp').textContent=actors.length>1?
      '多人画面要写明人位。可写「'+l.name+'换成'+n+'」。':'可写「'+model.code+' 主角换成'+n+'」。';
 }
 function markRanges(){
   const v=current();
   for(const k of range){const a=$(k);a.disabled=!v;a.value=v?.[k]??(k==='scale'||k==='alpha'?100:0);
     a.nextElementSibling.value=v?(+a.value).toFixed(1).replace(/\.0$/,'')+'%':'—'}
 }
 function draw(){
   if(!current())solo=false;
   const any=model.layers.some(l=>l.items.length);
   $('empty').hidden=any;$('empty').parentElement.classList.toggle('separate',solo||!model.layers.some(l=>l.kind==='base'&&l.show&&l.items.length));
   $('plain').disabled=$('png').disabled=$('psd').disabled=!any;
   $('png').firstChild.textContent=solo?'存单层 ':'存画面 ';
   $('isolate').setAttribute('aria-pressed',String(solo));$('isolate').textContent=solo?'回到合成':'单看这层';
   Paper.paint(frame,model,solo);breathe();
 }
 function controls(){
   const l=focus(),v=current(),n=model.layers.indexOf(l);$('shelf').replaceChildren();
   for(const layer of model.layers.slice().reverse()){
     const r=document.createElement('div');r.className='row';
     const b=button(layer.name,()=>moveFocus(layer),l===layer);
     const span=document.createElement('span');span.textContent=Paper.selected(layer)?.label??'未放图';b.append(span);
     const eye=button(layer.show?'可见':'已藏',()=>transact(()=>{layer.show=!layer.show;solo=false}));
     eye.title=layer.show?'隐藏'+layer.name:'显示'+layer.name;eye.setAttribute('aria-label',eye.title);eye.disabled=!layer.items.length;
     r.append(b,eye);$('shelf').append(r);
   }
   $('near').disabled=n===model.layers.length-1;$('far').disabled=n===0;
   $('drop').hidden=!l.id.startsWith('plus');
   $('add').disabled=model.layers.length>=9||model.layers.filter(l=>l.kind==='actor').length>=6;
   $('alias').value=v?.label??'';$('alias').disabled=!v;$('remove').disabled=!v?.data;
   $('choose').textContent='给「'+l.name+'」添一版';$('image').disabled=l.items.length>=9;
   $('otherVersions').replaceChildren(...l.items.map((u,i)=>button(u.label,()=>choose(l,i),i===l.sel)));
   $('isolate').disabled=$('realign').disabled=!v;markRanges();
 }
 function redraw(){
    const target=document.activeElement;
    const group=target.closest?.('#roles,#casts,#shelf,#otherVersions');
    const index=group?[...group.querySelectorAll('button')].indexOf(target):-1;
    const item=CATALOG[model.code],tag=item.code;
    notice();$('cases').value=tag;$('name').textContent=item.title;
    $('caption').textContent=shorts[tag]||item.line||item.crop;
    $('sentence').textContent=item.instant;$('back').textContent=tag;
    $('back').href=$('technique').href='index.html#'+tag;
    $('back').setAttribute('aria-label',tag+' 返回现场页');
    $('paper').classList.toggle('wide',item.crop.startsWith('横'));
    $('memo').value=model.memo;document.title=item.title+' · 一晌';
    for(const a of $('four').children){
      if(a.hash==='#'+tag)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    }
    updateNames();controls();draw();stash();
    if(index>=0)group.querySelectorAll('button')[index]?.focus({preventScroll:true});
 }
 function open(code){
    endDrag();solo=false;edit=null;
    if(!Object.hasOwn(CATALOG,code))code='CS10';
    if(!book.has(code))book.set(code,{state:Paper.make(code),prev:[],next:[],saved:0,rev:0,serial:0,dirty:false});
    slot=book.get(code);model=slot.state;
    for(const x of ['adjust','line','work'])$(x).open=false;
    $('paper').classList.remove('live');$('words').value='';redraw();
    if(!Paper.examples.includes(code))notice('这一幅留给自己的素材。先放空景或透明人物。');
    window.scrollTo(0,0);
 }
 function endDrag(){if(drag&&frame.hasPointerCapture(drag.id))frame.releasePointerCapture(drag.id);drag=null}
 function shift(k){
   const n=model.layers.indexOf(focus());
   if(!model.layers[n+k])return;
   transact(()=>{let l=model.layers.splice(n,1)[0];model.layers.splice(n+k,0,l)});
 }


 function ask(title,text,allowMore=false){
   const d=$('consent');
   $('dialogTitle').textContent=title;$('dialogText').textContent=text;
   $('keepBox').hidden=!allowMore;$('keep').checked=false;d.returnValue='';
   return new Promise(resolve=>{d.onclose=()=>resolve(d.returnValue==='confirm');d.showModal()});
 }
 const safe=fn=>async(...args)=>{
    if(working){notice('上一步还在处理，请稍等。');return}
    working=true;let src=slot;
    try{await fn(...args)}
    catch(e){if(slot===src)notice(e.message||'没有改动。');}
    finally{working=false}
 };
 async function importVersion(f,base=false){
   if(!f)return;
   const target=base?model.layers.find(l=>l.kind==='base'):focus(),remembered=slot;
   notice('正在读取图片…');
   if(target.items.length>=9)throw Error('这个位置最多九版，请先移除不再使用的导入图。');
   const data=await Draft.raster(f,target.kind!=='base');
   await Paper.load(data);
   if(remembered!==slot||!model.layers.includes(target))return;
   const copy=Paper.copy(model),l=copy.layers.find(v=>v.id===target.id);
   let i=1;
   while(l.items.some(v=>v.label==='自备'+i))i++;
   l.items.push({...Paper.newVersion('自备'+i,'file'),data});l.sel=l.items.length-1;l.show=true;copy.focus=l.id;
   Draft.encode(copy);
   transact(()=>{model=copy;solo=false},'已加到'+l.name+'，可改版本名。关页前另存底稿。');
   $('adjust').open=true;
 }
 function importListen(id,op){
   $(id).onchange=safe(async e=>{let f=e.currentTarget.files[0];$(id).value='';if(f)await op(f)});
 }
 function bind(){
   $('undo').onclick=()=>history(false);$('redo').onclick=()=>history(true);
   $('cases').onchange=e=>location.hash=e.target.value;
   $('near').onclick=()=>shift(1);$('far').onclick=()=>shift(-1);
   $('adjust').ontoggle=()=>{
     $('paper').classList.toggle('live',$('adjust').open);
     if(!$('adjust').open){endDrag();solo=false;draw()}
   };
   $('add').onclick=()=>{
     let i=1;while(model.layers.some(t=>t.id==='plus'+i))i++;
     const pos=model.layers.indexOf(actor())+1;
     transact(()=>{let more=Paper.person('plus'+i,'同行'+i);model.layers.splice(pos,0,more);model.focus=more.id;solo=false},'空人位已加好。请导入透明人物。');
   };
   $('drop').onclick=()=>{if(focus().id.startsWith('plus'))transact(()=>{model.layers.splice(model.layers.indexOf(focus()),1);model.focus='primary';solo=false},'人位已移除，可撤回。')};
   $('alias').onchange=()=>{
     const label=$('alias').value.trim(),old=current().label;
     if(!label||label.length>24||/[\s，,。！!]/u.test(label)||focus().items.some(v=>v!==current()&&v.label===label)){
       $('alias').value=old;notice('请用不同的简短版本名，避开空格和标点。');return
     }
     if(label!==old)transact(()=>current().label=label);
   };
   $('remove').onclick=()=>{if(current()?.data)transact(()=>{
      const l=focus();l.items.splice(l.sel,1);l.sel=Math.max(0,l.sel-1);solo=false;
   },'已移除这一版，可撤回。')};
   $('realign').onclick=()=>transact(()=>{
      const l=focus(),v=current(),origin=Paper.make(model.code).layers.find(t=>t.id===l.id)?.items[l.sel];
      Object.assign(v,{x:0,y:0,scale:100,alpha:origin?.alpha??100});l.show=true;
   });
   $('isolate').onclick=()=>{solo=!solo;draw()};
   for(const key of range){
     const slider=$(key);
     slider.oninput=()=>{if(!current())return;checkpoint(edit===slider);edit=slider;current()[key]=+slider.value;markRanges();draw()};
     slider.onchange=slider.onblur=()=>{edit=null};
   }
   $('memo').oninput=()=>{checkpoint(edit===$('memo'));edit=$('memo');model.memo=$('memo').value};
   $('memo').onblur=()=>{edit=null};
   // Pick only an actual visible pixel of a person. Glass and near objects
   // may be translucent; they can be selected explicitly in the layer list.
   const hit=document.createElement('canvas');hit.width=hit.height=1;
   const check=hit.getContext('2d',{willReadFrequently:true});
   frame.addEventListener('click',e=>{
      if($('adjust').open||solo||!e.detail)return;
      const r=frame.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*frame.width,y=(e.clientY-r.top)/r.height*frame.height;
      for(const l of model.layers.slice().reverse()){
        if(l.kind!=='actor'||!l.show||!l.items.length)continue;
        check.clearRect(0,0,1,1);check.save();check.translate(-x,-y);
        Paper.draw(check,{code:model.code,l,v:Paper.selected(l)});check.restore();
        if(check.getImageData(0,0,1,1).data[3]>36){moveFocus(l);break}
      }
   });
   frame.onpointerdown=e=>{
      if(!current()||!$('adjust').open||e.button!==0||!e.isPrimary)return;
      frame.setPointerCapture(e.pointerId);
      const r=frame.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:current().x,dy:current().y,w:r.width,h:r.height,changed:false}
   };
   const round=v=>Math.max(-100,Math.min(100,Math.round(v*10)/10));
   frame.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const x=round(drag.dx+(e.clientX-drag.x)/drag.w*100),y=round(drag.dy+(e.clientY-drag.y)/drag.h*100);
      if(current().x===x&&current().y===y)return;
      if(!drag.changed)checkpoint();
      drag.changed=true;Object.assign(current(),{x,y});draw();markRanges();
   };
   frame.onpointercancel=frame.onpointerup=frame.onlostpointercapture=e=>{if(drag?.id===e.pointerId)endDrag()};
   frame.onkeydown=e=>{
      const n={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!n||!current()||!$('adjust').open)return;e.preventDefault();
      const v=current(),step=e.shiftKey?1:.1;
      checkpoint();v.x=round(v.x+n[0]*step);v.y=round(v.y+n[1]*step);draw();markRanges();
   };
   document.addEventListener('keydown',e=>{
      if(e.target.closest('input,select,textarea,dialog')||document.querySelector('dialog[open]'))return;
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){e.preventDefault();history(e.shiftKey)}
   });
   $('request').onsubmit=e=>{
      e.preventDefault();
      try{
        const {layer,index}=Paper.fromText(model,$('words').value);
        choose(layer,index);notice(layer.name+' · '+layer.items[index].label);
      }catch(err){notice(err.message)}
   };
   importListen('image',file=>importVersion(file));
   importListen('start',file=>importVersion(file,true));
   importListen('restore',async file=>{
     const initial=slot, fresh=await Draft.decode(file);if(slot!==initial)return;
     if(book.get(fresh.code)?.dirty&&!(await ask('打开同号底稿','这幅已有未存的改动。继续将用所选底稿替换这幅，之后可以撤回。')))return;
     const code=fresh.code;window.history.replaceState(null,'','#'+code);open(code);
     transact(()=>{model=fresh},'已打开 '+code+'。');slot.saved=slot.rev;stash();
   });
   $('save').onclick=safe(()=>{
     Draft.download(Draft.encode(model),model.code+'-取景底稿.json','application/json');
     slot.saved=slot.rev;stash();notice('已请求下载。请核对底稿是否保存成功。');
   });
   $('png').onclick=safe(async()=>{
     if(!solo&&!model.layers.some(l=>l.show&&l.items.length&&Paper.selected(l).alpha))throw Error('没有可见的画层。');
     const prefix=model.code+(solo?'-'+focus().id:'');
     notice('正在保存 PNG…');
     const buffer=typeof OffscreenCanvas==='function'&&OffscreenCanvas.prototype.convertToBlob?
       new OffscreenCanvas(frame.width,frame.height):null;
     if(buffer)buffer.getContext('2d').drawImage(frame,0,0);
     const image=buffer?await buffer.convertToBlob({type:'image/png'}):
       await new Promise(resolve=>frame.toBlob(resolve,'image/png'));
     if(!image)throw Error('导出未完成，可先另存底稿。');
     Draft.download(image,prefix+'.png');notice('已请求下载 PNG，只含眼前的画面。');
   });
   $('psd').onclick=safe(async()=>{
     const start=slot;
     if(!Paper.output(model).some(row=>row.variant.alpha>0))throw Error('请先显示要导出的画层。');
     const msg=(solo?'当前单看一层。PSD 仍按合成画面保存。':'')+'默认保存可见各层和版本名。其他备选及隐藏图可另选，手记不随文件导出。只想给人看图可以返回存 PNG。';
     if(!await ask('保存分层',msg,true)||slot!==start)return;
     const art=document.createElement('canvas');Paper.paint(art,model);
     const entries=Paper.output(model,$('keep').checked);
     const psd=makePSD(entries,art,'一晌 · '+model.code+' · '+CATALOG[model.code].title);
     Draft.download(psd,model.code+'-分层.psd');notice('已请求下载 '+entries.length+' 层。');
   });
   $('plain').onclick=()=>{$('zoom').src=frame.toDataURL('image/png');$('full').showModal()};
   $('close').onclick=()=>$('full').close();
   $('full').onclick=e=>{if(e.target!==$('close'))$('full').close()};
   $('full').onclose=()=>$('zoom').removeAttribute('src');
   window.addEventListener('beforeunload',e=>{if([...book.values()].some(row=>row.dirty)){e.preventDefault();e.returnValue=''}});
   window.addEventListener('hashchange',()=>open(location.hash.slice(1)));
 }
 async function init(){
    $('veil').hidden=false;
    document.querySelector('main').inert=true;
    for(const group of ['插画预演','自备画层']){
      const opt=document.createElement('optgroup');opt.label=group;
      for(const x of Object.values(CATALOG)){
        if(Paper.examples.includes(x.code)!==(group==='插画预演'))continue;
        opt.append(new Option(x.code+'　'+x.title,x.code));
      }
      $('cases').append(opt);
    }
    await Promise.all(Object.values(PLATES).map(s=>Paper.load(s)));
    open(location.hash.slice(1));bind();$('veil').hidden=true;
    document.querySelector('main').inert=false;document.documentElement.dataset.ready='yes';
 }
 init().catch(()=>{$('veil').textContent='找不到图版。请保留旁边的 atelier 目录，解压后再打开。';document.querySelector('main').inert=false});
})();
