import {createConnection,remoteRef,validRemoteId,getDoc,setDoc,onSnapshot,runTransaction,serverTimestamp,Timestamp,REMOTE_TTL,COMMAND_LIMIT,remoteError} from './remote-api.js';
import {renderConnectionQr} from './qr-code.js';
const KEY='moyeora.host-remote.v1';
const $=id=>document.getElementById(id);
export async function initHostRemote({getSnapshot,execute,toast}){
  if(!$('remoteDialog'))return;
  const hostId=crypto.randomUUID();
  let connection=null;
  async function connect(){connection??=createConnection('remote-host');await connection.ready;}
  let id=null,stop=null,remote=null,confirmedRemote=null,processing=false,queue=Promise.resolve(),lastSignature='',queuedPublish=null,publishing=false,listenerFailed=false,restoring=false,saved=null;
  const status=message=>$('remoteConnectionStatus').textContent=message;
  const saveId=value=>{try{value?localStorage.setItem(KEY,value):localStorage.removeItem(KEY);}catch{}};
  async function write(patch,target=id,commandId=null){
    if(!target)return;
    return runTransaction(connection.db,async tx=>{
      const ref=remoteRef(connection,target),snap=await tx.get(ref);
      if(!snap.exists()||snap.data().hostId!==hostId||snap.data().status!=='open')return;
      if(commandId&&snap.data().pending?.id!==commandId)return;
      tx.update(ref,patch);
    });
  }
  function publish(force=false){
    if(!id||remote?.hostId!==hostId||remote?.status!=='open'||!navigator.onLine)return;
    const snapshot=getSnapshot(),signature=JSON.stringify(snapshot);
    if(!force&&signature===lastSignature)return;
    lastSignature=signature;queuedPublish={target:id};
    if(publishing)return;
    publishing=true;
    queue=(async()=>{
      try{
        while(queuedPublish){const {target}=queuedPublish;queuedPublish=null;await write({snapshot:getSnapshot(),hostSeenAt:serverTimestamp()},target);}
      }catch(error){lastSignature='';queuedPublish=null;status(remoteError(error));}
      finally{publishing=false;}
    })();
  }
  function render(){
    const open=remote?.status==='open'&&remote.hostId===hostId&&remote.expiresAt.toMillis()>Date.now();
    $('remoteShare').hidden=!open;$('stopRemoteButton').hidden=!open;$('createRemoteButton').textContent=open?'새 연결 주소 만들기':'리모컨 연결 만들기';
    if(!open){renderConnectionQr($('remoteQr'),'');status(remote?.hostId&&remote.hostId!==hostId?'다른 진행자 창에서 연결을 이어받았어요.':'스마트폰으로 문제와 점수를 조작할 수 있어요.');return;}
    const url=new URL('./remote.html',location.href);url.search=connection.emulator?'?emulator=1':'';url.hash=id;
    if(['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&!connection.emulator){url.protocol='https:';url.host='ucanon-playroom.web.app';url.port='';url.pathname='/project/recreation-games/remote.html';}
    $('remoteUrl').value=url.href;
    renderConnectionQr($('remoteQr'),url.href,'사회자의 스마트폰 카메라로 스캔하세요');
    status(!navigator.onLine?'인터넷 연결이 끊겼어요. 다시 연결될 때까지 리모컨을 사용할 수 없어요.':remote.controllerUid?'휴대폰이 연결됐어요. 이 PC 창을 계속 열어 두세요.':'연결 주소를 스마트폰에서 열고 ‘이 휴대폰 연결’을 눌러 주세요.');
  }
  async function processCommand(data){
    const command=data.pending;
    if(!command||processing||data.hostId!==hostId||data.status!=='open'||!navigator.onLine)return;
    processing=true;const target=id;
    let message='반영했어요.',ok=true;
    try{
      if(data.expiresAt.toMillis()<=Date.now())throw new Error('리모컨 연결이 만료됐어요. PC에서 새 연결 주소를 만들어 주세요.');
      if(Date.now()-command.createdAt.toMillis()>COMMAND_LIMIT)throw new Error('명령 대기 시간이 지났어요. 현재 화면에서 다시 눌러 주세요.');
      await execute(command);
    }catch(error){ok=false;message=error.message||'명령을 처리하지 못했어요.';}
    try{
      await queue;
      await write({pending:null,ack:{id:command.id,ok,message},snapshot:getSnapshot(),hostSeenAt:serverTimestamp()},target,command.id);
    }catch(error){status(remoteError(error));}
    finally{
      processing=false;
      // The next server command can arrive before the previous write resolves.
      // Drain that notification instead of waiting for the next heartbeat.
      if(id===target&&confirmedRemote?.pending&&confirmedRemote.pending.id!==command.id)processCommand(confirmedRemote);
    }
  }
  async function attach(target){
    await connect();
    const ref=remoteRef(connection,target),snap=await getDoc(ref);
    if(!snap.exists()||snap.data().ownerUid!==connection.auth.currentUser.uid||snap.data().status!=='open'||snap.data().expiresAt.toMillis()<=Date.now())throw new Error('지난 연결이 종료됐어요. 새 연결 주소를 만들어 주세요.');
    await runTransaction(connection.db,async tx=>{
      const current=await tx.get(ref);
      if(current.data()?.status!=='open')throw new Error('종료된 연결이에요.');
      const pending=current.data().pending;
      const ack=pending?{id:pending.id,ok:false,message:'PC가 다시 연결됐어요. 현재 화면을 확인하고 다시 눌러 주세요.'}:current.data().ack;
      tx.update(ref,{hostId,snapshot:getSnapshot(),hostSeenAt:serverTimestamp(),pending:null,ack});
    });
    id=target;saveId(id);lastSignature='';subscribe(target);
  }
  function subscribe(target){
    stop?.();confirmedRemote=null;listenerFailed=false;
    stop=onSnapshot(remoteRef(connection,target),{includeMetadataChanges:true},snapshot=>{
      if(id!==target)return;
      if(!snapshot.exists())return;
      remote=snapshot.data();render();
      if(!snapshot.metadata.fromCache&&!snapshot.metadata.hasPendingWrites){confirmedRemote=remote;processCommand(remote);}
    },error=>{listenerFailed=true;confirmedRemote=null;status(remoteError(error));});
  }
  async function restore(){
    if(restoring||!validRemoteId(saved))return;
    restoring=true;$('createRemoteButton').disabled=true;
    try{await attach(saved);}catch(error){status(remoteError(error));}
    finally{restoring=false;$('createRemoteButton').disabled=false;}
  }
  $('createRemoteButton').onclick=async()=>{
    $('createRemoteButton').disabled=true;
    try{
      await connect();
      if(id)await write({status:'closed',pending:null});
      const target=crypto.randomUUID();
      await setDoc(remoteRef(connection,target),{ownerUid:connection.auth.currentUser.uid,controllerUid:'',hostId,status:'open',createdAt:serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+REMOTE_TTL),hostSeenAt:serverTimestamp(),snapshot:getSnapshot(),pending:null,ack:null});
      await attach(target);toast('스마트폰에서 연결 주소를 열어 주세요.');
    }catch(error){status(remoteError(error));}finally{$('createRemoteButton').disabled=false;}
  };
  $('stopRemoteButton').onclick=async()=>{
    try{await write({status:'closed',pending:null});saveId(null);toast('리모컨 연결을 종료했어요.');}catch(error){status(remoteError(error));}
  };
  $('copyRemoteLink').onclick=async()=>{try{await navigator.clipboard.writeText($('remoteUrl').value);toast('리모컨 주소를 복사했어요. 스마트폰으로 보내 주세요.');}catch{$('remoteUrl').select();toast('선택된 주소를 복사해 주세요.');}};
  window.addEventListener('playroom-state',()=>publish());
  window.addEventListener('playroom-remote-state',()=>publish());
  function recover(){
    if(!navigator.onLine)return;
    if(!id){restore();return;}
    if(listenerFailed)subscribe(id);
    render();publish(true);if(confirmedRemote)processCommand(confirmedRemote);
  }
  window.addEventListener('online',recover);window.addEventListener('offline',render);
  window.addEventListener('focus',recover);window.addEventListener('pageshow',recover);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)recover();});
  setInterval(()=>{if(remote?.expiresAt?.toMillis()<=Date.now()){render();return;}publish(true);},15000);
  $('createRemoteButton').disabled=false;
  try{saved=localStorage.getItem(KEY);}catch{}
  if(validRemoteId(saved))await restore();else status('‘리모컨 연결 만들기’를 누르면 전용 주소가 생겨요.');
}
