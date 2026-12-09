#!/usr/bin/env node
// Chuyển bản xuất Google Sheets "DAVINCI – Cơ sở dữ liệu sản phẩm chế tạo" thành data/workshopSeed.json.
// Đầu vào: JSON của spreadsheets.get (includeGridData, fields sheets.properties.title + rowData.values.formattedValue)
// với 4 tab: Sản phẩm, Vật tư và dụng cụ, Các bước, Định mức. Tab "Hướng dẫn CTV" và "Đối chiếu" bị bỏ qua theo quy tắc nhập web.
// Dùng: node scripts/workshop-sheet-to-seed.mjs <grid.json> [data/workshopSeed.json]
import { readFileSync, writeFileSync } from 'node:fs';

const [input, output = 'data/workshopSeed.json'] = process.argv.slice(2);
if (!input) {
  console.error('Thiếu đường dẫn file JSON xuất từ Google Sheets.');
  process.exit(1);
}

const raw = JSON.parse(readFileSync(input, 'utf8'));
const sheets = (raw.content || raw).sheets;
const tab = title => {
  const sheet = sheets.find(s => s.properties.title === title);
  if (!sheet) throw new Error(`Không thấy tab "${title}"`);
  return (sheet.data?.[0]?.rowData || []).map(row => (row.values || []).map(cell => String(cell.formattedValue ?? '').trim()));
};
const body = rows => rows.slice(1);
const num = value => {
  if (!value) return null;
  const parsed = Number(value.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
};
const STATUSES = ['Đang nhập', 'Chờ duyệt', 'Cần bổ sung', 'Đã duyệt'];
const SCOPES = ['1 sản phẩm', '1 nhóm', '1 lớp'];
const now = new Date().toISOString();

const materials = body(tab('Vật tư và dụng cụ'))
  .filter(r => /^DV-(VT|DC)-\d{3}$/.test(r[0]) && r[1])
  .map(r => ({
    id: r[0], code: r[0], name: r[1], category: r[2] || (r[0].startsWith('DV-DC') ? 'Dụng cụ dùng chung' : 'Vật tư cơ bản'),
    unit: r[3] || '', spec: r[4] || '', buyUrl: r[5] || '', buyPlace: r[6] || '', imageUrl: r[7] || '', internalNote: r[8] || ''
  }));
const materialCodes = new Set(materials.map(m => m.code));

const stepsByProduct = new Map();
for (const r of body(tab('Các bước'))) {
  if (!/^DV-SP-\d{3}$/.test(r[0]) || !r[3]) continue;
  const list = stepsByProduct.get(r[0]) || [];
  list.push({ id: `${r[0]}-B${String(r[2] || list.length + 1).padStart(2, '0')}`, order: Number(r[2]) || list.length + 1,
    title: r[3], content: r[4] || '', imageUrl: r[5] || '', videoUrl: r[6] || '', docUrl: r[7] || '' });
  stepsByProduct.set(r[0], list);
}

const warnings = [];
const bomByProduct = new Map();
for (const r of body(tab('Định mức'))) {
  if (!/^DV-SP-\d{3}$/.test(r[0]) || !r[2]) continue;
  if (!materialCodes.has(r[2])) warnings.push(`Định mức ${r[0]} dùng mã chưa có trong danh mục: ${r[2]} (${r[3]})`);
  const scope = SCOPES.includes(r[6]) ? r[6] : '1 sản phẩm';
  const list = bomByProduct.get(r[0]) || [];
  list.push({ id: `${r[0]}-${r[2]}-${list.length + 1}`, materialCode: r[2], quantity: num(r[4]) ?? 0, scope,
    shareCount: num(r[7]), prepNote: r[8] || '' });
  bomByProduct.set(r[0], list);
}

const products = body(tab('Sản phẩm'))
  .filter(r => /^DV-SP-\d{3}$/.test(r[0]) && r[1])
  .map(r => ({
    id: r[0], code: r[0], name: r[1], status: STATUSES.includes(r[2]) ? r[2] : 'Đang nhập', owner: r[3] || '',
    topic: r[4] || '', durationMinutes: num(r[5]), level: r[6] || '', summary: r[7] || '', coverUrl: r[8] || '',
    photosFolderUrl: r[9] || '', designFolderUrl: r[10] || '', videoUrl: r[11] || '', docUrl: r[12] || '', internalNote: r[13] || '',
    bom: bomByProduct.get(r[0]) || [],
    steps: (stepsByProduct.get(r[0]) || []).sort((a, b) => a.order - b.order),
    createdAt: now
  }));

writeFileSync(output, JSON.stringify({ source: 'DAVINCI – Cơ sở dữ liệu sản phẩm chế tạo | EBUS-LOG', exportedAt: now, products, materials }, null, 1) + '\n');
console.log(`Đã ghi ${output}: ${products.length} sản phẩm, ${materials.length} vật tư/dụng cụ, ` +
  `${[...stepsByProduct.values()].flat().length} bước, ${[...bomByProduct.values()].flat().length} dòng định mức.`);
warnings.forEach(w => console.warn('Cảnh báo:', w));
