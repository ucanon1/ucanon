// Configure only the dedicated Moyeora project using the existing Firebase CLI login.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {getAccessToken}=require(path.join(__dirname,'../../../jmp/hogwarts/test/node_modules/firebase-tools/lib/auth.js'));
const PROJECT='ucanon-playroom';
async function main(){
  const cfg=JSON.parse(fs.readFileSync(path.join(os.homedir(),'.config/configstore/firebase-tools.json'),'utf8'));
  if(cfg.user?.email!=='pskword@gmail.com')throw new Error('Expected Firebase owner account is not active.');
  const tokens=await getAccessToken(cfg.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);
  async function request(url,method='GET',body){
    const r=await fetch(url,{method,headers:{Authorization:`Bearer ${tokens.access_token}`,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{throw new Error(`${method} ${new URL(url).pathname}: non-JSON response ${r.status}`);}if(!r.ok)throw new Error(`${method} ${new URL(url).pathname}: ${data.error?.status||r.status} ${data.error?.message||''}`);return data;
  }
  for(const service of ['identitytoolkit.googleapis.com','firestore.googleapis.com']){
    await request(`https://serviceusage.googleapis.com/v1/projects/${PROJECT}/services/${service}:enable`,'POST',{});
    console.log('Enabled',service);
  }
  const apps=await request(`https://firebase.googleapis.com/v1beta1/projects/${PROJECT}/webApps`);
  const app=apps.apps?.[0];if(!app)throw new Error('Create the Firebase web app first.');
  const webConfig=await request(`https://firebase.googleapis.com/v1beta1/${app.name}/config`);
  fs.writeFileSync(path.join(__dirname,'../js/firebase-config.js'),'// Public Firebase web configuration; access is controlled by firestore.rules.\nexport const firebaseConfig = '+JSON.stringify(webConfig,null,2)+';\nexport const ADMIN_EMAIL = "pskword@gmail.com";\n');
  console.log('Saved public web configuration.');
  if(process.argv.includes("--config-only"))return;
  const configUrl=`https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/config`;
  let current;
  try{current=await request(configUrl);}catch(error){
    if(!error.message.includes('NOT_FOUND')&&!error.message.includes('CONFIGURATION_NOT_FOUND'))throw error;
    throw new Error('Initialize the free Firebase Auth providers with: firebase deploy --only auth --project ucanon-playroom');
  }
  const domains=[...new Set([...(current.authorizedDomains||[]),'localhost','127.0.0.1','ucanon.com','pskword.github.io',`${PROJECT}.firebaseapp.com`,`${PROJECT}.web.app`])];
  await request(configUrl+'?updateMask=signIn.anonymous.enabled,authorizedDomains','PATCH',{signIn:{anonymous:{enabled:true}},authorizedDomains:domains});
  console.log('Anonymous authentication enabled; authorized domains configured.');
  console.log('Hosts and participants use separate anonymous Firebase sessions. Room ownership is enforced by security rules.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
