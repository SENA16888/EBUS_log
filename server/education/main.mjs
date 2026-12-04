import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {openStore} from './store.mjs';
import {handler,readSession,signSession} from './api.mjs';
import {actors as pilotActors,seedPilot} from './pilot.mjs';
import {verifiedActor} from './identity.mjs';
import {extendedApi} from './programs.mjs';
const pilot=process.argv.includes('--pilot');
const file=process.env.EDU_DB;
if(!file && !pilot)throw Error('Cần EDU_DB');
if(pilot && file)throw Error('Pilot dùng DB riêng trong bộ nhớ');
const store=openStore(file || ':memory:');
const actors=pilot?pilotActors:JSON.parse(readFileSync(process.env.EDU_ACTORS_FILE,'utf8'));
const secret=pilot?randomBytes(40).toString('hex'):process.env.EDU_SESSION_SECRET;
if(!secret || secret.length<32)throw Error('Cần khóa phiên riêng của máy chủ');
if(pilot)seedPilot(store);
const identity=!pilot && process.env.EDU_IDP_PUBLIC_KEY_FILE ? {
  publicKey:readFileSync(process.env.EDU_IDP_PUBLIC_KEY_FILE,'utf8'),issuer:process.env.EDU_IDP_ISSUER,audience:process.env.EDU_IDP_AUDIENCE
}:null;
const api=handler(store,{authenticate:req=>{
  const authorization=req.headers.authorization;
  if(authorization)return verifiedActor(authorization.replace(/^Bearer /,''),identity,actors);
  return readSession(req.headers.cookie,secret,actors);
},extra:extendedApi});
const port=Number(process.env.EDU_PORT || 4317);
if(pilot){
  const {createServer:createVite}=await import('vite');
  const cohort=process.argv.includes('--cohort-member')?'pilot-editor':process.argv.includes('--cohort-other')?'other-fixture':'';
  const vite=await createVite({configFile:false,envDir:false,root:process.cwd(),
    resolve:{alias:[{find:/^.*\/services\/firebaseService$/,replacement:resolve('tests/fixtures/education-offline-firebase.mjs')}]},
    define:{...(cohort?{'import.meta.env.VITE_EDUCATION_TARGET':'"production"','import.meta.env.VITE_EDUCATION_COHORT':JSON.stringify(cohort)}:{}),'import.meta.env.VITE_EDUCATION_V2':JSON.stringify(process.argv.includes('--legacy')?'false':'true'),'process.env.API_KEY':'""','process.env.GEMINI_API_KEY':'""'},
    server:{middlewareMode:true,hmr:false,fs:{strict:true}},appType:'custom'});
  const server=createServer((req,res)=>{
    if(!['localhost','127.0.0.1'].some(host=>req.headers.host===host+':'+port)){res.writeHead(403);return res.end();}
    if(req.url.startsWith('/api/education/'))return api(req,res);
    if(req.url==='/app-pilot'){
      res.setHeader('Set-Cookie','edu_session='+signSession('pilot-editor',secret)+'; HttpOnly; SameSite=Strict; Path=/');
      res.setHeader('Content-Type','text/html; charset=utf-8');
      return res.end('<html lang="vi"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script>localStorage.setItem("ebus_current_user","pilot-editor")</script><script type="module" src="/index.tsx"></script></html>');
    }
    if(req.url.startsWith('/pilot/')){
      const actor=actors.find(a=>a.id===req.url.slice(7));
      if(!actor){res.writeHead(404);return res.end();}
      res.setHeader('Set-Cookie','edu_session='+signSession(actor.id,secret)+'; HttpOnly; SameSite=Strict; Path=/');
      res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<html lang="vi"><meta name="viewport" content="width=device-width, initial-scale=1"><div id="root"></div><script type="module" src="/components/education/pilot.tsx"></script></html>');
    }
    vite.middlewares(req,res);
  });
  server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/pilot/pilot-editor'));
}else createServer(api).listen(port,'127.0.0.1');
