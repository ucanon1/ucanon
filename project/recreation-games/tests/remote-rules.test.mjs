// REST-only integration tests. Requires the demo-moyeora Auth/Firestore emulators.
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const root='http://127.0.0.1:8187/v1/projects/demo-moyeora/databases/(default)/documents';
const string=stringValue=>({stringValue}),time=ms=>({timestampValue:new Date(ms).toISOString()}),nil={nullValue:null};
const map=fields=>({mapValue:{fields}});
async function account(){const response=await fetch('http://127.0.0.1:9197/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});assert.equal(response.status,200);return response.json();}
async function commit(user,write){return fetch(root+':commit',{method:'POST',headers:{Authorization:`Bearer ${user.idToken}`,'Content-Type':'application/json'},body:JSON.stringify({writes:[write]})});}
test('remote rules allow throttled heartbeats but reject stale commands and unauthorized control',async()=>{
  const owner=await account(),phone=await account(),stranger=await account(),id=randomUUID();
  const name=`projects/demo-moyeora/databases/(default)/documents/remotes/${id}`;
  const patch=(fields,transforms=[])=>({update:{name,fields},updateMask:{fieldPaths:Object.keys(fields)},updateTransforms:transforms.map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))});
  const send=(user,write,expected)=>commit(user,write).then(async response=>assert.equal(response.status,expected,await response.text()));
  const command=(revision='r1',teamId=9)=>patch({pending:map({id:string(randomUUID()),action:string('adjustUp'),revision:string(revision),questionId:string('q1'),teamId:{integerValue:String(teamId)},answerId:string(''),mode:string('')})},['pending.createdAt']);
  try{
    await send(owner,{update:{name,fields:{ownerUid:string(owner.localId),controllerUid:string(''),hostId:string('host'),status:string('open'),expiresAt:time(Date.now()+3600000),snapshot:map({revision:string('r1'),questionId:string('q1')}),pending:nil,ack:nil}},updateTransforms:['createdAt','hostSeenAt'].map(fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'}))},200);
    await send(phone,patch({controllerUid:string(phone.localId)}),200);
    await send(owner,patch({hostSeenAt:time(Date.now()-70000)}),200);
    await send(phone,command(),200);
    await send(phone,command(),403);
    await send(owner,patch({pending:nil,hostSeenAt:time(Date.now()-121000)}),200);
    await send(phone,command(),403);
    await send(owner,patch({hostSeenAt:time(Date.now())}),200);
    await send(phone,command('old'),403);
    await send(phone,command('r1',10),403);
    await send(stranger,command(),403);
    await send(phone,patch({snapshot:map({revision:string('fake'),questionId:string('q1')})}),403);
    await send(phone,command(),200);
    await send(owner,patch({pending:nil}),200);
    const verdict=(action,buzzId)=>{const write=command();write.update.fields.pending.mapValue.fields.action=string(action);if(buzzId!==undefined)write.update.fields.pending.mapValue.fields.buzzId=string(buzzId);return write;};
    await send(phone,verdict('buzzCorrect'),403);
    await send(phone,verdict('buzzWrong',''),403);
    await send(phone,verdict('buzzCorrect','x'.repeat(161)),403);
    await send(stranger,verdict('buzzCorrect','q1:u1'),403);
    await send(phone,verdict('buzzCorrect','q1:u1'),200);
    await send(owner,patch({pending:nil}),200);
    await send(phone,verdict('buzzWrong','q1:u2'),200);
  }finally{await commit(owner,{delete:name});}
});
