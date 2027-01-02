export function validateSmpUrl(input) {
  const text=String(input??'').trim();
  if (!text || text.length>1000 || /[\s\u0000-\u001f]/u.test(text)) throw Error('Enter a valid SecureMyPass ticket URL.');
  let u; try {u=new URL(text)} catch {throw Error('Enter a valid SecureMyPass ticket URL.')}
  if(u.protocol!=='https:'||u.hostname!=='securemypass.io'||u.port||u.username||u.password||!u.pathname.startsWith('/tickets/')||u.pathname.length<=9)
    throw Error('Only https://securemypass.io/tickets/ links are supported.');
  return text;
}
export function collectSmpLinks(inputs) {
  const used=new Set();
  return inputs.map((value,i)=>{
    let url;try{url=validateSmpUrl(value)}catch(e){throw Error('Ticket '+(i+1)+': '+e.message)}
    const canon=new URL(url);canon.hash='';
    if(used.has(canon.href))throw Error('Ticket '+(i+1)+': duplicate link.');
    used.add(canon.href);return url;
  });
}
