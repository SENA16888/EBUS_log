import {randomUUID} from 'node:crypto';
import {checkVersion,requireRight,need,can,eligible} from './workflow.mjs';
import {safeUrl,normalize,fields} from '../../services/education/model.mjs';
import {fail} from './domain.mjs';
import {body} from './api.mjs';
export async function resourcesApi({store,actor,req,path,params}){
 requireRight(actor,'view');
 if(path==='history' && req.method==='GET'){
   const rev=need(store,'revision',params.id),target=need(store,rev.targetKind,rev.target);
   if(!can(actor,'review') && !(can(actor,'edit')&&target.owner===actor.id))fail('Không đủ quyền',403);
   const data=structuredClone(rev.data);
   if(!can(actor,'cost'))data.bom?.forEach(line=>delete line.cost);
   return {at:rev.at,status:rev.status,data};
 }
 if(path!=='resources')fail('Không tìm thấy',404);
 if(req.method==='GET'){
   requireRight(actor,'edit');
   return {references:Object.fromEntries(['device','rdProject'].map(kind=>[kind,store.all(kind).filter(x=>!x.inactive).map(({id,name})=>({id,name}))])),terms:store.all('term'),assets:store.all('asset'),templates:store.all('resourceTemplate')};
 }
 if(req.method!=='POST')fail('Không hỗ trợ',405);
 requireRight(actor,'review');
 const c=await body(req);
 return store.tx(()=>{
   const kind=c.kind;
   if(!['term','asset','resourceTemplate'].includes(kind))fail('Loại tài nguyên không đúng');
   const existing=c.id?need(store,kind,c.id):null;
   if(existing)checkVersion(existing,c.version);
   const title=String(c.title||'').trim();
   if(!title || title.length>200)fail('Cần tên tài nguyên (tối đa 200 ký tự)');
   const record={kind,id:existing?.id||randomUUID(),version:(existing?.version||0)+1,title,active:c.active!==false};
   if(kind==='term'){
     if(!Object.values(fields).flat().includes(c.dimension))fail('Chiều phân loại không hợp lệ');
     if(store.all(kind).some(t=>t.id!==record.id&&t.dimension===c.dimension && normalize(t.title)===normalize(title)))fail('Thuật ngữ đã có');
     Object.assign(record,{dimension:c.dimension,aliases:String(c.aliases||'').slice(0,500)});
   }else if(kind==='asset'){
     const url=safeUrl(c.url);if(!url)fail('Cần URL HTTPS');
     Object.assign(record,{url,type:String(c.type||'DOCUMENT'),credit:String(c.credit||''),visibility:['staff','public'].includes(c.visibility)?c.visibility:'private',rights:c.rights==='CLEARED'?'CLEARED':'UNKNOWN',consent:c.consent==='CLEARED'?'CLEARED':'UNKNOWN'});
   }else Object.assign(record,{type:c.type==='RUBRIC'?'RUBRIC':'SOP',text:String(c.text||'').slice(0,12000)});
   store.put(record);store.log(actor.id,'resource:'+kind,record.id);return record;
 });
}
