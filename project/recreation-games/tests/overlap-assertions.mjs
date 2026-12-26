import assert from 'node:assert/strict';
export async function assertSameOverlap(host,viewer){
  const snapshots=[],dimensions=[];
  for(const page of [host,viewer]){
    const board=page.locator('.overlap-board');
    const oldStyle=await board.getAttribute('style');
    await board.evaluate(el=>el.style.cssText='width:360px!important;height:240px!important;flex:none!important');
    await page.waitForFunction(()=>{const c=document.querySelector('.overlap-composite');return c?.width===360&&c.height===240;});
    dimensions.push(await board.evaluate(el=>({w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height,id:el.dataset.questionId})));
    snapshots.push(await page.locator('.overlap-composite').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data)));
    await board.evaluate((el,style)=>style===null?el.removeAttribute('style'):el.setAttribute('style',style),oldStyle);
  }
  assert.equal(dimensions[0].id,dimensions[1].id);
  const error=snapshots[0].reduce((sum,value,i)=>sum+Math.abs(value-snapshots[1][i]),0)/snapshots[0].length;
  assert.ok(error<.5,'host and audience composition must match (mean channel error '+error+')');
}
