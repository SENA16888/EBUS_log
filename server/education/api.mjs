import {createHmac,timingSafeEqual} from 'node:crypto';
import {records,change,requireRight,need,can} from './workflow.mjs';
import {search} from '../../services/education/model.mjs';
import {fail} from './domain.mjs';
import {resourcesApi} from './resources.mjs';
export function signSession(id,secret,expires=Date.now()+3600000){
  const payload=Buffer.from(JSON.stringify({id,expires})).toString('base64url');
  return payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url');
}
export function readSession(cookie,secret,actors){
  if(!secret || secret.length<32)return null;
  const token=/(?:^|;\s*)edu_session=([\w.-]+)/.exec(cookie || '')?.[1];
  if(!token)return null;
  const [payload,sig]=token.split('.');
  const expected=createHmac('sha256',secret).update(payload).digest();
  const candidate=Buffer.from(sig||'','base64url');
  if(candidate.length!==expected.length || !timingSafeEqual(candidate,expected))return null;
  try{const {id,expires}=JSON.parse(Buffer.from(payload,'base64url'));return Number.isFinite(expires) && expires>Date.now()?actors.find(a=>a.id===id && a.active!==false):null;}catch{return null;}
}
const parsedBody = Symbol('education request body');
export async function body(req){
  if(req[parsedBody] !== undefined)return req[parsedBody];
  if(req.body !== undefined){
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if(Buffer.byteLength(raw)>256000)fail('Nội dung quá lớn',413);
    try{return req[parsedBody]=JSON.parse(raw);}catch{fail('JSON không hợp lệ',400);}
  }
  let data='',size=0;req.setEncoding('utf8');
  for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>256000)fail('Nội dung quá lớn',413);data+=chunk;}
  try{return req[parsedBody]=JSON.parse(data);}catch{fail('JSON không hợp lệ',400);}
}
export function handler(localStore,{authenticate,extra,run=(principal,work)=>work(localStore,principal)}){
  return async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost'), path=url.pathname.replace(/^\/api\/education\/?/,'');
      const principal=await authenticate(req);
      res.setHeader('Cache-Control','private, no-store');
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.setHeader('X-Content-Type-Options','nosniff');
      if(req.method==='POST'){
        if(!req.headers['content-type']?.startsWith('application/json') || (req.headers.origin && new URL(req.headers.origin).host!==req.headers.host))fail('Yêu cầu không hợp lệ',403);
      }
      if(!principal && !path.startsWith('published/'))fail('Cần phiên đăng nhập đã xác thực',401);
      const params=Object.fromEntries(url.searchParams);
      if(req.method==='POST'){
        const command=await body(req);
        if(!command || Array.isArray(command) || typeof command!=='object')fail('Cần một lệnh JSON',400);
      }
      const output=await run(principal, async(store,actor)=>{
        let result;
        if(path==='catalog' && req.method==='GET'){
          const filters={q:params.q,maxDuration:params.maxDuration};
          for(const key of ['age','domain','topic','channel','difficulty','status','format','constraints'])filters[key]=url.searchParams.getAll(key);
          const visible=records(store,actor,params.preview==='1');
          const terms=store.all('term').filter(t=>t.active);
          const resourceNames=new Map([...store.all('inventory'),...store.all('package')].map(r=>[r.kind+':'+r.id,r.name]));
          for(const row of visible){
            row.data.equipmentNames=(row.data.bom||[]).map(line=>resourceNames.get((line.type==='PACKAGE'?'package':'inventory')+':'+line.id)).filter(Boolean).join(' ');
            const aliases=terms.filter(t=>row.data[t.dimension]===t.title).map(t=>t.aliases);
            row.data.aliases=[row.data.aliases,...aliases].filter(Boolean).join(' ');
          }
          const facets=Object.fromEntries(Object.keys(filters).filter(k=>!['q','maxDuration'].includes(k)).map(k=>[k,[...new Set(visible.map(r=>k==='status'?r.status:r.data[k]).filter(Boolean))]]));
          const favorites=url.searchParams.getAll('favorite');
          const results=search(visible,filters).filter(r=>(!favorites.length || favorites.includes(r.id)) && (!params.kind || r.kind===params.kind) && (!params.queue || r.data.flags?.length || r.stale || ['IN_REVIEW','NEEDS_REVISION','TESTING'].includes(r.status)));
          if(params.sort==='name')results.sort((a,b)=>(a.data.title||'').localeCompare(b.data.title||'','vi'));
          else results.sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));
          const offset=Math.max(0,Number(params.offset)||0);
          result={items:results.slice(offset,offset+36),total:results.length,facets,actor:{id:actor.id,rights:actor.rights}};
        }else if(path==='detail' && req.method==='GET'){
          result=records(store,actor,params.preview==='1').find(r=>r.kind===params.kind && r.id===params.id) || fail('Không tìm thấy',404);
          const visible=records(store,actor,params.preview==='1');
          if(result.kind==='collection'){
            const titles=new Map(visible.map(r=>[r.kind+':'+r.id,r.data.title]));
            result.memberTitles=Object.fromEntries((result.data.members||[]).map(m=>{
              const key=m.kind+':'+m.id;
              if(m.kind==='program'){
                const p=store.get('program',m.id);
                const id=(result.editable && (can(actor,'review') || p?.owner===actor.id) && p?.draft) || p?.approved;
                return [key,id && store.get('programRevision',id)?.data.title || m.id];
              }
              return [key,titles.get(key)||m.id];
            }));
          }
          result.related=visible.filter(row=>{
            if(row.data.coreRevision && result.kind==='core')return store.get('revision',row.data.coreRevision)?.target===result.id;
            if(row.kind==='collection')return row.data.members?.some(m=>m.kind===result.kind&&m.id===result.id);
            return false;
          }).map(row=>({kind:row.kind,id:row.id,title:row.data.title}));
          result.usage=store.all('delivery').filter(d=>d.snapshot.slots.some(s=>s.variant===result.id)).map(d=>({id:d.id,name:d.snapshot.title,reference:d.refId,at:d.at}));
          if(result.editable && params.preview!=='1'){
            const history=store.all('revision').filter(r=>r.target===result.id && r.targetKind===result.kind);
            result.history=history.map(r=>({id:r.id,status:r.status,at:r.at,author:r.author}));
            result.reviews=store.all('review').filter(r=>r.revision===result.revision);
            result.tests=store.all('test').filter(r=>r.revision===result.revision);
          }
        }else if(path==='change' && req.method==='POST')result=change(store,actor,await body(req));
        else if(['resources','history'].includes(path))result=await resourcesApi({store,actor,path,req,params});
        else if(extra)result=await extra({store,actor,path,req,params});
        else fail('Không tìm thấy',404);
        return result;
      });
      if(params.download==='1' && (path==='detail' || path.startsWith('published/') || path==='delivery-export')){
        res.setHeader('Content-Disposition','attachment; filename="edulab-content.json"');
      }
      res.end(JSON.stringify(output));
    }catch(e){res.statusCode=e.status || 500;res.end(JSON.stringify({error:e.status?e.message:'Lỗi dịch vụ. Thử lại.'}));}
  };
}
