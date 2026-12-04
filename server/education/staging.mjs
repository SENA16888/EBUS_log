import {getApps, initializeApp, applicationDefault,cert} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {handler} from './api.mjs';
import {extendedApi} from './programs.mjs';
import {staffIdentity} from './firebase-identity.mjs';
import {runFirestore} from './firestore.mjs';

import {releaseConfig,allowsAccount,pilotRoute} from './release.mjs';
import {fail} from './domain.mjs';
import {requireRight} from './workflow.mjs';

export default async function staging(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  const config=releaseConfig(process.env);
  if(!config){res.statusCode=404;return res.end();}
  try{
    const projectId=config.project,name='education-'+config.target;
    let app=getApps().find(a=>a.name===name);
    if(!app){
      const key=process.env.EDU_SERVICE_ACCOUNT_JSON && JSON.parse(process.env.EDU_SERVICE_ACCOUNT_JSON);
      if(key && key.project_id!==projectId)throw Error('Sai project của service account');
      app=initializeApp({projectId,credential:key?cert(key):applicationDefault()},name);
    }
    return await pilotHandler(config,getAuth(app),getFirestore(app))(req,res);
  }catch{res.statusCode=503;return res.end(JSON.stringify({error:'Dịch vụ Nội dung GD chưa sẵn sàng.'}));}
}

export function pilotHandler(config,auth,db,observeReads){
  const bindings=JSON.parse(config.bindings || '[]');
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    const path=new URL(req.url,'http://localhost').pathname;
    const prefix='/api/education/';
    if(!path.startsWith(prefix) || !pilotRoute(path.slice(prefix.length))){res.statusCode=404;return res.end();}
    return handler(null,{
      authenticate:async req=>{
        const actor=await staffIdentity(req.headers.authorization,auth,bindings);
        if(!actor || !allowsAccount(config,actor.id) || actor.machine)fail('Tài khoản ngoài nhóm nghiệm thu',actor?403:401);
        const selected=req.headers['x-ebus-account'];
        if(actor && selected && selected!==actor.id)throw Object.assign(Error('Danh tính khác tài khoản EBUS đang mở.'),{status:403});
        return actor;
      },
      run:async(actor,work)=>{
        const metrics=observeReads?{}:null;
        const result=await runFirestore(db,actor,work,req.method==='GET',metrics);
        if(observeReads)observeReads(metrics);
        return result;
      },
      extra:async context=>{
        if(context.path==='workspace' && req.method==='GET'){
          const {actor,store}=context;
          requireRight(actor,'view');
          return {accountId:actor.id,inventory:store.all('inventory'),packages:store.all('package'),
            learningTracks:store.all('track').map(t=>({...t,title:t.name}))};
        }
        return extendedApi(context);
      }
    })(req,res);
  };
}
