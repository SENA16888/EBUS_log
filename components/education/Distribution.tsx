import React,{useState,useEffect} from 'react';
import {api,downloadEducation,pilotTarget} from './client';
const scopes={web:'Website',elearning:'Elearning',family:'Gia đình',partner:'Đối tác',school:'Giáo viên / trường',sale:'Sale'};
export function Distribution(props:any){
 return pilotTarget?null:<DistributionPanel {...props}/>;
}
function DistributionPanel({record,rights}:any){
 const rev=record.revision;
 const [quotation,setQuotation]=useState('');
 const [state,S]=useState<any>(),[scope,C]=useState('web'),[copy,D]=useState<any>({}),[assetIds,I]=useState<string[]>([]),[offer,O]=useState(''),[reason,R]=useState(''),[error,E]=useState(''),[flags,F]=useState<any>({}),[busy,B]=useState(false);
 const load=()=>api('distribution?revision='+encodeURIComponent(rev)).then(S);
 useEffect(()=>{S(null);D({title:record.data.title||'',summary:'',audience:record.data.audience||record.data.age||'',outcome:'',agenda:'',conditions:''});I([]);F({});O('');
 if(rev&&rights.some(k=>['edit','publish','review','finance'].includes(k)))load().catch(e=>E(e.message));},[rev,rights.join(',')]);
 if(!rev||(!record.approved && record.status!=='APPROVED_INTERNAL')||!rights.some(k=>['edit','publish','review','finance'].includes(k)))return null;
 const cmd=async(c:any)=>{B(true);E('');try{await api('distribution',{revision:rev,...c});await load();F({});}catch(e){E(e.message);}finally{B(false);}};
 return <details className="no-print"><summary>Phân phối và đề xuất R&D</summary>{error&&<p role="alert">{error}</p>}
 {rights.includes('edit')&&<><label>Đối tượng nhận<select value={scope} onChange={e=>C(e.target.value)}>{Object.entries(scopes).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
 <div className="edu2-form">{Object.entries({title:'Tiêu đề đối ngoại',summary:'Lời giới thiệu',outcome:'Đầu ra',audience:'Đối tượng',conditions:'Điều kiện',agenda:'Agenda / hoạt động',worksheet:'Phiếu học tập',book:'Sách',kit:'Kit / SKU'}).map(([k,l])=><label key={k}>{l}<textarea value={copy[k]||''} onChange={e=>D({...copy,[k]:e.target.value})}/></label>)}</div>
 {record.data.assets?.filter(a=>a.id && a.visibility==='public').map(a=><label key={a.id}><input type="checkbox" checked={assetIds.includes(a.id)} onChange={e=>I(e.target.checked?[...assetIds,a.id]:assetIds.filter(x=>x!==a.id))}/>{a.title}</label>)}
 {scope==='sale'&&<label>Cấu hình giá đã xác nhận<select value={offer} onChange={e=>O(e.target.value)}><option value="">Chưa xác định</option>{state?.offers?.map(o=><option key={o.id} value={o.id}>{o.amount} {o.currency}</option>)}</select></label>}
 <button disabled={busy} onClick={()=>cmd({op:'prepare',targetKind:record.kind,copy,scope,assetIds,offerId:scope==='sale'?offer:''})}>Tạo bản xem trước</button></>}
 {rights.includes('finance')&&!!state?.policies?.length&&<label>Báo giá liên quan<select value={quotation} onChange={e=>setQuotation(e.target.value)}><option value="">Chưa liên kết</option>{state?.quotations?.map(q=><option key={q.id} value={q.id}>{q.name}</option>)}</select></label>}
 {rights.includes('finance')&&state?.policies?.map(p=><button key={p.id} disabled={busy} onClick={()=>cmd({op:'offer',policyId:p.id,quotationId:quotation})}>Dùng chính sách {p.id} · {p.amount} {p.currency}</button>)}
 {state?.releases?.map(p=><article key={p.id}><h3>{p.copy.title} · {scopes[p.scope]}</h3>{Object.entries(p.copy).filter(([k,v])=>k!=='title'&&v).map(([k,v])=><p key={k}>{String(v)}</p>)}{p.assets?.map(a=><p key={a.url}>{a.title} · {a.credit}</p>)}{p.price&&<p>{p.price.amount} {p.price.currency}</p>}<b>{p.status}</b>
 {p.status==='DRAFT'&&rights.includes('publish')&&<><div>{Object.entries({rightsConfirmed:'Quyền tư liệu đúng phạm vi',previewConfirmed:'Đã rà bản xem trước',privacyConfirmed:'Đã kiểm tra thông tin riêng tư',...(p.scope==='family'?{homeSafe:'Đã rà điều kiện sử dụng tại nhà'}:{})}).map(([k,l])=><label key={k}><input type="checkbox" checked={!!flags[p.id]?.[k]} onChange={e=>F({...flags,[p.id]:{...flags[p.id],[k]:e.target.checked}})}/>{l}</label>)}</div><button disabled={busy} onClick={()=>cmd({op:'publish',id:p.id,version:p.version,...flags[p.id]})}>Phát hành theo phạm vi</button></>}
 {p.status==='PUBLISHED'&&<><button onClick={()=>downloadEducation('published/'+p.scope+'/'+p.id).catch(e=>E(e.message))}>Tải bản JSON đã phát hành</button>{rights.includes('publish')&&<><input aria-label="Lý do thu hồi" value={reason} onChange={e=>R(e.target.value)}/><button onClick={()=>cmd({op:'revoke',id:p.id,version:p.version,reason})}>Thu hồi</button></>}</>}</article>)}
 {rights.includes('review')&&state?.suggestions?.map(p=><article key={p.id}><b>{p.status}</b><p>{p.source} · {p.text}</p>{p.status==='PENDING'&&<><input aria-label="Lý do quyết định" value={reason} onChange={e=>R(e.target.value)}/>{['ACCEPTED','REJECTED'].map(d=><button key={d} onClick={()=>cmd({op:'resolve',id:p.id,decision:d,reason})}>{d==='ACCEPTED'?'Tiếp nhận đề xuất':'Từ chối'}</button>)}</>}</article>)}</details>;
}
