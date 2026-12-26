import qrcode from './qrcode-generator.js';

const rendered=new WeakMap();
const SVG='http://www.w3.org/2000/svg';
export function renderConnectionQr(container,value,label='스마트폰으로 연결하기'){
  if(!container)return;
  if(!value){container.hidden=true;container.replaceChildren();rendered.delete(container);return;}
  if(rendered.get(container)===value)return;
  try{
    const url=new URL(value);
    if(!['http:','https:'].includes(url.protocol)||url.href.length>1800)throw new Error('Invalid connection URL');
    const code=qrcode(0,'M');code.addData(url.href,'Byte');code.make();
    const count=code.getModuleCount(),margin=4,size=count+margin*2;
    const svg=document.createElementNS(SVG,'svg');
    svg.setAttribute('viewBox',`0 0 ${size} ${size}`);svg.setAttribute('width','260');svg.setAttribute('height','260');
    svg.setAttribute('role','img');svg.setAttribute('aria-label',`${label} QR코드`);svg.setAttribute('shape-rendering','crispEdges');
    const background=document.createElementNS(SVG,'rect');background.setAttribute('width',String(size));background.setAttribute('height',String(size));background.setAttribute('fill','#fff');
    const squares=[];
    for(let row=0;row<count;row++)for(let col=0;col<count;col++)if(code.isDark(row,col))squares.push(`M${col+margin} ${row+margin}h1v1h-1z`);
    const path=document.createElementNS(SVG,'path');path.setAttribute('d',squares.join(''));path.setAttribute('fill','#000');
    svg.append(background,path);
    const caption=document.createElement('figcaption');caption.textContent=label;
    container.replaceChildren(svg,caption);container.hidden=false;rendered.set(container,value);
  }catch{
    container.hidden=true;container.replaceChildren();rendered.delete(container);
  }
}
