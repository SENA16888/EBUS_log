import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {initializeApp,deleteApp} from 'firebase/app';
import {getAuth,connectAuthEmulator,signInWithCredential,GoogleAuthProvider} from 'firebase/auth';
import {getFirestore,connectFirestoreEmulator,doc,updateDoc,getDoc} from 'firebase/firestore';
import {getAuth as adminAuth} from 'firebase-admin/auth';
import {getFirestore as adminStore} from 'firebase-admin/firestore';
import {deleteApp as deleteAdmin} from 'firebase-admin/app';
import {stagingApp} from '../scripts/edu-staging-target.mjs';
import {prepareRoster,provisionRoster} from '../scripts/edu-staging-roster.mjs';
import {restoreSnapshot} from '../scripts/edu-staging-restore.mjs';
import {rehearse} from '../scripts/edu-staging-rehearsal.mjs';
import {pilotHandler} from '../server/education/staging.mjs';
import {runFirestore} from '../server/education/firestore.mjs';
import {operationalScenario} from './education-scenario.mjs';
import {albums} from '../server/education/pilot.mjs';

test('four emulator identities, immutable client permissions, closed channels, migration, UAT and measured reads',async()=>{
 const project='demo-education-p4';
 assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:14320');
 assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:14319');
 const admin=stagingApp(project,{...process.env,EDU_STAGING_PROJECT_ID:project,EDU_PRODUCTION_PROJECT_ID:'ebus-log'});
 const db=adminStore(admin),auth=adminAuth(admin),clientApps=[],people=[],tokens={};
 const folder=await mkdtemp(join(tmpdir(),'edu-p4-'));
 let server,ordinary;
 try{
   for(const profile of ['admin','editor','reviewer','coordinator','outside']){
     const app=initializeApp({projectId:project,apiKey:'local-only',appId:'1:1:web:fixture'},profile);
     clientApps.push(app);
     const userAuth=getAuth(app);connectAuthEmulator(userAuth,'http://127.0.0.1:14320',{disableWarnings:true});
     const mock={sub:'sample-'+profile,email:profile+'@example.test',email_verified:true};
     const {user}=await signInWithCredential(userAuth,GoogleAuthProvider.credential(JSON.stringify(mock)));
     tokens[profile]=await user.getIdToken();
     if(profile!=='outside')people.push({uid:user.uid,accountId:'edu-uat-'+profile,profile});
     if(profile==='coordinator'){ordinary=getFirestore(app);connectFirestoreEmulator(ordinary,'127.0.0.1',14319);}
   }
   const rows=prepareRoster(people),bindings=JSON.stringify(rows.map(r=>r.binding));
   const planned=await provisionRoster(auth,db,rows,false);assert.equal(planned.planned,4);assert.equal(planned.created,0);
   assert.equal((await provisionRoster(auth,db,rows,true)).created,4);assert.equal((await provisionRoster(auth,db,rows,true)).unchanged,4);
   const account=doc(ordinary,'userAccounts','edu-uat-coordinator');
   await assert.rejects(getDoc(account),{code:'permission-denied'});
   await assert.rejects(updateDoc(account,{role:'ADMIN'}),{code:'permission-denied'});
   assert.equal((await db.doc('userAccounts/edu-uat-coordinator').get()).data().role,'STAFF');
   console.log('RULES PASS ordinary Firebase client read/write denied; server account still STAFF');
   const config={target:'staging',bindings};
   let lastReads;
   server=createServer(pilotHandler(config,auth,db,metrics=>{lastReads=metrics;}));server.listen(0,'127.0.0.1');await once(server,'listening');
   const call=(profile,path,body)=>fetch('http://127.0.0.1:'+server.address().port+'/api/education/'+path,{
     headers:{...(profile?{Authorization:'Bearer '+tokens[profile]}:{}),'Content-Type':'application/json'},
     method:body?'POST':'GET',body:body&&JSON.stringify(body)});
   assert.equal((await call(null,'workspace')).status,401);assert.equal((await call('outside','workspace')).status,403);
   for(const p of people)assert.equal((await (await call(p.profile,'workspace')).json()).accountId,p.accountId);
   for(const path of ['published/web/nonexistent','distribution','usage']){
     assert.equal((await call('admin',path)).status,404);assert.equal((await call('admin',path,{})).status,404);
   }
   assert.equal((await call('coordinator','change',{op:'create',kind:'core',data:{title:'Nháp'}})).status,403);
   const before=await rehearse(db,project,albums);
   assert(!before.ready);assert(before.missingReferences.length);
   const seeds={'events/pilot-event':{name:'Ngày hội'},'inventoryItems/paper':{name:'Giấy',availableQuantity:50},
     'packages/kit-paper':{name:'Bộ giấy',items:[{itemId:'paper',quantity:2}]},'learningTracks/pilot-track':{title:'Mẫu',lessons:[{id:'pilot-lesson',title:'Mẫu'}]},
     'rdProjects/rd-paper':{title:'Hình học thực hành'}};
   for(const [path,data] of Object.entries(seeds))await db.doc(path).create(data);
   const first=await rehearse(db,project,albums,{applyHash:before.input.sha256,backupPath:join(folder,'before.local')});
   assert.deepEqual(first.applied.after.discrepancies,[]);assert.equal(first.applied.applied.created,5);
   await assert.rejects(rehearse(db,project,albums,{applyHash:'different',backupPath:join(folder,'bad.local')}),/hash/);
   const changed=structuredClone(albums);changed[0].themes[0].name='Changed after freeze';
   const drift=await rehearse(db,project,changed);
   assert.equal(drift.ready,false);assert(drift.plan.existing.errors.length>0);assert(drift.plan.before.discrepancies.length>0);
   const repeat=await rehearse(db,project,albums,{applyHash:before.input.sha256,backupPath:join(folder,'repeat.local')});
   assert.equal(repeat.applied.applied.created,0);assert.equal(JSON.parse(await readFile(join(folder,'repeat.local'),'utf8')).records.length,8);
   const copy=adminStore(admin,'p4-restore'),backup=join(folder,'repeat.local'),sha=repeat.backup.sha256;
   await assert.rejects(restoreSnapshot(copy,project,backup,'bad',true),/Hash/);
   const restored=await restoreSnapshot(copy,project,backup,sha,true);
   assert.equal(restored.created,8+restored.audit);
   assert.equal((await restoreSnapshot(copy,project,backup,sha,true)).created,0);
   await copy.collection('educationV2Audit').doc().create({action:'newer'});
   await assert.rejects(restoreSnapshot(copy,project,backup,sha,true),/đích|Đích/);
   console.log('RESTORE',JSON.stringify(restored));
   console.log('MIGRATION',JSON.stringify({projects:first.input.projects,albums:first.input.albums,maxBytes:first.input.maxBytes,missingBefore:before.missingReferences.length,
     missingAfter:first.missingReferences.length,secondCreated:repeat.applied.applied.created,delta:repeat.applied.after.discrepancies.length}));
   await operationalScenario(async(role,path,command)=>{
     const response=await call(role==='staff'?'coordinator':role,path,command);
     const result=await response.json();assert(response.ok,path+' '+JSON.stringify(result));return result;
   });
   console.log('WORKFLOW PASS independent review, package, event, coordinator feedback linked to R&D');
   await new Promise(r=>setTimeout(r,1200));
   await auth.revokeRefreshTokens(people.find(p=>p.profile==='coordinator').uid);
   assert.equal((await call('coordinator','workspace')).status,401);
   console.log('AUTH PASS nonmember and revoked token denied; outbound channels closed even for admin');
   const measures=[];
   for(let i=0;i<5;i++){
     const start=performance.now();
     const response=await call('admin','catalog');assert.equal(response.status,200);
     assert((await response.json()).total>0);
     measures.push({...lastReads,ms:Math.round(performance.now()-start)});
   }
   for(let start=0;start<600;start+=200){
     const batch=db.batch();
     for(let i=start;i<start+200;i++)batch.create(db.collection('interactiveDevices').doc('sample-'+i),{name:'Fixture '+i});
     await batch.commit();
   }
   const metrics={},time=performance.now();
   assert.equal((await runFirestore(db,rows[0].binding,s=>s.all('device'),true,metrics)).length,600);
   console.log('READS',JSON.stringify({catalog:measures,at600:{...metrics,ms:Math.round(performance.now()-time)}}));
   await db.collection('interactiveDevices').doc('sample-extra').create({name:'Fixture 601'});
   await assert.rejects(runFirestore(db,rows[0].binding,s=>s.all('device'),true),{status:503});
   await assert.rejects(runFirestore(db,rows[0].binding,s=>s.put({kind:'term',id:'oversize',text:'a'.repeat(950000)})),{status:422});
   console.log('LIMITS PASS 600 allowed, 601 rejected, >950000 JSON bytes rejected');
 }finally{
   if(server){server.closeAllConnections();server.close();}
   await Promise.all(clientApps.map(app=>deleteApp(app)));await deleteAdmin(admin);
   await rm(folder,{recursive:true,force:true});
 }
});
