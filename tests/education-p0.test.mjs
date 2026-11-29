import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore,migrate} from '../server/education/store.mjs';
import {albums} from '../server/education/pilot.mjs';
import {change,records,eligible} from '../server/education/workflow.mjs';
import {estimate,minutes,search} from '../services/education/model.mjs';
import {signSession,readSession} from '../server/education/api.mjs';
import {fixture,act,approved,approveDraft,complete,editor,reviewer,staff} from './education-helpers.mjs';
test('AC-01 migrate counts, ordered steps, raw album and project references',()=>{
 const s=fixture();assert.equal(s.all('variant').length,3);for(const a of albums){
 assert.deepEqual(s.get('collection',a.id).data.members.map(m=>m.id),a.themes.map(t=>t.id));
 for(const p of a.themes)assert.deepEqual(s.get('variant',p.id).legacy,p);}
});
test('AC-02 idempotent migration, duration and flags',()=>{
 const s=fixture();assert.equal(migrate(s,albums,true).skipped,5);assert.equal(minutes('45phut'),45);assert.equal(minutes('1–2 giờ'),null);
 const rs=records(s,staff);assert(rs.find(x=>x.id==='pilot-paper').data.flags.includes('Trùng tên'));
 assert(rs.find(x=>x.id==='pilot-gas').data.flags.includes('Tên tạm'));assert.equal(rs.find(x=>x.id==='pilot-gas').data.durationRaw,'?');
});
test('AC-03 core rename and two variants keep codes and references',()=>{
 const s=fixture(),core=approved(s);const vs=[1,2].map(()=>change(s,editor,{op:'create',kind:'variant',data:{title:'A',coreRevision:core.revision}}));
 const code=s.get('core',core.id).code;act(s,editor,'core',core.id,'save',{data:{title:'B'}});
 assert.equal(s.get('core',core.id).code,code);assert.notEqual(vs[0].id,vs[1].id);for(const v of vs)assert.equal(s.get('revision',v.revision).data.coreRevision,core.revision);
});
test('AC-04 same variant in multiple collections and detach',()=>{
 const s=fixture(),m={kind:'variant',id:'pilot-lamp'};
 act(s,editor,'collection','pilot-spring','members',{members:[m]});act(s,editor,'collection','pilot-halloween','members',{members:[]});
 assert.deepEqual(s.get('collection','pilot-spring').data.members,[m]);assert.equal(s.all('variant').length,3);
});
test('AC-05 Vietnamese accents, unknown duration, combined filter and clear',()=>{
 const rs=records(fixture(),staff);assert.equal(search(rs,{q:'den giay',age:['Tiểu học'],maxDuration:45,status:['LEGACY_UNVERIFIED']}).length,1);
 assert.equal(search(rs,{q:'Dự án mới',maxDuration:99}).length,0);assert.equal(search(rs,{}).length,rs.length);
 assert.equal(search([{code:'ACT',status:'DRAFT',data:{title:'Đèn',channel:'EH'}}],{q:'den',channel:['EBUS']}).length,0);
});
test('AC-06 durable draft reopen and missing fields',()=>{
 const dir=mkdtempSync(join(tmpdir(),'edu-test-'));try{const file=join(dir,'fixture.sqlite');let s=openStore(file);const {id}=change(s,editor,{op:'create',kind:'core',data:{question:'Vì sao?'}});s.db.close();s=openStore(file);
 const r=records(s,editor).find(r=>r.id===id);assert.equal(r.status,'DRAFT');assert(r.missing.includes('science'));assert(!records(s,staff).some(r=>r.id===id));s.db.close();}finally{rmSync(dir,{recursive:true});}
});
test('AC-07 server gates reject missing safety and independent validations',()=>{
 const s=fixture(),c=approved(s);const v=change(s,editor,{op:'create',kind:'variant',data:{...complete,coreRevision:c.revision,hazards:''}});
 assert.throws(()=>act(s,editor,'variant',v.id,'submit'),/hazards/);
 act(s,editor,'variant',v.id,'save',{data:{hazards:'fixture'}});act(s,editor,'variant',v.id,'submit');
 assert.throws(()=>act(s,reviewer,'variant',v.id,'approve',{reason:'fixture'}),/kiểm chứng/);
});
test('AC-08 staff sees approved revision while draft changes',()=>{const s=fixture(),c=approved(s);act(s,editor,'core',c.id,'save',{data:{title:'Nháp mới'}});
 assert.equal(records(s,staff).find(r=>r.id===c.id).data.title,complete.title);assert.equal(s.get('revision',c.revision).status,'APPROVED_INTERNAL');});
test('AC-09 updated core flags pinned variant',()=>{const s=fixture(),c=approved(s),v=approved(s,'variant',c.revision);act(s,editor,'core',c.id,'save',{data:{title:'Lõi 2'}});approveDraft(s,'core',c.id);
 const r=records(s,staff).find(x=>x.id===v.id);assert(r.stale);assert.equal(r.data.coreRevision,c.revision);});
test('AC-10 server refuses staff mutation and hides drafts and private resources',()=>{const s=fixture();assert.throws(()=>change(s,staff,{op:'create',kind:'core',data:{title:'x'}}),/quyền/);
 const r=change(s,editor,{op:'create',kind:'core',data:{title:'Mật'}});assert(!records(s,staff).some(x=>x.id===r.id));
 const secret='s'.repeat(40);assert.equal(readSession('edu_session='+signSession('editor',secret),secret,[staff]),undefined);});
test('AC-11 stale edits and failed transaction leave previous data intact',()=>{const s=fixture(),c=approved(s);const old=s.get('core',c.id);act(s,editor,'core',c.id,'save',{data:{title:'1'}});
 assert.throws(()=>change(s,editor,{op:'save',kind:'core',id:c.id,version:old.version,data:{title:'2'}}),e=>e.status===409);
 const count=s.all('revision').length;assert.throws(()=>s.tx(()=>{s.put({kind:'revision',id:'fail'});throw Error('disk');}));assert.equal(s.all('revision').length,count);
});
test('AC-12 BOM bases, reusable units and package overlap',()=>{const base={type:'ITEM',id:'a',unit:'cái',quantity:1,kind:'CONSUMABLE'};const size={children:17,groupSize:4,slots:3,parallel:2};
 for(const [basis,count] of Object.entries({PER_CHILD:17,PER_GROUP:5,PER_SLOT:3,FIXED:1}))assert.equal(estimate([{...base,basis}],size).items[0].quantity,count);
 const packages=[{id:'kit',items:[{itemId:'a',quantity:3}]}];assert.equal(estimate([{...base,basis:'PER_GROUP',kind:'TOOL'},{...base,type:'PACKAGE',id:'kit',basis:'FIXED'}],size,packages).items[0].quantity,3);assert.equal(packages[0].items[0].quantity,3);
});
test('AC-13 archive blocks selection while pinned history survives',()=>{const s=fixture(),c=approved(s);act(s,reviewer,'core',c.id,'archive',{reason:'Rà lại'});assert.throws(()=>eligible(s,c.revision,'core'));assert.equal(s.get('revision',c.revision).data.title,complete.title);});
test('AC-22 dry run and UI rollback leave source and V2 records intact',()=>{const before=structuredClone(albums),s=openStore();assert.equal(migrate(s,albums).created,5);assert.equal(s.all('variant').length,0);
 migrate(s,albums,true);const c=approved(s);migrate(s,albums,true);assert.deepEqual(albums,before);assert(s.get('core',c.id));});
