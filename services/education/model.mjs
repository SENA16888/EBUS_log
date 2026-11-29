export const normalize = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().trim();
export function minutes(raw) {
  const match = normalize(raw).match(/^(\d+)\s*(?:phut|min)$/);
  return match && Number.isSafeInteger(Number(match[1])) ? Number(match[1]) : null;
}
export const safeUrl = value => {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; }
  catch { return ''; }
};
export const fields = {
  'Tổng quan': ['title','question','summary','imageUrl','domain','topic','aliases','age','channel','format','difficulty','constraints','owner'],
  'Khoa học và sư phạm': ['science','outcomes','misconceptions','applications','assessment','script','questions','source','rights'],
  'Triển khai': ['instructions','setup','reset','supervision','hazards','controls','stop','space','staff','capacity','groupSize','duration','prep','resetMinutes','transition'],
  'Tư liệu': ['worksheet','book','kit','device','rdTask']
};
export function gate(kind, data) {
  const required = ['title','owner','science','outcomes','source','rights','age'];
  if (kind === 'variant') required.push('channel','instructions','hazards','controls','supervision','stop','coreRevision');
  if (kind === 'variant' && data.format !== 'DIGITAL') required.push('setup','reset','capacity','groupSize','duration','staff','space');
  const missing = required.filter(key => !String(data[key] ?? '').trim());
  if (kind === 'variant' && data.format !== 'DIGITAL' && !data.bom?.length) missing.push('bom');
  if (kind==='variant' && data.format!=='DIGITAL') for(const key of ['capacity','groupSize','duration']) if(!(Number(data[key])>0) && !missing.includes(key)) missing.push(key);
  if (data.bom?.some(row => !row.unit?.trim() || !['FIXED','PER_GROUP','PER_CHILD','PER_SLOT'].includes(row.basis) || !['CONSUMABLE','REUSABLE','TOOL','DOCUMENT'].includes(row.kind) || !(row.quantity > 0))) missing.push('bom.unit/basis/kind/quantity');
  return missing;
}
export function search(records, filters = {}) {
  const dimensions = ['age','domain','topic','channel','difficulty','status','format','constraints'];
  return records.filter(record => {
    const d = record.data;
    const hay = [record.code, d.title,d.question,d.summary,d.science,d.topic,d.aliases,d.collectionName,d.equipmentNames,...(d.bom || []).map(line => [line.name,line.label,line.id].join(' '))].map(normalize).join(' ');
    return normalize(filters.q).split(/\s+/).every(term => hay.includes(term))
      && dimensions.every(key => !filters[key]?.length || filters[key].some(v => normalize(v) === normalize(key === 'status' ? record.status : d[key])))
      && (!filters.maxDuration || (d.duration != null && d.duration!=='' && +d.duration <= +filters.maxDuration));
  });
}
export function estimate(bom, size, packages = []) {
  const counts = ['children','groupSize','slots','parallel'].map(key => Number(size[key]));
  if (counts.some(n => !Number.isSafeInteger(n) || n <= 0)) throw Error('Quy mô phải là số nguyên dương');
  const [children,groupSize,slots,parallel] = counts;
  const groups = Math.ceil(children/groupSize);
  const totals = new Map(), warnings = [];
  for (const row of bom) {
    const shared = ['REUSABLE','TOOL'].includes(row.kind);
    const factor = {FIXED:1,PER_SLOT:shared?1:slots,PER_CHILD:shared?Math.min(children, parallel*groupSize):children,PER_GROUP:shared?Math.min(parallel, groups):groups}[row.basis];
    if (!factor || !row.unit || !Number.isFinite(+row.quantity) || +row.quantity <= 0) { warnings.push('Thiếu định mức: '+(row.name || row.id)); continue; }
    const qty = factor * Number(row.quantity);
    const parts = row.type === 'PACKAGE' ? packages.find(p => p.id === row.id)?.items : null;
    if (row.type === 'PACKAGE' && !parts) warnings.push('Chưa đối chiếu thành phần gói '+row.id);
    for (const part of parts || [{itemId:row.id || row.name,quantity:1}]) {
      const key = part.itemId;
      const line = totals.get(key) || {id:key,direct:0,packed:0};
      line[parts?'packed':'direct'] += qty * part.quantity;
      totals.set(key,line);
    }
  }
  const items = [...totals.values()].map(line => {
    if (line.direct && line.packed) warnings.push('Trùng vật tư trong và ngoài gói: '+line.id+' (lấy mức lớn hơn, cần xác nhận)');
    return {id:line.id,quantity:Math.max(line.direct,line.packed)};
  });
  const unknownCost = [];
  let knownCost = 0;
  for (const item of items) {
    const priced = bom.find(row=>row.type!=='PACKAGE' && (row.id || row.name)===item.id && row.cost!==null && row.cost!==undefined && row.cost!=='' && Number.isFinite(Number(row.cost)));
    if (!priced) unknownCost.push(item.id);
    else knownCost += item.quantity * Number(priced.cost);
  }
  return {items,warnings,knownCost,unknownCost,totalCost:unknownCost.length || warnings.length ? null : knownCost};
}
export function legacyRows(albums) {
  const names = new Map(), seen = new Set();
  for (const a of albums) for (const p of a.themes || []) names.set(normalize(p.name),(names.get(normalize(p.name)) || 0)+1);
  return albums.flatMap(a => {
    if (typeof a.id!=='string' || !a.id || !Array.isArray(a.themes) || albums.filter(album=>album.id===a.id).length!==1) throw Error('Album thiếu/trùng ID hoặc thiếu danh sách dự án');
    const projects = a.themes.map(p => {
      if (typeof p.id!=='string' || !p.id || seen.has(p.id)) throw Error('Project thiếu hoặc trùng ID: '+p.id);
      seen.add(p.id);
      const flags = [];
      if (!p.name || normalize(p.name) === 'du an moi') flags.push('Tên tạm');
      if (names.get(normalize(p.name)) > 1) flags.push('Trùng tên');
      if (minutes(p.duration) == null) flags.push('Thời lượng chưa rõ');
      flags.push('Chưa rà nguồn');
      if ((p.equipment || []).some(row=>!row.unit)) flags.push('Thiếu đơn vị');
      const data = { title:p.name || '',summary:p.description || '',imageUrl:p.imageUrl || a.coverImageUrl || '',age:a.ageGroup || '',topic:a.category || '',collectionName:a.name,durationRaw:p.duration ?? null,duration:minutes(p.duration),difficulty:p.difficulty || '',instructions:p.usageGuide || '',script:p.guideScript || '',science:p.pedagogyContent || '',outcomes:(p.learningObjectives || []).join('\n'),steps:p.steps || [],bom:p.equipment || [],lessons:p.lessonLinks || [],flags };
      return {kind:'variant',id:p.id,data,legacy:p};
    });
    const {themes,...metadata} = a;
    return [{kind:'collection',id:a.id,legacy:metadata,data:{...metadata,title:a.name,members:projects.map(p=>({kind:p.kind,id:p.id}))}},...projects];
  });
}
