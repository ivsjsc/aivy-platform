import {strict as assert} from 'node:assert';
import {scryptSync} from 'node:crypto';
import {createApp} from '../supabase/functions/aivy-gateway/app.generated.mjs';
import {createInjectionAdapter,handleHttp} from '../supabase/functions/aivy-gateway/transport.mjs';

const initial='initial-test-pass-123';
const fresh='changed-test-pass-456';
let sent=[];
globalThis.fetch=async(url,init)=>{
  assert.equal(url,'https://api.resend.com/emails');
  sent.push(JSON.parse(init.body));
  return Response.json({id:'mock-mail'});
};
const app=await createApp({
 NODE_ENV:'development',DATABASE_URL:'',AIVY_SKIP_BOOTSTRAP:'false',
 AIVY_BOOTSTRAP_EMAIL:'qa@aivy.local',AIVY_BOOTSTRAP_PASSWORD_HASH:'scrypt$qa-salt$'+scryptSync(initial,'qa-salt',64).toString('hex'),
 AIVY_SESSION_SECRET:'test-only-secret-0000000000000000000',
 AIVY_EMAIL_API_KEY:'mock-key',AIVY_EMAIL_FROM:'Aivy <email@qa.invalid>',
 AIVY_PUBLIC_ORIGIN:'https://aivy-platform.pages.dev',AIVY_ALLOW_REGISTRATION:'true'
});
const adapter=createInjectionAdapter(app);
const request=(path,body,cookie)=>handleHttp(new Request('https://qa.invalid/functions/v1/aivy-gateway'+path,{method:body?'POST':'GET',headers:{...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}:{})},...(body?{body:JSON.stringify(body)}:{})}),adapter);
const login=await request('/v1/auth/login',{email:'qa@aivy.local',password:initial});assert.equal(login.status,200);
const oldCookie=login.headers.get('set-cookie').split(';')[0];
const known=await request('/v1/auth/password/request',{email:'qa@aivy.local'});const missing=await request('/v1/auth/password/request',{email:'unknown@aivy.local'});
assert.equal(known.status,202);assert.equal(missing.status,202);assert.deepEqual(await known.json(),await missing.json());
assert.equal(sent.length,1);
const url=new URL(sent[0].text.match(/https:\/\/\S+/)[0]);assert.equal(url.origin,'https://aivy-platform.pages.dev');assert.equal(url.search,'');
const token=new URLSearchParams(url.hash.slice(1)).get('reset');assert.match(token,/^[A-Za-z0-9_-]{43}$/);
assert.equal((await request('/v1/auth/password/reset',{token:'x'.repeat(43),password:fresh})).status,400);
assert.equal((await request('/v1/auth/password/reset',{token,password:'weak'})).status,400);
const results=await Promise.all([request('/v1/auth/password/reset',{token,password:fresh}),request('/v1/auth/password/reset',{token,password:fresh})]);
assert.deepEqual(results.map(x=>x.status).sort(),[200,400]);
assert.equal((await request('/v1/auth/me',null,oldCookie)).status,401);
assert.equal((await request('/v1/auth/login',{email:'qa@aivy.local',password:initial})).status,401);
assert.equal((await request('/v1/auth/login',{email:'qa@aivy.local',password:fresh})).status,200);
assert.equal((await request('/v1/auth/register',{name:'QA User',email:'new@qa.invalid',password:fresh})).status,400);
assert.equal((await request('/v1/auth/register/request',{email:'new@qa.invalid'})).status,202);
assert.equal(sent.length,2);assert.match(new URL(sent[1].text.match(/https:\/\/\S+/)[0]).hash,/^#verify=/);
await app.close();
console.log('PASS recovery: generic response, verified origin, invalid/weak rejection, one-time race, old session/password revoked, new login, verification gate');
