import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {fixture,approved,act,editor,reviewer,staff} from './education-helpers.mjs';
import {change,records} from '../server/education/workflow.mjs';
import {estimate} from '../services/education/model.mjs';
import {migrate} from '../server/education/store.mjs';
import {albums} from '../server/education/pilot.mjs';
import {verifiedActor} from '../server/education/identity.mjs';
test('trusted identity maps verified subject to server-side directory and expiry',()=>{
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const config={publicKey,issuer:'fixture',audience:'education'};
  const payload={sub:'a1',iss:'fixture',aud:'education',exp:500};
  const text=[{alg:'RS256'},payload].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
  const token=text+'.'+sign('RSA-SHA256',Buffer.from(text),privateKey).toString('base64url');
  assert.equal(verifiedActor(token,config,[{id:'viewer',subject:'a1'}],100).id,'viewer');
  assert.equal(verifiedActor(token,config,[{subject:'a1',active:false}],100),null);
  assert.equal(verifiedActor(token,config,[{subject:'a1'}],501),null);
});
test('derived variants pin approved core and independent core requires reason',()=>{
 const store=fixture(),core=approved(store);
 const base={op:'create',sourceKind:'core',sourceId:core.id,data:{title:'Hoạt động trường học'}};
 const v=change(store,editor,{...base,kind:'variant'});
 assert.equal(store.get('revision',v.revision).data.coreRevision,core.revision);
 assert.throws(()=>change(store,editor,{...base,kind:'core'}),/lý do/);
 const c=change(store,editor,{...base,kind:'core',reason:'Câu hỏi khoa học khác'});assert.notEqual(core.id,c.id);
});
test('archive and restore retain original approved snapshot and make editable draft',()=>{
 const s=fixture(),c=approved(s),before=s.get('revision',c.revision);
 act(s,reviewer,'core',c.id,'archive',{reason:'pilot'});act(s,reviewer,'core',c.id,'restore',{reason:'rà lại'});
 assert.deepEqual(s.get('revision',c.revision),before);assert(s.get('core',c.id).draft);
 assert(!records(s,staff).some(x=>x.id===c.id));
});
test('migration reimport flags changed source and rolls back new batch',()=>{
 const s=fixture(),a=structuredClone(albums);a[0].themes[0].name='Khác';
 assert(migrate(s,a).errors.length);assert.throws(()=>migrate(s,a,true));assert.equal(s.get('variant','pilot-lamp').legacy.name,'Đèn giấy');
});
test('staff view omits private asset and costs, estimate preserves unknown prices',()=>{
 const s=fixture(),c=approved(s);act(s,editor,'core',c.id,'save',{data:{assets:[{id:'one',title:'Riêng',url:'https://example.org/private',visibility:'private'}]}});
 assert.equal(records(s,editor).find(x=>x.id===c.id).data.assets.length,1);
 assert.equal(records(s,staff).find(x=>x.id===c.id).data.assets.length,0);
 const size={children:3,groupSize:1,parallel:1,slots:1};
 const b={type:'ITEM',id:'p',quantity:1,unit:'tờ',basis:'PER_CHILD',kind:'CONSUMABLE'};
 assert.equal(estimate([b],size).totalCost,null);assert.equal(estimate([{...b,cost:2}],size).totalCost,6);
});
