import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import JSZip from 'jszip';
import QRCode from 'qrcode';

test('NFC fallback preserves barcode behavior and rejects missing entry data', async () => {
  const port = 4318;
  const server = spawn(process.execPath, ['server.js'], {
    cwd: import.meta.dirname, env: {...process.env, PORT: String(port)}, stdio: 'pipe'
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server startup timed out')), 10000);
      server.once('error', e => {clearTimeout(timer); reject(e);});
      server.stdout.once('data', () => {clearTimeout(timer); resolve();});
    });
    async function analyze(extra) {
      const zip = new JSZip();
      zip.file('pass.json', JSON.stringify({description:'Test event', eventTicket:{
        primaryFields:[{key:'event',label:'EVENT',value:'Test event'}],
        auxiliaryFields:[{key:'seat',label:'SEAT',value:'7'}]
      }, ...extra}));
      const form = new FormData();
      form.append('pkpass', new Blob([await zip.generateAsync({type:'nodebuffer'})]), 'test.pkpass');
      const response = await fetch(`http://127.0.0.1:${port}/analyze-pkpass`, {method:'POST',body:form});
      return {status:response.status, data:await response.json()};
    }
    const barcode = {format:'PKBarcodeFormatQR', message:'TEST-ONLY-123',altText:'Caption'};
    for (const extra of [{barcode}, {barcodes:[barcode]}, {barcode,nfc:{message:'NFC-SECRET'}}]) {
      const {status,data} = await analyze(extra);
      assert.equal(status,200);
      assert.equal(data.nfcOnly,false);
      assert.equal(data.barcodeMessage,barcode.message);
      assert.equal(data.barcodeAlternateText,barcode.altText);
      assert.equal(data.qrDataUrl,await QRCode.toDataURL(barcode.message,{width:700,margin:3,errorCorrectionLevel:'M'}));
    }
    const {status,data} = await analyze({nfc:{message:'NFC-SECRET',encryptionPublicKey:'PRIVATE-TEST'},authenticationToken:'AUTH-SECRET'});
    assert.equal(status,200);
    assert.equal(data.nfcOnly,true);
    assert.equal(data.qrDataUrl,'');
    assert.equal(data.barcodeMessage,'');
    assert.equal(data.seat,'7');
    assert.equal(data.event,'Test event');
    assert.ok(!JSON.stringify(data).includes('SECRET'));
    assert.ok(!JSON.stringify(data).includes('PRIVATE-TEST'));
    for (const extra of [{},{nfc:{}},{nfc:{message:''}}]) {
      assert.equal((await analyze(extra)).status,400);
    }
  } finally {server.kill();}
});
