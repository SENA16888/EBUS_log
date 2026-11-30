import {applicationDefault,initializeApp} from 'firebase-admin/app';
import {stagingProject} from '../server/education/release.mjs';

export function stagingApp(project,env=process.env){
  if(!stagingProject(project) || project!==env.EDU_STAGING_PROJECT_ID ||
     !env.EDU_PRODUCTION_PROJECT_ID || env.EDU_PRODUCTION_PROJECT_ID===project || env.VERCEL_ENV==='production')
    throw Error('Cần khai báo và đối chiếu hai project staging/production riêng biệt.');
  if(env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST || project.startsWith('demo-')){
    if(!project.startsWith('demo-') || env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:14319' ||
       (env.FIREBASE_AUTH_EMULATOR_HOST && env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:14320'))throw Error('Sai đích emulator.');
    return initializeApp({projectId:project});
  }
  return initializeApp({projectId:project,credential:applicationDefault()});
}
