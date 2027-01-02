import fs from 'node:fs';
const read=f=>fs.readFileSync(f,'utf8');
const core=(read('smp-core.js')+'\n'+read('smp-original-core.js')).replace(/^import .*;$/gm,'').replace(/^export /gm,'');
const script=read('node_modules/jszip/dist/jszip.min.js')+'\n;(()=>{\n'+core+'\nconst captureSource='+JSON.stringify(read('smp-capture.js'))+';\n'+read('smp-original.js')+'\n})();';
fs.writeFileSync('smp-original.html',read('smp-original.template.html').replace('<!--bundle-->',()=>'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>'));
