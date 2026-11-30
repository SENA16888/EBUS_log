import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {stagingApp} from './edu-staging-target.mjs';

const roles=JSON.parse(await readFile(new URL('../config/education-staging/roles.json',import.meta.url),'utf8'));
export function prepareRoster(people){
  if(!Array.isArray(people) || !people.length)throw Error('Thiếu danh sách người thử được duyệt.');
  const subjects=new Set(),accounts=new Set();
  return people.map(({uid,accountId,profile})=>{
    if(typeof uid!=='string' || !uid.trim() || uid.length>128 || uid.includes('/') ||
       !/^edu-uat-[a-z0-9-]{1,60}$/.test(accountId) || !Object.hasOwn(roles,profile) ||
       subjects.has(uid) || accounts.has(accountId))throw Error('UID, mã UAT hoặc vai trò không hợp lệ/trùng lặp.');
    subjects.add(uid);accounts.add(accountId);
    const {role,permissions,rights,sources}=roles[profile];
    return {binding:{id:accountId,subject:uid,provider:'google.com',active:true,rights,sources},
      account:{id:accountId,role,permissions,permissionsVersion:6,isActive:true,educationUatSubject:uid}};
  });
}

export async function provisionRoster(auth,db,rows,apply){
  for(const {binding} of rows){
    const identity=await auth.getUser(binding.subject);
    if(identity.disabled || !identity.providerData.some(p=>p.providerId==='google.com'))throw Error('Cần Google user staging đang hoạt động.');
  }
  return db.runTransaction(async tx=>{
    const refs=rows.map(r=>db.collection('userAccounts').doc(r.account.id));
    const docs=await tx.getAll(...refs);
    const missing=[];
    for(const [i,doc] of docs.entries()){
      if(!doc.exists)missing.push(i);
      else if(!isDeepStrictEqual(doc.data(),rows[i].account))throw Error('ID đã có với nội dung khác. Dừng trước khi ghi.');
    }
    if(apply)for(const i of missing)tx.create(refs[i],rows[i].account);
    return {planned:missing.length,created:apply?missing.length:0,unchanged:docs.length-missing.length};
  },apply?{maxAttempts:3}:{readOnly:true});
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [project,source,mode,out]=process.argv.slice(2);
  if(!['--plan','--apply'].includes(mode) || !out?.endsWith('.local'))throw Error('project roster.local --plan|--apply bindings.local');
  const rows=prepareRoster(JSON.parse(await readFile(source,'utf8')));
  const app=stagingApp(project);
  try{
    const result=await provisionRoster(getAuth(app),getFirestore(app),rows,mode==='--apply');
    await writeFile(out,JSON.stringify(rows.map(r=>r.binding)),{flag:'wx',mode:0o600});
    console.log(result);
  }finally{await deleteApp(app);}
}
