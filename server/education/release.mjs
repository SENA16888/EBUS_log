import {inEducationCohort} from '../../services/education/cohort.mjs';

export const stagingProject=id=>/^(?:demo-[a-z0-9-]+|[a-z0-9-]+-staging)$/.test(id || '');
export function releaseConfig(env){
  const target=env.VITE_EDUCATION_TARGET;
  if(env.FIREBASE_AUTH_EMULATOR_HOST || env.FIRESTORE_EMULATOR_HOST || env.VITE_EDUCATION_STAFF_AUTH!=='true' || env.VITE_EDUCATION_V2!=='true')return null;
  const project=env.VITE_FIREBASE_PROJECT_ID;
  if(target==='staging' && env.VERCEL_ENV==='preview' && env.EDU_STAGING_API==='true' &&
     env.EDU_PRODUCTION_PROJECT_ID && project===env.EDU_STAGING_PROJECT_ID && stagingProject(project) && project!==env.EDU_PRODUCTION_PROJECT_ID)
    return {target,project,bindings:env.EDU_STAGING_BINDINGS};
  if(target==='production' && env.VERCEL_ENV==='production' && env.EDU_PRODUCTION_API==='true' &&
     project && !stagingProject(project) && project===env.EDU_PRODUCTION_PROJECT_ID && project!==env.EDU_STAGING_PROJECT_ID)
    return {target,project,bindings:env.EDU_PRODUCTION_BINDINGS,cohort:env.VITE_EDUCATION_COHORT};
  return null;
}
export function allowsAccount(config,id){
  return config.target==='staging' || inEducationCohort(id,config.cohort);
}

// Outbound publishing remains closed throughout the pilot, including the
// limited production cohort until a separate distribution release is reviewed.
export function pilotRoute(path){
  return !['distribution','usage','published'].includes(path.split('/')[0]);
}

export function validateBuild(env){
  const target=env.VITE_EDUCATION_TARGET;
  const requested=env.VITE_EDUCATION_V2==='true';
  if(env.VERCEL_ENV==='preview' && !target){
    const project=env.VITE_FIREBASE_PROJECT_ID;
    if(env.EDU_STAGING_API==='true' || env.EDU_STAGING_PROJECT_ID || !stagingProject(project) ||
       env.VITE_FIREBASE_AUTH_DOMAIN!==project+'.firebaseapp.com' ||
       ![project+'.appspot.com',project+'.firebasestorage.app'].includes(env.VITE_FIREBASE_STORAGE_BUCKET))
      throw Error('Preview cần đích Firebase riêng. Bản nghiệm thu yêu cầu VITE_EDUCATION_TARGET=staging.');
  }
  const cloud=env.VERCEL_ENV==='production' || env.VERCEL_ENV==='preview';
  if(!target && !(cloud && requested) && env.VITE_EDUCATION_STAFF_AUTH!=='true')return;
  const project=env.VITE_FIREBASE_PROJECT_ID;
  if(!['staging','production'].includes(target) || !requested || env.VITE_EDUCATION_STAFF_AUTH!=='true' ||
     !project || env.VITE_FIREBASE_AUTH_DOMAIN!==project+'.firebaseapp.com' ||
     ![project+'.appspot.com',project+'.firebasestorage.app'].includes(env.VITE_FIREBASE_STORAGE_BUCKET) ||
     !env.VITE_FIREBASE_API_KEY || !env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
     !env.VITE_FIREBASE_APP_ID?.startsWith('1:'+env.VITE_FIREBASE_MESSAGING_SENDER_ID+':web:'))
    throw Error('Thiếu cấu hình Firebase Auth hoặc sai đích build Nội dung GD.');
  if(target==='staging' && (env.VERCEL_ENV==='production' || !stagingProject(project) || env.EDU_STAGING_PROJECT_ID!==project ||
      !env.EDU_PRODUCTION_PROJECT_ID || env.EDU_PRODUCTION_PROJECT_ID===project))throw Error('Preview phải dùng đúng Firebase staging tách biệt.');
  if(target==='production' && (env.VERCEL_ENV==='preview' || stagingProject(project) || env.EDU_PRODUCTION_PROJECT_ID!==project ||
      env.EDU_STAGING_PROJECT_ID===project))throw Error('Sai cấu hình đích production.');
}
