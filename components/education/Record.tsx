import React,{useEffect,useRef,useState} from 'react';
import {fields,estimate,safeUrl} from '../../services/education/model.mjs';
import {api,label,downloadEducation} from './client';
import {SharedInputs, RevisionHistory, CollectionMetadata} from './RevisionTools';
import {Distribution} from './Distribution';
const groups:any={steps:['title','text','imageUrl','linkUrl','linkLabel','minutes','actorRole','checkpoint','caution'],bom:['type','id','name','quantity','unit','basis','kind','url'],lessons:['trackId','lessonId'],assets:['title','type','url','rights','visibility','credit','consent']};
const names:any={steps:'Các bước',lessons:'Bài Elearning',assets:'Tư liệu',bom:'Giáo cụ',type:'Loại',id:'Mã liên kết',name:'Tên',text:'Nội dung',linkUrl:'URL tài liệu',linkLabel:'Nhãn tài liệu',actorRole:'Người thực hiện',checkpoint:'Kết quả cần quan sát',caution:'Lưu ý',minutes:'Số phút',quantity:'Số lượng',unit:'Đơn vị',basis:'Định mức',kind:'Loại vật tư',url:'URL',trackId:'Mã lộ trình',lessonId:'Mã bài học',visibility:'Phạm vi',credit:'Ghi nguồn',consent:'Phạm vi đồng ý',cost:'Giá vốn'};
const options:any={basis:['PER_CHILD','PER_GROUP','PER_SLOT','FIXED'],kind:['CONSUMABLE','REUSABLE','TOOL','DOCUMENT'],visibility:['private','staff','public']};
function Rows({field,rows,change,props}:any){
 const patch=(i:number,key:string,value:any)=>change(rows.map((r,index)=>index===i?{...r,[key]:value}:r));
 return <details><summary>{names[field]} ({rows.length})</summary>{rows.map((r,i)=><article key={i}><div className="edu2-form">{[...groups[field],...(field==='bom' && props.rights.includes('cost')?['cost']:[])].map(key=>{
 let opts=options[key];if(field==='bom'&&key==='type')opts=['ITEM','PACKAGE','LINK','MANUAL'];
 const refs=key==='id'&&field==='bom'?(r.type==='ITEM'?props.inventory:r.type==='PACKAGE'?props.packages?.filter(p=>!p.packageType||p.packageType==='EDUCATION'):null):key==='trackId'?props.learningTracks:key==='lessonId'?props.learningTracks?.find(t=>t.id===r.trackId)?.lessons:null;
 return <label key={key}>{names[key]||label(key)}{refs?<select value={r[key]||''} onChange={e=>patch(i,key,e.target.value)}><option value="">Chọn từ danh mục</option>{r[key]&&!refs.some(x=>x.id===r[key])&&<option>{r[key]}</option>}{refs.map(x=><option key={x.id} value={x.id}>{x.title||x.name}</option>)}</select>:opts?<select value={r[key]||''} onChange={e=>patch(i,key,e.target.value)}><option value="">Chưa xác định</option>{opts.map(v=><option key={v}>{v}</option>)}</select>:<input value={r[key]??''} onChange={e=>patch(i,key,e.target.value)}/>}</label>;})}</div><button type="button" onClick={()=>change(rows.filter((_,j)=>j!==i))}>Bỏ dòng</button> {i>0&&<button type="button" onClick={()=>{const next=[...rows];[next[i-1],next[i]]=[next[i],next[i-1]];change(next);}}>Lên một vị trí</button>}</article>)}<button type="button" onClick={()=>change([...rows,field==='steps'?{id:crypto.randomUUID(),title:''}:field==='bom'?{type:'ITEM',quantity:1}:{}])}>Thêm dòng</button></details>;
}
export function Detail(props:any){
 const {kind,id,preview,rights}=props;
 const [r,R]=useState<any>(null),[draft,D]=useState<any>(null),[err,E]=useState(''),[notice,N]=useState(''),[busy,B]=useState(false),[dirty,Y]=useState(false);
 const [reason,S]=useState(''),[area,A]=useState('science'),[conditions,C]=useState(''),[evidence,F]=useState(''),[result,U]=useState('PASS');
 const [copyTitle,setCopyTitle]=useState('');
 const [refs,setRefs]=useState<Record<string,any[]>>({});
 const [choices,H]=useState<any[]>([]),[size,Z]=useState({children:20,groupSize:5,slots:1,parallel:4});
 const live=useRef(true),pending=useRef(false),base=useRef(0);
 const load=async()=>{const row=await api('detail?'+new URLSearchParams({kind,id,preview:preview?'1':'0'}));if(live.current){R(row);base.current=row.version;}return row;};
 useEffect(()=>{live.current=true;load().catch(e=>E(e.message));return()=>{live.current=false;};},[id,preview]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};const navigate=(e:MouseEvent)=>{const target=e.target as HTMLElement;if(target.closest('button,a') && !target.closest('[data-draft]') && !confirm('Rời hồ sơ và bỏ thay đổi chưa lưu?')){e.preventDefault();e.stopPropagation();}};window.addEventListener('beforeunload',warn);document.addEventListener('click',navigate,true);return()=>{window.removeEventListener('beforeunload',warn);document.removeEventListener('click',navigate,true);};},[dirty]);
 const edit=(k:string,v:any)=>{D((d:any)=>({...d,[k]:v}));Y(true);N('Chưa lưu');};
 const save=async()=>{
 if(!draft || pending.current)return;pending.current=true;B(true);E('');
 try{
   const updated=await api('change',{op:'save',kind,id,version:base.current,data:draft});
   base.current=updated.version;Y(false);D({});N('Đã lưu');
   R(previous=>({...previous,version:updated.version,revision:updated.revision,data:{...previous.data,...draft}}));
   try{await load();}catch{N('Đã lưu. Chưa tải được trạng thái mới nhất.');}
 }
 catch(e){E(e.message);N('Bản đang sửa vẫn được giữ');}
 finally{pending.current=false;B(false);}
 };
 useEffect(()=>{if(!dirty || busy || err || !draft)return;const timer=setTimeout(save,1500);return()=>clearTimeout(timer);},[draft,dirty,busy,err]);
 const action=async(op:string,extra:any={})=>{B(true);E('');try{await api('change',{op,kind,id,version:r.version,reason,area,conditions,evidence,result,...extra});await load();N('Đã ghi nhận');S('');return true;}catch(e){E(e.message);return false;}finally{B(false);}};
 const choose=async(type:string)=>{if(type==='program'){const page=await api('programs');H(page.programs.map(p=>({...p,kind:'program'})));return;}const values=[];let offset=0,total=0;do{const page=await api('catalog?kind='+type+'&offset='+offset);values.push(...page.items);total=page.total;offset+=36;}while(offset<total);H(values);};
 if(!r)return <p role={err?'alert':'status'}>{err||'Đang tải hồ sơ…'}</p>;
 const duplicate=async(newKind:string)=>{try{const fresh=await api('change',{op:'create',kind:newKind,sourceKind:kind,sourceId:id,reason,data:{title:copyTitle}});props.open(newKind,fresh.id);}catch(e){E(e.message);}};
 const d=r.data,editable=rights.includes('edit') && (r.editable || r.status==='LEGACY_UNVERIFIED' || kind==='collection');
 const openEditor=()=>{api('resources').then(x=>setRefs({device:x.references.device,rdTask:x.references.rdProject})).catch(e=>E(e.message));D({});N('');E('');if(kind==='variant')choose('core').catch(e=>E(e.message));};
 const data={...d,...draft};
 let budget:any;try{budget=estimate(d.bom||[],size,props.packages||[]);}catch{}
 return <div><small>{label(kind)} · {r.code}</small><h1>{d.title||d.question}</h1><p>{label(r.status)} {r.stale&&'· Cần rà cập nhật lõi'}</p>
 {r.status==='LEGACY_UNVERIFIED'&&<p className="notice">Hồ sơ cũ chưa được kiểm chứng theo quy trình V2.</p>}
 {err&&<p role="alert">{err} <button onClick={()=>{load().then(()=>N('Đã tải bản máy chủ. Đối chiếu trước khi lưu lại.')).catch(e=>E(e.message));}}>Xem bản máy chủ</button></p>}{notice&&<p role="status">{notice}</p>}
 {kind==='collection'&&editable&&<CollectionMetadata record={r} onSave={action}/>}
 {kind==='collection'?<article><h2>Nội dung trong bộ sưu tập</h2>{(d.members||[]).map((m,i)=><div className="edu2-row" key={m.id}><button onClick={()=>props.open(m.kind,m.id)}>{r.memberTitles?.[m.kind+':'+m.id] || choices.find(x=>x.id===m.id)?.data.title || m.id}</button>{editable&&<><button onClick={()=>action('members',{members:d.members.filter((_,j)=>j!==i)})}>Bỏ khỏi bộ sưu tập</button>{i>0&&<button onClick={()=>{const members=[...d.members];[members[i-1],members[i]]=[members[i],members[i-1]];action('members',{members});}}>Chuyển lên</button>}</>}</div>)}{editable&&<>{['core','variant','program'].map(type=><button key={type} onClick={()=>choose(type).catch(e=>E(e.message))}>Thêm {label(type).toLocaleLowerCase('vi')}</button>)}{choices.filter(x=>!d.members?.some(m=>m.id===x.id && m.kind===x.kind)).map(x=><button key={x.id} onClick={()=>action('members',{members:[...(d.members||[]),{id:x.id,kind:x.kind}]})}>{x.data.title}</button>)}</>}</article>:<>
 <article className="safety"><h2>An toàn trước khi triển khai</h2>{['hazards','controls','supervision','stop'].map(k=><p key={k}><b>{label(k)}</b> · {d[k]||'Chưa xác định'}</p>)}</article>
 {safeUrl(d.imageUrl)&&<img className="step" src={d.imageUrl} alt={d.title} onError={e=>e.currentTarget.hidden=true}/>} {d.assets?.filter(a=>safeUrl(a.url)).map((a,i)=><p key={a.id||i}><a href={a.url} rel="noreferrer" target="_blank">{a.title||'Mở tư liệu'}</a> · {a.credit}</p>)}
 {Object.entries(fields).map(([group,keys])=><details key={group} open={group==='Tổng quan'}><summary>{group}</summary>{(keys as string[]).filter(k=>d[k]!=null && d[k]!==''&&k!=='imageUrl').map(k=><p key={k}><b>{label(k)}</b> · {d[k]}</p>)}</details>)}
 {d.coreRevision&&<p>Bản lõi ghim · {d.coreRevision}</p>}
 {!!r.related?.length&&<article><h3>Hoạt động và bộ sưu tập liên quan</h3>{r.related.map(x=><button key={x.kind+x.id} onClick={()=>props.open(x.kind,x.id)}>{x.title}</button>)}</article>}
 {!!r.usage?.length&&<article><h3>Đã sử dụng ở đâu</h3>{r.usage.map(x=><p key={x.id}>{x.name} · {x.reference} · {x.at}</p>)}</article>}
 {d.steps?.map((s,i)=><article key={s.id||i}><h3>{i+1}. {s.title}</h3><p>{s.text}</p>{safeUrl(s.imageUrl)&&<img className="step" src={s.imageUrl} onError={e=>e.currentTarget.hidden=true}/>}<p>{[s.actorRole,s.checkpoint,s.caution].filter(Boolean).join(' · ')}</p>{safeUrl(s.linkUrl)&&<a href={s.linkUrl} target="_blank" rel="noreferrer">{s.linkLabel||'Mở tài liệu'}</a>}</article>)}
 {props.onOpenLesson && d.lessons?.map((l,i)=><button key={i} onClick={()=>props.onOpenLesson?.(l)}>Mở bài học · {l.lessonId}</button>)}
 {!!d.bom?.length&&<article><h2>Giáo cụ và dự toán</h2>{d.bom.map((b,i)=><p key={i}>{b.name||[...(props.inventory||[]),...(props.packages||[])].find(x=>x.id===b.id)?.name||b.id} × {b.quantity} {b.unit} {safeUrl(b.url)&&<a href={b.url}>Mở tài liệu</a>}</p>)}<div className="edu2-row">{Object.entries({children:'Sĩ số',groupSize:'Trẻ/nhóm',slots:'Số ca',parallel:'Nhóm đồng thời'}).map(([k,l])=><label key={k}>{l}<input type="number" min="1" value={size[k]} onChange={e=>Z({...size,[k]:Number(e.target.value)})}/></label>)}</div>{budget?.items.map(b=><p key={b.id}>{b.id} × {b.quantity}</p>)}<p>{budget?.warnings.join(' · ')||(!budget&&'Kiểm tra lại quy mô')}</p></article>}
 {rights.includes('cost') && d.bom?.length>0 && budget && <p>Giá vốn dự toán · {budget.totalCost ?? 'Chưa xác định'} {budget.unknownCost.join(', ')}</p>}
 <button onClick={()=>window.print()}>In hướng dẫn</button>
 <button onClick={()=>downloadEducation('detail?'+new URLSearchParams({kind,id,preview:preview?'1':'0'})).catch(e=>E(e.message))}>Tải hồ sơ theo quyền</button>
 {editable && !draft && !['ARCHIVED','SUSPENDED'].includes(r.status)&&<button onClick={openEditor}>Biên tập bản nháp</button>}
 {draft&&<form data-draft onSubmit={e=>{e.preventDefault();save();}}><fieldset disabled={busy}>{Object.entries(fields).map(([group,keys])=><details key={group} open={group==='Tổng quan'}><summary>{group}</summary><div className="edu2-form">{(keys as string[]).filter(k=>k!=='owner').map(k=><label key={k}>{label(k)}{['device','rdTask'].includes(k)?<select value={data[k]||''} onChange={e=>edit(k,e.target.value)}><option value="">Chưa liên kết</option>{data[k]&&!refs[k]?.some(x=>x.id===data[k])&&<option value={data[k]}>{data[k]} · mã đã lưu</option>}{refs[k]?.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>:<textarea value={data[k]??''} onChange={e=>edit(k,e.target.value)}/>}</label>)}</div></details>)}
 {kind==='variant'&&<label>Bản lõi ghim<select value={data.coreRevision||''} onChange={e=>edit('coreRevision',e.target.value)}><option value="">Chọn bản đã duyệt</option>{data.coreRevision&&!choices.some(c=>c.approved===data.coreRevision)&&<option>{data.coreRevision}</option>}{choices.filter(c=>c.approved).map(c=><option key={c.id} value={c.approved}>{c.data.title} · {c.approved}</option>)}</select></label>}
 <SharedInputs data={data} onChange={edit}/>{Object.keys(groups).map(k=><Rows key={k} field={k} rows={data[k]||[]} change={v=>edit(k,v)} props={props}/>)}<button disabled={!dirty}>Lưu nháp</button><button type="button" onClick={()=>{if(!dirty||confirm('Bỏ thay đổi chưa lưu?')){D(null);Y(false);}}}>Đóng biên tập</button></fieldset></form>}
 {(!preview&&(editable||rights.includes('review')||rights.includes('test')))&&<details><summary>Kiểm chứng và lịch sử</summary><p>{r.missing?.length?'Còn thiếu · '+r.missing.map(label).join(', '):'Đã điền các trường cơ bản'}</p><p>{d.flags?.join(' · ')}</p>
 <label>Nhận xét hoặc lý do<input value={reason} onChange={e=>S(e.target.value)}/></label><div className="edu2-actions">
 {editable&&<button disabled={busy||dirty} onClick={()=>action('submit')}>Gửi rà soát</button>}
 {rights.includes('review')&&<><select value={area} onChange={e=>A(e.target.value)}>{['science','pedagogy','safety','rights'].map((a,i)=><option key={a} value={a}>{['Khoa học','Sư phạm','An toàn','Quyền tư liệu'][i]}</option>)}</select>{[['review','Xác nhận rà soát'],['pilot','Cho phép thử'],['approve','Duyệt nội bộ'],['reject','Yêu cầu sửa'],['suspend','Đình chỉ'],['restore','Khôi phục nháp']].map(([op,l])=><button disabled={busy||dirty} key={op} onClick={()=>action(op)}>{l}</button>)}</>}
 {editable&&<button disabled={busy||dirty} onClick={()=>{if(confirm('Lưu trữ sẽ chặn sử dụng mới. Tiếp tục?'))action('archive');}}>Lưu trữ</button>}</div>
 {rights.includes('test')&&<div className="edu2-row"><label>Điều kiện thử<input value={conditions} onChange={e=>C(e.target.value)}/></label><label>Minh chứng<input value={evidence} onChange={e=>F(e.target.value)}/></label><select value={result} onChange={e=>U(e.target.value)}><option value="PASS">Đạt</option><option value="FAIL">Cần sửa</option></select><button onClick={()=>action('test')}>Ghi lần thử</button></div>}
 {r.history&&<RevisionHistory items={r.history} current={d}/>}{r.history?.map(h=><p key={h.id}>{label(h.status)} · {h.at} · {h.id}</p>)}{[...(r.reviews||[]),...(r.tests||[])].map(t=><p key={t.id}>{t.area||t.result} · {t.actor} · {t.reason||t.observation}</p>)}</details>}
 {!preview&&rights.includes('edit')&&<details><summary>Phát triển nội dung từ hồ sơ này</summary><label>Tên mới<input value={copyTitle} onChange={e=>setCopyTitle(e.target.value)}/></label><label>Lý do tách lõi độc lập<input value={reason} onChange={e=>S(e.target.value)}/></label><button disabled={!copyTitle} onClick={()=>duplicate('variant')}>Tạo phiên bản triển khai</button><button disabled={!copyTitle||!reason} onClick={()=>duplicate('core')}>Tạo mô-đun độc lập</button></details>}<Distribution record={r} rights={rights}/></>}</div>;
}
