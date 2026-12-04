import {randomUUID} from 'node:crypto';
import {body} from './api.mjs';
import {checkVersion,requireRight,need,eligible,can} from './workflow.mjs';
import {validText} from './programs.mjs';
import {fail} from './domain.mjs';
import {safeUrl} from '../../services/education/model.mjs';
const channels=['web','elearning','family','partner','school','sale'];
function channel(value){if(!channels.includes(value))fail('Phạm vi không hợp lệ');return value;}
function prose(v,key,required=false){
 if(!required && !v)return '';
 const text=validText(v,key,3000);
 if(/https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(text))fail('Văn bản đối ngoại không chứa link hoặc email');
 return text;
}
function active(store,id){
 const pub=need(store,'release',id);
 if(pub.status!=='PUBLISHED')fail('Ấn phẩm chưa phát hành',404);
 if(pub.targetKind==='program'){
  const p=need(store,'programRevision',pub.revision);
  if(p.status!=='APPROVED_INTERNAL')fail('Bản gói chưa duyệt');
  p.data.slots.forEach(s=>eligible(store,s.revision,'variant'));
 }else eligible(store,pub.revision,pub.targetKind);
 return pub;
}
export function distributionCommand(store,actor,c){
 const at=new Date().toISOString();
 if(c.op==='suggest'){
   requireRight(actor,'suggest');
   return store.tx(()=>{
    const rev=need(store,'revision',c.revision);
    eligible(store,rev.id,rev.targetKind);
    const proposal=store.put({kind:'suggestion',id:randomUUID(),revision:rev.id,actor:actor.id,source:validText(c.source,'nguồn'),text:validText(c.text,'đề xuất'),status:'PENDING',at});
    store.log(actor.id,'suggest',proposal.id);return {id:proposal.id};
   });
 }
 requireRight(actor,'view');
 if(actor.machine)fail('Agent chỉ được đề xuất',403);
 return store.tx(()=>{
   let item;
   if(c.op==='resolve'){
     requireRight(actor,'review');item=need(store,'suggestion',c.id);if(item.status!=='PENDING'||!['ACCEPTED','REJECTED'].includes(c.decision))fail('Quyết định không hợp lệ');
     item={...item,status:c.decision,reviewer:actor.id,reason:validText(c.reason,'lý do')};
   }else if(c.op==='offer'){
     requireRight(actor,'finance');
     const rev=eligible(store,c.revision,'variant');
     const policy=need(store,'policy',c.policyId);
     if(policy.revision!==rev.id || !policy.approved || !Number.isFinite(policy.amount) || policy.amount<0 || !policy.currency || !policy.asOf || !policy.approvedBy)fail('Chưa có giá trong chính sách đã xác nhận');
     if(c.quotationId && need(store,'quotation',c.quotationId).inactive)fail('Báo giá đã ngừng sử dụng');
     item={...(c.quotationId?{quotationId:c.quotationId}:{}),kind:'offer',id:randomUUID(),revision:rev.id,amount:policy.amount,currency:policy.currency,asOf:policy.asOf,policy:policy.id,actor:actor.id};
   }else if(c.op==='prepare'){
     requireRight(actor,'edit');
     const scope=channel(c.scope),kind=c.targetKind;
     if(!['core','variant','program'].includes(kind))fail('Loại không hợp lệ');
     const rev=kind==='program'?need(store,'programRevision',c.revision):eligible(store,c.revision,kind);
     if(rev.status!=='APPROVED_INTERNAL')fail('Chỉ xuất revision đã duyệt');
     if(kind==='program')rev.data.slots.forEach(s=>eligible(store,s.revision,'variant'));
     const source=c.copy || {};
     const copy={title:prose(source.title,'tên',true),summary:prose(source.summary,'giới thiệu',true),audience:prose(source.audience,'đối tượng'),outcome:prose(source.outcome,'mục tiêu'),conditions:prose(source.conditions,'điều kiện'),agenda:prose(source.agenda,'lịch trình'),worksheet:prose(source.worksheet,'tên worksheet'),book:prose(source.book,'sách'),kit:prose(source.kit,'kit')};
     const assets=(rev.data.assets||[]).filter(a=>c.assetIds?.includes(a.id)).map(a=>{
       const allowed=(process.env.EDU_PUBLIC_MEDIA_HOSTS||'').split(',').filter(Boolean);
       if(a.visibility!=='public'||a.rights!=='CLEARED'||a.consent!=='CLEARED'||!safeUrl(a.url)||!allowed.includes(new URL(a.url).hostname)||new URL(a.url).search)fail('Tư liệu chưa đủ điều kiện chia sẻ');
       return {title:prose(a.title,'tư liệu',true),url:a.url,credit:prose(a.credit,'nguồn')};
     });
     let price;
     if(c.offerId){if(scope!=='sale')fail('Chỉ dùng giá đã xác nhận cho Sale');const offer=need(store,'offer',c.offerId);if(offer.revision!==rev.id)fail('Giá khác revision');price={amount:offer.amount,currency:offer.currency,asOf:offer.asOf};}
     item={kind:'release',id:randomUUID(),targetKind:kind,target:rev.target,revision:rev.id,scope,status:'DRAFT',version:1,author:actor.id,at,copy,assets,price};
   }else{
     requireRight(actor,'publish');item=need(store,'release',c.id);checkVersion(item,c.version);
     if(c.op==='publish'){
       if(item.author===actor.id || item.status!=='DRAFT' || c.rightsConfirmed!==true || c.previewConfirmed!==true || c.privacyConfirmed!==true || item.scope==='family' && c.homeSafe!==true)fail('Cần người duyệt độc lập xác nhận nội dung, phạm vi và quyền tư liệu');
       item={...item,status:'PUBLISHED',reviewer:actor.id,rights:'CLEARED',at,version:item.version+1};store.put(item);active(store,item.id);
     }else if(c.op==='revoke'){
       if(item.status!=='PUBLISHED')fail('Ấn phẩm chưa phát hành');
       item={...item,status:'REVOKED',reason:validText(c.reason,'lý do'),at,version:item.version+1};
     }else fail('Thao tác không hợp lệ');
   }
   store.put(item);store.log(actor.id,c.op,item.id);return {id:item.id,status:item.status,version:item.version};
 });
}
export function projection(store,actor,scope,id){
 const pub=active(store,id);
 if(pub.scope!==channel(scope))fail('Không tìm thấy',404);
 if(!['web','family'].includes(scope) && !can(actor,'publish') && !can(actor,'channel:'+scope))fail('Ngoài phạm vi người nhận',403);
 return {schemaVersion:1,locale:'vi-VN',slug:pub.id,contentId:pub.target,revisionId:pub.revision,updatedAt:pub.at,visibility:pub.scope,rights:pub.rights,...pub.copy,assets:pub.assets,...(pub.price?{price:pub.price}:{})};
}
export async function distributionApi({store,actor,path,req,params}){
 if(path==='distribution' && req.method==='POST')return distributionCommand(store,actor,await body(req));
 if(path==='distribution' && req.method==='GET'){
   requireRight(actor,'view');
   const review=can(actor,'review')||can(actor,'publish');
   return {quotations:can(actor,'finance')?store.all('quotation').filter(x=>!x.inactive).map(({id,name})=>({id,name})):[],releases:store.all('release').filter(p=>p.revision===params.revision&&(review || p.author===actor.id)),
     suggestions:review?store.all('suggestion').filter(p=>p.revision===params.revision):[],
     policies:can(actor,'finance')?store.all('policy').filter(p=>p.revision===params.revision&&p.approved):[],
     offers:can(actor,'finance')||can(actor,'publish')?store.all('offer').filter(p=>p.revision===params.revision):[]};
 }
 if(path.startsWith('published/') && req.method==='GET'){
   const [,scope,id]=path.split('/');return projection(store,actor,scope,id);
 }
 if(path==='usage' && req.method==='POST'){
   requireRight(actor,'usage');const c=await body(req);projection(store,actor,c.scope,c.id);
   const key=[c.id,actor.id,validText(c.receipt,'mã lượt dùng',100)].join('/');
   return store.tx(()=>{if(!store.get('usage',key))store.put({kind:'usage',id:key,release:c.id,at:new Date().toISOString()});return {recorded:true};});
 }
 fail('Không tìm thấy',404);
}
