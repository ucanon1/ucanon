import {createConnection,doc,getDoc,setDoc,updateDoc,onSnapshot,runTransaction,serverTimestamp} from './live-api.js';
import {Timestamp} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js';

export const REMOTE_TTL=8*60*60*1000;
// Background tabs may run timers only once a minute. Keep this in sync with rules.
export const HEARTBEAT_LIMIT=120000;
export const COMMAND_LIMIT=10000;
export const remoteRef=(connection,id)=>doc(connection.db,'remotes',id);
export const validRemoteId=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id||'');
export const freshHost=data=>data?.status==='open'&&data.expiresAt?.toMillis()>Date.now()&&Date.now()-(data.hostSeenAt?.toMillis()||0)<HEARTBEAT_LIMIT;
export function remoteError(error){
  if(error.code==='permission-denied')return '연결 권한이 없거나 만료됐어요. PC에서 새 연결 주소를 만들어 주세요.';
  if(['unavailable','deadline-exceeded'].includes(error.code))return '인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
  return error.message?.startsWith('Firebase')?'연결하지 못했어요. 잠시 후 다시 시도해 주세요.':error.message||'연결하지 못했어요.';
}
export async function claimController(connection,id){
  const user=await connection.ready;
  await runTransaction(connection.db,async tx=>{
    const ref=remoteRef(connection,id),snap=await tx.get(ref);
    if(!snap.exists()||snap.data().status!=='open'||snap.data().expiresAt.toMillis()<=Date.now())throw new Error('연결이 종료됐어요. PC에서 새 연결 주소를 만들어 주세요.');
    const data=snap.data();
    if(data.controllerUid&&data.controllerUid!==user.uid)throw new Error('이미 다른 휴대폰에 연결된 주소예요. PC에서 새 주소를 만들어 주세요.');
    if(!data.controllerUid&&!freshHost(data))throw new Error('PC 진행자 페이지를 열고 리모컨 연결을 다시 확인해 주세요.');
    if(!data.controllerUid)tx.update(ref,{controllerUid:user.uid});
  });
}
export async function sendCommand(connection,id,snapshot,action,extra={}){
  if(!navigator.onLine)throw new Error('인터넷 연결이 끊겼어요. 연결 후 다시 눌러 주세요.');
  const command={id:crypto.randomUUID(),action,revision:snapshot.revision,questionId:snapshot.question?.id||'',teamId:-1,answerId:'',buzzId:'',mode:'',...extra};
  await runTransaction(connection.db,async tx=>{
    const ref=remoteRef(connection,id),snap=await tx.get(ref),data=snap.data();
    if(!data||!freshHost(data))throw new Error('PC 연결을 기다리고 있어요. PC 진행자 페이지를 열어 주세요.');
    if(data.pending)throw new Error('앞선 명령을 처리하고 있어요. 잠시 후 다시 눌러 주세요.');
    if(data.snapshot.revision!==snapshot.revision)throw new Error('PC에서 화면이 바뀌었어요. 현재 화면을 확인한 뒤 다시 눌러 주세요.');
    tx.update(ref,{pending:{...command,createdAt:serverTimestamp()}});
  });
  return command.id;
}
export {createConnection,getDoc,setDoc,updateDoc,onSnapshot,runTransaction,serverTimestamp,Timestamp};
