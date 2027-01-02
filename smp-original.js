const $=id=>document.getElementById(id),check=(ok,msg)=>{if(!ok)throw Error(msg)};
let rev=0;
$('capture').href='javascript:'+encodeURIComponent(captureSource);
function status(msg,error=false){$('status').textContent=msg;$('status').classList.toggle('error',error)}
function invalidate(){rev++;$('cards').replaceChildren();$('save').disabled=true;$('review').checked=false;status('')}
$('layout').onchange=$('captures').onchange=invalidate;
$('reset').onclick=()=>{invalidate();$('layout').value=$('captures').value=''};
async function asset(zip,name){
 const f=zip.file(name+'@2x.png')||zip.file(name+'.png')||zip.file(name+'@3x.png');if(!f)return null;
 const b=await f.async('blob');if(b.size>8*1024*1024)return null;return createImageBitmap(b).catch(()=>null);
}
async function parseLayout(file){
 check(file&&file.size<=10*1024*1024,'Select a matching layout pass (max 10 MB).');
 const z=await JSZip.loadAsync(file),entry=z.file('pass.json');check(entry,'Invalid layout pass.');
 const p=JSON.parse(await entry.async('string')),fields=p.eventTicket;check(fields,'Select an event-ticket layout.');
 const all=['headerFields','primaryFields','secondaryFields','auxiliaryFields'].flatMap(k=>Array.isArray(fields[k])?fields[k]:[]);
 const event=all.find(x=>x.key==='eventName')||fields.primaryFields?.[0]||fields.secondaryFields?.[0];
 const eventName=String(event?.value||'').trim(),venue=String(event?.label||'').trim(),date=String(all.find(x=>x.key==='eventDateTime')?.value||p.relevantDate||'');
 check(eventName&&localDateKey(date),'Layout is missing game or date details.');
 const color=(v,fallback)=>/^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/.test(String(v))?v:fallback;
 return {eventName,venue,date,organization:String(p.organizationName||''),background:color(p.backgroundColor,'#111827'),foreground:color(p.foregroundColor,'#ffffff'),label:color(p.labelColor,'#ffffff'),logo:await asset(z,'logo'),strip:await asset(z,'strip')};
}
async function bitmap(data){
 const bytes=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0)),img=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
 check(img.width>=21&&img.height===img.width&&img.width<=1024,'Invalid captured QR image size.');return img;
}
function draw(layout,t,img){
 const c=document.createElement('canvas');c.width=780;c.height=1280;const g=c.getContext('2d');
 const text=(s,x,y,w,size=28,weight='600',color=layout.foreground)=>{g.fillStyle=color;g.font=weight+' '+size+'px system-ui';g.fillText(String(s??''),x,y,w)};
 g.fillStyle=layout.background;g.fillRect(0,0,780,1280);
 g.textAlign='left';
 if(layout.logo){const ratio=Math.min(280/layout.logo.width,93/layout.logo.height);g.drawImage(layout.logo,34,17,ratio*layout.logo.width,ratio*layout.logo.height)}
 else text(layout.organization,36,76,335,30,'700');
 g.textAlign='right';text('EVENT DATE',746,40,395,20,'700',layout.label);text(t.date,746,80,395,26,'500');g.textAlign='left';
 if(layout.strip){const ratio=Math.min(780/layout.strip.width,224/layout.strip.height);const w=ratio*layout.strip.width,h=ratio*layout.strip.height;g.drawImage(layout.strip,(780-w)/2,125+(224-h)/2,w,h)}
 text(t.venue,40,394,700,26,'700',layout.label);text(t.eventName,40,460,700,40,'600');
 const values=[t.section,t.row,t.seat];['SECTION','ROW','SEAT'].forEach((v,i)=>{text(v,40+i*240,533,218,21,'700',layout.label);text(values[i],40+i*240,586,216,38,'600')});
 g.fillStyle='#fff';g.beginPath();g.roundRect(140,668,500,500,20);g.fill();
 // Preserve the rendered bitmap. Integer enlargement keeps its original pixels intact.
 const factor=Math.max(1,Math.floor(410/img.width)),side=Math.min(410,img.width*factor);
 g.imageSmoothingEnabled=false;g.drawImage(img,Math.floor((780-side)/2),Math.floor(668+((t.barcodeNumber?450:500)-side)/2),side,side);
 if(t.barcodeNumber){g.textAlign='center';text(t.barcodeNumber,390,1145,460,29,'500','#111827')}
 g.textAlign='center';text('Original SMP QR · captured copy',390,1217,710,24,'700');
 text('Keep the original SMP page available.',390,1254,710,22,'400');
 return c;
}
const png=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Unable to export image.')),'image/png'));
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
$('make').onclick=async()=>{
 const gen=++rev;$('cards').replaceChildren();$('save').disabled=true;$('make').disabled=true;
 try{
  check($('review').checked,'Confirm the original QR can be exported before continuing.');
  const layout=await parseLayout($('layout').files[0]),files=[...$('captures').files];check(files.length&&files.length<=50,'Choose 1–50 SMP capture files.');
  const used=new Set(),batch=document.createDocumentFragment();let missingNumber=0;
  for(let i=0;i<files.length;i++){
   check(files[i].size<=512*1024,'Capture file exceeds 512 KB.');const t=validateCapture(JSON.parse(await files[i].text()));checkLayout(layout,t);if(!t.barcodeNumber)missingNumber++;
   const key=[t.section,t.row,t.seat].map(normalizeEvent).join('|');check(!used.has(key),'Duplicate SMP seat: '+t.section+' / '+t.row+' / '+t.seat);used.add(key);
   const img=await bitmap(t.qrImage);const c=draw(layout,t,img);img.close();
   if(gen!==rev)return;
   const article=document.createElement('article'),button=document.createElement('button'),a=document.createElement('a');
   c.dataset.name='SMP-'+String(i+1).padStart(2,'0')+'-'+[t.section,t.row,t.seat].join('-').replace(/[^a-zA-Z0-9_-]/g,'_')+'.png';
   button.textContent='Download PNG';button.onclick=async()=>{try{download(await png(c),c.dataset.name)}catch(e){status(e.message,true)}};
   a.href=t.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open original SMP ticket';a.style.display='block';a.style.marginTop='10px';
   article.append(c,button,a);batch.append(article);
  }
  if(gen===rev){$('cards').append(batch);$('save').disabled=false;status(files.length+' layout(s) ready. Game verified; seat details and QR come from the SMP captures. Admission validity is not verified.'+(missingNumber?' '+missingNumber+' capture(s) have no visible barcode number. Re-capture using the updated bookmark if the original shows one.':''))}
 }catch(e){if(gen===rev)status(e.message,true)}finally{$('make').disabled=false}
};
$('save').onclick=async()=>{const gen=rev,z=new JSZip();$('save').disabled=true;
 try{for(const c of document.querySelectorAll('#cards canvas'))z.file(c.dataset.name,await png(c));const blob=await z.generateAsync({type:'blob'});if(gen===rev)download(blob,'SMP-original-layouts.zip')}
 catch(e){if(gen===rev)status(e.message,true)}finally{if(gen===rev&&$('cards').childElementCount)$('save').disabled=false}};
