import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {runFirestore} from '../server/education/firestore.mjs';
import {handler} from '../server/education/api.mjs';
import {extendedApi} from '../server/education/programs.mjs';
import {operationalScenario} from './education-scenario.mjs';
import {actors,albums} from '../server/education/pilot.mjs';
import {migrate} from '../server/education/store.mjs';
import {reconcile} from '../scripts/edu-reconcile.mjs';

test('Firestore emulator: migration, retry, native projections, scoped refs, real transactions and event feedback',async()=>{
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:14319','Only run against the isolated loopback emulator');
  const app=initializeApp({projectId:'demo-education-p3'});
  const db=getFirestore(app);
  const localActors=actors.map(a=>({...a,sources:['event','inventory','course','package','quotation','rdProject']}));
  await Promise.all(localActors.map(a=>db.collection('userAccounts').doc(a.id).set({isActive:true,role:'ADMIN'})));
  await db.collection('inventoryItems').doc('paper').set({name:'Giấy',availableQuantity:50,unitCost:500});
  await db.collection('rdProjects').doc('rd-paper').set({title:'Hình học thực hành'});
  await db.collection('events').doc('pilot-event').set({name:'Ngày hội mẫu'});
  const api=handler(null,{authenticate:req=>localActors.find(a=>a.id==='pilot-'+req.headers['x-fixture']),
    run:(actor,work)=>runFirestore(db,actor,work),extra:extendedApi});
  const server=createServer(api);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const invoke=async(role,path,command)=>fetch('http://127.0.0.1:'+server.address().port+'/api/education/'+path,{
    method:command?'POST':'GET',headers:{'x-fixture':role,'Content-Type':'application/json'},body:command&&JSON.stringify(command)});
  const request=async(...args)=>{const r=await invoke(...args);const data=await r.json();assert(r.ok,JSON.stringify(data));return data;};
  try{
    const migrateCopy=()=>runFirestore(db,localActors[0],store=>migrate(store,albums,true));
    assert.equal((await migrateCopy()).created,5);
    assert.equal((await migrateCopy()).created,0);
    const comparison=await runFirestore(db,localActors[0],s=>reconcile(s,albums),true);
    assert.deepEqual(comparison.discrepancies,[]);
    const flow=await operationalScenario(request);
    const snapshot=await request('staff','delivery-export?id='+flow.delivery.id);
    assert.equal(snapshot.program.stock[0].snapshotQuantity,50);assert(snapshot.program.stock[0].asOf);
    assert.equal((await db.collection('inventoryItems').doc('paper').get()).get('availableQuantity'),50);
    const newDraft=await request('editor','change',{op:'create',kind:'core',data:{title:'Bản phối hợp'}});
    const save={op:'save',kind:'core',id:newDraft.id,version:newDraft.version,data:{title:'Ca biên tập'}};
    const race=await Promise.all([invoke('editor','change',save),invoke('editor','change',save)]);
    assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
    const refs=await runFirestore(db,{...localActors[0],sources:[]},s=>s.all('inventory'),true);
    assert.deepEqual(refs,[]);
    await assert.rejects(runFirestore(db,localActors[0],s=>s.put({kind:'inventory',id:'paper'})),{status:403});
    const before=(await db.collection('educationV2Audit').count().get()).data().count;
    await assert.rejects(runFirestore(db,localActors[0],s=>{s.log('fixture','aborted','test');s.put({kind:'term',id:'aborted'});throw Error('abort');}));
    assert.equal((await db.collection('educationV2Audit').count().get()).data().count,before);
    assert.equal(await runFirestore(db,localActors[0],s=>s.get('term','aborted'),true),null);
    await db.collection('userAccounts').doc(localActors[0].id).update({isActive:false});
    assert.equal((await invoke('editor','catalog')).status,403);
    console.log('Local emulator: 2 albums, 3 projects, 0 differences; concurrent saves 200/409; rollback preserved audit and records.');
  }finally{server.close();await deleteApp(app);}
});
