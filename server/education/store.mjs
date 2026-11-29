import {isDeepStrictEqual} from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, createHash } from 'node:crypto';
import {entity, fail} from './domain.mjs';
export {entity, fail} from './domain.mjs';
import { legacyRows } from '../../services/education/model.mjs';
export function openStore(path = ':memory:', readOnly=false) {
  const db = new DatabaseSync(path,{readOnly});
  if(!readOnly)db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS records(kind TEXT,id TEXT,body TEXT NOT NULL,PRIMARY KEY(kind,id));
    CREATE TABLE IF NOT EXISTS audit(seq INTEGER PRIMARY KEY,actor TEXT,action TEXT,target TEXT,at TEXT);`);
  const read = db.prepare('SELECT body FROM records WHERE kind=? AND id=?');
  const list = db.prepare('SELECT body FROM records WHERE kind=? ORDER BY rowid');
  const put = db.prepare('INSERT INTO records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body');
  return {db,get:(kind,id)=>JSON.parse(read.get(kind,id)?.body ?? 'null'), all:kind=>list.all(kind).map(row=>JSON.parse(row.body)),
    put:r=>{put.run(r.kind,r.id,JSON.stringify(r));return r;},
    tx(fn){db.exec(readOnly?'BEGIN':'BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}},
    log:(actor,action,target)=>db.prepare('INSERT INTO audit(actor,action,target,at) VALUES(?,?,?,?)').run(actor,action,target,new Date().toISOString())
  };
}
function sourceHash(value){
  const canonical=JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])) : v);
  return createHash('sha256').update(canonical).digest('hex');
}

export function migrate(store,albums,apply=false) {
  const rows=legacyRows(albums), report={metadataBackfill:0,created:0,mapped:0,skipped:0,flagged:0,errors:[],albums:albums.map(a=>({id:a.id,count:a.themes.length})),sha256:createHash('sha256').update(JSON.stringify(albums)).digest('hex')};
  return store.tx(()=>{
    for(const row of rows){
      const prev=store.get(row.kind,row.id);
      const fingerprint=createHash('sha256').update(JSON.stringify(row.kind==='variant'?row.legacy:row.data)).digest('hex');
      const canonicalHash=sourceHash(row.kind==='variant'?row.legacy:[row.legacy,row.data.members]);
      if(prev){
        // Object key order may differ between Firestore exports. Older collections
        // have only the original hash, which remains the check until backfill.
        const sameSource=prev.canonicalHash ? prev.canonicalHash===canonicalHash : prev.importHash===fingerprint ||
          (row.kind==='variant' && prev.importHash && isDeepStrictEqual(prev.legacy,row.legacy));
        if(!sameSource){
          report.errors.push({kind:row.kind,id:row.id,message:'ID đã có với nguồn khác. Cần đối chiếu thủ công.'});
          if(apply)fail('Nguồn đã thay đổi hoặc trùng ID: '+row.id,409);
        }else if(row.kind==='collection' && !prev.legacy){
          report.metadataBackfill++;
          if(apply)store.put({...prev,canonicalHash,legacy:row.legacy});
        }
        report.skipped++;
        continue;
      }
      if(row.data.flags?.length)report.flagged++;
      report.created++;
      if(row.kind==='variant')report.mapped++;
      if(!apply)continue;
      const item=entity(row.kind,row.id);
      item.version=1;item.importHash=fingerprint;item.canonicalHash=canonicalHash;
      if(row.kind==='collection'){item.data=row.data;item.legacy=row.legacy;}
      else {
        item.status='LEGACY_UNVERIFIED';item.legacy=row.legacy;
        item.legacyRevision=randomUUID();
        store.put({kind:'revision',id:item.legacyRevision,target:item.id,targetKind:row.kind,status:item.status,data:row.data});
      }
      store.put(item);
    }
    if(apply && (report.created || report.metadataBackfill))store.log('migration','import',report.sha256);
    return report;
  });
}
