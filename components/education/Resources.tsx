import React,{useEffect,useState} from 'react';
import {api,label} from './client';
export function Resources({rights}:any){
 const [state,S]=useState<any>(null),[draft,D]=useState<any>({kind:'term',dimension:'domain'}),[err,E]=useState('');
 const load=()=>api('resources').then(S);
 useEffect(()=>{load().catch(e=>E(e.message));},[]);
 const write=async()=>{try{await api('resources',draft);D({kind:'term',dimension:'domain'});E('');await load();}catch(e){E(e.message);}};
 return <details><summary>Tài nguyên dùng chung</summary>{err&&<p role="alert">{err}</p>}
 {state&&[...state.terms,...state.assets,...state.templates].map(r=><button key={r.id} onClick={()=>D({...r})}>{r.title}{!r.active&&' (ngừng dùng)'}</button>)}
 {rights.includes('review')&&<article><div className="edu2-form"><label>Loại<select value={draft.kind} onChange={e=>D({kind:e.target.value,dimension:'domain'})}><option value="term">Thuật ngữ</option><option value="asset">Tư liệu</option><option value="resourceTemplate">Mẫu SOP / rubric</option></select></label>
 {['title',...(draft.kind==='term'?['dimension','aliases']:draft.kind==='asset'?['url','type','credit','visibility','rights','consent']:['type','text'])].map(k=><label key={k}>{{dimension:'Chiều phân loại',visibility:'Phạm vi',consent:'Quyền hình ảnh',type:'Loại',text:'Nội dung',credit:'Ghi nguồn'}[k]||label(k)}
 {['dimension','visibility','rights','consent','type'].includes(k)?<select value={draft[k]||''} onChange={e=>D({...draft,[k]:e.target.value})}><option value="">Chọn</option>{(k==='dimension'?['domain','topic','age','channel','format','difficulty','constraints']:k==='visibility'?['private','staff','public']:k==='type'?(draft.kind==='asset'?['DOCUMENT','VIDEO','BOOK','WORKSHEET','KIT']:['SOP','RUBRIC']):['UNKNOWN','CLEARED']).map(x=><option key={x} value={x}>{label(x)}</option>)}</select>:<input value={draft[k]||''} onChange={e=>D({...draft,[k]:e.target.value})}/>}</label>)}</div>
 <label><input type="checkbox" checked={draft.active!==false} onChange={e=>D({...draft,active:e.target.checked})}/>Đang dùng</label><button onClick={write}>Lưu tài nguyên</button><button onClick={()=>D({kind:'term',dimension:'domain'})}>Tạo mới</button></article>}</details>;
}
