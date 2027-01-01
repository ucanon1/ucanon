// Stage only the recreation app and its required font for public hosting.
import{mkdir,copyFile,readdir,writeFile,unlink}from'node:fs/promises';
import{fileURLToPath}from'node:url';
import path from'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const destination=path.join(root,'.hosting-public/project/recreation-games');
await mkdir(destination,{recursive:true});
for(const name of ['index.html','join.html','credits.html','sound-review.html','style.css','theme.css','refresh.css','connection-layout.css','far.html','remote.html','remote.css'])await copyFile(path.join(root,name),path.join(destination,name));
await mkdir(path.join(destination,'js'),{recursive:true});
for(const file of await readdir(path.join(root,'js')))if(file.endsWith('.js'))await copyFile(path.join(root,'js',file),path.join(destination,'js',file));
await copyFile(path.join(root,'js/qrcode-generator.LICENSE.txt'),path.join(destination,'js/qrcode-generator.LICENSE.txt'));
for(const dir of ['audio','objects','photos','illustrations','share']){
 await mkdir(path.join(destination,'assets',dir),{recursive:true});
 const files=await readdir(path.join(root,'assets',dir));
 // Remove previously staged assets that have been replaced in the source library.
 for(const file of await readdir(path.join(destination,'assets',dir)))if(/\.(mp3|svg|jpg|jpeg|png|webp)$/i.test(file)&&!files.includes(file))await unlink(path.join(destination,'assets',dir,file));
 for(const file of files)if(/\.(mp3|svg|jpg|jpeg|png|webp)$/i.test(file))await copyFile(path.join(root,'assets',dir,file),path.join(destination,'assets',dir,file));
}
const fonts=path.resolve(root,'../../fonts'),fontDest=path.join(root,'.hosting-public/fonts');await mkdir(path.join(fontDest,'licenses'),{recursive:true});
await copyFile(path.join(root,'assets/illustrations/prompts.json'),path.join(destination,'assets/illustrations/prompts.json'));
await copyFile(path.join(fonts,'pretendard-variable.woff2'),path.join(fontDest,'pretendard-variable.woff2'));
for(const f of await readdir(path.join(fonts,'licenses')))if(/pretendard/i.test(f))await copyFile(path.join(fonts,'licenses',f),path.join(fontDest,'licenses',f));
console.log('Staged only app HTML/CSS/JS, image/audio assets, and the required font.');
