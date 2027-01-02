import fs from 'node:fs';
import {createRequire} from 'node:module';
const read=f=>fs.readFileSync(f,'utf8');
const mods=new Map();
function bundle(path){
  if(mods.has(path)) return mods.get(path).id;
  const mod={id:mods.size};
  mods.set(path,mod);
  const resolve=createRequire(path).resolve;
  mod.body=read(path).replace(/require\(['"]([^'"]+)['"]\)/g,(_,name)=>'load('+bundle(resolve(name))+')');
  return mod.id;
}
bundle(createRequire(import.meta.url).resolve('qrcode/lib/core/qrcode.js'));
const code=read('node_modules/jszip/dist/jszip.min.js')+'\n;/*'+read('node_modules/qrcode/license')+'*/\n'+
'(()=>{const factories=['+[...mods.values()].map(m=>'function(module,exports,load){\n'+m.body+'\n}').join(',')+
'];const cache=[];function load(i){if(!cache[i]){const m=cache[i]={exports:{}};factories[i](m,m.exports,load)}return cache[i].exports}const qr=load(0);\n'+read('smp-core.js').replace(/^export /gm,'')+'\n'+read('smp.js')+'\n})();';
fs.writeFileSync('smp.html',read('smp.template.html').replace('<!--bundle-->',()=>'<script>'+code.replace(/<\/script/gi,'<\\/script')+'</script>'));
