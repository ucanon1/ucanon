import {readState} from './core.js';

const PROTOCOL='moyeora-audience-v1';

// Direct popup messages work even when localStorage is blocked or its events
// are missed. Only the same-origin opener and its audience windows may connect.
export function createAudienceSync({audience,getState,onState}) {
  const viewers=new Set(),parent=audience?window.opener:null;
  let lastContact=0,lastSnapshot=null;
  function send(target,message){
    try{if(!target||target.closed)return false;target.postMessage({protocol:PROTOCOL,...message},location.origin);return true;}catch{return false;}
  }
  function publish(){
    if(audience)return;
    const state=getState();
    for(const viewer of viewers)if(!send(viewer,{type:'state',state}))viewers.delete(viewer);
  }
  function request(){if(audience)send(parent,{type:'request'});}
  function isAudienceChild(source){
    try{return source&&source!==window&&source.opener===window&&new URL(source.location.href).searchParams.get('display')==='1';}catch{return false;}
  }
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin||event.data?.protocol!==PROTOCOL)return;
    if(audience){
      if(event.source!==parent||!parent||event.data.type!=='state')return;
      let serialized,next;
      try{serialized=JSON.stringify(event.data.state);next=readState(serialized);}catch{return;}
      if(!next)return;
      lastContact=Date.now();
      if(serialized===lastSnapshot)return;
      lastSnapshot=serialized;onState(next);
    }else if(event.data.type==='request'&&isAudienceChild(event.source)){
      viewers.add(event.source);send(event.source,{type:'state',state:getState()});
    }
  });
  if(audience){
    window.addEventListener('pageshow',request);
    window.addEventListener('focus',request);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)request();});
    setInterval(request,2000);
    request();
  }
  return {
    attach(viewer){if(!audience&&viewer){viewers.add(viewer);publish();}},
    publish,
    hasDirectHost:()=>!!parent&&!parent.closed&&Date.now()-lastContact<10000,
  };
}
