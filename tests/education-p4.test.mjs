import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseConfig,validateBuild,allowsAccount,pilotRoute} from '../server/education/release.mjs';
import {inspectSource} from '../scripts/edu-staging-rehearsal.mjs';
import {prepareRoster} from '../scripts/edu-staging-roster.mjs';
import {albums} from '../server/education/pilot.mjs';
import {effectiveActor} from '../server/education/firebase-identity.mjs';

const preview={VERCEL_ENV:'preview',VITE_EDUCATION_TARGET:'staging',VITE_EDUCATION_V2:'true',VITE_EDUCATION_STAFF_AUTH:'true',
  EDU_STAGING_PROJECT_ID:'edu-staging',EDU_PRODUCTION_PROJECT_ID:'ebus-log',EDU_STAGING_API:'true',VITE_FIREBASE_PROJECT_ID:'edu-staging',
  VITE_FIREBASE_AUTH_DOMAIN:'edu-staging.firebaseapp.com',VITE_FIREBASE_STORAGE_BUCKET:'edu-staging.appspot.com',
  VITE_FIREBASE_API_KEY:'fixture',VITE_FIREBASE_MESSAGING_SENDER_ID:'123',VITE_FIREBASE_APP_ID:'1:123:web:fixture'};
test('Preview and production releases require independent targets and an explicit account cohort',()=>{
  validateBuild(preview);assert.equal(releaseConfig(preview).target,'staging');
  assert.throws(()=>validateBuild({VERCEL_ENV:'preview'}));
  validateBuild({VERCEL_ENV:'preview',VITE_FIREBASE_PROJECT_ID:'v1-staging',VITE_FIREBASE_AUTH_DOMAIN:'v1-staging.firebaseapp.com',VITE_FIREBASE_STORAGE_BUCKET:'v1-staging.appspot.com'});
  assert.throws(()=>validateBuild({VERCEL_ENV:'preview',VITE_EDUCATION_V2:'true'}));
  for(const patch of [{VERCEL_ENV:'production'},{EDU_PRODUCTION_PROJECT_ID:''},{EDU_STAGING_PROJECT_ID:'ebus-log'},{VITE_FIREBASE_PROJECT_ID:'ebus-log'}]){
    assert.throws(()=>validateBuild({...preview,...patch}));assert.equal(releaseConfig({...preview,...patch}),null);
  }
  const prod={...preview,VERCEL_ENV:'production',VITE_EDUCATION_TARGET:'production',VITE_FIREBASE_PROJECT_ID:'ebus-log',
    VITE_FIREBASE_AUTH_DOMAIN:'ebus-log.firebaseapp.com',VITE_FIREBASE_STORAGE_BUCKET:'ebus-log.appspot.com'};
  validateBuild(prod);assert.equal(releaseConfig(prod),null);
  const config=releaseConfig({...prod,EDU_PRODUCTION_API:'true',VITE_EDUCATION_COHORT:'member-one'});
  assert(allowsAccount(config,'member-one'));assert(!allowsAccount(config,'member'));assert(!allowsAccount({...config,cohort:''},'member-one'));
  for(const path of ['published/web/a','usage','distribution'])assert(!pilotRoute(path));
  assert(pilotRoute('delivery-export'));
});
test('four UAT profiles are distinct, ordinary staff cannot edit and none grant publication',()=>{
  const profiles=['admin','editor','reviewer','coordinator'];
  const people=profiles.map(profile=>({profile,uid:'fake-'+profile,accountId:'edu-uat-'+profile}));
  const rows=prepareRoster(people);
  for(const {account,binding} of rows)assert(!effectiveActor(binding,account).rights.includes('publish'));
  assert.deepEqual(effectiveActor(rows[3].binding,rows[3].account).rights,['view','feedback']);
  assert.throws(()=>prepareRoster([...people,people[0]]));assert.throws(()=>prepareRoster([{...people[0],accountId:'existing-staff'}]));
});
test('migration preflight records serialized document sizes, source totals and adapter/batch capacity',()=>{
  const plan=inspectSource(albums);
  assert.equal(plan.albums,2);assert.equal(plan.projects,3);assert.equal(plan.oversize.length,0);assert(plan.maxBytes>0);
  const large=structuredClone(albums);large[0].themes[0].description='a'.repeat(951000);
  assert(inspectSource(large).oversize.length>0);
  const many=[{id:'a',name:'mẫu',themes:Array.from({length:601},(_,i)=>({id:'t'+i,name:'T'+i}))}];
  assert.deepEqual(inspectSource(many).tooMany,['variant','revision']);assert(inspectSource(many).batchTooLarge);
});
