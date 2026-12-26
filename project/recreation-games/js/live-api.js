import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js';
import { getAuth, signInAnonymously, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js';
import { getFirestore, connectFirestoreEmulator, doc, collection, getDoc, setDoc, updateDoc, runTransaction, serverTimestamp, onSnapshot, query, orderBy, limit } from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const emulator=['localhost','127.0.0.1'].includes(location.hostname)&&new URLSearchParams(location.search).get('emulator')==='1';
export function createConnection(role){
  const app=initializeApp(emulator?{...firebaseConfig,projectId:'demo-moyeora',apiKey:'demo-key'}:firebaseConfig,`moyeora-${role}`);
  const auth=getAuth(app),db=getFirestore(app);
  if(emulator){connectAuthEmulator(auth,'http://127.0.0.1:9197',{disableWarnings:true});connectFirestoreEmulator(db,'127.0.0.1',8187);}
  const ready=(async()=>{await auth.authStateReady();if(!auth.currentUser)await signInAnonymously(auth);return auth.currentUser;})();
  return{auth,db,ready,emulator};
}
export function roomRef(connection,code){return doc(connection.db,'rooms',code);}
export const memberRef=(connection,code,uid)=>doc(connection.db,'rooms',code,'members',uid);
export const buzzRef=(connection,code,roundId,uid)=>doc(connection.db,'rooms',code,'rounds',roundId,'buzzes',uid);
export const cleanCode=value=>value.trim().toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,6);
export function randomRoomCode(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>alphabet[n%alphabet.length]).join('');}
export function roomTeams(state){return state.teams.map(({id,name,score})=>({id,name,score}));}
export async function createRoom(connection,state){
  const user=await connection.ready;
  for(let attempt=0;attempt<5;attempt++){
    const code=randomRoomCode();
    try{
      await runTransaction(connection.db,async transaction=>{
        const ref=roomRef(connection,code),snapshot=await transaction.get(ref);
        if(snapshot.exists())throw new Error('code-collision');
        transaction.set(ref,{ownerUid:user.uid,teams:roomTeams(state),teamIds:state.teams.map(t=>t.id),status:'open',roundId:state.active&&state.question?state.question.id:'waiting',round:state.round,mode:state.mode,theme:state.settings.theme,accepting:!!(state.active&&state.question&&!state.question.revealed),createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
      });return code;
    }catch(error){if(error.message!=='code-collision')throw error;}
  }throw new Error('새 방 코드를 만들지 못했어요.');
}
export async function registerMember(connection,code,name,teamId){
  const user=await connection.ready;
  await runTransaction(connection.db,async transaction=>{
    const room=await transaction.get(roomRef(connection,code));
    if(!room.exists()||room.data().status!=='open')throw new Error('참가할 수 없는 방이에요. 방 코드를 확인해 주세요.');
    if(!room.data().teamIds.includes(teamId))throw new Error('팀을 다시 선택해 주세요.');
    const ref=memberRef(connection,code,user.uid),existing=await transaction.get(ref);
    transaction.set(ref,{uid:user.uid,name,teamId,createdAt:existing.exists()?existing.data().createdAt:serverTimestamp(),lastSeenAt:serverTimestamp()});
  });return user.uid;
}
export async function sendBuzz(connection,code,roundId){
  if(!navigator.onLine)throw new Error('인터넷 연결을 확인한 뒤 눌러 주세요.');
  const user=await connection.ready;
  await runTransaction(connection.db,async transaction=>{
    const room=await transaction.get(roomRef(connection,code));
    if(!room.exists()||room.data().status!=='open'||!room.data().accepting||room.data().roundId!==roundId)throw new Error('지금은 버튼 접수 시간이 아니에요. 다음 문제를 기다려 주세요.');
    const member=await transaction.get(memberRef(connection,code,user.uid));
    if(!member.exists()||!room.data().teamIds.includes(member.data().teamId))throw new Error('먼저 이름과 팀을 등록해 주세요.');
    const ref=buzzRef(connection,code,roundId,user.uid),existing=await transaction.get(ref);
    if(existing.exists())throw new Error('이미 접수됐어요! 진행자를 기다려 주세요.');
    transaction.set(ref,{uid:user.uid,name:member.data().name,teamId:member.data().teamId,createdAt:serverTimestamp()});
  });
}
export function watchRoom(connection,code,next,error){return onSnapshot(roomRef(connection,code),{includeMetadataChanges:true},next,error);}
export function watchMembers(connection,code,next,error){return onSnapshot(query(collection(connection.db,'rooms',code,'members'),orderBy('createdAt')),next,error);}
export function watchBuzzes(connection,code,roundId,next,error){return onSnapshot(query(collection(connection.db,'rooms',code,'rounds',roundId,'buzzes'),orderBy('createdAt'),limit(50)),next,error);}
export{getDoc,setDoc,updateDoc,serverTimestamp,onSnapshot,doc,runTransaction};
