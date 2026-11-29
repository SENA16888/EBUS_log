import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {handler,readSession,signSession} from '../server/education/api.mjs';
import {extendedApi} from '../server/education/programs.mjs';
import {distributionCommand,projection} from '../server/education/distribution.mjs';
import {fixture,approved,editor,reviewer,agent,staff} from './education-helpers.mjs';
test('AC-20 public by scope, independent approval, whitelisted copy, revoke, no secret fields',()=>{
 const s=fixture(), c=approved(s),v=approved(s,'variant',c.revision);
 const cmd={op:'prepare',targetKind:'variant',scope:'family',revision:v.revision,copy:{title:'Gia đình',summary:'Hoạt động quan sát',cost:100,secret:'private',imageUrl:'https://example.org/private'},assetIds:[]};
 const p=distributionCommand(s,editor,cmd);
 assert.throws(()=>projection(s,null,'family',p.id));assert.throws(()=>distributionCommand(s,editor,{op:'publish',id:p.id,version:p.version}));
 const publish={op:'publish',id:p.id,version:p.version,rightsConfirmed:true,previewConfirmed:true,privacyConfirmed:true};
 assert.throws(()=>distributionCommand(s,reviewer,publish));const ok=distributionCommand(s,reviewer,{...publish,homeSafe:true});
 const out=projection(s,null,'family',p.id);assert.equal(out.locale,'vi-VN');assert.equal(out.cost,undefined);assert(!JSON.stringify(out).includes('private'));assert.throws(()=>projection(s,null,'web',p.id));
 distributionCommand(s,reviewer,{op:'revoke',id:p.id,version:ok.version,reason:'Kết thúc phạm vi'});assert.throws(()=>projection(s,null,'family',p.id));
 const partner=distributionCommand(s,editor,{...cmd,scope:'partner'});distributionCommand(s,reviewer,{...publish,id:partner.id});assert.throws(()=>projection(s,null,'partner',partner.id));
});
test('AC-21 agent suggestions are sourced, audited and never applied to approved',()=>{
 const s=fixture(),c=approved(s),before=s.get('revision',c.revision);
 const cmd={op:'suggest',revision:c.revision,text:'Đề nghị bổ sung nguồn',source:'Phiếu thử fixture'};
 assert.throws(()=>distributionCommand(s,agent,{...cmd,source:''}));const p=distributionCommand(s,agent,cmd);assert.equal(s.get('suggestion',p.id).status,'PENDING');
 assert.throws(()=>distributionCommand(s,agent,{op:'publish',id:p.id}));distributionCommand(s,reviewer,{op:'resolve',id:p.id,decision:'ACCEPTED',reason:'Đã nhận'});
 assert.deepEqual(s.get('revision',c.revision),before);assert.equal(s.db.prepare('SELECT count(*) n FROM audit WHERE target=?').get(p.id).n,2);
});
test('Sale prices require a matching approved policy and finance authority',()=>{
 const s=fixture(),c=approved(s),v=approved(s,'variant',c.revision);
 const cmd={op:'offer',revision:v.revision,policyId:'fixture-policy',amount:1};
 assert.throws(()=>distributionCommand(s,reviewer,cmd));s.put({kind:'policy',id:cmd.policyId,revision:v.revision,amount:123,currency:'VND',approved:true,asOf:'2026-11-28',approvedBy:'fixture-finance'});
 assert.throws(()=>distributionCommand(s,staff,cmd));assert.equal(s.get('offer',distributionCommand(s,reviewer,cmd).id).amount,123);
});
test('HTTP enforces identity, mutation rights, stale revisions, backend error format',async()=>{
 const s=fixture(),secret='test'.repeat(10),actors=[editor,staff];
 const server=createServer(handler(s,{authenticate:req=>readSession(req.headers.cookie,secret,actors),extra:extendedApi}));server.listen(0,'127.0.0.1');await once(server,'listening');
 const url='http://127.0.0.1:'+server.address().port+'/api/education/';
 const post=(actor,data)=>fetch(url+'change',{method:'POST',headers:{'content-type':'application/json',cookie:'edu_session='+signSession(actor.id,secret)},body:JSON.stringify(data)});
 try{assert.equal((await fetch(url+'catalog')).status,401);assert.equal((await post(staff,{op:'create',kind:'core',data:{title:'X'},actor:editor})).status,403);
 const res=await post(editor,{op:'create',kind:'core',data:{title:'Test'}});assert.equal(res.status,200);const r=await res.json();
 const save={kind:'core',op:'save',version:r.version,id:r.id,data:{title:'Sửa'}};const responses=await Promise.all([post(editor,save),post(editor,save)]);assert.deepEqual(responses.map(x=>x.status).sort(),[200,409]);
 const seen=await fetch(url+'detail?kind=core&id='+r.id,{headers:{cookie:'edu_session='+signSession(staff.id,secret)}});assert.equal(seen.status,404);
 }finally{server.closeAllConnections();await new Promise(done=>server.close(done));s.db.close();}
});
