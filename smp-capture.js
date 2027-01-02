(function(){
 try{
  if(location.protocol!=='https:'||location.hostname!=='securemypass.io'||!location.pathname.startsWith('/tickets/'))throw Error('Open the original SecureMyPass ticket page first.');
  const visible=el=>!!el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none';
  if([...document.querySelectorAll('.refresh-overlay')].some(visible))throw Error('Refresh the original ticket page before capturing.');
  const cards=[...document.querySelectorAll('.ticket.slick-active,.ticket:not(.slick-slide)')].filter(visible);
  if(cards.length!==1)throw Error('Display exactly one original ticket.');
  const card=cards[0],read=sel=>card.querySelector(sel)?.innerText?.trim()||'';
  const fields=new Map([...card.querySelectorAll('.seat-detail')].map(el=>[el.querySelector('.seat-label')?.innerText?.trim().toLowerCase(),el.querySelector('.seat-value')?.innerText?.trim()||'']));
  const parts=(fields.get('row / seat')||'').split('/').map(x=>x.trim());
  const canvas=card.querySelector('canvas.qr-code');
  if(!canvas||!visible(canvas)||parts.length!==2||!parts.every(Boolean))throw Error('Original visible QR or seat details unavailable.');
  // Capture only the visible, standalone number beneath this QR. Never decode or reconstruct it.
  const qrBounds=canvas.getBoundingClientRect();
  const candidates=[...card.querySelectorAll('*')].filter(el=>{
   if(!visible(el)||!/^\d{10,24}$/.test(el.innerText?.trim()||''))return false;
   if([...el.children].some(child=>visible(child)&&/^\d{10,24}$/.test(child.innerText?.trim()||'')))return false;
   const r=el.getBoundingClientRect();
   return r.top>=qrBounds.bottom-2&&r.top<=qrBounds.bottom+Math.max(100,qrBounds.height/2)&&r.right>qrBounds.left&&r.left<qrBounds.right;
  });
  const numbers=[...new Set(candidates.map(el=>el.innerText.trim()))];
  const barcodeNumber=numbers.length===1?numbers[0]:'';
  const capture={barcodeNumber,kind:'smp-visible-ticket-v1',sourceUrl:location.href,eventName:read('.event-name'),venue:read('.venue-name'),date:read('.date-section .detail-value'),section:fields.get('section'),row:parts[0],seat:parts[1],qrImage:canvas.toDataURL('image/png'),capturedAt:new Date().toISOString()};
  if(!capture.eventName||!capture.venue||!capture.date||!capture.section||!capture.qrImage.startsWith('data:image/png;base64,'))throw Error('Original ticket data not available.');
  const name=['SMP',capture.section,capture.row,capture.seat].map(x=>String(x).replace(/[^a-zA-Z0-9_-]/g,'_')).join('-')+'.json';
  const blob=new Blob([JSON.stringify(capture)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }catch(e){alert(e.message)}
})();
