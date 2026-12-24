'use strict';
// Each artboard is rendered from immutable sheets. Offsets belong to the version,
// so another person's frame and earlier adjustments survive casting changes.
const Paper = (()=>{
 const examples=['CS10','HR12','CO01','EX03'];
 const sources = new Map();
 const newVersion=(label,source,alpha=100)=>({label,source,x:0,y:0,scale:100,alpha});
 const size=code=>CATALOG[code].crop.startsWith('横')?[1440,960]:[1000,1250];
 const person= (id,name,items=[],sel=0)=>({id,name,kind:'actor',show:true,items,sel});
 const sheet = {
  // x, y, height, measured against the composition. Origin is the upper left.
  CS10:{a:[-.012,.185,.853],b:[-.046,.167,.858],near:[.389,-.107,.60]},
  HR12:{a:[-.057,.067,1.40],b:[-.057,.107,1.30],near:[-.27,.39,.84]},
  CO01:{a:[-.190,.214,.988],b:[-.190,.203,.984],near:[.641,-.075,.405]},
  EX03:{a:[.389,.270,.804],b:[.379,.27,.82],near:[.716,.77,.486]}
 };
 const cuts = {
  locations:[[2,2,557,697],[563,2,557,697],[2,703,557,697],[563,703,557,697]],
  animeA:[[1,1,548,686],[548,1,574,686],[0,709,526,677],[571,709,551,677]],
  animeB:[[0,2,554,671],[537,1,585,672],[0,691,513,700],[540,691,582,700]],
  inkfg:[[13,0,429,711],[551,0,571,692],[0,721,566,681],[595,700,502,690]]
 };
 const IDs=['檐下','窗纱','院门','展厅'],props=['檐滴','轻纱','银杏','书袋'];
 const srcNames={a:'animeA',b:'animeB',near:'inkfg',base:'locations',door:'locations'};
 const defaults=['丹青','霜序'];
 function make(code){
   if(!Object.hasOwn(CATALOG,code))throw Error('图号不存在');
   const item=CATALOG[code], i=examples.indexOf(code),duo=item.crop.includes('双人');
   const part=(id,name,label,alpha=100)=>({id,name,kind:id,sel:0,show:true,items:i<0?[]:[newVersion(label,id,alpha)]});
   const cast=(id,name,sel=0)=>person(id,name,i<0?[]:defaults.map((n,k)=>newVersion(n,k?'b':'a')),sel);
   const layers=[part('base','空景',IDs[i])];
   if(duo)layers.push(cast('left','左边',i<0?0:1));
   layers.push(cast('primary',duo?'右边':'主角',(i===1)?1:0));
   if(code==='CO01')layers.push(part('door','门边','朱漆'));
   layers.push(part('near','近景',props[i],[74,68,92,100][i]));
   return {code,layers,memo:item.instant,focus:'primary'};
 }
 const selected=l=>l.items[l.sel];
 const focused=m=>m.layers.find(l=>l.id===m.focus);
 const copy=m=>({...m,layers:m.layers.map(l=>({...l,items:l.items.map(v=>({...v}))}))});
 async function load(url){
    if(sources.has(url))return sources.get(url);
    const image=new Image();image.src=url;await image.decode();sources.set(url,image);return image;
 }
 function compact(needed){
    for(const key of sources.keys())if(!Object.hasOwn(PLATES,key)&&!needed.has(key)&&!Object.values(PLATES).includes(key))sources.delete(key);
 }
 function layout(code,l,v){
   const [w,h]=size(code);
   if(v.data){
      const img=sources.get(v.data);if(!img)throw Error('请重新打开底稿');
      let scale=(l.kind==='base'?Math.max:Math.min)(w/img.naturalWidth,h/img.naturalHeight);
      const ww=scale*img.naturalWidth, hh=scale*img.naturalHeight;
      const left=l.id==='left', dual=CATALOG[code].crop.includes('双人');
      const overlap=l.kind==='actor'&&dual&&ww<w*.8;
      return {img,from:[0,0,img.naturalWidth,img.naturalHeight],dest:[w*(overlap?(left ? .282 : .718):.5)-ww*.5,l.kind==='actor'?h-hh:(h-hh)*.5,ww,hh]};
   }
   const id=srcNames[v.source],i=examples.indexOf(code),img=sources.get(PLATES[id]);
   if(!img||i<0)throw Error('图版不可用');
   let from=cuts[id][i],dest;
   if(v.source==='base')dest=[0,0,w,h];
   else if(v.source==='door'){
     from=from.slice();from[2]=146;dest=[0,0,w*146/557,h];
   }else{
     let [x,y,unit]=sheet[code][v.source];
     if(l.id==='left'){x=v.source==='a'?-.141:-.148;y=.193;unit=.852}
     const height=unit*h;
     dest=[x*w,y*h,height*from[2]/from[3],height];
   }
   return {img,from,dest};
 }
 function draw(c,ref,full=false){
   const {code,l,v}=ref, [w,h]=size(code);
   const {img,from,dest}=layout(code,l,v),[x,y,ww,hh]=dest;
   c.save();
   c.imageSmoothingQuality='high';
   c.globalAlpha=full?1:v.alpha/100;
   c.translate(x+ww*.5+w*v.x/100,y+hh*.5+h*v.y/100);
   c.scale(v.scale/100,v.scale/100);
   // The raised palm and opposite sleeve project across the centre of the sheet.
   if(!v.data&&(v.source==='a'||v.source==='b')&&(code==='CS10'||code==='HR12')){
     const mask=code==='CS10'?[[0,0],[1,0],[1,.482],[.889,.482],[.889,1],[0,1]]:
           [[.063,0],[1,0],[1,1],[0,1],[0,.491],[.063,.491]];
     c.beginPath();for(const [px,py] of mask)c.lineTo((px-.5)*ww,(py-.5)*hh);
     c.closePath();c.clip();
   }
   c.drawImage(img,...from,-ww/2,-hh/2,ww,hh);
   c.restore();
 }
 function paint(target,m,solo=false){
   const [w,h]=size(m.code);
   if(target.width!==w||target.height!==h){target.width=w;target.height=h}
   const c=target.getContext('2d');c.clearRect(0,0,w,h);
   for(const l of m.layers){
      const v=selected(l);
      if(v&&(solo?l.id===m.focus:l.show))draw(c,{code:m.code,l,v});
   }
 }
 function output(m,all=false){
   return m.layers.flatMap(l=>l.items.flatMap((v,k)=>{
      if(!all&&(k!==l.sel||!l.show))return [];
      return [{title:l.name+' · '+v.label,key:l.id,show:l.show&&l.sel===k,variant:{code:m.code,l,v,alpha:v.alpha/100}}];
   }));
 }
 function fromText(m,words){
   let s=words.trim().replaceAll('換','换').replaceAll('邊','边').replaceAll('號','号').replaceAll('換','换').replaceAll('為','为').replace(/[。！!，,\s]/gu,'');
   const bad=()=>{throw Error('请写出这幅的人位和版本名，画面保留。')};
   const alts=m.layers.filter(t=>t.kind==='actor');
   const hit=s.match(/^(?:把|将|將)?(?:([a-z]{2}\d\d)的?)?(.*?)(?:换成|换为|换作|改为|换到|换上)(.{1,24})$/iu);
   if(!hit)bad();
   if(hit[1]&&hit[1].toUpperCase()!==m.code)throw Error('你写的是另一幅。请先从图目打开它。');
   const what=hit[2].replace(/左侧|左邊|左边的人/g,'左边').replace(/右侧|右邊|右边的人/g,'右边');
   const targets=alts.filter(t=>t.name===what||(!what&&alts.length===1)||selected(t)?.label===what);
   if(targets.length!==1)bad();
   const layer=targets[0], index=layer.items.findIndex(v=>v.label===hit[3]);
   if(index<0)throw Error('这层还没有「'+hit[3]+'」。可先为'+layer.name+'导入一版，画面保留。');
   return {layer,index};
 }
 return {make,size,examples,draw,layout,paint,output,load,focused,selected,copy,fromText,newVersion,person,compact};
})();
