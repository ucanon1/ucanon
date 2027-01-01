// Local UI fixture: real markup/styles/controllers with an in-memory API.
// The hosting stage excludes tests, including these generated pages.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const base=new URL('../',import.meta.url),out=new URL('./.preview/',import.meta.url);
await mkdir(out,{recursive:true});
const map={imports:{'./js/remote-api.js':'./tests/mobile-api-fixture.js','./js/live-api.js':'./tests/mobile-api-fixture.js'}};
for(const file of ['remote.html','join.html']){
 let html=await readFile(new URL(file,base),'utf8');
 html=html.replace('<head>','<head><base href="../../"><script type="importmap">'+JSON.stringify(map)+'</script>');
 await writeFile(new URL(file,out),html);
}
console.log('Local mobile previews generated under tests/.preview/.');
