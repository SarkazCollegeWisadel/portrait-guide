'use strict';
// 8-bit RGB PSD, straight-alpha layer channels, separate opacity, white-matted composite.
function makePSD(entries, merged, description) {
  const W=merged.width, H=merged.height, n=W*H;
  const encoder=new TextEncoder(), str=s=>encoder.encode(s);
  const blob=(...parts)=>new Blob(parts);
  function be(num, len=4) {
    const bytes=new Uint8Array(len);
    for(let j=len-1;j>=0;j--){bytes[j]=num&255;num>>>=8}
    return bytes;
  }
  const i16=x=>be(x,2), part=b=>blob(be(b.size??b.byteLength),b);
  function names(title, fallback){
    const ascii=str(fallback).slice(0,255);
    const pascal=blob(be(ascii.length,1),ascii,new Uint8Array((3-ascii.length%4+4)%4));
    const unicode=new Uint8Array(title.length*2);
    for(let j=0;j<title.length;j++)unicode.set(i16(title.charCodeAt(j)),2*j);
    return blob(pascal,str('8BIMluni'),part(blob(be(title.length),unicode)));
  }
  const xml=description.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const xmp=str('<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>'+
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'+
    '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:description><rdf:Alt><rdf:li xml:lang="x-default">'+
    xml+'</rdf:li></rdf:Alt></dc:description></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>');
  const resources=blob(str('8BIM'),i16(1060),i16(0),part(xmp),new Uint8Array(xmp.length%2));
  const meta=[],planes=[];
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const pen=c.getContext('2d',{willReadFrequently:true});
  for(const [j,e] of entries.entries()){
    pen.clearRect(0,0,W,H);
    Paper.draw(pen,e.variant,true);
    const data=pen.getImageData(0,0,W,H).data;
    const channels=[0,1,2,-1].map(k=>{
      const plane=new Uint8Array(n);
      for(let t=0,i=k<0?3:k;t<n;t++,i+=4)plane[t]=data[i];
      planes.push(blob(i16(0),plane));
      return blob(i16(k),be(n+2));
    });
    const seq=String(j+1).padStart(2,'0');
    const extra=blob(be(0),be(0),names(seq+'  '+e.title,seq+' '+e.key.replace(/[^\w-]/g,'_')));
    meta.push(blob(be(0),be(0),be(H),be(W),i16(4),...channels,
      str('8BIMnorm'),be(Math.round(e.variant.alpha*255),1),be(0,1),be(e.show?0:2,1),be(0,1),part(extra)));
  }
  const info=blob(i16(-entries.length),...meta,...planes);
  const layerSection=blob(part(blob(info,new Uint8Array(info.size%2))),be(0));
  const header=blob(str('8BPS'),i16(1),new Uint8Array(6),i16(4),be(H),be(W),i16(8),i16(3));
  const src=merged.getContext('2d').getImageData(0,0,W,H).data;
  const composite=[0,1,2,3].map(ch=>{
    const plane=new Uint8Array(n);
    for(let t=0,i=0;t<n;t++,i+=4){
      const a=src[i+3];
      plane[t]=ch===3?a:Math.round((a*src[i+ch]+(255-a)*255)/255);
    }
    return plane;
  });
  return new Blob([header,be(0),part(resources),part(layerSection),i16(0),...composite],{type:'image/vnd.adobe.photoshop'});
}
