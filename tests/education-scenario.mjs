import assert from 'node:assert/strict';
import {complete} from './education-helpers.mjs';

export async function operationalScenario(request){
  const approve=async(kind,title,coreRevision)=>{
    let row=await request('editor','change',{op:'create',kind,data:{...complete,title,rdTask:'rd-paper',...(coreRevision?{coreRevision}:{})}});
    const act=async(who,op,extra={})=>{
      row=await request(who,'change',{kind,id:row.id,version:row.version,op,reason:'Rà hồ sơ hình học mẫu',...extra});
    };
    await act('editor','submit');
    for(const area of ['science','pedagogy','rights','safety'])await act('reviewer','review',{area});
    if(kind==='variant'){
      await act('reviewer','pilot');
      await act('reviewer','test',{conditions:'12 vị trí, giấy màu',evidence:'Phiếu quan sát giả lập',result:'PASS'});
    }
    await act('reviewer','approve');
    return row;
  };
  const core=await approve('core','Nhận biết trục đối xứng');
  const variant=await approve('variant','Gấp giấy tìm trục đối xứng',core.revision);
  let program=await request('editor','program',{op:'save',data:{title:'Ngày hội hình học',children:12,targetMinutes:25,
    briefing:5,cleanup:5,slots:[{revision:variant.revision,minutes:15}],outcome:'Nhận biết trục đối xứng trên hình giấy'}});
  program=await request('reviewer','program',{op:'approve',id:program.id,version:program.version,reason:'Đã rà thời lượng và vật tư mẫu'});
  const delivery=await request('editor','program',{op:'deploy',id:program.id,version:program.version,refType:'event',refId:'pilot-event',override:'Chuẩn bị giấy cho từng bàn'});
  const exported=await request('staff','delivery-export?id='+delivery.id);
  assert.equal(exported.program.slots[0].revision,variant.revision);
  assert.equal(exported.program.stock[0].planned,12);
  await request('staff','program',{op:'feedback',delivery:delivery.id,revision:variant.revision,observation:'Cần thêm thời gian để so sánh hai nửa hình.'});
  const review=await request('reviewer','programs');
  assert(review.feedback.some(f=>f.delivery===delivery.id && f.revision===variant.revision && f.rdProject?.id==='rd-paper'));
  return {core,variant,program,delivery};
}
