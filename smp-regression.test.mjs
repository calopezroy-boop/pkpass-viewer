import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSmpUrl,collectSmpLinks} from './smp-core.js';
import QRCode from 'qrcode';
import fs from 'node:fs';
const sample='https://securemypass.io/tickets/6/example-ticket.html?view=1';
test('preserves full original URL',()=>assert.equal(validateSmpUrl(' '+sample+' '),sample));
test('rejects other protocols, credentials, misleading domains and non-ticket URLs',()=>{
 for(const value of ['http://securemypass.io/tickets/a','https://securemypass.io.evil.test/tickets/a','https://securemypass.io@evil.test/tickets/a','https://user@securemypass.io/tickets/a','https://securemypass.io/','javascript:alert(1)','https://securemypass.io/tickets/'])assert.throws(()=>validateSmpUrl(value));
});
test('accepts distinct links and rejects duplicates',()=>{
 assert.deepEqual(collectSmpLinks([sample,sample+'2']),[sample,sample+'2']);
 assert.throws(()=>collectSmpLinks([sample,sample+'#duplicate']),/duplicate/);
});
test('QR encodes the supplied link and generated page bundles without external scripts',()=>{
 const m=QRCode.create(sample,{errorCorrectionLevel:'M'}).modules;assert.ok(m.size>=21);
 const built=fs.readFileSync('smp.html','utf8');assert.match(built,/Generate previews/);assert.match(built,/function validateSmpUrl/);assert.doesNotMatch(built,/<script\s+src=/);
 assert.match(fs.readFileSync('index.html','utf8'),/href="smp.html"/);
});
