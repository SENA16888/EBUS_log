import {inEducationCohort} from '../../services/education/cohort.mjs';
export const pilotTarget=(import.meta as any).env.VITE_EDUCATION_TARGET;
export function educationVisible(accountId:string){
  return (import.meta as any).env.VITE_EDUCATION_V2==='true' && (!pilotTarget || inEducationCohort(accountId,(import.meta as any).env.VITE_EDUCATION_COHORT));
}
export async function api(path: string, command?: unknown) {
  const headers: Record<string,string> = {};
  if(stagingLogin){
    const {educationToken}=await import('../../services/education/staffLogin');
    const token=await educationToken();
    if(token)headers.Authorization='Bearer '+token;
    const account=localStorage.getItem('ebus_current_user');
    if(account && pilotTarget!=='staging')headers['X-EBUS-Account']=account;
  }
  const response = await fetch('/api/education/'+path, command === undefined ? {cache:'no-store',headers} : {
    method:'POST', headers:{...headers,'Content-Type':'application/json'}, body:JSON.stringify(command)
  });
  const result=await response.json().catch(()=>({error:'Dịch vụ Nội dung GD chưa kết nối.'}));
  if(!response.ok || result.error)throw Error(result.error || 'Không thể tải dữ liệu');
  return result;
}
export const stagingLogin = (import.meta as any).env.VITE_EDUCATION_STAFF_AUTH === 'true';
export async function signInStaff(){
  const {educationToken}=await import('../../services/education/staffLogin');
  await educationToken(true);
}
export async function downloadEducation(path:string) {
  const data=await api(path);
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;link.download='edulab-content.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export const labels: Record<string,string> = {
 title:'Tên',question:'Câu hỏi trung tâm',summary:'Giới thiệu',imageUrl:'URL ảnh bìa',domain:'Lĩnh vực',topic:'Chủ đề',aliases:'Từ đồng nghĩa',age:'Đối tượng',channel:'Kênh',format:'Hình thức',difficulty:'Độ khó',constraints:'Điều kiện triển khai',owner:'Người phụ trách',
 science:'Kiến thức',outcomes:'Mục tiêu quan sát được',misconceptions:'Ngộ nhận',applications:'Ứng dụng',assessment:'Đánh giá / rubric',script:'Kịch bản dẫn đoàn',questions:'Câu hỏi gợi mở',source:'Nguồn tri thức',rights:'Quyền sử dụng',
 instructions:'Hướng dẫn',setup:'Chuẩn bị',reset:'Thu dọn',supervision:'Giám sát',hazards:'Nguy cơ',controls:'Biện pháp kiểm soát',stop:'Điều kiện dừng',space:'Mặt bằng',staff:'Nhân sự',capacity:'Công suất mỗi ca',groupSize:'Trẻ mỗi nhóm',duration:'Hoạt động (phút)',resetMinutes:'Phút thu dọn trước lượt tiếp',prep:'Chuẩn bị (phút)',transition:'Chuyển trạm (phút)',worksheet:'URL worksheet',book:'Sách tham khảo',kit:'Mã kit / SKU',device:'Mã thiết bị',rdTask:'Mã dự án R&D',coreRevision:'Bản lõi đã duyệt',bom:'Giáo cụ',status:'Trạng thái',
 DRAFT:'Bản nháp',IN_REVIEW:'Chờ rà soát',TESTING:'Đang thử',LEGACY_UNVERIFIED:'Chưa kiểm chứng',PILOT_READY:'Đủ điều kiện thử',APPROVED_INTERNAL:'Đã duyệt nội bộ',ARCHIVED:'Lưu trữ',SUSPENDED:'Đình chỉ',NEEDS_REVISION:'Cần chỉnh sửa',
 core:'Mô-đun lõi',variant:'Hoạt động triển khai',collection:'Bộ sưu tập',program:'Gói chương trình'
};
export const label=(key:string)=>labels[key] || key;
export type LibraryProps = {inventory?:any[];packages?:any[];learningTracks?:any[];events?:any[];classes?:any[];onOpenLesson?:(link:any)=>void; accountId?:string};
