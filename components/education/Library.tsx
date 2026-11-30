import React,{useState,useEffect} from 'react';
import {LibraryBig,BookOpen,Search,ArrowLeft} from 'lucide-react';
import {api,label,LibraryProps,stagingLogin,signInStaff} from './client';
import {Detail} from './Record';
import {Programs} from './Programs';
import {Resources} from './Resources';
import './education.css';
export function EducationLibrary(props:LibraryProps){
 const [query,Q]=useState(()=>new URLSearchParams(location.hash.startsWith('#edu?')?location.hash.slice(5):''));
 const [catalog,C]=useState<any>(null),[error,E]=useState(''),[tick,T]=useState(0);
 const [preview,P]=useState(false),[table,V]=useState(false),[loading,L]=useState(true);
 const [newKind,N]=useState(''),[title,A]=useState(''),[busy,B]=useState(false);
 const userKey='edu-favorites:'+String(props.accountId || catalog?.actor?.id || '');
 const savedFavorites=()=>{try{return JSON.parse(localStorage.getItem(userKey)||'[]') as string[];}catch{return [];}};
 const toggleFavorite=(id:string)=>{const ids=savedFavorites();localStorage.setItem(userKey,JSON.stringify(ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]));T(tick+1);};
 const update=(next:URLSearchParams)=>{history.pushState(null,'','#edu?'+next);Q(next);};
 const set=(key:string,value:string)=>{const p=new URLSearchParams(query);if(key!=='offset')p.delete('offset');if(key==='kind')p.delete('program');if(value)p.set(key,value);else p.delete(key);update(p);};
 useEffect(()=>{const cb=()=>Q(new URLSearchParams(location.hash.slice(5)));window.addEventListener('popstate',cb);return()=>window.removeEventListener('popstate',cb);},[]);
 useEffect(()=>{let active=true;const p=new URLSearchParams(query);if(preview)p.set('preview','1');if(query.has('saved')){const ids=savedFavorites();for(const id of ids.length?ids:['__empty__'])p.append('favorite',id);}L(true);E('');
 api('catalog?'+p).then(r=>{if(props.accountId && r.actor.id!==props.accountId)throw Error('Phiên biên tập không khớp tài khoản EBUS.');if(active)C(r);}).catch(e=>{if(active){E(e.message);C(null);}}).finally(()=>{if(active)L(false);});
 return()=>{active=false;};},[query,tick,preview,props.accountId]);
 const open=(kind:string,id:string)=>{const p=new URLSearchParams(query);if(kind==='program'){p.set('kind','program');p.set('program',id);p.delete('type');p.delete('id');}else{p.set('type',kind);p.set('id',id);}update(p);};
 const rights:string[]=catalog?.actor.rights || [];
 const kind=query.get('kind') || '';
 const create=async()=>{B(true);try{const r=await api('change',{op:'create',kind:newKind,data:{title}});open(newKind,r.id);N('');A('');}catch(e){E(e.message);}finally{B(false);}};
 return <section className="edu2"><header><LibraryBig/><strong>EDULAB</strong><span>Thư viện nội dung giáo dục</span>{rights.includes('edit')&&<button onClick={()=>P(!preview)}>{preview?'Quay lại quản trị':'Xem như nhân viên'}</button>}</header>
 {error&&<p role="alert">{error} {stagingLogin&&<button onClick={()=>signInStaff().then(()=>T(tick+1)).catch(e=>E(e.message))}>Xác minh tài khoản nhân viên</button>} <button onClick={()=>T(tick+1)}>Thử lại</button></p>}
 {loading&&!catalog&&<p>Đang tải thư viện…</p>}
 {catalog&&<main>{query.has('id')?<><button onClick={()=>{const p=new URLSearchParams(query);p.delete('id');p.delete('type');update(p);}}><ArrowLeft size={14}/> Thư viện</button><Detail key={query.get('id')+String(preview)} {...props} id={query.get('id')} kind={query.get('type')} rights={preview?['view']:rights} preview={preview} open={open} /></>:<>
 <h1>Thư viện nội dung giáo dục</h1><nav>{[['','Tất cả'],['core',label('core')],['variant',label('variant')],['collection',label('collection')],['program',label('program')]].map(([v,l])=><button aria-pressed={kind===v} key={v} onClick={()=>set('kind',v)}>{l}</button>)}</nav>
 {kind==='program'?<Programs focusId={query.get('program')} key={String(preview)} {...props} preview={preview} rights={preview?['view']:rights}/>:<>
 <div className="edu2-tools"><label><Search size={15}/> Tìm nội dung<input placeholder="Tên, mã, câu hỏi, giáo cụ…" value={query.get('q')||''} onChange={e=>set('q',e.target.value)}/></label><label>Tối đa (phút)<input type="number" min="0" value={query.get('maxDuration')||''} onChange={e=>set('maxDuration',e.target.value)}/></label>
 <details><summary>Bộ lọc</summary>{Object.entries(catalog.facets).map(([key,options]:any)=><fieldset key={key}><legend>{label(key)}</legend>{options.map(value=><label key={value}><input type="checkbox" checked={query.getAll(key).includes(value)} onChange={e=>{const p=new URLSearchParams(query);p.delete('offset');if(e.target.checked)p.append(key,value);else p.delete(key,value);update(p);}}/>{label(value)}</label>)}</fieldset>)}</details>
 <label>Sắp xếp<select value={query.get('sort')||''} onChange={e=>set('sort',e.target.value)}><option value="">Mới nhất</option><option value="name">Theo tên</option></select></label><button aria-pressed={query.has('saved')} onClick={()=>set('saved',query.has('saved')?'':'1')}>Yêu thích</button><button onClick={()=>update(new URLSearchParams())}>Xóa bộ lọc</button><button onClick={()=>V(!table)}>{table?'Xem thẻ':'Xem danh sách'}</button></div>
 {(rights.includes('edit') || rights.includes('review'))&&!preview&&<div className="edu2-actions"><button onClick={()=>set('queue',query.get('queue')?'':'1')} aria-pressed={query.has('queue')}>Hàng đợi R&D</button>{rights.includes('edit')&&['core','variant','collection'].map(k=><button key={k} onClick={()=>N(k)}>+ {label(k)}</button>)}</div>}
 {rights.includes('edit')&&!preview&&<Resources rights={rights}/>}
 {newKind&&!preview&&<form onSubmit={e=>{e.preventDefault();create();}}><label>Tên {label(newKind)}<input autoFocus required value={title} onChange={e=>A(e.target.value)}/></label><button disabled={busy}>Tạo</button><button type="button" onClick={()=>N('')}>Hủy</button></form>}
 <p>{catalog.total} kết quả</p><div className={table?'edu2-list':'edu2-grid'}>{catalog.items.map(r=><div key={r.kind+r.id}><button className="edu2-card" onClick={()=>open(r.kind,r.id)}>{!table&&<div className="edu2-cover"><BookOpen/>{r.data.imageUrl&&<img src={r.data.imageUrl} alt="" onError={e=>{e.currentTarget.hidden=true;}}/>}</div>}<small>{label(r.kind)} · {r.code}</small><strong>{r.data.title || r.data.question}</strong><span>{r.data.question || r.data.summary}</span><small>{[label(r.status),r.data.age,r.data.channel,r.data.duration && r.data.duration+' phút'].filter(Boolean).join(' · ')}</small></button><button aria-pressed={savedFavorites().includes(r.id)} onClick={()=>toggleFavorite(r.id)}>{savedFavorites().includes(r.id)?'Bỏ yêu thích':'Lưu yêu thích'}</button></div>)}</div>
 {!catalog.total&&<p>Chưa tìm thấy nội dung phù hợp.</p>}
 {Number(query.get('offset'))>0&&<button onClick={()=>set('offset',String(Math.max(0,Number(query.get('offset'))-36)))}>Trang trước</button>}
 {Number(query.get('offset'))+36<catalog.total&&<button onClick={()=>set('offset',String(Number(query.get('offset'))+36))}>Trang tiếp</button>}
 </>}</>}</main>}</section>;
}
