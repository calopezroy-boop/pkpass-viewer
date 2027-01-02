import { validateSmpUrl } from './smp-core.js';
export function normalizeEvent(value){return String(value??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
export function localDateKey(value){
 const s=String(value??'').normalize('NFKC').trim();
 let m=s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
 if(m)return m.slice(1).join('-');
 m=s.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4}),?\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
 if(!m)return '';
 const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'],mo=months.indexOf(m[1].slice(0,3).toLowerCase())+1;
 const day=+m[2],hour=+m[4],min=+m[5];if(!mo||day<1||day>31||hour<1||hour>12||min>59)return '';
 const pad=x=>String(x).padStart(2,'0');
 return [m[3],pad(mo),pad(day),pad(hour%12+(m[6].toUpperCase()==='PM'?12:0)),pad(min)].join('-');
}
export function validateCapture(raw){
 if(raw?.kind!=='smp-visible-ticket-v1')throw Error('Choose a ticket capture exported from the SMP page.');
 const text=(key,max=200)=>{const v=String(raw[key]??'').trim();if(!v||v.length>max)throw Error('Missing or invalid '+key+'.');return v};
 const sourceUrl=validateSmpUrl(text('sourceUrl',1000)),eventName=text('eventName'),venue=text('venue'),date=text('date');
 if(!localDateKey(date))throw Error('Unrecognized SMP date format.');
 const section=text('section',100),row=text('row',100),seat=text('seat',100);
 const qrImage=text('qrImage',400000);
 if(!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(qrImage))throw Error('Capture must contain the original QR PNG.');
 if(!Number.isFinite(Date.parse(String(raw.capturedAt))))throw Error('Missing capture timestamp.');
 const barcodeNumber=typeof raw.barcodeNumber==='string'&&/^\d{10,24}$/.test(raw.barcodeNumber)?raw.barcodeNumber:'';
 return {sourceUrl,eventName,venue,date,section,row,seat,qrImage,barcodeNumber,capturedAt:String(raw.capturedAt)};
}
export function checkLayout(layout,ticket){
 const equivalent=(a,b)=>normalizeEvent(a)===normalizeEvent(b);
 if(!equivalent(layout.eventName,ticket.eventName))throw Error('Layout and SMP event names do not match.');
 if(!localDateKey(layout.date)||localDateKey(layout.date)!==localDateKey(ticket.date))throw Error('Layout and SMP event dates/times do not match.');
 if(layout.venue&&ticket.venue&&!equivalent(layout.venue,ticket.venue))throw Error('Layout and SMP venues do not match.');
 return true;
}
