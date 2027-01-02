import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateCapture,checkLayout,localDateKey} from './smp-original-core.js';
const template={eventName:'Ohio State',venue:'Carver-Hawkeye Arena',date:'2027-01-02T11:00:00-06:00',section:'CC',row:'40',seat:'16'};
const sample={kind:'smp-visible-ticket-v1',sourceUrl:'https://securemypass.io/tickets/6/example.html',eventName:'Ohio State',venue:'Carver-Hawkeye Arena',date:'Jan 2, 2027, 11:00 AM',section:'BB',row:'41',seat:'8',qrImage:'data:image/png;base64,AAAA',capturedAt:'2027-01-02T16:00:00Z'};
test('template seat is ignored, original SMP seating preserved',()=>{const t=validateCapture(sample);assert.equal(checkLayout(template,t),true);assert.deepEqual([t.section,t.row,t.seat],['BB','41','8']);assert.equal(t.qrImage,sample.qrImage)});
test('reject different event, date, time or venue',()=>{for(const t of [{eventName:'Kansas'},{date:'Jan 3, 2027, 11:00 AM'},{date:'Jan 2, 2027, 1:00 PM'},{venue:'Other Arena'}])assert.throws(()=>checkLayout(template,{...sample,...t}),/match/)});
test('date compares wall-clock time without timezone shifts',()=>assert.equal(localDateKey(template.date),localDateKey(sample.date)));
test('rejects non-original QR import formats and unrelated URLs',()=>{for(const t of [{qrImage:'68343311931956'},{qrImage:'data:image/svg+xml;base64,AAAA'},{sourceUrl:'https://example.com/tickets/1'},{kind:'invalid'}])assert.throws(()=>validateCapture({...sample,...t}))});
test('local bundle does not fetch original ticket or regenerate QR',()=>{const b=fs.readFileSync('smp-original.html','utf8');assert.match(b,/toDataURL/);assert.match(b,/Capture SMP ticket/);assert.doesNotMatch(b,/<script\s+src=/);assert.doesNotMatch(fs.readFileSync('smp-original.js','utf8'),/qr\.create|fetch\(/);assert.match(fs.readFileSync('smp.html','utf8'),/smp-original\.html/)});

test('visible barcode number is optional, preserved as text and never derived from QR',()=>{
 for(const value of ['00123456789012','123456789012345678901234'])assert.equal(validateCapture({...sample,barcodeNumber:value}).barcodeNumber,value);
 for(const value of [undefined,12345678901234,'not a number','123'])assert.equal(validateCapture({...sample,barcodeNumber:value}).barcodeNumber,'');
});
test('number is rendered separately from unchanged captured QR',()=>{
 const s=fs.readFileSync('smp-original.js','utf8');
 assert.match(s,/text\(t\.barcodeNumber,390,1145/);
 assert.match(s,/bitmap\(t\.qrImage\)/);
 assert.doesNotMatch(s,/decode|barcodeNumber.*toDataURL/);
});
