import {isDeepStrictEqual} from 'node:util';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openStore} from '../server/education/store.mjs';
import {legacyRows} from '../services/education/model.mjs';

export function reconcile(store,albums){
  const source=legacyRows(albums), discrepancies=[];
  const byKind=new Map(['collection','variant'].map(kind=>[kind,new Set()]));
  const issue=(kind,id,field)=>discrepancies.push({kind,id,field});
  return store.tx(()=>{
    for(const row of source){
      byKind.get(row.kind).add(row.id);
      const target=store.get(row.kind,row.id);
      if(!target){issue(row.kind,row.id,'missing');continue;}
      if(row.kind==='variant'){
        if(!isDeepStrictEqual(row.legacy,target.legacy))issue(row.kind,row.id,'legacy');
        const rev=store.get('revision',target.legacyRevision || '');
        if(rev?.target!==row.id || rev?.targetKind!==row.kind || !isDeepStrictEqual(row.data,rev?.data))issue(row.kind,row.id,'legacyRevision');
      }else{
        if(!isDeepStrictEqual(row.data,target.data))issue(row.kind,row.id,'metadata/membership');
        const {themes,...metadata}=albums.find(a=>a.id===row.id);
        if(!isDeepStrictEqual(metadata,target.legacy))issue(row.kind,row.id,'legacyMetadata');
      }
    }
    let extraNative=0;
    for(const [kind,ids] of byKind)for(const target of store.all(kind))if(!ids.has(target.id)){
      if(target.importHash)issue(kind,target.id,'extraImported');else extraNative++;
    }
    const projects=byKind.get('variant').size;
    return {albums:albums.length,projects,deltaBaseline:{albums:albums.length-4,projects:projects-40},
      importedAlbums:store.all('collection').filter(r=>r.importHash).length,importedProjects:store.all('variant').filter(r=>r.importHash).length,
      perAlbum:albums.map(a=>({id:a.id,source:a.themes.length,target:store.get('collection',a.id)?.data.members?.length ?? null})),extraNative,discrepancies};
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [input,file]=process.argv.slice(2);
  const albums=JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,''));
  const store=openStore(file,true);
  try{const result=reconcile(store,albums);console.log(JSON.stringify(result,null,2));if(result.discrepancies.length)process.exitCode=2;}
  finally{store.db.close();}
}
