import {openStore, migrate} from '../server/education/store.mjs';
import {actors,albums} from '../server/education/pilot.mjs';
import {change} from '../server/education/workflow.mjs';
export const [editor,reviewer,staff,agent]=actors;
export const complete={title:'Ánh sáng',question:'Ta thấy gì?',age:'Tiểu học',science:'Giải thích',outcomes:'Mô tả',source:'Tài liệu fixture',rights:'Pilot',channel:'EH',format:'WORKSHOP',instructions:'Quan sát mẫu',hazards:'Đã ghi nguy cơ fixture',controls:'Kiểm soát fixture',supervision:'Có người hướng dẫn',stop:'Dừng khi cần',setup:'Chuẩn bị',reset:'Thu dọn',capacity:12,groupSize:4,duration:15,staff:'1',space:'Trong nhà',bom:[{type:'ITEM',id:'paper',name:'Giấy',kind:'CONSUMABLE',basis:'PER_CHILD',quantity:1,unit:'tờ'}]};
export function fixture(){const store=openStore();migrate(store,albums,true);return store;}
export function act(store,actor,kind,id,op,extra={}){return change(store,actor,{op,kind,id,version:store.get(kind,id)?.version,...extra});}
export function approved(store,kind='core',coreRevision=null){
 const {id}=change(store,editor,{op:'create',kind,data:{...complete,...(coreRevision?{coreRevision}:{})}});
 return approveDraft(store,kind,id);
}
export function approveDraft(store,kind,id){
 const run=(actor,op,extra={})=>act(store,actor,kind,id,op,{reason:'Chứng cứ giả lập trong test',...extra});
 run(editor,'submit');
 for(const area of ['science','pedagogy','safety','rights'])run(reviewer,'review',{area});
 if(kind==='variant'){run(reviewer,'pilot');run(reviewer,'test',{conditions:'fixture',evidence:'fixture',result:'PASS'});}
 const {revision}=run(reviewer,'approve');
 return {id,revision};
}
