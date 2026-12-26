// PLAYWRIGHT_MODULE points to an installed Playwright index.mjs file URL.
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const browser=await chromium.launch();
try{
  const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
  await page.goto(new URL('./share-card.html',import.meta.url).href);
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()));});
  const directory=new URL('../assets/share/',import.meta.url);
  await mkdir(directory,{recursive:true});
  await page.screenshot({path:fileURLToPath(new URL('game-preview-v1.png',directory))});
  console.log('Rendered 1200×630 share image. Use a new filename when changing an already published card.');
}finally{await browser.close();}
