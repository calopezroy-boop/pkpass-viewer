const $=id=>document.getElementById(id);
let tickets=[],generation=0,reading=false;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
function status(msg,error=false){$('status').textContent=msg;$('status').classList.toggle('error',error)}
function invalidate(){generation++;$('cards').replaceChildren();$('save').disabled=true;$('review').checked=false;status('')}
async function asset(zip,name){
 const f=zip.file(name+'@2x.png')||zip.file(name+'.png')||zip.file(name+'@3x.png');
 if(!f)return null;
 const blob=await f.async('blob');if(blob.size>8*1024*1024)return null;
 return createImageBitmap(blob).catch(()=>null);
}
async function parsePass(file){
 assert(file.size<=10*1024*1024,'Each pass must be 10 MB or smaller.');
 const z=await JSZip.loadAsync(file), entry=z.file('pass.json');
 assert(entry,'Invalid Apple pass.');
 const p=JSON.parse(await entry.async('string')), fields=p.eventTicket;
 assert(fields,'Select event-ticket passes.');
 const all=['headerFields','primaryFields','secondaryFields','auxiliaryFields','backFields'].flatMap(k=>Array.isArray(fields[k])?fields[k]:[]);
 const field=k=>String(all.find(v=>[v.key,v.label].some(x=>String(x).toLowerCase()===k))?.value??'').trim();
 const event=all.find(x=>x.key==='eventName')||fields.primaryFields?.[0]||fields.secondaryFields?.[0];
 const eventName=String(event?.value||'').trim(), date=field('eventdatetime')||p.relevantDate||'';
 assert(eventName&&date,'Pass is missing its event name or date.');
 const venue=String(event?.label||'');
 const seats=['section','row','seat'].map(field);
 return {eventName,date,venue,organization:String(p.organizationName||''),seats,logo:await asset(z,'logo'),strip:await asset(z,'strip'),color:/^rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)$/.test(p.backgroundColor)?p.backgroundColor:'#111827'};
}
function showRows(){
 $('passRows').replaceChildren();$('linkOnly').hidden=tickets.length>0;
 tickets.forEach((t,i)=>{
  const row=document.createElement('div');row.className='pass-row';
  const label=document.createElement('label');label.htmlFor='url-'+i;label.textContent=t.eventName+' · '+t.seats.map(x=>x||'—').join(' / ');
  const small=document.createElement('small');small.textContent=t.date;label.append(small);
  const input=document.createElement('input');input.type='url';input.id='url-'+i;input.placeholder='https://securemypass.io/tickets/…';input.autocomplete='off';input.spellcheck=false;input.oninput=invalidate;
  row.append(label,input);$('passRows').append(row);
 });
}
$('passes').onchange=async()=>{
 invalidate();const rev=generation;reading=true;tickets=[];showRows();$('make').disabled=true;status('Reading passes…');
 try{
  const files=[...$('passes').files];assert(files.length<=50,'Select up to 50 passes.');
  const result=[];for(const file of files)result.push(await parsePass(file));
  if(rev!==generation)return;
  tickets=result;showRows();status(tickets.length?('Loaded '+tickets.length+' passes. Match each link to its seat.'):'Enter SMP links.');
 }catch(e){if(rev===generation){$('passes').value='';status(e.message,true)}}
 finally{reading=false;$('make').disabled=false}
};
$('urls').oninput=invalidate;
$('reset').onclick=()=>{invalidate();tickets=[];$('passes').value='';$('urls').value='';showRows()};
function displayDate(s){
 if(!s)return '';
 const d=new Date(s);if(Number.isNaN(d.getTime()))return s;
 // Preserve the local wall-clock time and offset from the source pass.
 const m=String(s).match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::\d\d)?(Z|[+-]\d\d:\d\d)?/);
 if(!m)return s;
 const [,y,mo,day,h,min,offset]=m,hr=Number(h);
 return mo+'/'+day+'/'+y+' · '+(hr%12||12)+':'+min+' '+(hr>=12?'PM':'AM')+(offset?' ('+offset+')':'');
}
function draw(ticket,url){
 const c=document.createElement('canvas');c.width=780;c.height=1280;const g=c.getContext('2d');
 const t=ticket||{};const text=(s,x,y,size=28,weight='600',color='#111827',max=700)=>{g.fillStyle=color;g.font=weight+' '+size+'px system-ui';g.fillText(String(s??''),x,y,max)};
 g.fillStyle='#fff';g.fillRect(0,0,780,1280);
 g.fillStyle=t.color||'#101b30';g.fillRect(0,0,780,125);
 if(t.logo){const ratio=Math.min(300/t.logo.width,85/t.logo.height);g.drawImage(t.logo,34,20,t.logo.width*ratio,t.logo.height*ratio)}
 else text('SecureMyPass',36,79,34,'700','#fff',340);
 g.textAlign='right';text('TICKET ACCESS',744,76,23,'700','#fff',310);g.textAlign='left';
 if(t.strip)g.drawImage(t.strip,0,125,780,204);else{g.fillStyle='#e2e8f0';g.fillRect(0,125,780,204);text(t.organization||'Mobile ticket',38,235,42,'700','#172033')}
 text(t.organization||'SecureMyPass',38,380,24,'700','#475569');
 text(t.eventName||'Open your ticket',38,438,45,'700','#111827');
 text(displayDate(t.date),38,487,26,'600','#334155');text(t.venue||'',38,526,23,'400','#475569');
 if(ticket){g.fillStyle='#f1f5f9';g.fillRect(38,553,704,127);g.textAlign='center';['SECTION','ROW','SEAT'].forEach((label,i)=>{const x=38+(i+.5)*704/3;text(label,x,590,19,'700','#475569',220);text(t.seats[i]||'—',x,647,42,'700','#111827',220)})}else{g.textAlign='center';text('Scan the QR to open your original ticket.',390,625,26,'600','#334155')}
 g.textAlign='center';text('Scan to open your ticket',390,735,32,'700');
 const {size,data}=qr.create(url,{errorCorrectionLevel:'M'}).modules;
 const unit=Math.floor(420/(size+8));assert(unit>=3,'This URL is too long for the preview QR.');
 const startX=Math.floor((780-size*unit)/2),startY=760+Math.floor((420-size*unit)/2);
 g.fillStyle='#fff';g.fillRect(180,760,420,420);g.fillStyle='#000';data.forEach((v,i)=>{if(v)g.fillRect(startX+(i%size)*unit,startY+Math.floor(i/size)*unit,unit,unit)});
 text('QR opens SecureMyPass, not the gate scanner.',390,1208,23,'600','#334155');text('Use the original ticket page for admission.',390,1245,22,'400','#475569');
 return c;
}
const png=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Unable to export image.')),'image/png'));
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
$('make').onclick=()=>{
 $('cards').replaceChildren();$('save').disabled=true;
 try{
  assert(!reading,'Wait for the pass files to finish loading.');
  const inputs=tickets.length?tickets.map((_,i)=>$('url-'+i).value):$('urls').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  assert(inputs.length&&inputs.length<=50,'Enter 1–50 SMP links.');
  if(tickets.length)assert($('review').checked,'Confirm that the SMP links match the selected tickets.');
  const links=collectSmpLinks(inputs),batch=document.createDocumentFragment();
  links.forEach((url,i)=>{
   const t=tickets[i],c=draw(t,url),article=document.createElement('article'),button=document.createElement('button');
   const seat=t?t.seats.join('-').replace(/[^a-zA-Z0-9_-]/g,'_'):'Link';
   c.dataset.name='SMP-'+String(i+1).padStart(2,'0')+'-'+seat+'.png';button.textContent='Download PNG';button.onclick=async()=>{try{download(await png(c),c.dataset.name)}catch(e){status(e.message,true)}};
   const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open SecureMyPass';a.style.display='block';a.style.marginTop='10px';
   article.append(c,button,a);batch.append(article);
  });
  $('cards').append(batch);$('save').disabled=false;status(links.length+' QR preview(s) ready. No original ticket credentials were modified.');
 }catch(e){status(e.message,true)}
};
$('save').onclick=async()=>{
 const rev=generation,z=new JSZip();$('save').disabled=true;
 try{for(const c of document.querySelectorAll('#cards canvas'))z.file(c.dataset.name,await png(c));const blob=await z.generateAsync({type:'blob'});if(rev===generation)download(blob,'SMP-previews.zip')}
 catch(e){status(e.message,true)} finally{if(rev===generation&&$('cards').childElementCount)$('save').disabled=false}
};
