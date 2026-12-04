import {randomUUID} from 'node:crypto';
import {fields,gate,safeUrl} from '../../services/education/model.mjs';
import {entity,fail} from './domain.mjs';
export const can=(actor,right)=>actor?.active !== false && Array.isArray(actor?.rights) && (!actor.machine || right==='suggest') && actor.rights.includes(right);
export function requireRight(actor,right){if(!can(actor,right))fail('Không đủ quyền',403);}
export function need(store,kind,id){return typeof id==='string' && store.get(kind,id) || fail('Không tìm thấy '+kind,404);}
export function eligible(store,revId,kind){
  const rev=need(store,'revision',revId);
  const item=need(store,kind,rev.target);
  if(rev.targetKind!==kind || rev.status!=='APPROVED_INTERNAL' || ['ARCHIVED','SUSPENDED'].includes(item.status) || item.retired?.includes(rev.id))fail('Bản ghim không còn đủ điều kiện');
  if(kind==='variant')eligible(store,rev.data.coreRevision,'core');
  return rev;
}
export function checkVersion(item,v){if(item.version!==v)fail('Hồ sơ đã thay đổi. Tải bản mới để đối chiếu.',409);}
const textKeys=new Set([...Object.values(fields).flat(),'coreRevision','durationRaw','collectionName','equipmentNames']);
const shapes={steps:['id','title','text','imageUrl','linkUrl','linkLabel','minutes','actorRole','checkpoint','caution'],bom:['id','type','name','url','note','quantity','unit','basis','kind','cost','substitution'],lessons:['trackId','lessonId'],assets:['id','title','url','rights','visibility','type','credit','consent']};
function scalar(key,v){
  if(v===null || v==='')return v;
  if(typeof v!=='string' && typeof v!=='number') fail('Giá trị không hợp lệ: '+key);
  if(String(v).length>12000)fail('Nội dung quá dài');
  if(['imageUrl','linkUrl','url','worksheet'].includes(key) && !safeUrl(v))fail('Cần URL HTTPS hợp lệ');
  if(['cost','duration','prep','resetMinutes','transition','capacity','groupSize','quantity','minutes'].includes(key) && (!Number.isFinite(Number(v)) || Number(v)<0))fail('Số không hợp lệ: '+key);
  return v;
}
function cleanData(patch){
  if(!patch || Array.isArray(patch) || typeof patch!=='object')fail('Thiếu hồ sơ');
  const data={};
  for(const [key,v] of Object.entries(patch)){
    if(textKeys.has(key)){data[key]=scalar(key,v);continue;}
    if(!Object.hasOwn(shapes,key) || !Array.isArray(v) || v.length>300)fail('Trường không hợp lệ: '+key);
    data[key]=v.map(row=>Object.fromEntries(Object.entries(row).map(([k,val])=>{
      if(!shapes[key].includes(k))fail('Trường không hợp lệ: '+k);
      return [k,scalar(k,val)];
    })));
  }
  return data;
}
export function staffData(data){
  const copy=structuredClone(data);
  delete copy.owner;delete copy.rdTask;
  copy.imageUrl=safeUrl(copy.imageUrl);
  copy.steps=(copy.steps||[]).map(s=>({...s,imageUrl:safeUrl(s.imageUrl),linkUrl:safeUrl(s.linkUrl)}));
  copy.bom=(copy.bom||[]).map(s=>({type:s.type,id:s.id,name:s.name,unit:s.unit,quantity:s.quantity,basis:s.basis,kind:s.kind,url:safeUrl(s.url)}));
  copy.assets=(copy.assets||[]).filter(a=>a.visibility==='staff' || a.visibility==='public').map(a=>({...a,url:safeUrl(a.url)}));
  return copy;
}
export function records(store,actor,preview=false){
  requireRight(actor,'view');
  return ['core','variant','collection'].flatMap(kind=>store.all(kind).flatMap(item=>{
    const edit=!preview && (can(actor,'review') || can(actor,'edit') && (!item.owner || item.owner===actor.id));
    const ref=edit && item.draft || item.approved || item.legacyRevision;
    if((!edit && item.status==='ARCHIVED') || (kind!=='collection' && !ref))return [];
    const rev=ref && store.get('revision',ref);
    const data=structuredClone(rev?.data || item.data || {});
    if (edit && !can(actor,'cost')) data.bom?.forEach(row=>delete row.cost);
    if (kind==='collection' && !edit) {
      data.members=(data.members || []).filter(member=>{
        const m=store.get(member.kind,member.id);
        return m && m.status!=='ARCHIVED' && (m.approved || m.legacyRevision);
      });
    }
    const core=data.coreRevision && store.get('revision',data.coreRevision);
    const stale=core && store.get('core',core.target)?.approved!==core.id;
    return [{kind,id:item.id,code:item.code,version:item.version,approved:item.approved,revision:ref,updatedAt:rev?.at||item.data?.updatedAt||'',
      status:['ARCHIVED','SUSPENDED'].includes(item.status)?item.status:rev?.status || item.status,
      stale:!!stale,data:edit?data:staffData(data),editable:edit,
      missing:kind==='collection'?[]:gate(kind,data)}];
  }));
}
export function change(store,actor,c){
  requireRight(actor,'view');
  const {op,kind,id}=c;
  if(!['variant','core','collection'].includes(kind))fail('Loại hồ sơ không hợp lệ');
  const isReview=['review','approve','suspend','restore','reject','pilot'].includes(op);
  requireRight(actor,isReview?'review':op==='test'?'test':'edit');
  return store.tx(()=>{
    const item=op==='create'?entity(kind):need(store,kind,id);
    if(op!=='create')checkVersion(item,c.version);
    if(!isReview && op!=='test' && item.owner && item.owner!==actor.id && !can(actor,'review'))fail('Hồ sơ thuộc người khác',403);
    const revision=store.get('revision',item.draft || item.approved || item.legacyRevision || '');
    const data=revision?.data || {};
    const reason=String(c.reason || '').trim();
    const at=new Date().toISOString();
    if(op==='archive' || op==='suspend'){
      if(!reason)fail('Cần ghi lý do');
      item.status=op==='archive'?'ARCHIVED':'SUSPENDED';
      item.retired=store.all('revision').filter(r=>r.target===item.id && r.targetKind===kind && r.status==='APPROVED_INTERNAL').map(r=>r.id);
    }else if(op==='restore'){
      if(!reason || !['ARCHIVED','SUSPENDED'].includes(item.status))fail('Cần hồ sơ đã dừng và lý do');
      item.status='DRAFT';item.approved=null;
      if(revision && kind!=='collection') {
        item.draft=store.put({kind:'revision',id:randomUUID(),targetKind:kind,target:item.id,
          author:actor.id,at,status:'DRAFT',data:structuredClone(data)}).id;
      }
    }else if(['ARCHIVED','SUSPENDED'].includes(item.status))fail('Hồ sơ đã dừng');
    else if(kind==='collection'){
      if(op==='create'){if(!c.data?.title?.trim())fail('Cần tên bộ sưu tập');item.data={title:c.data.title,members:[]};}
      else if(op==='metadata'){
        const metadata={};
        for(const key of ['title','category','ageGroup','summary','coverImageUrl']) {
          if(c.data?.[key]!==undefined)metadata[key]=scalar(key,c.data[key]);
        }
        if(metadata.coverImageUrl && !safeUrl(metadata.coverImageUrl))fail('Cần URL HTTPS');
        item.data={...item.data,...metadata};
        if(!item.data.title?.trim())fail('Cần tên bộ sưu tập');
      }else if(op==='members'){
        if(!Array.isArray(c.members) || c.members.length>2000)fail('Danh sách không hợp lệ');
        const keys=new Set();
        item.data.members=c.members.map(({kind,id})=>{if(!['variant','core','program'].includes(kind))fail('Loại không hợp lệ');need(store,kind,id);const key=kind+':'+id;if(keys.has(key))fail('Trùng thành viên');keys.add(key);return {kind,id};});
      }else fail('Thao tác bộ sưu tập không hợp lệ');
    }else if(op==='create' || op==='save'){
      let inherited={};
      if(op==='create' && c.sourceId) {
        const source=records(store,actor).find(row=>row.kind===c.sourceKind && row.id===c.sourceId);
        if(!source || source.kind==='collection')fail('Không tìm thấy hồ sơ nguồn',404);
        if(kind==='core' && !reason)fail('Cần lý do tách mô-đun độc lập');
        const sourceData=source.data;
        const common=['question','science','outcomes','domain','topic','age','source','rights','misconceptions','assets','lessons'];
        inherited=Object.fromEntries(common.filter(k=>sourceData[k]!=null).map(k=>[k,structuredClone(sourceData[k])]));
        if(kind==='variant'){
          const pin=source.kind==='core'?source.approved:sourceData.coreRevision;
          if(!pin)fail('Cần ghim revision lõi đã duyệt');
          const core=eligible(store,pin,'core');
          if(source.kind==='core')inherited=Object.fromEntries(common.filter(k=>core.data[k]!=null).map(k=>[k,structuredClone(core.data[k])]));
          else for(const key of ['steps','bom','instructions','setup','reset','channel'])if(sourceData[key]!=null)inherited[key]=structuredClone(sourceData[key]);
          inherited.coreRevision=pin;
        }
        item.sourceRevision=source.kind==='core' && kind==='variant'?source.approved:source.revision;
      }
      const patch={...inherited,...cleanData(c.data)};
      for(const [field,kind] of [['device','device'],['rdTask','rdProject']]){
        if(patch[field] && patch[field]!==data[field] && need(store,kind,patch[field]).inactive)fail('Tham chiếu đã ngừng sử dụng');
      }
      if(patch.bom && !can(actor,'cost')){
        if(patch.bom.some(line=>line.cost!=null) || data.bom?.some(line=>line.cost!=null))fail('Quyền sửa giá vốn bắt buộc',403);
      }
      if(!item.owner)item.owner=actor.id;
      const next={...data,...patch,owner:item.owner};
      if(kind==='variant' && item.legacy){
        next.flags=(next.flags||[]).filter(flag=>{
          if(flag==='Tên tạm')return !next.title?.trim() || next.title.trim().toLocaleLowerCase('vi')==='dự án mới';
          if(flag==='Thời lượng chưa rõ')return !(Number(next.duration)>0);
          if(flag==='Thiếu đơn vị')return next.bom?.some(line=>!line.unit);
          if(flag==='Chưa rà nguồn')return !next.source || !next.rights;
          if(flag==='Trùng tên')return store.all('variant').some(other=>{
            if(other.id===item.id)return false;
            const ref=other.draft||other.approved||other.legacyRevision;
            return store.get('revision',ref)?.data.title?.trim().toLocaleLowerCase('vi')===next.title?.trim().toLocaleLowerCase('vi');
          });
          return true;
        });
      }
      if(!next.title?.trim() && !next.question?.trim())fail('Cần tên hoặc câu hỏi');
      if(next.coreRevision && (kind!=='variant' || !eligible(store,next.coreRevision,'core')))fail('Chỉ hoạt động được ghim vào bản lõi');
      const rev={kind:'revision',id:randomUUID(),targetKind:kind,target:item.id,author:actor.id,at,status:'DRAFT',data:next};
      item.draft=store.put(rev).id;item.status='DRAFT';
    }else{
      if(!item.draft || !revision)fail('Cần tạo bản nháp trước');
      const status=revision.status;
      if(op==='submit'){
        const missing=gate(kind,data);
        if(missing.length)fail('Còn thiếu: '+missing.join(', '));
        if(!['DRAFT','NEEDS_REVISION'].includes(status))fail('Không thể gửi ở trạng thái này');
        revision.status='IN_REVIEW';
      }else if(op==='review'){
        if(!['IN_REVIEW','PILOT_READY','TESTING'].includes(status) || actor.id===revision.author || !['science','pedagogy','safety','rights'].includes(c.area) || !reason)fail('Cần người rà độc lập, lĩnh vực và nhận xét');
        store.put({kind:'review',id:randomUUID(),revision:revision.id,area:c.area,actor:actor.id,at,reason});
      }else if(op==='reject'){
        if(!reason)fail('Cần lý do trả lại');revision.status='NEEDS_REVISION';
      }else if(op==='pilot'){
        if(status!=='IN_REVIEW' || !store.all('review').some(r=>r.revision===revision.id && r.area==='safety'))fail('Thiếu rà an toàn');
        revision.status='PILOT_READY';
      }else if(op==='test'){
        if(!['PILOT_READY','TESTING'].includes(status) || !reason || !c.conditions?.trim() || !c.evidence?.trim() || !['PASS','FAIL'].includes(c.result))fail('Cần thử có giám sát, điều kiện, kết quả và minh chứng');
        store.put({kind:'test',id:randomUUID(),revision:revision.id,actor:actor.id,at,conditions:c.conditions,observation:reason,evidence:c.evidence,result:c.result});
        revision.status=c.result==='FAIL'?'NEEDS_REVISION':'TESTING';
      }else if(op==='approve'){
        const reviews=store.all('review').filter(r=>r.revision===revision.id);
        const practical=kind==='variant' && data.format!=='DIGITAL';
        const areas=kind==='core'?['science','pedagogy','rights']:['science','pedagogy','safety','rights'];
        if(actor.id===revision.author || !reason || !['TESTING','IN_REVIEW'].includes(status) || gate(kind,data).length || areas.some(a=>!reviews.some(r=>r.area===a)) || practical && !store.all('test').some(t=>t.revision===revision.id && t.actor!==revision.author && t.result==='PASS'))fail('Chưa đủ rà soát, kiểm chứng độc lập hoặc lý do phê duyệt');
        if(kind==='variant')eligible(store,data.coreRevision,'core');
        revision.status='APPROVED_INTERNAL';item.approved=revision.id;item.draft=null;
      }else fail('Thao tác không hợp lệ');
      item.status=revision.status;store.put(revision);
    }
    if(op==='create' && store.all(kind).some(existing=>existing.code===item.code))fail('Trùng mã nội dung',409);
    item.version++;store.put(item);store.log(actor.id,op+(reason?' • '+reason.slice(0,200):''),item.id);
    return {id:item.id,version:item.version,revision:item.draft || item.approved};
  });
}
