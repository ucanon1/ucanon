// Decode source images off-screen and publish only a fully composed bitmap.
let current=null;
export function clearOverlap(){current?.observer.disconnect();current=null;}
function syncVisibility(record){
  const hidden=record.question.imageHidden===true;
  record.cover.hidden=!hidden;
  record.notice.hidden=hidden||record.ready;
  if(record.canvas){
    record.canvas.hidden=hidden;
    record.canvas.setAttribute('aria-label',record.question.revealed?`겹쳐진 사물: ${record.question.answers.map(a=>a.answer).join(', ')}`:`${record.question.answers.length}개의 사물이 겹쳐진 문제`);
  }
}
function paint(record){
  if(current!==record||!record.board.isConnected||!record.images)return;
  const {width,height}=record.board.getBoundingClientRect();
  if(!width||!height)return;
  const scale=Math.min(devicePixelRatio||1,2,2048/width,2048/height);
  const pixelWidth=Math.round(width*scale),pixelHeight=Math.round(height*scale);
  if(record.canvas?.width===pixelWidth&&record.canvas?.height===pixelHeight)return;
  const canvas=document.createElement('canvas');canvas.className='overlap-composite';
  canvas.width=pixelWidth;canvas.height=pixelHeight;canvas.setAttribute('role','img');
  const ctx=canvas.getContext('2d');ctx.scale(pixelWidth/width,pixelHeight/height);
  record.images.forEach((image,index)=>{
    const layout=record.question.layout[index];
    const angle=layout.rotation*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const x=width*layout.x/100,y=height*layout.y/100;
    const fit=Math.min(width*layout.size/100/image.naturalWidth,height*layout.size/100/image.naturalHeight,
      Math.max(1,2*Math.min(x,width-x)-12)/(image.naturalWidth*c+image.naturalHeight*s),
      Math.max(1,2*Math.min(y,height-y)-12)/(image.naturalWidth*s+image.naturalHeight*c));
    const w=image.naturalWidth*fit,h=image.naturalHeight*fit;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);
    ctx.globalAlpha=.35;ctx.drawImage(image,-w/2,-h/2,w,h);ctx.restore();
  });
  // No partially drawn canvas is ever attached to the document.
  const previous=record.canvas;record.canvas=canvas;record.ready=true;
  syncVisibility(record);
  if(previous)previous.replaceWith(canvas);else record.board.prepend(canvas);
  record.board.removeAttribute('aria-busy');record.board.dataset.state='ready';
}
export function renderOverlap(stage,question,items){
  const key=JSON.stringify([question.id,question.layout,items.map(item=>item?.src)]);
  if(current?.key===key&&current.board.parentNode===stage){current.question=question;syncVisibility(current);return;}
  clearOverlap();
  const board=document.createElement('div');board.className='image-board overlap-board';
  board.dataset.questionId=question.id;board.dataset.state='loading';board.setAttribute('aria-busy','true');
  const notice=document.createElement('p');notice.className='overlap-loading';notice.setAttribute('role','status');notice.textContent='겹친 문제 이미지를 준비하고 있어요…';
  const cover=document.createElement('div');cover.className='overlap-cover';cover.setAttribute('role','status');cover.textContent='이미지를 잠시 숨겼어요';
  board.append(notice,cover);stage.replaceChildren(board);
  const record={key,board,notice,cover,question,ready:false,images:null,canvas:null,observer:null};
  record.observer=new ResizeObserver(()=>{if(!board.isConnected){record.observer.disconnect();return;}paint(record);});
  current=record;record.observer.observe(board);syncVisibility(record);
  Promise.all(items.map(async item=>{
    if(!item)throw new Error('Missing image');
    const image=new Image();image.decoding='async';image.src=item.src;
    // complete/naturalWidth alone do not guarantee that decoding has finished.
    await image.decode();return image;
  })).then(images=>{if(current!==record)return;record.images=images;paint(record);}).catch(()=>{
    if(current!==record||!board.isConnected)return;
    board.dataset.state='error';board.removeAttribute('aria-busy');notice.className='media-error';
    notice.textContent='문제 이미지를 불러오지 못했어요. 새로고침하거나 다음 문제로 넘어가 주세요.';syncVisibility(record);
  });
}
