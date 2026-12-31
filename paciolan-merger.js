(function(root){'use strict';
function isGeneralAdmission(seat) { return seat.type === 'G'; }
function ticketFields(seat) {
  return isGeneralAdmission(seat)
    ? [{key:'section',label:'ADMISSION',value:'General Admission'}]
    : ['section','row','seat'].map(key => ({key,label:key.toUpperCase(),value:String(key === 'seat' ? seat.seats : seat[key])}));
}
function extract(har) {
  const records = new Map();
  for (const entry of har.log?.entries || []) {
    let url; try { url = new URL(entry.request.url); } catch { continue; }
    if (url.protocol !== 'https:' || !url.pathname.startsWith('/pac-api/orderhistory-event/') || entry.response?.status !== 200) continue;
    const c = entry.response.content || {};
    let data; try { data = JSON.parse(c.encoding === 'base64' ? new TextDecoder().decode(Uint8Array.from(atob(c.text), c => c.charCodeAt(0))) : c.text); } catch { continue; }
    if (!Array.isArray(data.events)) continue;
    for (const event of data.events) for (const seat of (Array.isArray(event.seats) ? event.seats : [])) {
      if (!event.seasonCd || !event.eventCd || !event.eventDt || (!isGeneralAdmission(seat) && (seat.section == null || seat.row == null || seat.seats == null))) continue;
      if (seat.rotatingBarcode || seat.show_qr_rotation === true || seat.show_qr_rotation === 1 || seat.show_qr_rotation === '1') throw Error('Rotating barcode records cannot be exported as static QR previews.');
      if (typeof seat.barcode !== 'string' || !/^\d+$/.test(seat.barcode)) throw Error('Missing or unsupported barcode.');
      const key = JSON.stringify([url.origin,event.seasonCd,event.eventCd,isGeneralAdmission(seat) ? ['GA',seat.barcode] : [seat.section,seat.row,seat.seats]]);
      if (records.has(key) && records.get(key).seat.barcode !== seat.barcode) throw Error('Conflicting barcode captures; no preview generated.');
      records.set(key,{event,seat,origin:url.origin});
    }
  }
  if (!records.size) throw Error('No supported Paciolan order-history records found. Include the ticket details response in your HAR.');
  return [...records.values()];
}
function match(pass, records) {
  if (!/^pass\.com\.paciolan\./i.test(pass.passTypeIdentifier || '')) throw Error('Choose a Paciolan Apple pass.');
  const ticket = pass.eventTicket || {};
  const aux = Object.fromEntries((ticket.auxiliaryFields || []).map(f=>[f.key,String(f.value)]));
  const info = ticket.userInfo || {};
  const id = (ticket.backFields || []).find(f=>f.key === 'ticketIdentifier')?.value
    ?? (pass.barcodes || []).find(b=>b.format === 'PKBarcodeFormatQR')?.message
    ?? (pass.barcode?.format === 'PKBarcodeFormatQR' ? pass.barcode.message : undefined);
  const found = records.filter(({event,seat}) => event.seasonCd === info.seasonCode && event.eventCd === info.eventCode && String(id) === seat.barcode && (isGeneralAdmission(seat) || (String(seat.section) === aux.section && String(seat.row) === aux.row && String(seat.seats) === aux.seat)));
  if (found.length !== 1 || String(id) !== found[0].seat.barcode || Date.parse(pass.relevantDate) !== Date.parse(found[0].event.eventDt)) throw Error('Event, date, seat or ticket identifier mismatch.');
  return found[0];
}

async function generate(files, har, JSZip) {
  const records = extract(har), output = [], seen = new Set();
  async function convert(bytes) {
    const zip = await JSZip.loadAsync(bytes);
    if (!zip.file('pass.json')) {
      const entries = Object.values(zip.files).filter(e => !e.dir && e.name.endsWith('.pkpass'));
      if (!entries.length || entries.length > 50) throw Error('Choose a bundle containing 1–50 passes.');
      for (const entry of entries) await convert(await entry.async('uint8array'));
      return;
    }
    const original = JSON.parse(await zip.file('pass.json').async('string'));
    const {seat} = match(original, records);
    if (seen.has(seat.barcode)) throw Error('Duplicate ticket selected.');
    seen.add(seat.barcode);
    if (seen.size > 50) throw Error('Choose no more than 50 tickets.');
    const pass = {formatVersion:1, serialNumber:'viewer-paciolan-'+output.length,
      description:original.description, organizationName:original.organizationName,
      backgroundColor:original.backgroundColor, foregroundColor:original.foregroundColor,
      labelColor:original.labelColor, relevantDate:original.relevantDate,
      eventTicket: {headerFields:original.eventTicket.headerFields,
        primaryFields:original.eventTicket.primaryFields,
        secondaryFields:original.eventTicket.secondaryFields,
        auxiliaryFields:ticketFields(seat)},
      barcodes:[{format:'PKBarcodeFormatQR',message:seat.barcode,messageEncoding:'utf-8',altText:seat.barcode}],
      userInfo:{viewerOnly:true,unsigned:true,source:'Paciolan HAR and matching Apple pass'}};
    const result = new JSZip();
    result.file('pass.json',JSON.stringify(pass));
    for (const [name,entry] of Object.entries(zip.files)) {
      if (!entry.dir && /^(icon|logo|strip|background|thumbnail|footer|artwork)(@\dx)?\.png$/i.test(name)) result.file(name,await entry.async('uint8array'));
    }
    output.push({name:(isGeneralAdmission(seat) ? `paciolan-GA-${output.length+1}` : `paciolan-${seat.section}-${seat.row}-${seat.seats}`).replace(/[^a-zA-Z0-9_-]/g,'_')+'.pkpass',bytes:await result.generateAsync({type:'uint8array',compression:'DEFLATE'})});
  }
  for (const file of files) await convert(file);
  if (!output.length) throw Error('Choose matching Apple passes.');
  return output;
}
async function generateBulk(files, har, JSZip) {
  if (files.length !== 1) throw Error('Bulk mode requires exactly one template .pkpass.');
  const template = await JSZip.loadAsync(files[0]);
  if (!template.file('pass.json')) throw Error('Use one .pkpass as the bulk template, not a bundle.');
  const original = JSON.parse(await template.file('pass.json').async('string'));
  const records = extract(har);
  // Anchor the template to one real HAR ticket before using its event artwork.
  const anchor = match(original, records);
  const selected = records.filter(r => r.origin === anchor.origin &&
    r.event.seasonCd === anchor.event.seasonCd && r.event.eventCd === anchor.event.eventCd &&
    Date.parse(r.event.eventDt) === Date.parse(anchor.event.eventDt));
  if (selected.length > 50) throw Error('Bulk mode supports up to 50 tickets for one event.');
  const output = [], seen = new Set();
  for (const {seat} of selected) {
    if (seen.has(seat.barcode)) throw Error('Duplicate barcode assigned to different seats.');
    seen.add(seat.barcode);
    const pass = JSON.parse(JSON.stringify(original));
    // Never carry the template seat, admission category or access privileges to other seats.
    pass.eventTicket.auxiliaryFields = ticketFields(seat);
    pass.eventTicket.backFields = [{key:'ticketIdentifier',label:'Ticket Identifier',value:seat.barcode}];
    delete pass.barcode;
    delete pass.barcodes;
    const copy = new JSZip();
    copy.file('pass.json',JSON.stringify(pass));
    for (const [name,entry] of Object.entries(template.files)) {
      if (!entry.dir && /^(icon|logo|strip|background|thumbnail|footer|artwork)(@\dx)?\.png$/i.test(name)) copy.file(name,await entry.async('uint8array'));
    }
    const generated = await generate([await copy.generateAsync({type:'uint8array'})],har,JSZip);
    for (const item of generated) {
      if (isGeneralAdmission(seat)) item.name = `paciolan-GA-${output.length+1}.pkpass`;
      output.push(item);
    }
  }
  return output;
}
root.PaciolanMerger={extract,match,generate,generateBulk};
})(globalThis);
