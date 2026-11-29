import React,{useEffect,useState} from 'react';
import {api} from './client';
export function DeliveryLinks({type,id}:{type:string;id:string}){
 const [state,S]=useState<any>({});
 useEffect(()=>{let active=true;S({});api('programs?'+new URLSearchParams({refType:type,refId:id})).then(r=>active&&S(r)).catch(e=>active&&S({error:e.message}));return()=>{active=false;};},[type,id]);
 return <details><summary>Chương trình giáo dục đã ghim</summary>{state.error?<p>{state.error}</p>:!state.deliveries?<p>Đang tải…</p>:state.deliveries.length?state.deliveries.map(d=><div key={d.id}><b>{d.snapshot.title}</b><p>{d.snapshot.total} phút · {d.override}</p>{d.snapshot.slots.map(s=><p key={s.order}>{s.order}. {s.title} · {s.minutes} phút · {s.revision}</p>)}</div>):<p>Chưa gắn chương trình.</p>}</details>;
}
