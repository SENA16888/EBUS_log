import {createHash} from 'node:crypto';
import {effectiveActor} from './firebase-identity.mjs';
import {fail} from './domain.mjs';
import {nativeSources,nativeReference} from './native.mjs';

export const maxRows = 600;
export const maxRecordBytes = 950000;
const key = id => createHash('sha256').update(id).digest('hex');
const records = (db,kind) => db.collection('educationV2').doc(kind).collection('records');

// The existing domain commands are synchronous. Each pass discovers a required
// read in the same Firestore transaction. Only the successful pass is flushed.
export async function runFirestore(db, principal, work, readOnly = false, metrics = null) {
  return db.runTransaction(async transaction => {
    if(metrics)metrics.attempts=(metrics.attempts || 0)+1;
    const measure=count=>{if(metrics){metrics.readRequests=(metrics.readRequests || 0)+1;metrics.documentReads=(metrics.documentReads || 0)+count;}};
    let actor=principal;
    if(principal) {
      const account = await transaction.get(db.collection('userAccounts').doc(principal.id));
      measure(1);
      actor=effectiveActor(principal,account.data());
    }
    const loaded = new Map(), points = new Map();
    for(;;) {
      const writes = new Map(), audit = [];
      let missing;
      const rows = kind => {
        if(!loaded.has(kind)){missing = {kind};throw Error('fetch collection');}
        return new Map([...loaded.get(kind), ...(writes.get(kind) || [])]);
      };
      const store = {
        get(kind,id){
          if(!id)return null;
          if(writes.get(kind)?.has(id))return structuredClone(writes.get(kind).get(id));
          if(loaded.has(kind))return structuredClone(loaded.get(kind).get(id) || null);
          const cacheKey=JSON.stringify([kind,id]);
          if(points.has(cacheKey))return structuredClone(points.get(cacheKey));
          missing={kind,id,cacheKey};throw Error('fetch document');
        },
        all:kind=>structuredClone([...rows(kind).values()]),
        tx:fn=>fn(),
        put(row) {
          if(readOnly || Object.hasOwn(nativeSources,row.kind))fail('Nguồn tham chiếu chỉ đọc',403);
          if(!writes.has(row.kind))writes.set(row.kind,new Map());
          writes.get(row.kind).set(row.id,structuredClone(row));
          return row;
        },
        log(actor,action,target){audit.push({actor,action,target,at:new Date().toISOString()});}
      };
      let result;
      try{result=await work(store,actor);}catch(e){if(!missing)throw e;}
      if(missing) {
        const {kind,id,cacheKey}=missing;
        const source = nativeSources[kind];
        // Server-owned bindings explicitly allow the projections this actor may consult.
        if(source && !actor?.sources?.includes(kind)){
          loaded.set(kind,new Map());
          continue;
        }
        if(id){
          if(source && (typeof id!=='string' || id.includes('/'))){points.set(cacheKey,null);continue;}
          const ref=source?db.collection(source[0]).doc(id):records(db,kind).doc(key(id));
          const [doc]=source?await transaction.getAll(ref,{fieldMask:source.slice(1)}):[await transaction.get(ref)];
          measure(1);
          points.set(cacheKey,!doc.exists?null:source?nativeReference(kind,id,doc.data(),doc.readTime.toDate().toISOString()):JSON.parse(doc.get('json')));
          continue;
        }
        const query = source ? db.collection(source[0]).select(...source.slice(1)) : records(db,kind);
        const snapshot = await transaction.get(query.limit(maxRows+1));
        measure(Math.max(1,snapshot.size));
        if(snapshot.size>maxRows)fail('Danh mục vượt giới hạn staging. Cần truy vấn có chỉ mục.',503);
        const values = snapshot.docs.map(doc => source
          ? nativeReference(kind,doc.id,doc.data(),snapshot.readTime.toDate().toISOString())
          : JSON.parse(doc.get('json')));
        loaded.set(kind,new Map(values.map(row=>[row.id,row])));
        if(['core','variant','program'].includes(kind)){
          const revKind=kind==='program'?'programRevision':'revision';
          const ids=[...new Set(values.flatMap(row=>[row.draft,row.approved,row.legacyRevision]).filter(Boolean))];
          for(let start=0;start<ids.length;start+=100){
            const batch=ids.slice(start,start+100);
            const docs=await transaction.getAll(...batch.map(id=>records(db,revKind).doc(key(id))));
            measure(docs.length);
            docs.forEach((doc,i)=>points.set(JSON.stringify([revKind,batch[i]]),doc.exists?JSON.parse(doc.get('json')):null));
          }
        }
        continue;
      }
      for(const [kind,changes] of writes)for(const [id,row] of changes) {
        const json = JSON.stringify(row);
        if(Buffer.byteLength(json)>maxRecordBytes)fail('Hồ sơ quá lớn để lưu trên Firestore');
        transaction.set(records(db,kind).doc(key(id)),{json});
      }
      for(const entry of audit)transaction.create(db.collection('educationV2Audit').doc(),entry);
      return result;
    }
  },readOnly?{readOnly:true}:{maxAttempts:5});
}
