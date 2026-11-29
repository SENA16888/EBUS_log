import {migrate} from './store.mjs';
import {change} from './workflow.mjs';
export const actors=[
  {id:'pilot-editor',rights:['view','edit','test']},
  {id:'pilot-reviewer',rights:['view','edit','test','review','publish','cost','finance']},
  {id:'pilot-staff',rights:['view','feedback']},
  {id:'pilot-agent',machine:true,rights:['suggest']}
];
export const albums=[{id:'pilot-halloween',name:'Halloween',category:'STEM',ageGroup:'Tiểu học',themes:[
  {id:'pilot-lamp',name:'Đèn giấy',duration:'45phut',imageUrl:'https://invalid.example/cover.png',equipment:[{type:'ITEM',id:'paper',name:'Giấy',quantity:2}],lessonLinks:[{trackId:'pilot-track',lessonId:'pilot-lesson'}],steps:[{id:'step-1',title:'Quan sát',text:'Mô tả điều em quan sát.',linkUrl:'https://example.org/worksheet',linkLabel:'Phiếu quan sát'}]},
  {id:'pilot-gas',name:'Dự án mới',duration:'?',equipment:[],steps:[],lessonLinks:[]}]},
  {id:'pilot-spring',name:'Hoa yêu thương',themes:[{id:'pilot-paper',name:'Đèn giấy',duration:'30 phút',steps:[],equipment:[{type:'PACKAGE',id:'kit-paper',quantity:1}],lessonLinks:[]}]}];
export function seedPilot(store){
  if(store.get('setting','pilot'))return;
  migrate(store,albums,true);
  for(const row of [{kind:'rdProject',id:'rd-paper',name:'Hình học thực hành'},{kind:'event',id:'pilot-event',name:'Đoàn EH thử nghiệm'},{kind:'course',id:'pilot-class',name:'Lớp thử nghiệm'},{kind:'inventory',id:'paper',name:'Giấy',quantity:50,asOf:'2026-11-29T01:00:00.000Z'},{kind:'package',id:'kit-paper',name:'Bộ giấy',items:[{itemId:'paper',quantity:2}]}])store.put(row);
  for(const title of ['Vì sao đèn sáng khi mạch kín?','Quan sát hiện tượng tạo khí'])change(store,actors[0],{op:'create',kind:'core',data:{title,owner:actors[0].id}});
  store.put({kind:'setting',id:'pilot'});
}
