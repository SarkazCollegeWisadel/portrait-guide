'use strict';
// The only accepted external content is a local raster. Re-encode at import
// so a photo's original metadata, filename and source path never enter a draft.
const Draft=(()=>{
 const clean=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\u0000-\u001f]/.test(s);
 const limit=44*1024*1024;
 function fail(){throw Error('底稿结构或图层数据不完整，当前画面保留。')}
 async function raster(file,transparent){
   if(!file||file.size>24*1024*1024)throw Error('图片请控制在 24 MB 以内。');
   if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('可用 PNG、WebP 或空景 JPEG。');
   const img=new Image(),tmp=URL.createObjectURL(file);
   try{img.src=tmp;await img.decode()}catch{throw Error('无法读取这张图，原画保留。')}
   finally{URL.revokeObjectURL(tmp)}
   const w=img.naturalWidth,h=img.naturalHeight;
   if(!w||!h||w*h>48000000)throw Error('图片太大，请先缩小到 4800 万像素以内。');
   const scale=Math.min(1,2048/Math.max(w,h));
   const c=document.createElement('canvas');
   c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
   const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,c.width,c.height);
   const pixels=ctx.getImageData(0,0,c.width,c.height).data;
   let clear=false,visible=false;
   for(let i=3;i<pixels.length;i+=4){
     if(pixels[i]<12)clear=true;
     if(pixels[i]>12)visible=true;
     if(clear&&visible)break;
   }
   if(!visible)throw Error('这张图是空的，原画保留。');
   if(transparent&&!clear)throw Error('这个位置需要透明背景。带底色的图可以放在空景层。');
   const data=c.toDataURL('image/png');
   return data;
 }
 function encode(state){
   const s=JSON.stringify({format:'portrait-guide/1',page:state});
   if(new Blob([s]).size>limit)throw Error('这幅底稿超过 44 MB。减少备选或缩小导入图后再试。');
   return s;
 }
 async function decode(file){
   if(!file||file.size>limit)fail();
   let parsed;
   try{parsed=JSON.parse(await file.text())}catch{fail()}
   const m=parsed?.page;
   if(parsed?.format!=='portrait-guide/1'||!m||typeof m.code!=='string'||!Object.hasOwn(CATALOG,m.code)||
       typeof m.memo!=='string'||m.memo.length>1800||!Array.isArray(m.layers)||m.layers.length>9)fail();
   const template=Paper.make(m.code),ids=new Set(),state={code:m.code,memo:m.memo,focus:m.focus,layers:[]};
   const images=[];
   for(const l of m.layers){
     if(!l||!clean(l.id,16)||ids.has(l.id)||typeof l.show!=='boolean'||!Array.isArray(l.items)||
         l.items.length>9||!Number.isInteger(l.sel)||l.sel<0||l.sel>=Math.max(1,l.items.length))fail();
     const initial=template.layers.find(b=>b.id===l.id);
     if(initial?(l.kind!==initial.kind||l.name!==initial.name||l.items.length<initial.items.length):
         !(/^plus[1-6]$/.test(l.id)&&l.kind==='actor'&&l.name==='同行'+l.id.at(-1)))fail();
     ids.add(l.id);
     const layer={id:l.id,name:l.name,kind:l.kind,items:[],show:l.show,sel:l.sel};
     const names=new Set();
     for(let k=0;k<l.items.length;k++){
       const v=l.items[k];
       if(!v||!clean(v.label,24)||names.has(v.label)||v.label.trim()!==v.label)fail();
       names.add(v.label);
       const target=Paper.newVersion(v.label,v.source);
       for(const [key,a,b] of [['x',-100,100],['y',-100,100],['scale',5,300],['alpha',0,100]]){
         if(!Number.isFinite(v[key])||v[key]<a||v[key]>b)fail();
         target[key]=v[key];
       }
       if(initial?.items[k]){
          if(initial.items[k].source!==v.source||v.data!==undefined)fail();
       }else{
          if(v.source!=='file'||typeof v.data!=='string'||!v.data.startsWith('data:image/png;base64,iVBORw0KGgo')||
              v.data.length>24000000||/[^A-Za-z0-9+/=]/.test(v.data.slice(22)))fail();
          let header;try{header=atob(v.data.slice(22,54))}catch{fail()}
          const view=Uint8Array.from(header,ch=>ch.charCodeAt(0)),d=new DataView(view.buffer);
          if(header.slice(12,16)!=='IHDR'||!d.getUint32(16)||!d.getUint32(20)||d.getUint32(16)>2048||d.getUint32(20)>2048)fail();
          target.data=v.data;images.push(target);
       }
       layer.items.push(target);
     }
     state.layers.push(layer);
   }
   if(!ids.has(m.focus)||template.layers.some(l=>!ids.has(l.id)))fail();
   for(const v of images){try{await Paper.load(v.data)}catch{fail()}}
   return state;
 }
 function download(value,name,media){
    const blob=value instanceof Blob?value:new Blob([value],{type:media});
    const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),45000);
 }
 return {raster,encode,decode,download};
})();
