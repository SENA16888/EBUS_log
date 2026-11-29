import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {legacyRows} from '../services/education/model.mjs';

function decode(value) {
  if('nullValue' in value)return null;
  if('stringValue' in value)return value.stringValue;
  if('timestampValue' in value)return value.timestampValue;
  if('booleanValue' in value)return value.booleanValue;
  if('integerValue' in value && Number.isSafeInteger(Number(value.integerValue)))return Number(value.integerValue);
  if('doubleValue' in value && Number.isFinite(value.doubleValue))return value.doubleValue;
  if('arrayValue' in value)return (value.arrayValue.values || []).map(decode);
  if('mapValue' in value)return decodeFields(value.mapValue.fields);
  throw Error('Kiểu Firestore chưa thể chuyển sang JSON nguyên vẹn. Dừng xuất.');
}
const decodeFields = fields=>Object.fromEntries(Object.entries(fields || {}).map(([k,v])=>[k,decode(v)]));

export async function exportAlbums({project,token,request=fetch,readTime=new Date(Date.now()-5000).toISOString()}) {
  if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project || '') || !token)throw Error('Cần project và token đọc đã được cấp phép.');
  const prefix='projects/'+project+'/databases/(default)/documents/educationActivities/';
  const albums=[], pages=new Set();
  let next='';
  do {
    if(pages.has(next))throw Error('Token phân trang bị lặp.');
    pages.add(next);
    const url=new URL('https://firestore.googleapis.com/v1/'+prefix.slice(0,-1));
    url.searchParams.set('readTime',readTime);
    url.searchParams.set('pageSize','100');
    if(next)url.searchParams.set('pageToken',next);
    const response=await request(url,{method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error('Firestore trả về HTTP '+response.status+'. Chưa tạo bản xuất.');
    const page=await response.json();
    for(const doc of page.documents || []) {
      if(!doc.name.startsWith(prefix))throw Error('Nguồn không khớp collection.');
      const id=doc.name.slice(prefix.length), data=decodeFields(doc.fields);
      if(!id || id.includes('/') || (Object.hasOwn(data,'id') && data.id!==id))throw Error('ID tài liệu và ID nội dung không khớp.');
      albums.push({...data,id});
    }
    next=page.nextPageToken || '';
  }while(next);
  legacyRows(albums);
  const projects=albums.reduce((n,a)=>n+a.themes.length,0);
  return {albums,summary:{readTime,albums:albums.length,projects,deltaAlbums:albums.length-4,deltaProjects:projects-40,
    perAlbum:albums.map(a=>({id:a.id,projects:a.themes.length})),sha256:createHash('sha256').update(JSON.stringify(albums)).digest('hex')}};
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [project,file]=process.argv.slice(2);
  if(!file?.endsWith('.local'))throw Error('Chọn đường dẫn mới có đuôi .local');
  const {albums,summary}=await exportAlbums({project,token:process.env.EDU_FIRESTORE_READ_TOKEN});
  await writeFile(file,JSON.stringify(albums),{encoding:'utf8',flag:'wx',mode:0o600});
  console.log(JSON.stringify(summary,null,2));
}
