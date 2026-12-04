import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {snapshotEducation} from './edu-staging-rehearsal.mjs';
import {stagingApp} from './edu-staging-target.mjs';
import {stagingProject} from '../server/education/release.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
export async function restoreSnapshot(db,project,file,expectedHash,apply=false){
  const raw=await readFile(file);
  if(hash(raw)!==expectedHash)throw Error('Hash backup không khớp.');
  const backup=JSON.parse(raw);
  if(!stagingProject(backup.project) || !Array.isArray(backup.records) || !Array.isArray(backup.audit))
    throw Error('Sai nguồn hoặc cấu trúc backup staging.');
  const wanted=new Map();
  for(const {path,data} of backup.records){
    const row=JSON.parse(data.json);
    if(!/^[a-zA-Z][a-zA-Z0-9]*$/.test(row.kind) || typeof row.id!=='string' ||
      path!=='educationV2/'+row.kind+'/records/'+hash(row.id) || wanted.has(path))throw Error('Đường dẫn hồ sơ không hợp lệ.');
    wanted.set(path,data);
  }
  for(const {path,data} of backup.audit){
    if(!/^educationV2Audit\/[A-Za-z0-9]{20}$/.test(path) || !data || !data.action || wanted.has(path))throw Error('Audit không hợp lệ.');
    wanted.set(path,data);
  }
  async function inspect(){
    const snapshot=await snapshotEducation(db,project),missing=new Map(wanted);
    for(const {path,data} of [...snapshot.records,...snapshot.audit]){
      if(!wanted.has(path) || !isDeepStrictEqual(data,wanted.get(path)))throw Error('Đích có dữ liệu khác. Cần bản sao staging riêng.');
      missing.delete(path);
    }
    return missing;
  }
  const missing=await inspect();
  if(apply){
    // create() preconditions also protect concurrent inserts. On interruption,
    // repeating with the same verified backup resumes from identical records.
    let batch=db.batch(),count=0,bytes=0;
    for(const [path,data] of missing){
      const size=Buffer.byteLength(JSON.stringify(data));
      if(count && (count>=400 || bytes+size>8_000_000)){await batch.commit();batch=db.batch();count=0;bytes=0;}
      batch.create(db.doc(path),data);count++;bytes+=size;
    }
    if(count)await batch.commit();
    if((await inspect()).size)throw Error('Đối soát khôi phục chưa đủ.');
  }
  return {source:backup.project,project,records:backup.records.length,audit:backup.audit.length,missing:missing.size,created:apply?missing.size:0};
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [project,file,sha,mode]=process.argv.slice(2);
  if(!file?.endsWith('.local') || !['--plan','--apply'].includes(mode))throw Error('project backup.local SHA256 --plan|--apply');
  const app=stagingApp(project);
  try{console.log(await restoreSnapshot(getFirestore(app),project,file,sha,mode==='--apply'));}
  finally{await deleteApp(app);}
}
