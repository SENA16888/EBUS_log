import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {runFirestore} from '../server/education/firestore.mjs';
import {albums} from '../server/education/pilot.mjs';
import {reconcile} from '../scripts/edu-reconcile.mjs';

assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:14319');
const app=initializeApp({projectId:'demo-education-p3'}),db=getFirestore(app);
try{
  const restored=await runFirestore(db,{id:'pilot-reviewer',rights:['view','review']},store=>{
    const diff=reconcile(store,albums);
    assert.deepEqual(diff.discrepancies,[]);
    const [delivery]=store.all('delivery'),[feedback]=store.all('feedback');
    assert.equal(delivery.snapshot.title,'Ngày hội hình học');
    assert.equal(feedback.delivery,delivery.id);
    assert.equal(feedback.revision,delivery.snapshot.slots[0].revision);
    assert.equal(store.get('programRevision',delivery.revision).status,'APPROVED_INTERNAL');
    return {albums:diff.importedAlbums,projects:diff.importedProjects,deliveries:store.all('delivery').length,feedback:store.all('feedback').length};
  },true);
  const audits=(await db.collection('educationV2Audit').count().get()).data().count;
  assert(audits>0);
  console.log('RESTORE PASS '+JSON.stringify({...restored,audits}));
}finally{await deleteApp(app);}
