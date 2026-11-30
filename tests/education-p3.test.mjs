import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {albums} from '../server/education/pilot.mjs';
import {exportAlbums} from '../scripts/edu-export.mjs';
import {releaseConfig} from '../server/education/release.mjs';
import {effectiveActor,staffIdentity} from '../server/education/firebase-identity.mjs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {handler} from '../server/education/api.mjs';
import {extendedApi} from '../server/education/programs.mjs';
import {fixture,staff} from './education-helpers.mjs';
import {openStore} from '../server/education/store.mjs';

test('ordinary staff can read the catalog but every private route checks authentication and every write checks permissions',async()=>{
 const store=fixture();
 const server=createServer(handler(store,{authenticate:req=>req.headers['x-fixture']==='staff'?staff:null,extra:extendedApi}));
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const call=(role,path,op)=>fetch('http://127.0.0.1:'+server.address().port+'/api/education/'+path,{method:op?'POST':'GET',
   headers:{'Content-Type':'application/json','X-Fixture':role},body:op&&JSON.stringify(op)});
 try{
   for(const path of ['catalog','detail','resources','history','programs','delivery-export','distribution'])assert.equal((await call('',path)).status,401,path);
   for(const [path,op] of [['change',{kind:'core',op:'create'}],['resources',{kind:'term'}],['program',{op:'save'}],['estimate',{}],['distribution',{op:'prepare'}],['usage',{}]]){
     assert.equal((await call('',path,op)).status,401,path);
     assert.equal((await call('staff',path,op)).status,403,path);
   }
   assert.equal((await call('staff','resources')).status,403);assert.equal((await call('staff','catalog')).status,200);
   assert.equal((await call('','published/web/missing')).status,404);
 }finally{server.close();store.db.close();}
});

test('staging entry is opt-in and excludes the production environment',()=>{
  const env={VERCEL_ENV:'preview',VITE_EDUCATION_TARGET:'staging',VITE_EDUCATION_V2:'true',VITE_EDUCATION_STAFF_AUTH:'true',VITE_FIREBASE_PROJECT_ID:'education-staging',EDU_STAGING_API:'true',EDU_STAGING_PROJECT_ID:'education-staging',EDU_PRODUCTION_PROJECT_ID:'ebus-log'};
  assert(releaseConfig(env));
  for(const extra of [{EDU_STAGING_API:'false'},{VERCEL_ENV:'production'},{EDU_STAGING_PROJECT_ID:'ebus-log'},{FIREBASE_AUTH_EMULATOR_HOST:'local'}])assert(!releaseConfig({...env,...extra}));
});

test('Firebase verifier requests revocation checks, binds only approved nonanonymous staff',async()=>{
  const actor={subject:'uid-fixture',id:'staff-fixture',rights:['view'],active:true,provider:'google.com'};
  const verify=async (provider,bindings=[actor])=>staffIdentity('Bearer fixture',{verifyIdToken:async(t,revoked)=>{
    assert.equal(t,'fixture');assert.equal(revoked,true);return {uid:'uid-fixture',role:'ADMIN',rights:['review'],firebase:{sign_in_provider:provider}};
  }},bindings);
  assert.deepEqual((await verify('google.com')).rights,['view']);
  await assert.rejects(verify('anonymous'),{status:403});
  await assert.rejects(verify('google.com',[{...actor,active:false}]),{status:403});
  await assert.rejects(verify('password'),{status:403});
  await assert.rejects(staffIdentity('Bearer fixture',{verifyIdToken:async()=>{throw Error('revoked');}},[actor]),{status:401});
});

test('EBUS permissions narrow the binding and source visibility on each request',()=>{
  const binding={id:'staff',rights:['edit','view','review','finance'],sources:['inventory','rdProject','quotation']};
  const account={role:'STAFF',isActive:true,permissionsVersion:6,permissions:['EDUCATION_VIEW','INVENTORY_VIEW']};
  const actor=effectiveActor(binding,account);
  assert.deepEqual(actor.rights,['view']);assert.deepEqual(actor.sources,['inventory']);
  assert.throws(()=>effectiveActor(binding,{...account,isActive:false}),{status:403});
  assert.throws(()=>effectiveActor(binding,{...account,permissions:['ELEARNING_VIEW']}),{status:403});
});

test('approved reference snapshot refresh preserves old IDs, removes obsolete choices and filters private columns',()=>{
 const folder=mkdtempSync(join(tmpdir(),'edu-refs-')), input=join(folder,'refs.local'),db=join(folder,'refs.sqlite');
 const data={asOf:'2026-11-29T01:00:00Z',fullSnapshot:true,inventory:[{id:'paper',name:'Giấy',availableQuantity:0,unitCost:250}],
   packages:[{id:'kit',name:'Bộ mẫu',items:[{itemId:'paper',quantity:2}]}],interactiveDevices:[{id:'d',name:'Bảng'}],
   learningTracks:[{id:'t',title:'Hình học',lessons:[{id:'l',title:'Khởi động',questions:['private']}]}],rdProjects:[{id:'r',title:'Mẫu'}],
   makerClasses:[{id:'c',name:'Lớp mẫu'}],events:[{id:'e',name:'Ngày hội'}],quotations:[{id:'q',eventName:'Ngày hội',clientName:'fixture-private'}]};
 const refresh=()=>{writeFileSync(input,JSON.stringify(data));execFileSync(process.execPath,['scripts/edu-references.mjs',input,db],{stdio:'pipe'});};
 try{
   refresh();refresh();let s=openStore(db,true);
   for(const kind of ['inventory','package','device','track','rdProject','course','event','quotation'])assert.equal(s.all(kind).length,1);
   assert.equal(s.get('inventory','paper').quantity,0);assert.equal(s.get('inventory','paper').asOf,data.asOf);
   assert.deepEqual(s.get('track','t').lessons,[{id:'l',title:'Khởi động'}]);
   assert.equal(s.get('quotation','q').clientName,undefined);s.db.close();
   data.quotations=[];refresh();s=openStore(db,true);assert(s.get('quotation','q').inactive);s.db.close();
 }finally{rmSync(folder,{recursive:true,force:true});}
});

const firestoreValue=v=>v===null?{nullValue:null}:Array.isArray(v)?{arrayValue:{values:v.map(firestoreValue)}}:
  typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,firestoreValue(x)]))}}:
  typeof v==='number'?{doubleValue:v}:{stringValue:v};

test('consistent read-only paginated export, exact round trip, restore into a fresh DB and report differences',async()=>{
  const project='demo-education-p3', asOf='2026-11-29T00:00:00.000Z';
  let calls=0;
  const request=async(url,opts)=>{
    assert.equal(opts.method,'GET');assert.equal(url.hostname,'firestore.googleapis.com');assert.equal(url.searchParams.get('readTime'),asOf);
    assert.equal(url.searchParams.get('pageToken'),calls?'page-2':null);
    const a=albums[calls++];return Response.json({documents:[{name:'projects/'+project+'/databases/(default)/documents/educationActivities/'+a.id,fields:firestoreValue(a).mapValue.fields}],nextPageToken:calls===1?'page-2':''});
  };
  const result=await exportAlbums({project,token:'fixture',request,readTime:asOf});
  assert.deepEqual(result.albums,albums);assert.equal(result.summary.deltaProjects,-37);
  const folder=mkdtempSync(join(tmpdir(),'edu-restore-'));
  try{
    const input=join(folder,'source.local'), db=join(folder,'target.sqlite'), restored=join(folder,'restored.sqlite');
    const run=(script,...args)=>JSON.parse(execFileSync(process.execPath,['scripts/'+script+'.mjs',input,...args],{encoding:'utf8',stdio:'pipe'}));
    writeFileSync(input,JSON.stringify(result.albums));
    run('edu-migrate','--apply-local',db);assert.equal(run('edu-migrate','--apply-local',db).created,0);
    assert.deepEqual(run('edu-reconcile',db).discrepancies,[]);
    writeFileSync(input,JSON.stringify([...albums,{id:'new',name:'Mới',themes:[]}]));
    const delta=run('edu-migrate','--apply-local',db);
    copyFileSync(delta.backupFile,restored);
    writeFileSync(input,JSON.stringify(albums));
    const after=run('edu-reconcile',restored);
    assert.equal(after.importedAlbums,2);assert.equal(after.importedProjects,3);assert.deepEqual(after.discrepancies,[]);
    const writable=openStore(restored), row=writable.get('variant',albums[0].themes[0].id);
    row.legacy.steps=[];writable.put(row);writable.db.close();
    assert.throws(()=>run('edu-reconcile',restored),e=>e.status===2 && JSON.parse(e.stdout).discrepancies.some(d=>d.field==='legacy'));
  }finally{rmSync(folder,{recursive:true,force:true});}
});

test('export stops on permission denial, unsupported numeric types or mismatched IDs',async()=>{
  const settings={project:'demo-education-p3',token:'fixture'};
  await assert.rejects(exportAlbums({...settings,request:async()=>new Response(null,{status:403})}),/403/);
  for(const fields of [{id:{stringValue:'other'}},{v:{integerValue:'99999999999999999999'}}]){
    await assert.rejects(exportAlbums({...settings,request:async()=>Response.json({documents:[{name:'projects/demo-education-p3/databases/(default)/documents/educationActivities/a',fields}]})}));
  }
});
