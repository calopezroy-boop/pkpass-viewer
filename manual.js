const $=id=>document.getElementById(id);
const key=a=>JSON.stringify(a.map(v=>v.trim().toUpperCase()));
const check=(ok,msg)=>{if(!ok) throw Error(msg)};
let passes=new Map(), generation=0;
function invalidate(){
 generation++; $('cards').replaceChildren(); $('save').disabled=true; $('status').textContent='';
}
function reset(){
 invalidate(); passes.clear(); $('event').textContent=''; $('rows').value=''; $('rows').disabled=$('make').disabled=true;
}
$('reset').onclick=()=>{$('files').value='';reset()};
$('rows').oninput=invalidate;
async function art(zip,name){
 const f=zip.file(name+'@2x.png')||zip.file(name+'.png')||zip.file(name+'@3x.png');
 if(!f)return null;
 return createImageBitmap(await f.async('blob')).catch(()=>null);
}
async function parse(bytes){
 const z=await JSZip.loadAsync(bytes);
 const p=JSON.parse(await z.file('pass.json').async('string'));
 check(p.nfc && p.eventTicket,'Select NFC event tickets only.');
 const fields=p.eventTicket;
 const field=k=>String(fields.auxiliaryFields?.find(x=>[x.key,x.label].some(v=>v?.toLowerCase()===k))?.value??'').trim();
 const seat=['section','row','seat'].map(field);
 check(seat.every(v=>v&&!/[,\t\n]/.test(v)),'Each pass needs a section, row and seat.');
 const event=fields.secondaryFields?.find(x=>x.key==='eventName')||fields.primaryFields?.[0]||fields.secondaryFields?.[0];
 const name=String(event?.value||''),venue=String(event?.label||''),date=String(fields.headerFields?.find(x=>x.key==='eventDateTime')?.value||p.relevantDate||'');
 check(name&&date,'Missing event name or date. Select passes with event details.');
 return {seat,name,venue,date,color:p.backgroundColor,logo:await art(z,'logo'),strip:await art(z,'strip')};
}
$('files').onchange=async()=>{
 reset();const rev=generation, batch=new Map();let id='';
 $('status').textContent='Reading passes…';
 try{
  for(const file of $('files').files){
   const items=/\.pkpasses$/i.test(file.name)?(await JSZip.loadAsync(file)).file(/\.pkpass$/i):[file];
   check(items.length,'Empty bundle.');
   for(const item of items){
    const t=await parse(item===file?file:await item.async('uint8array'));
    if(rev!==generation)return;
    const event=JSON.stringify([t.name,t.venue,t.date]);
    check(!id||id===event,'Mixed events or dates. Choose one event.');
    id=event;
    check(!batch.has(key(t.seat)),'Duplicate seat '+t.seat.join(' / '));
    batch.set(key(t.seat),t);
   }
  }
  if(rev!==generation)return;
  check(batch.size,'Choose at least one pass.');
  passes=batch;
  const a=[...batch.values()].sort((a,b)=>a.seat.join('|').localeCompare(b.seat.join('|'),'en',{numeric:true}));
  $('event').textContent=[a[0].name,a[0].venue,a[0].date.slice(0,16).replace('T',' '),a.length+' seats'].join(' · ');
  $('rows').value=a.map(t=>t.seat.join(',')+',').join('\n');
  $('rows').disabled=$('make').disabled=false;
  $('status').textContent='Add the digits after each final comma.';
 }catch(e){if(rev===generation)$('status').textContent=e instanceof TypeError?'Unable to read this pass format.':e.message}
};
function match(){
 const used=new Set(), values=new Map(),errors=[];
 $('rows').value.split(/\r?\n/).forEach((line,i)=>{
  if(!line.trim())return;
  const parts=line.split(/[,\t]/).map(v=>v.trim()),code=parts.pop(),k=key(parts);
  const error=msg=>errors.push('Line '+(i+1)+' — '+msg);
  if(parts.length!==3||!passes.has(k))return error('Unknown seat or incorrect columns.');
  if(values.has(k))return error('Duplicate seat.');
  if(!/^\d{1,64}$/.test(code))return error('Enter 1–64 digits.');
  if(used.has(code))return error('Duplicate barcode.');
  used.add(code); values.set(k,code);
 });
 for(const [k,t] of passes)if(!values.has(k))errors.push('Missing barcode for '+t.seat.join(' / '));
 check(!errors.length,errors.join('\n'));
 return values;
}
function draw(t,code){
 const c=document.createElement('canvas');c.width=780;c.height=1280;
 const g=c.getContext('2d');
 const text=(s,x,y,size,width=684)=>{g.fillStyle='#fff';g.font='bold '+size+'px system-ui';g.fillText(s,x,y,width)};
 g.fillStyle='#101b30';g.fillRect(0,0,780,1280);
 g.fillStyle=t.color||'#173d76';g.fillRect(0,0,780,326);
 if(t.logo){const r=Math.min(330/t.logo.width,90/t.logo.height);g.drawImage(t.logo,36,16,r*t.logo.width,r*t.logo.height)}
 if(t.strip)g.drawImage(t.strip,0,122,780,204);
 g.fillStyle='#ffcb69';g.fillRect(0,326,780,68);g.fillStyle='#131d2d';g.font='bold 29px system-ui';g.textAlign='center';g.fillText('MANUAL PREVIEW · NOT FOR ENTRY',390,371);
 g.textAlign='left';text(t.venue,48,448,27);text(t.name,48,512,46);text(t.date.slice(0,16).replace('T',' '),48,563,30);
 t.seat.forEach((s,i)=>{text(['SECTION','ROW','SEAT'][i],48+i*243,632,23);text(s,48+i*243,688,44,204)});
 const {size,data}=qr.create(code).modules;
 const unit=Math.floor(448/(size+8)),start=(780-size*unit)/2;
 g.fillStyle='white';g.fillRect(166,730,448,448);g.fillStyle='black';
 data.forEach((v,i)=>{if(v)g.fillRect(start+(i%size)*unit,730+start-166+Math.floor(i/size)*unit,unit,unit)});
 g.textAlign='center';text(code,390,1241,35);return c;
}
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
const png=c=>new Promise(resolve=>c.toBlob(resolve));
$('make').onclick=()=>{
 invalidate();
 try{
  const codes=match();
  for(const [k,t] of passes){
   const c=draw(t,codes.get(k)),card=document.createElement('article'),button=document.createElement('button');
   c.dataset.name='Preview-'+($('cards').childElementCount+1)+'-'+t.seat.join('-').replace(/[^a-zA-Z0-9_-]/g,'_')+'.png';
   button.textContent='Download '+t.seat.join(' / ');button.onclick=async()=>download(await png(c),c.dataset.name);
   card.append(c,button);$('cards').append(card);
  }
  $('save').disabled=false;$('status').textContent=passes.size+' previews ready. Seat matches checked. Barcode validity is unverified.';
 }catch(e){invalidate();$('status').textContent=e.message}
};
$('save').onclick=async()=>{
 const rev=generation,z=new JSZip();$('save').disabled=true;
 try{
  for(const c of document.querySelectorAll('#cards canvas'))z.file(c.dataset.name,await png(c));
  const blob=await z.generateAsync({type:'blob'});
  if(rev===generation)download(blob,'Manual-previews.zip');
 }catch{if(rev===generation)$('status').textContent='ZIP failed. Download individual images.'}
 finally{if(rev===generation)$('save').disabled=false}
};
