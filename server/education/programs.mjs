import {randomUUID} from 'node:crypto';
import {body} from './api.mjs';
import {checkVersion,can,eligible,requireRight,need,staffData} from './workflow.mjs';
import {entity,fail} from './domain.mjs';
import {estimate} from '../../services/education/model.mjs';
import {distributionApi} from './distribution.mjs';

function number(value,name,min=0){
 const n=Number(value);
 if(value==null || value==='' || !Number.isSafeInteger(n) || n<min || n>100000)fail('Kiểm tra '+name);
 return n;
}
export function validText(v,name,max=2000){
 if(typeof v!=='string' || !v.trim() || v.length>max)fail('Kiểm tra '+name);
 return v.trim();
}
export function plan(store,data){
 const title=validText(data.title,'tên chương trình');
 if(!Array.isArray(data.slots)||!data.slots.length || data.slots.length>120)fail('Cần từ 1 đến 120 slot');
 const slots=[], warnings=[], loads=new Map();
 let end=0;
 const children=number(data.children,'sĩ số',1);
 const prep=number(data.briefing??0,'briefing'),cleanup=number(data.cleanup??0,'thu dọn');
 const packages=store.all('package').filter(p=>!p.inactive);
 const stock=[];
 for(const [index,s] of data.slots.entries()){
   const rev=eligible(store,s.revision,'variant'),d=rev.data;
   const minutes=number(s.minutes??d.duration,'phút hoạt động',1);
   const transition=number(s.transition??0,'nghỉ/chuyển trạm');
   const start=s.start==null || s.start===''?end:number(s.start,'bắt đầu');
   end=Math.max(end,start+minutes+transition);
   const groupSize=number(s.groupSize??d.groupSize??1,'trẻ mỗi nhóm',1);
   const parallel=number(s.parallel??1,'nhóm đồng thời',1);
   const serviceSlots=number(s.rounds??1,'số ca',1);
   const estimateResult=estimate(d.bom||[],{children,groupSize,parallel,slots:serviceSlots},packages);
   warnings.push(...estimateResult.warnings);
   if(!d.capacity || !d.staff || !d.space)warnings.push('Chưa đủ dữ liệu xác định công suất: '+d.title);
   else if(children>Number(d.capacity)*serviceSlots)warnings.push('Vượt công suất: '+d.title);
   for(const line of estimateResult.items){
     if(!loads.has(line.id))loads.set(line.id,[]);
     const direct=d.bom?.find(b=>b.type!=='PACKAGE' && b.id===line.id);
     const reusable=direct && ['REUSABLE','TOOL'].includes(direct.kind);
     loads.get(line.id).push({start,finish:reusable?start+minutes+Number(d.resetMinutes||0):Infinity,qty:line.quantity});
   }
   slots.push({order:index+1,revision:rev.id,variant:rev.target,title:d.title,start,minutes,transition,groupSize,parallel,rounds:serviceSlots,notes:String(s.notes||'').slice(0,2000),bom:estimateResult.items});
 }
 const total=prep+end+cleanup;
 const target=number(data.targetMinutes,'thời lượng cam kết',1);
 if(target!==total)warnings.push('Tổng lịch '+total+' phút khác thời lượng cấu hình '+target+' phút');
 for(const [id,uses] of loads){
   const item=store.get('inventory',id);
   const peak=Math.max(...uses.map(u=>uses.filter(v=>v.start<=u.start && v.finish>u.start).reduce((n,v)=>n+v.qty,0)));
   const available=item && !item.inactive ? item.quantity ?? null : null;
   stock.push({id,name:item?.name || id,planned:peak,snapshotQuantity:available,asOf:item?.asOf || null});
   if(available===null){warnings.push('Chưa có tồn xác nhận: '+id);continue;}
   if(peak>available)warnings.push('Thiếu nguồn lực đồng thời: '+id+' ('+peak+'/'+item.quantity+')');
 }
 return {title,children,stock,briefing:prep,cleanup,total,targetMinutes:target,slots,warnings:[...new Set(warnings)],outcome:String(data.outcome||'').slice(0,2000),audience:String(data.audience||'').slice(0,500),channel:String(data.channel||'').slice(0,500),conditions:String(data.conditions||'').slice(0,2000)};
}
const usable=(store,rev)=>rev.data.slots.forEach(s=>eligible(store,s.revision,'variant'));
export function programCommand(store,actor,c){
 requireRight(actor,'view');
 requireRight(actor,c.op==='feedback'?'feedback':c.op==='approve'?'review':'edit');
 return store.tx(()=>{
   let target;
   if(c.op==='save'){
     const item=c.id?need(store,'program',c.id):entity('program');
     if(c.id){checkVersion(item,c.version);if(item.owner!==actor.id&&!can(actor,'review'))fail('Không đủ quyền',403);}
     const data=plan(store,c.data);
     const rev=store.put({kind:'programRevision',id:randomUUID(),target:item.id,status:'DRAFT',author:actor.id,data,at:new Date().toISOString()});
     target=store.put({...item,owner:item.owner||actor.id,version:item.version+1,draft:rev.id,title:data.title});
   }else if(c.op==='approve'){
     const p=need(store,'program',c.id);checkVersion(p,c.version);const rev=need(store,'programRevision',p.draft);
     if(actor.id===rev.author || !c.reason?.trim())fail('Cần phê duyệt độc lập và lý do');usable(store,rev);
     store.put({...rev,status:'APPROVED_INTERNAL',reviewer:actor.id,reason:c.reason});
     target=store.put({...p,approved:rev.id,draft:null,status:'APPROVED_INTERNAL',version:p.version+1});
   }else if(c.op==='deploy'){
     const program=need(store,'program',c.id);checkVersion(program,c.version);const rev=need(store,'programRevision',program.approved);usable(store,rev);
     if(!['event','course'].includes(c.refType))fail('Cần loại liên kết sự kiện/lớp');if(need(store,c.refType,c.refId).inactive)fail('Nơi triển khai đã ngừng sử dụng');
     const prior=store.all('delivery').find(d=>d.revision===rev.id && d.refType===c.refType && d.refId===c.refId && d.override===String(c.override||'').slice(0,2000));
     if(prior)return {id:prior.id,revision:prior.revision};
     const slots=rev.data.slots.map(s=>({...s,data:staffData(eligible(store,s.revision,'variant').data)}));
     const snapshot={...rev.data,slots};
     target=store.put({kind:'delivery',id:randomUUID(),program:program.id,revision:rev.id,refType:c.refType,refId:c.refId,snapshot,override:String(c.override||'').slice(0,2000),at:new Date().toISOString(),actor:actor.id});
   }else if(c.op==='feedback'){
     const delivery=need(store,'delivery',c.delivery);
     if(!delivery.snapshot.slots.some(s=>s.revision===c.revision))fail('Revision không thuộc lần chạy');
     target=store.put({kind:'feedback',id:randomUUID(),delivery:delivery.id,revision:c.revision,observation:validText(c.observation,'quan sát tổng hợp'),severity:['normal','safety'].includes(c.severity)?c.severity:'normal',actor:actor.id,at:new Date().toISOString()});
   }else fail('Thao tác không hợp lệ');
   store.log(actor.id,c.op,target.id);return {id:target.id,version:target.version,revision:target.draft||target.approved||target.revision};
 });
}
export function programList(store,actor,preview=false){
 requireRight(actor,'view');
 return store.all('program').flatMap(p=>{
   const editor=!preview && (can(actor,'review') || can(actor,'edit') && actor.id===p.owner);
   const rev=store.get('programRevision',(editor && p.draft) || p.approved || '');
   if(!rev)return [];
   const warnings=[...rev.data.warnings];
   try{usable(store,rev);}catch{warnings.push('Bản ghim đã dừng. Không thể chạy mới.');}
   return [{id:p.id,code:p.code,version:p.version,approved:p.approved,revision:rev.id,status:rev.status,data:{...rev.data,warnings}}];
 });
}
export async function extendedApi({store,actor,path,req,params}){
 if(path==='delivery-export' && req.method==='GET'){
   requireRight(actor,'view');
   const delivery=need(store,'delivery',params.id);
   return {schemaVersion:1,locale:'vi-VN',visibility:'staff',programRevision:delivery.revision,
     deliveryId:delivery.id,reference:{type:delivery.refType,id:delivery.refId},updatedAt:delivery.at,
     instructions:delivery.override,program:delivery.snapshot};
 }
 if(path==='programs' && req.method==='GET'){
   requireRight(actor,'view');
   const programs=programList(store,actor,params.preview==='1');
   const deliveries=store.all('delivery').filter(d=>(!params.refType || d.refType===params.refType) && (!params.refId || d.refId===params.refId));
   const counts=params.preview!=='1' && can(actor,'review')?{cores:store.all('core').length,variants:store.all('variant').length,tests:store.all('test').length,deliveries:store.all('delivery').length,feedback:store.all('feedback').length,channelUses:store.all('usage').length,approvals:store.all('revision').filter(r=>r.status==='APPROVED_INTERNAL').length}:null;
   const feedback=params.preview!=='1' && can(actor,'review')?store.all('feedback').map(entry=>{
     const variant=store.get('revision',entry.revision);
     const id=variant?.data.rdTask || (variant?.data.coreRevision && store.get('revision',variant.data.coreRevision)?.data.rdTask);
     const project=id && store.get('rdProject',id);
     return project?{...entry,rdProject:{id:project.id,name:project.name}}:entry;
   }):[];
   return {programs,deliveries,counts,feedback,refs:(can(actor,'edit') && params.preview!=='1'?['event','course']:[]).flatMap(kind=>store.all(kind).filter(x=>!x.inactive).map(x=>({kind,id:x.id,name:x.name})))};
 }
 if(path==='program' && req.method==='POST')return programCommand(store,actor,await body(req));
 if(path==='estimate' && req.method==='POST'){requireRight(actor,'edit');return plan(store,await body(req));}
 return distributionApi({store,actor,path,req,params});
}
