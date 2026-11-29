import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {backup} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {openStore,migrate} from '../server/education/store.mjs';
const [input,...args]=process.argv.slice(2);
if(!input || !(args.length===0 || args.length===2 && ['--apply-local','--compare-local'].includes(args[0])))throw Error('node scripts/edu-migrate.mjs albums.json [--apply-local|--compare-local file.sqlite]');
const apply=args[0]==='--apply-local';
if(args.length && !args[1]?.endsWith('.sqlite'))throw Error('Chọn file .sqlite cục bộ');
const albums=JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,''));
const file=args[1] && resolve(args[1]);
const existing=!!file && existsSync(file);
if(args[0]==='--compare-local' && !existing)throw Error('Chưa có DB để đối chiếu');
// Compare through a read-only handle; never initialize or migrate a snapshot being inspected.
if(args[0]==='--compare-local'){
  const db=openStore(file,true);
  try{console.log(JSON.stringify(migrate(db,albums),null,2));}finally{db.db.close();}
}else{
  const db=openStore(file||':memory:');
  try{
    const report=migrate(db,albums);
    if(apply && report.errors.length)throw Error('Dừng ghi: '+JSON.stringify(report.errors));
    let backupFile;
    if(apply && existing && (report.created || report.metadataBackfill)){
      backupFile=file+'.backup-'+randomUUID()+'.sqlite';
      await backup(db.db,backupFile);
    }
    const result=apply?migrate(db,albums,true):report;
    console.log(JSON.stringify({...result,backupFile},null,2));
  }finally{db.db.close();}
}
