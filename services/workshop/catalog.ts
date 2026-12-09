import type {
  EducationActivity, StandardModule, StandardModuleResource, WorkshopBomLine, WorkshopBomScope,
  WorkshopMaterial, WorkshopProduct, WorkshopProductStatus, WorkshopStep
} from '../../types';

export const WORKSHOP_STATUSES: WorkshopProductStatus[] = ['Đang nhập', 'Chờ duyệt', 'Cần bổ sung', 'Đã duyệt'];
export const WORKSHOP_SCOPES: WorkshopBomScope[] = ['1 sản phẩm', '1 nhóm', '1 lớp'];
export const WORKSHOP_LEVELS = ['Cơ bản', 'Trung bình', 'Nâng cao'];
export const MATERIAL_CATEGORIES = ['Vật tư cơ bản', 'Vật tư nâng cao', 'Vật tư nhiệm vụ', 'Dụng cụ dùng chung'];

export const STATUS_TONE: Record<WorkshopProductStatus, string> = {
  'Đang nhập': 'bg-sky-50 text-sky-800 ring-sky-200',
  'Chờ duyệt': 'bg-amber-50 text-amber-900 ring-amber-200',
  'Cần bổ sung': 'bg-orange-50 text-orange-800 ring-orange-200',
  'Đã duyệt': 'bg-emerald-50 text-emerald-800 ring-emerald-200'
};

// ---------- Google Drive links ----------
export const driveFileId = (url?: string) => {
  if (!url) return '';
  const match = url.match(/\/d\/([A-Za-z0-9_-]{10,})/) || url.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  return match ? match[1] : '';
};
export const isDriveFolder = (url?: string) => !!url && /drive\.google\.com\/drive\/(u\/\d+\/)?folders\//.test(url);
/** Ảnh Drive hiển thị trực tiếp được khi file chia sẻ "Bất kỳ ai có liên kết". */
export const imageSrc = (url?: string, width = 1200) => {
  if (!url) return '';
  const id = driveFileId(url);
  return id && /drive\.google\.com/.test(url) ? `https://drive.google.com/thumbnail?id=${id}&sz=w${width}` : url;
};
export const drivePreview = (url?: string) => {
  const id = driveFileId(url);
  return id && /drive\.google\.com\/file/.test(url || '') ? `https://drive.google.com/file/d/${id}/preview` : '';
};
export const youtubeEmbed = (url?: string) => {
  const match = (url || '').match(/(?:youtu\.be\/|v=|shorts\/)([A-Za-z0-9_-]{11})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : '';
};
export const videoEmbed = (url?: string) => youtubeEmbed(url) || drivePreview(url);
export const isUrl = (value?: string) => !!value && /^https?:\/\/\S+$/.test(value.trim());

// ---------- Codes & formatting ----------
export const nextCode = (prefix: 'DV-SP' | 'DV-VT' | 'DV-DC' | 'MOD', existing: string[]) => {
  const used = existing.filter(code => code.startsWith(prefix + '-')).map(code => Number(code.slice(prefix.length + 1).replace(/\D.*$/, '')) || 0);
  const next = (used.length ? Math.max(...used) : 0) + 1;
  return `${prefix}-${String(next).padStart(prefix === 'MOD' ? 2 : 3, '0')}`;
};
export const isTool = (code: string) => code.startsWith('DV-DC');
export const formatQty = (value: number | null | undefined) =>
  value === null || value === undefined ? '' : value.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
export const parseQty = (value: string) => {
  const parsed = Number(value.trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
};
export const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const matches = (query: string, ...fields: (string | undefined | null)[]) => {
  const q = normalize(query.trim());
  return !q || fields.some(field => field && normalize(field).includes(q));
};
export const bomScopeLabel = (line: WorkshopBomLine) =>
  line.scope === '1 nhóm' && line.shareCount ? `1 nhóm ${line.shareCount} trẻ` : line.scope;

export const sortSteps = (steps: WorkshopStep[]) => [...steps].sort((a, b) => a.order - b.order);
export const renumberSteps = (steps: WorkshopStep[]) => steps.map((step, index) => ({ ...step, order: index + 1 }));

// ---------- Checks (theo tab Hướng dẫn CTV) ----------
export interface ProductIssue { level: 'block' | 'warn'; text: string }
export function productIssues(product: WorkshopProduct, materialsByCode: Map<string, WorkshopMaterial>): ProductIssue[] {
  const issues: ProductIssue[] = [];
  const need = (ok: unknown, text: string, level: ProductIssue['level'] = 'block') => { if (!ok) issues.push({ level, text }); };
  need(product.name.trim(), 'Chưa có tên sản phẩm');
  need(product.topic.trim(), 'Chưa có album / chủ đề');
  need(product.durationMinutes, 'Chưa có thời lượng');
  need(product.level.trim(), 'Chưa có mức độ');
  need(product.summary.trim(), 'Chưa có mô tả ngắn');
  need(product.coverUrl.trim(), 'Chưa có ảnh bìa', 'warn');
  need(product.bom.length, 'Chưa có định mức vật tư');
  need(product.steps.length, 'Chưa có bước thực hiện');
  const linkFields: [keyof WorkshopProduct, string][] = [['coverUrl', 'Ảnh bìa'], ['photosFolderUrl', 'Thư mục ảnh'], ['designFolderUrl', 'Thiết kế'], ['videoUrl', 'Video'], ['docUrl', 'Tài liệu khác']];
  linkFields.forEach(([key, label]) => {
    const value = String(product[key] || '').trim();
    if (value && !isUrl(value)) issues.push({ level: 'warn', text: `${label}: mỗi ô chỉ chứa một URL` });
  });
  if (product.photosFolderUrl && product.photosFolderUrl === product.designFolderUrl) issues.push({ level: 'warn', text: 'Thư mục ảnh và thư mục thiết kế phải là hai link khác nhau' });
  const seen = new Set<string>();
  product.bom.forEach(line => {
    const material = materialsByCode.get(line.materialCode);
    if (!material) issues.push({ level: 'block', text: `Định mức dùng mã chưa có trong danh mục: ${line.materialCode || '(trống)'}` });
    else if (!material.unit) issues.push({ level: 'warn', text: `${line.materialCode} chưa có đơn vị sử dụng` });
    const key = `${line.materialCode}|${line.scope}`;
    if (seen.has(key)) issues.push({ level: 'warn', text: `${line.materialCode} ghi trùng định mức (${line.scope})` });
    seen.add(key);
    if (!line.quantity) issues.push({ level: 'warn', text: `${line.materialCode} chưa có số lượng` });
  });
  sortSteps(product.steps).forEach((step, index) => {
    if (step.order !== index + 1) issues.push({ level: 'warn', text: `Bước số không liên tục tại "${step.title}"` });
    if (!step.content.trim()) issues.push({ level: 'warn', text: `Bước ${step.order} chưa có nội dung` });
  });
  return issues;
}

// ---------- Public snapshot (chỉ trường được phép công khai) ----------
export interface PublicMaterial { code: string; name: string; category: string; unit: string; spec: string; buyUrl: string; buyPlace: string; imageUrl: string }
export interface PublicBomLine { materialCode: string; quantity: number; scope: WorkshopBomScope; shareCount: number | null; prepNote: string }
export interface PublicProduct {
  code: string; name: string; topic: string; durationMinutes: number | null; level: string; summary: string;
  coverUrl: string; photosFolderUrl: string; designFolderUrl: string; videoUrl: string; docUrl: string;
  bom: PublicBomLine[]; steps: Omit<WorkshopStep, 'id'>[];
}
export interface PublicModule extends Omit<StandardModule, 'internalNote' | 'published' | 'resources' | 'team' | 'createdAt' | 'updatedAt'> {
  resources: Omit<StandardModuleResource, 'audience'>[];
}
export interface WorkshopPublicCatalog {
  publishedAt: string;
  products: PublicProduct[];
  modules: PublicModule[];
  materials: PublicMaterial[];
}

/** Quy tắc nhập web của sheet: chỉ sản phẩm có tên và "Đã duyệt"; bỏ cột nội bộ, CTV, ghi chú. */
export const isPublishableProduct = (product: WorkshopProduct) => product.status === 'Đã duyệt' && !!product.name.trim();

export function buildPublicCatalog(products: WorkshopProduct[], materials: WorkshopMaterial[], modules: StandardModule[], options: { includeDrafts?: boolean } = {}): WorkshopPublicCatalog {
  const chosen = products.filter(product => options.includeDrafts ? !!product.summary.trim() : isPublishableProduct(product));
  const publicProducts: PublicProduct[] = chosen.map(product => ({
    code: product.code, name: product.name, topic: product.topic, durationMinutes: product.durationMinutes, level: product.level,
    summary: product.summary, coverUrl: product.coverUrl, photosFolderUrl: product.photosFolderUrl, designFolderUrl: product.designFolderUrl,
    videoUrl: product.videoUrl, docUrl: product.docUrl,
    bom: product.bom.map(({ materialCode, quantity, scope, shareCount, prepNote }) => ({ materialCode, quantity, scope, shareCount: shareCount ?? null, prepNote })),
    steps: sortSteps(product.steps).map(({ id: _id, ...step }) => step)
  }));
  const usedCodes = new Set(publicProducts.flatMap(product => product.bom.map(line => line.materialCode)));
  const publicMaterials = materials.filter(material => usedCodes.has(material.code)).map(material => ({
    code: material.code, name: material.name, category: material.category, unit: material.unit, spec: material.spec,
    buyUrl: material.buyUrl, buyPlace: material.buyPlace, imageUrl: material.imageUrl
  }));
  const publicModules: PublicModule[] = modules.filter(module => options.includeDrafts || module.published).map(module => {
    const { internalNote: _n, published: _p, team: _t, createdAt: _c, updatedAt: _u, resources, ...rest } = module;
    return {
      ...rest,
      resources: resources
        .filter(resource => (options.includeDrafts || resource.audience === 'PUBLIC') && isUrl(resource.url))
        .map(({ audience: _a, ...resource }) => resource)
    };
  });
  return { publishedAt: new Date().toISOString(), products: publicProducts, modules: publicModules, materials: publicMaterials };
}

// ---------- Cầu nối sang Sự kiện / Einstein House (dùng cấu trúc album – dự án cũ) ----------
export function educationActivitiesFromWorkshop(products: WorkshopProduct[], materials: WorkshopMaterial[]): EducationActivity[] {
  const byCode = new Map(materials.map(material => [material.code, material]));
  const topics = new Map<string, WorkshopProduct[]>();
  products.filter(product => product.status !== 'Cần bổ sung' || product.steps.length).forEach(product => {
    const topic = product.topic || 'Chưa phân chủ đề';
    topics.set(topic, [...(topics.get(topic) || []), product]);
  });
  return [...topics.entries()].map(([topic, list]) => ({
    id: `workshop-topic-${normalize(topic).replace(/[^a-z0-9]+/g, '-')}`,
    name: topic,
    category: 'Xưởng chế tạo',
    summary: `${list.length} sản phẩm chế tạo`,
    createdAt: list[0]?.createdAt || new Date(0).toISOString(),
    themes: list.map(product => ({
      id: product.code,
      name: product.name,
      description: product.summary,
      imageUrl: imageSrc(product.coverUrl, 800),
      duration: product.durationMinutes ? `${product.durationMinutes} phút` : '',
      difficulty: product.level,
      equipment: product.bom.map(line => ({
        type: 'LINK' as const, id: line.materialCode, quantity: line.quantity,
        name: byCode.get(line.materialCode)?.name || line.materialCode, url: byCode.get(line.materialCode)?.buyUrl || '',
        note: `${byCode.get(line.materialCode)?.unit || ''} / ${bomScopeLabel(line)}`
      })),
      lessonLinks: [],
      usageGuide: product.summary,
      pedagogyContent: '',
      guideScript: '',
      learningObjectives: [],
      steps: sortSteps(product.steps).map(step => ({ id: step.id, title: step.title, text: step.content, imageUrl: imageSrc(step.imageUrl, 800), linkUrl: step.docUrl || step.videoUrl, linkLabel: step.docUrl ? 'Tài liệu' : step.videoUrl ? 'Video' : '' }))
    }))
  }));
}

// ---------- Seed từ sheet ----------
export async function loadWorkshopSeed(): Promise<{ products: WorkshopProduct[]; materials: WorkshopMaterial[]; modules: StandardModule[] }> {
  const [seed, mod01] = await Promise.all([import('../../data/workshopSeed.json'), import('../../data/modules/MOD-01.json')]);
  const data = (seed as any).default || seed;
  return { products: data.products, materials: data.materials, modules: [((mod01 as any).default || mod01) as StandardModule] };
}
