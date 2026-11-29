import React, {useEffect, useState} from 'react';
import {api, label} from './client';

export function SharedInputs({onChange,data}:any) {
  const [resources,setResources]=useState<any>();
  const [error,setError]=useState('');
  useEffect(()=>{api('resources').then(setResources).catch(e=>setError(e.message));},[]);
  return <details><summary>Chọn từ tài nguyên dùng chung</summary>{error&&<p role="alert">{error}</p>}
    {resources?.terms.filter(r=>r.active).map(r=><button type="button" key={r.id} onClick={()=>onChange(r.dimension,r.title)}>{label(r.dimension)} · {r.title}</button>)}
    {resources?.templates.filter(r=>r.active).map(r=><button type="button" key={r.id} onClick={()=>onChange(r.type==='SOP'?'instructions':'assessment',r.text)}>{r.type} · {r.title}</button>)}
    {resources?.assets.filter(r=>r.active).map(r=><button type="button" key={r.id} disabled={data.assets?.some(a=>a.id===r.id)} onClick={()=>{
      const {id,title,url,credit,visibility,rights,consent,type}=r;
      onChange('assets',[...(data.assets||[]),{id,title,url,credit,visibility,rights,consent,type}]);
    }}>{r.title}</button>)}
  </details>;
}

export function RevisionHistory({items,current}:any) {
  const [selected,setSelected]=useState<any>(),[error,setError]=useState('');
  return <div><label>So sánh hồ sơ hiện tại với revision<select defaultValue="" onChange={async e=>{
    setError('');const id=e.target.value;if(!id){setSelected(null);return;}
    try{setSelected(await api('history?id='+encodeURIComponent(id)));}catch(e){setError(e.message);}
  }}><option value="">Chọn revision</option>{items?.map(r=><option key={r.id} value={r.id}>{label(r.status)} · {r.at||r.id}</option>)}</select></label>
  {error&&<p role="alert">{error}</p>}{selected&&<table><thead><tr><th>Trường</th><th>Revision đã chọn</th><th>Hiện tại</th></tr></thead><tbody>
  {[...new Set([...Object.keys(selected.data),...Object.keys(current)])].filter(key=>JSON.stringify(selected.data[key])!==JSON.stringify(current[key])).map(key=><tr key={key}><td>{label(key)}</td><td>{JSON.stringify(selected.data[key])}</td><td>{JSON.stringify(current[key])}</td></tr>)}</tbody></table>}</div>;
}

export function CollectionMetadata({record,onSave}:any){
  const [editing,setEditing]=useState(false),[form,setForm]=useState<any>({});
  if(!editing)return <button onClick={()=>{setForm(record.data);setEditing(true);}}>Sửa thông tin bộ sưu tập</button>;
  return <form onSubmit={async e=>{e.preventDefault();if(await onSave('metadata',{data:form}))setEditing(false);}}>
    {Object.entries({title:'Tên bộ sưu tập',category:'Danh mục',ageGroup:'Đối tượng',summary:'Mô tả',coverImageUrl:'URL ảnh bìa'}).map(([key,name])=><label key={key}>{name}<input value={form[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
    <button>Lưu thay đổi</button><button type="button" onClick={()=>setEditing(false)}>Hủy</button></form>;
}
