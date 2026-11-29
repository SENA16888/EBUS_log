import {getApps, initializeApp, applicationDefault} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {handler} from './api.mjs';
import {extendedApi} from './programs.mjs';
import {staffIdentity} from './firebase-identity.mjs';
import {runFirestore} from './firestore.mjs';

export function stagingEnabled(env) {
  return env.EDU_STAGING_API==='true' && env.VERCEL_ENV!=='production' &&
    /^(?:demo-[a-z0-9-]+|[a-z0-9-]+-staging)$/.test(env.EDU_STAGING_PROJECT_ID || '') &&
    !env.FIREBASE_AUTH_EMULATOR_HOST;
}

export default async function staging(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  if(!stagingEnabled(process.env)){res.statusCode=404;return res.end();}
  try{
    const projectId=process.env.EDU_STAGING_PROJECT_ID;
    const app=getApps().find(a=>a.name==='education-staging') ||
      initializeApp({projectId,credential:applicationDefault()},'education-staging');
    const db=getFirestore(app);
    const bindings=JSON.parse(process.env.EDU_STAGING_BINDINGS || '[]');
    return await handler(null,{
      authenticate:async req=>{
        const actor=await staffIdentity(req.headers.authorization,getAuth(app),bindings);
        const selected=req.headers['x-ebus-account'];
        if(actor && selected && selected!==actor.id)throw Object.assign(Error('Danh tính khác tài khoản EBUS đang mở.'),{status:403});
        return actor;
      },
      run:(actor,work)=>runFirestore(db,actor,work,req.method==='GET'),
      extra:extendedApi
    })(req,res);
  }catch{res.statusCode=503;return res.end(JSON.stringify({error:'Dịch vụ staging chưa sẵn sàng.'}));}
}
