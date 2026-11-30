import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {migrate,openStore} from '../server/education/store.mjs';
import {maxRows,maxRecordBytes,runFirestore} from '../server/education/firestore.mjs';
import {reconcile} from './edu-reconcile.mjs';
import {stagingApp} from './edu-staging-target.mjs';

export function inspectSource(albums){
  const store=openStore();
  try{
    const result=migrate(store,albums,true);
    const counts={},oversize=[];
    let maxBytes=0,totalBytes=0,records=0;
    for(const kind of ['collection','variant','revision']){
      const rows=store.all(kind);counts[kind]=rows.length;
      for(const row of rows){
        const bytes=Buffer.byteLength(JSON.stringify(row));
        maxBytes=Math.max(maxBytes,bytes);totalBytes+=bytes;records++;
        if(bytes>maxRecordBytes)oversize.push({kind,id:row.id,bytes});
      }
    }
    return {sha256:result.sha256,albums:counts.collection,projects:counts.variant,counts,maxBytes,totalBytes,
      tooMany:Object.keys(counts).filter(kind=>counts[kind]>maxRows),oversize,
      batchTooLarge:records+1>450 || totalBytes>8_000_000};
  }finally{store.db.close();}
}

export async function snapshotEducation(db,project){
  const kinds=await db.collection('educationV2').listDocuments();
  return db.runTransaction(async tx=>{
    const records=[];
    for(const kind of kinds){
      const page=await tx.get(kind.collection('records'));
      for(const doc of page.docs)records.push({path:doc.ref.path,data:doc.data()});
    }
    const audit=await tx.get(db.collection('educationV2Audit'));
    return {project,readTime:audit.readTime.toDate().toISOString(),records,audit:audit.docs.map(doc=>({path:doc.ref.path,data:doc.data()}))};
  },{readOnly:true});
}

export async function backupEducation(db,project,path){
  if(!path?.endsWith('.local'))throw Error('Cần file backup mới có đuôi .local');
  const snapshot=await snapshotEducation(db,project);
  const json=JSON.stringify(snapshot);
  await writeFile(path,json,{flag:'wx',mode:0o600});
  if((await readFile(path,'utf8'))!==json)throw Error('Không xác nhận được bản backup.');
  return {records:snapshot.records.length,audit:snapshot.audit.length,sha256:createHash('sha256').update(json).digest('hex')};
}

async function missingReferences(db,albums){
  const wanted=new Map();
  for(const a of albums)for(const p of a.themes){
    const add=(collection,id,lessonId)=>{const key=JSON.stringify([collection,id]);if(!wanted.has(key))wanted.set(key,[]);wanted.get(key).push({project:p.id,...(lessonId?{lessonId}:{})});};
    for(const line of p.equipment || [])if(['ITEM','PACKAGE'].includes(line.type))add(line.type==='ITEM'?'inventoryItems':'packages',line.id);
    for(const link of p.lessonLinks || [])add('learningTracks',link.trackId,link.lessonId);
  }
  return db.runTransaction(async tx=>{
    const missing=[];
    for(const [key,uses] of wanted){
      const [collection,id]=JSON.parse(key);
      const doc=typeof id==='string' && id && !id.includes('/') ? (await tx.getAll(db.collection(collection).doc(id),{fieldMask:collection==='learningTracks'?['lessons']:['name']}))[0]:null;
      for(const use of uses)if(!doc?.exists || (collection==='learningTracks' && !doc.get('lessons')?.some(l=>l.id===use.lessonId)))
        missing.push({collection,id,...use});
    }
    return missing;
  },{readOnly:true});
}

export async function rehearse(db,project,albums,{applyHash,backupPath}={}){
  const input=inspectSource(albums);
  if(input.oversize.length || input.tooMany.length || input.batchTooLarge)return {ready:false,input};
  const metrics={};
  const plan=await runFirestore(db,null,store=>{
    const existing=migrate(store,albums);
    const before=reconcile(store,albums);
    const counts=Object.fromEntries(['collection','variant','revision'].map(k=>[k,store.all(k).length]));
    return {existing,before,counts};
  },true,metrics);
  const missing=await missingReferences(db,albums);
  const remaining=plan.before.discrepancies.filter(d=>d.field!=='missing');
  const missingRows=plan.before.discrepancies.filter(d=>d.field==='missing');
  const exceedsCapacity=['variant','collection','revision'].some(k=>plan.counts[k]+missingRows.filter(d=>d.kind===(k==='revision'?'variant':k)).length>maxRows);
  const ready=!plan.existing.errors.length && !remaining.length && !missing.length && !exceedsCapacity;
  const result={ready,input,plan,missingReferences:missing,exceedsCapacity,planReads:metrics};
  if(!applyHash)return result;
  if(!ready || input.sha256!==applyHash)throw Error('Đối soát chưa đạt hoặc hash nguồn khác. Dừng trước khi ghi.');
  result.backup=await backupEducation(db,project,backupPath);
  result.applied=await runFirestore(db,null,store=>{
    // Recheck inside the transaction, including concurrently added records.
    const current=reconcile(store,albums);
    if(current.discrepancies.some(d=>d.field!=='missing'))throw Error('Đích đã thay đổi. Chạy lại plan.');
    const missing=current.discrepancies.filter(d=>d.field==='missing');
    for(const kind of ['collection','variant','revision']){
      if(store.all(kind).length+missing.filter(d=>d.kind===(kind==='revision'?'variant':kind)).length>maxRows)throw Error('Vượt giới hạn danh mục.');
    }
    const applied=migrate(store,albums,true);
    const after=reconcile(store,albums);
    if(after.discrepancies.length)throw Error('Sai lệch sau nhập. Hủy transaction.');
    return {applied,after};
  });
  return result;
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [project,file,mode,hash,backup]=process.argv.slice(2);
  if(!file || !['--plan','--apply'].includes(mode) || mode==='--apply' && (!hash || !backup))throw Error('project source.local --plan | --apply SHA256 backup.local');
  const app=stagingApp(project);
  try{
    const albums=JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
    const report=await rehearse(getFirestore(app),project,albums,mode==='--apply'?{applyHash:hash,backupPath:backup}:{});
    console.log(JSON.stringify(report,null,2));
    if(!report.ready)process.exitCode=2;
  }finally{await deleteApp(app);}
}
