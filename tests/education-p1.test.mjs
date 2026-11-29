import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,approved,act,editor,reviewer,staff} from './education-helpers.mjs';
import {plan,programCommand,programList} from '../server/education/programs.mjs';
function setup(){const s=fixture(),c=approved(s),v=approved(s,'variant',c.revision);
 s.put({kind:'inventory',id:'paper',quantity:12});s.put({kind:'event',id:'synthetic',name:'Đoàn EH pilot'});
 const data={title:'Đoàn EH/EBUS thử nghiệm',outcome:'Quan sát và giải thích',children:12,targetMinutes:64,briefing:5,cleanup:5,slots:[1,2,3].map(()=>({revision:v.revision,transition:3}))};
 const p=programCommand(s,editor,{op:'save',data});const a=programCommand(s,reviewer,{op:'approve',id:p.id,version:p.version,reason:'fixture'});
 return {s,c,v,p:a,data};}
test('AC-16 three pinned slots, briefing, transitions and cleanup',()=>{const {s,v,p,data}=setup();
 const r=s.get('programRevision',p.revision);assert.equal(r.data.total,64);assert(r.data.slots.every(x=>x.revision===v.revision));
 assert.throws(()=>plan(s,{...data,slots:[{revision:s.get('variant','pilot-lamp').legacyRevision}]}));});
test('AC-17 immutable delivery snapshot, scoped feedback and overrides',()=>{const {s,p,v}=setup();const d=programCommand(s,editor,{op:'deploy',id:p.id,version:p.version,refType:'event',refId:'synthetic',override:'Chia nhóm khác'});
 assert.equal(s.get('delivery',d.id).override,'Chia nhóm khác');assert.equal(s.get('programRevision',p.revision).data.override,undefined);
 const f=programCommand(s,staff,{op:'feedback',revision:v.revision,delivery:d.id,observation:'Cần thêm thời gian'});assert.equal(s.get('feedback',f.id).delivery,d.id);
 assert.throws(()=>programCommand(s,staff,{op:'feedback',revision:'wrong',delivery:d.id,observation:'fixture'}));});
test('AC-18 overlapping resource and timing conflicts, inventory unchanged',()=>{const {s,data}=setup();const report=plan(s,{...data,slots:data.slots.map(x=>({...x,start:0}))});assert(report.warnings.some(x=>x.includes('đồng thời')));assert(report.warnings.some(x=>x.includes('Tổng lịch')));assert.equal(s.get('inventory','paper').quantity,12);});
test('AC-19 suspended dependency blocks new deliveries; previous snapshot readable',()=>{const {s,p,v}=setup();const cmd={op:'deploy',id:p.id,version:p.version,refType:'event',refId:'synthetic'};const d=programCommand(s,editor,cmd);
 act(s,reviewer,'variant',v.id,'suspend',{reason:'fixture'});assert.throws(()=>programCommand(s,editor,cmd));assert(programList(s,staff)[0].data.warnings.some(x=>x.includes('dừng')));assert.equal(s.get('delivery',d.id).snapshot.slots[0].revision,v.revision);});
