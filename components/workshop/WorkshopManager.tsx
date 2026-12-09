import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, Boxes, CheckCircle2, Copy, DatabaseZap, Eye, Globe2, Layers, Loader2, Package, Plus, RefreshCw, Rocket, Search, Wrench
} from 'lucide-react';
import type { StandardModule, WorkshopMaterial, WorkshopProduct, WorkshopProductStatus } from '../../types';
import {
  buildPublicCatalog, isPublishableProduct, loadWorkshopSeed, matches, nextCode, productIssues, STATUS_TONE,
  WORKSHOP_STATUSES, WorkshopPublicCatalog
} from '../../services/workshop/catalog';
import { loadPublicWorkshopCatalog, publishWorkshopCatalog, workshopPublicUrl } from '../../services/workshop/publicCatalog';
import { ProductEditor } from './ProductEditor';
import { ModuleEditor } from './ModuleEditor';
import { MaterialsTable } from './MaterialsTable';
import { PublicSite } from './PublicSite';
import { Button, StatusBadge } from './ui';

export interface WorkshopChange {
  workshopProducts?: WorkshopProduct[];
  workshopMaterials?: WorkshopMaterial[];
  standardModules?: StandardModule[];
  clearLegacyEducation?: boolean;
}

interface Props {
  products: WorkshopProduct[];
  materials: WorkshopMaterial[];
  modules: StandardModule[];
  legacyAlbumCount: number;
  canEdit: boolean;
  userName: string;
  onChange: (change: WorkshopChange, logMessage: string) => void;
}

type Tab = 'products' | 'modules' | 'materials' | 'publish';
const confirmLeave = (dirty: boolean) => !dirty || confirm('Có thay đổi chưa lưu. Bỏ thay đổi và chuyển đi?');

export const WorkshopManager: React.FC<Props> = ({ products, materials, modules, legacyAlbumCount, canEdit, userName, onChange }) => {
  const [tab, setTab] = useState<Tab>('products');
  const [selectedCode, setSelectedCode] = useState(products[0]?.code || '');
  const [selectedModule, setSelectedModule] = useState(modules[0]?.code || '');
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<WorkshopProductStatus | 'Tất cả' | 'Có nội dung'>('Có nội dung');
  const [preview, setPreview] = useState<{ catalog: WorkshopPublicCatalog } | null>(null);
  const [importing, setImporting] = useState(false);

  const materialsByCode = useMemo(() => new Map(materials.map(m => [m.code, m])), [materials]);
  const topics = useMemo(() => Array.from(new Set(products.map(p => p.topic).filter(Boolean))).sort(), [products]);
  const counts = useMemo(() => Object.fromEntries(WORKSHOP_STATUSES.map(s => [s, products.filter(p => p.status === s).length])) as Record<WorkshopProductStatus, number>, [products]);
  const hasContent = (p: WorkshopProduct) => !!(p.summary || p.steps.length || p.bom.length);
  const visibleProducts = products.filter(p =>
    (statusFilter === 'Tất cả' || (statusFilter === 'Có nội dung' ? hasContent(p) : p.status === statusFilter)) && matches(query, p.code, p.name, p.topic, p.owner));
  const selected = products.find(p => p.code === selectedCode) || null;
  const module = modules.find(m => m.code === selectedModule) || modules[0] || null;

  const go = (next: () => void) => { if (confirmLeave(dirty)) { setDirty(false); next(); } };

  // ----- Import từ sheet (lần đầu hoặc nạp lại) -----
  const runImport = async () => {
    const replacing = products.length > 0;
    const message = replacing
      ? `Nạp lại toàn bộ từ bản xuất sheet DAVINCI?\n\nMọi sản phẩm, vật tư và module đang có (${products.length} SP, ${materials.length} vật tư, ${modules.length} module) sẽ bị thay bằng dữ liệu trong sheet. Chỉnh sửa trên phần mềm chưa có trong sheet sẽ mất.`
      : `Nhập dữ liệu từ sheet DAVINCI và hồ sơ MOD-01?${legacyAlbumCount ? `\n\nThư viện cũ (${legacyAlbumCount} album) sẽ bị xóa vĩnh viễn khỏi hệ thống.` : ''}`;
    if (!confirm(message)) return;
    setImporting(true);
    try {
      const seed = await loadWorkshopSeed();
      const now = new Date().toISOString();
      onChange({
        workshopProducts: seed.products.map(p => ({ ...p, createdAt: p.createdAt || now })),
        workshopMaterials: seed.materials,
        standardModules: seed.modules,
        clearLegacyEducation: true
      }, `Nhập dữ liệu xưởng chế tạo từ sheet: ${seed.products.length} sản phẩm, ${seed.materials.length} vật tư/dụng cụ, ${seed.modules.length} module; xóa thư viện Nội dung GD cũ`);
      setSelectedCode(seed.products[0]?.code || '');
      setSelectedModule(seed.modules[0]?.code || '');
    } catch (error) {
      alert(`Không nạp được dữ liệu: ${(error as Error).message}`);
    } finally {
      setImporting(false);
    }
  };

  // ----- CRUD -----
  const saveProduct = (product: WorkshopProduct) => {
    onChange({ workshopProducts: products.map(p => p.code === product.code ? { ...product, updatedAt: new Date().toISOString() } : p) }, `Cập nhật sản phẩm chế tạo ${product.code} – ${product.name}`);
    setDirty(false);
  };
  const addProduct = () => go(() => {
    const code = nextCode('DV-SP', products.map(p => p.code));
    const product: WorkshopProduct = { id: code, code, name: '', status: 'Đang nhập', owner: userName, topic: '', durationMinutes: null, level: '', summary: '',
      coverUrl: '', photosFolderUrl: '', designFolderUrl: '', videoUrl: '', docUrl: '', internalNote: '', bom: [], steps: [], createdAt: new Date().toISOString() };
    onChange({ workshopProducts: [...products, product] }, `Tạo sản phẩm chế tạo ${code}`);
    setSelectedCode(code); setStatusFilter('Tất cả'); setQuery('');
  });
  const deleteProduct = (product: WorkshopProduct) => {
    if (!confirm(`Xóa ${product.code} – ${product.name || 'chưa đặt tên'}? Định mức và các bước của sản phẩm cũng bị xóa.`)) return;
    onChange({ workshopProducts: products.filter(p => p.code !== product.code) }, `Xóa sản phẩm chế tạo ${product.code}`);
    setDirty(false); setSelectedCode('');
  };
  const saveModule = (next: StandardModule) => {
    onChange({ standardModules: modules.map(m => m.code === next.code ? { ...next, updatedAt: new Date().toISOString() } : m) }, `Cập nhật module ${next.code} – ${next.name}`);
    setDirty(false);
  };
  const addModule = () => go(() => {
    const code = nextCode('MOD', modules.map(m => m.code));
    const blank: StandardModule = { id: code, code, name: 'Module mới', subtitle: '', version: 'v0.1', stage: 'Đang soạn', statusNote: '', published: false, topic: '', summary: '', drivingQuestion: '',
      coverUrl: '', galleryUrls: [], folderUrl: '', ageBands: [], facts: [], team: [], safetyNotes: [], resources: [], internalNote: '', createdAt: new Date().toISOString() };
    onChange({ standardModules: [...modules, blank] }, `Tạo module ${code}`);
    setSelectedModule(code);
  });
  const deleteModule = (target: StandardModule) => {
    if (!confirm(`Xóa module ${target.code} – ${target.name}?`)) return;
    onChange({ standardModules: modules.filter(m => m.code !== target.code) }, `Xóa module ${target.code}`);
    setDirty(false); setSelectedModule('');
  };

  const previewProduct = (product: WorkshopProduct) => setPreview({ catalog: buildPublicCatalog([product], materials, [], { includeDrafts: true }) });
  const previewModule = (target: StandardModule) => setPreview({ catalog: buildPublicCatalog([], materials, [target], { includeDrafts: true }) });

  if (preview) {
    return (
      <div className="fixed inset-0 z-[80] overflow-y-auto bg-white">
        <PublicSite catalog={preview.catalog} preview onExitPreview={() => setPreview(null)} />
      </div>
    );
  }

  // ----- Onboarding -----
  if (!products.length && !modules.length) {
    return (
      <div className="mx-auto max-w-3xl py-10">
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          <div className="bg-[#1E5A48] px-8 py-10 text-white" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
            <p className="text-sm font-semibold text-white/70">Nội dung giáo dục</p>
            <h2 className="mt-2 text-3xl font-extrabold">Xưởng chế tạo DAVINCI</h2>
            <p className="mt-3 max-w-xl text-white/85">Thư viện được tổ chức lại theo sheet “Cơ sở dữ liệu sản phẩm chế tạo”: sản phẩm DV-SP, danh mục vật tư DV-VT/DV-DC, định mức, các bước và module chuẩn hóa như MOD-01 Marble Run.</p>
          </div>
          <div className="space-y-4 p-8">
            <ul className="space-y-2 text-sm text-slate-700">
              <li>94 sản phẩm (10 đã có đủ hồ sơ), 177 vật tư và dụng cụ, 122 dòng định mức, 65 bước thực hiện.</li>
              <li>Module MOD-01 Marble Run với 22 tài liệu theo cây thư mục Drive.</li>
              {legacyAlbumCount ? <li className="font-semibold text-red-700">Thư viện cũ ({legacyAlbumCount} album) sẽ bị xóa khi nhập.</li> : null}
            </ul>
            {canEdit
              ? <Button variant="primary" icon={importing ? Loader2 : DatabaseZap} disabled={importing} onClick={runImport}>{importing ? 'Đang nhập…' : 'Nhập dữ liệu từ sheet'}</Button>
              : <p className="text-sm text-slate-500">Cần quyền sửa Nội dung GD để nhập dữ liệu.</p>}
          </div>
        </div>
      </div>
    );
  }

  const tabs: { key: Tab; label: string; icon: React.ElementType; count?: number }[] = [
    { key: 'products', label: 'Sản phẩm', icon: Package, count: products.length },
    { key: 'modules', label: 'Module chuẩn hóa', icon: Layers, count: modules.length },
    { key: 'materials', label: 'Vật tư & dụng cụ', icon: Wrench, count: materials.length },
    { key: 'publish', label: 'Phát hành web', icon: Globe2 }
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Xưởng chế tạo DAVINCI</h1>
          <p className="text-sm text-slate-500">Nội dung giáo dục: sản phẩm chế tạo, module chuẩn hóa và trang web công khai cho giáo viên.</p>
        </div>
        <nav className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" aria-label="Khu vực">
          {tabs.map(t => (
            <button key={t.key} onClick={() => go(() => setTab(t.key))} aria-current={tab === t.key}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${tab === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
              <t.icon size={16} aria-hidden="true" />{t.label}{t.count !== undefined ? <span className="text-xs text-slate-400">{t.count}</span> : null}
            </button>
          ))}
        </nav>
      </header>

      {tab === 'products' ? (
        <div className="grid items-start gap-5 lg:grid-cols-[320px_1fr]">
          <aside className="rounded-xl border border-slate-200 bg-white lg:sticky lg:top-4">
            <div className="space-y-3 border-b border-slate-100 p-3">
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 focus-within:border-emerald-700">
                <Search size={15} className="text-slate-400" aria-hidden="true" />
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm mã, tên, chủ đề, CTV…" className="w-full text-sm outline-none" />
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(['Có nội dung', 'Tất cả', ...WORKSHOP_STATUSES] as const).map(s => (
                  <button key={s} onClick={() => setStatusFilter(s)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${statusFilter === s ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}>
                    {s}{WORKSHOP_STATUSES.includes(s as WorkshopProductStatus) ? ` ${counts[s as WorkshopProductStatus]}` : ''}
                  </button>
                ))}
              </div>
              {canEdit ? <Button icon={Plus} className="w-full" onClick={addProduct}>Thêm sản phẩm</Button> : null}
            </div>
            <ul className="max-h-[calc(100vh-280px)] overflow-y-auto p-1.5">
              {visibleProducts.map(p => {
                const blockers = productIssues(p, materialsByCode).filter(i => i.level === 'block').length;
                return (
                  <li key={p.code}>
                    <button onClick={() => go(() => setSelectedCode(p.code))}
                      className={`w-full rounded-lg px-3 py-2.5 text-left transition ${p.code === selectedCode ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'hover:bg-slate-50'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-400">{p.code}</span>
                        <StatusBadge tone={STATUS_TONE[p.status]}>{p.status}</StatusBadge>
                      </div>
                      <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{p.name || 'Chưa đặt tên'}</p>
                      <p className="mt-0.5 flex gap-3 text-[11px] text-slate-500">
                        <span>{p.topic || 'Chưa có chủ đề'}</span><span>{p.steps.length} bước</span><span>{p.bom.length} định mức</span>
                        {blockers ? <span className="text-orange-600">{blockers} thiếu</span> : null}
                      </p>
                    </button>
                  </li>
                );
              })}
              {!visibleProducts.length ? <li className="p-6 text-center text-sm text-slate-400">Không có sản phẩm khớp bộ lọc.</li> : null}
            </ul>
          </aside>
          {selected
            ? <ProductEditor key={selected.code + (selected.updatedAt || '')} product={selected} materials={materials} topics={topics} canEdit={canEdit}
                onSave={saveProduct} onDelete={deleteProduct} onPreview={previewProduct} onDirtyChange={setDirty} />
            : <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">Chọn một sản phẩm ở danh sách bên trái để xem và sửa.</div>}
        </div>
      ) : null}

      {tab === 'modules' ? (
        <div className="grid items-start gap-5 lg:grid-cols-[280px_1fr]">
          <aside className="space-y-2 rounded-xl border border-slate-200 bg-white p-2 lg:sticky lg:top-4">
            {modules.map(m => (
              <button key={m.code} onClick={() => go(() => setSelectedModule(m.code))}
                className={`w-full rounded-lg px-3 py-3 text-left ${m.code === module?.code ? 'bg-emerald-50 ring-1 ring-emerald-200' : 'hover:bg-slate-50'}`}>
                <div className="flex items-center justify-between"><span className="font-mono text-[11px] font-semibold text-slate-400">{m.code}</span>
                  {m.published ? <StatusBadge tone="bg-emerald-50 text-emerald-800 ring-emerald-200">Trên web</StatusBadge> : <StatusBadge tone="bg-slate-50 text-slate-600 ring-slate-200">Nội bộ</StatusBadge>}</div>
                <p className="mt-0.5 font-semibold text-slate-900">{m.name}</p>
                <p className="text-[11px] text-slate-500">{m.version}, {m.resources.length} tài liệu</p>
              </button>
            ))}
            {canEdit ? <Button icon={Plus} className="w-full" onClick={addModule}>Thêm module</Button> : null}
          </aside>
          {module
            ? <ModuleEditor key={module.code + (module.updatedAt || '')} module={module} canEdit={canEdit} onSave={saveModule} onDelete={deleteModule} onPreview={previewModule} onDirtyChange={setDirty} />
            : <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">Chưa có module. Thêm module để gom tài liệu của một trạm hoặc chuỗi bài.</div>}
        </div>
      ) : null}

      {tab === 'materials' ? (
        <MaterialsTable materials={materials} products={products} canEdit={canEdit}
          onChange={next => onChange({ workshopMaterials: next }, 'Cập nhật danh mục vật tư và dụng cụ xưởng chế tạo')} />
      ) : null}

      {tab === 'publish' ? (
        <PublishPanel products={products} materials={materials} modules={modules} canEdit={canEdit} userName={userName}
          onPreview={catalog => setPreview({ catalog })} onReimport={runImport} importing={importing} />
      ) : null}
    </div>
  );
};

// ---------------- Phát hành ----------------
const PublishPanel: React.FC<{
  products: WorkshopProduct[]; materials: WorkshopMaterial[]; modules: StandardModule[]; canEdit: boolean; userName: string;
  onPreview: (catalog: WorkshopPublicCatalog) => void; onReimport: () => void; importing: boolean;
}> = ({ products, materials, modules, canEdit, userName, onPreview, onReimport, importing }) => {
  const [live, setLive] = useState<WorkshopPublicCatalog | null | undefined>(undefined);
  const [liveError, setLiveError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = workshopPublicUrl();
  const materialsByCode = useMemo(() => new Map(materials.map(m => [m.code, m])), [materials]);
  const next = useMemo(() => buildPublicCatalog(products, materials, modules), [products, materials, modules]);
  const ready = products.filter(p => p.status === 'Chờ duyệt' && !productIssues(p, materialsByCode).some(i => i.level === 'block'));
  const approved = products.filter(isPublishableProduct);

  useEffect(() => {
    loadPublicWorkshopCatalog().then(setLive, error => { setLive(null); setLiveError(String(error?.message || error)); });
  }, []);

  const publish = async () => {
    if (!confirm(`Phát hành lên web công khai: ${next.products.length} sản phẩm, ${next.modules.length} module, ${next.modules.reduce((n, m) => n + m.resources.length, 0)} tài liệu?\n\nAi có đường dẫn đều xem được nội dung này.`)) return;
    setBusy(true);
    try {
      setLive(await publishWorkshopCatalog(next, userName));
      setLiveError('');
    } catch (error) {
      alert(`Chưa phát hành được: ${(error as Error).message}\n\nNếu lỗi quyền (permission-denied), cần mở quyền ghi collection workshopPublic trong Firestore Rules.`);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
      <div className="space-y-5">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-extrabold text-slate-900">Bản sẽ phát hành</h2>
          <p className="mt-1 text-sm text-slate-500">Theo quy tắc của sheet: chỉ sản phẩm có tên và trạng thái “Đã duyệt”; bỏ CTV phụ trách, ghi chú nội bộ và tab Đối chiếu. Module chỉ lên web khi bật “Hiện trên web”, kèm tài liệu đánh dấu Công khai.</p>
          <dl className="mt-5 grid grid-cols-3 gap-4">
            <div className="rounded-lg bg-slate-50 p-4"><dt className="text-xs font-semibold text-slate-500">Sản phẩm</dt><dd className="text-3xl font-extrabold text-slate-900">{next.products.length}</dd></div>
            <div className="rounded-lg bg-slate-50 p-4"><dt className="text-xs font-semibold text-slate-500">Module</dt><dd className="text-3xl font-extrabold text-slate-900">{next.modules.length}</dd></div>
            <div className="rounded-lg bg-slate-50 p-4"><dt className="text-xs font-semibold text-slate-500">Vật tư được nhắc tới</dt><dd className="text-3xl font-extrabold text-slate-900">{next.materials.length}</dd></div>
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button icon={Eye} onClick={() => onPreview(next)}>Xem trước bản phát hành</Button>
            <Button icon={Boxes} onClick={() => onPreview(buildPublicCatalog(products, materials, modules, { includeDrafts: true }))}>Xem trước gồm cả bản nháp</Button>
            {canEdit ? <Button variant="primary" icon={busy ? Loader2 : Rocket} disabled={busy} onClick={publish}>{busy ? 'Đang phát hành…' : 'Phát hành lên web'}</Button> : null}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-bold text-slate-900">Sản phẩm đã duyệt ({approved.length})</h3>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {approved.map(p => <li key={p.code} className="flex items-center gap-3 py-2"><CheckCircle2 size={16} className="text-emerald-600" /><span className="font-mono text-xs text-slate-400">{p.code}</span>{p.name}</li>)}
            {!approved.length ? <li className="py-2 text-slate-400">Chưa có sản phẩm nào “Đã duyệt”.</li> : null}
          </ul>
          {ready.length ? (
            <>
              <h3 className="mt-6 font-bold text-slate-900">Chờ duyệt và đã đủ hồ sơ ({ready.length})</h3>
              <p className="text-xs text-slate-500">Quản lý mở từng sản phẩm, kiểm tra rồi chọn “Đã duyệt” để đưa lên web.</p>
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {ready.map(p => <li key={p.code} className="flex items-center gap-3 py-2"><AlertTriangle size={16} className="text-amber-500" /><span className="font-mono text-xs text-slate-400">{p.code}</span>{p.name}</li>)}
              </ul>
            </>
          ) : null}
        </section>
      </div>

      <aside className="space-y-5">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="font-bold text-slate-900">Trang công khai</h3>
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-50 p-2">
            <code className="min-w-0 flex-1 truncate px-1 text-xs text-slate-700">{url}</code>
            <button onClick={copy} className="rounded-md p-1.5 text-slate-500 hover:bg-white" aria-label="Sao chép đường dẫn">{copied ? <CheckCircle2 size={16} className="text-emerald-600" /> : <Copy size={16} />}</button>
          </div>
          <a href={url} target="_blank" rel="noreferrer" className="mt-3 inline-flex text-sm font-semibold text-[#2453A6] hover:underline">Mở trang công khai</a>
          <div className="mt-4 border-t border-slate-100 pt-4 text-sm">
            {live === undefined ? <p className="text-slate-400">Đang kiểm tra bản đang chạy…</p>
              : live ? <p className="text-slate-600">Bản đang chạy: {live.products.length} sản phẩm, {live.modules.length} module, phát hành {new Date(live.publishedAt).toLocaleString('vi-VN')}{(live as any).publishedBy ? ` bởi ${(live as any).publishedBy}` : ''}.</p>
              : <p className="text-slate-500">Chưa phát hành lần nào.{liveError ? ` (${liveError})` : ''}</p>}
          </div>
        </section>
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
          <h3 className="font-bold">Trước khi gửi link cho giáo viên</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Ảnh, video, khuôn trên Drive phải chia sẻ “Bất kỳ ai có liên kết”, nếu không trang sẽ hiện khung trống.</li>
            <li>Firestore Rules cho phép mọi người đọc <code>workshopPublic/catalog</code>, chỉ nhân sự được ghi.</li>
            <li>Không dùng ảnh có mặt trẻ khi chưa được phép.</li>
          </ul>
        </section>
        {canEdit ? (
          <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm">
            <h3 className="font-bold text-slate-900">Nạp lại từ sheet</h3>
            <p className="mt-1 text-slate-500">Thay toàn bộ dữ liệu bằng bản xuất sheet đi kèm phần mềm. Dùng khi sheet là nơi chỉnh chính và đã cập nhật file dữ liệu.</p>
            <Button className="mt-3" icon={importing ? Loader2 : RefreshCw} disabled={importing} onClick={onReimport}>Nạp lại dữ liệu</Button>
          </section>
        ) : null}
      </aside>
    </div>
  );
};

export default WorkshopManager;
