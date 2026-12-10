import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, BookOpen, Clock3, Download, ExternalLink, FileText, Film, FolderOpen, Gauge, Image as ImageIcon,
  Layers, Search, ShieldAlert, ShoppingCart, Users, X
} from 'lucide-react';
import type { StandardModuleResourceKind } from '../../types';
import {
  bomScopeLabel, formatQty, imageSrc, isTool, isUrl, matches, PublicModule, PublicProduct, videoEmbed, WorkshopPublicCatalog
} from '../../services/workshop/catalog';
import { isWorkshopPublicHash, loadPublicWorkshopCatalog } from '../../services/workshop/publicCatalog';

// Bảng màu lấy từ xưởng: tấm lót cắt xanh, giấy in khuôn, băng dính vàng, mực bút bi.
const C = { mat: '#1E5A48', matDeep: '#174838', paper: '#F6F7F3', ink: '#17201C', muted: '#56645D', line: '#D8DED7', tape: '#F3C53C', pen: '#2453A6' };
const FONT_LINK = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap';
const display: React.CSSProperties = { fontFamily: '"Bricolage Grotesque", "Be Vietnam Pro", system-ui, sans-serif' };
const body: React.CSSProperties = { fontFamily: '"Be Vietnam Pro", system-ui, sans-serif' };
const matGrid: React.CSSProperties = {
  backgroundColor: C.mat,
  backgroundImage: `linear-gradient(rgba(255,255,255,.09) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.09) 1px, transparent 1px),
    linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px)`,
  backgroundSize: '100px 100px, 100px 100px, 20px 20px, 20px 20px'
};

type Route = { view: 'home' } | { view: 'product'; code: string } | { view: 'module'; code: string };
const routeFromHash = (hash: string): Route => {
  const code = decodeURIComponent(hash.replace(/^#thu-vien\/?/, ''));
  if (/^DV-SP-\d+$/.test(code)) return { view: 'product', code };
  if (/^MOD-/.test(code)) return { view: 'module', code };
  return { view: 'home' };
};

const useFonts = () => useEffect(() => {
  if (document.querySelector('link[data-workshop-fonts]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = FONT_LINK; link.dataset.workshopFonts = 'true';
  document.head.appendChild(link);
}, []);

/** Thước vạch mm, gợi vạch chuẩn 50 mm in trên mọi khuôn của xưởng. */
const Ruler: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`relative h-11 select-none overflow-hidden ${className}`} aria-hidden="true"
    style={{ backgroundColor: C.tape, backgroundImage: `repeating-linear-gradient(90deg, ${C.ink} 0 1px, transparent 1px 8px), repeating-linear-gradient(90deg, ${C.ink} 0 1.5px, transparent 1.5px 40px), repeating-linear-gradient(90deg, ${C.ink} 0 2px, transparent 2px 80px)`, backgroundSize: '100% 10px, 100% 17px, 100% 26px', backgroundRepeat: 'no-repeat' }}>
    <div className="absolute bottom-1.5 left-0 flex w-[2400px]" style={display}>
      {Array.from({ length: 30 }, (_, i) => <span key={i} className="w-[80px] pl-1 text-[11px] font-bold" style={{ color: C.ink }}>{i * 10 || ''}</span>)}
    </div>
    <div className="absolute right-4 top-1/2 -translate-y-1/2 rounded-sm px-2 py-0.5 text-[11px] font-semibold" style={{ background: C.ink, color: C.tape, ...body }}>đo vạch 50 mm trước khi cắt</div>
  </div>
);

const Img: React.FC<{ url?: string; alt: string; width?: number; className?: string; label?: string }> = ({ url, alt, width = 1000, className = '', label }) => {
  const [failed, setFailed] = useState(false);
  const src = imageSrc(url, width);
  if (!src || failed) {
    return (
      <div className={`flex items-end p-4 ${className}`} style={matGrid} role="img" aria-label={alt}>
        <span className="text-lg font-bold leading-tight text-white/85" style={display}>{label || alt}</span>
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
};

const CodeLabel: React.FC<{ code: string; className?: string }> = ({ code, className = '' }) => (
  <span className={`inline-block rotate-[-1.5deg] rounded-[3px] px-2 py-0.5 text-[12px] font-bold tracking-wide shadow-sm ${className}`} style={{ background: C.tape, color: C.ink, ...display }}>{code}</span>
);

const LinkButton: React.FC<{ href?: string; icon: React.ElementType; children: React.ReactNode; primary?: boolean }> = ({ href, icon: Icon, children, primary }) => !isUrl(href) ? null : (
  <a href={href} target="_blank" rel="noreferrer"
    className="inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-offset-2"
    style={primary ? { background: C.mat, color: '#fff' } : { background: '#fff', color: C.ink, boxShadow: `inset 0 0 0 1px ${C.line}` }}>
    <Icon size={16} aria-hidden="true" />{children}
  </a>
);

const KIND_ICON: Record<StandardModuleResourceKind, React.ElementType> = {
  PDF: FileText, DOC: FileText, SHEET: Layers, SLIDE: BookOpen, FOLDER: FolderOpen, ZIP: Download, VIDEO: Film, IMAGE: ImageIcon, MODEL: Layers, LINK: ExternalLink
};
const KIND_LABEL: Record<StandardModuleResourceKind, string> = {
  PDF: 'PDF', DOC: 'Tài liệu', SHEET: 'Bảng tính', SLIDE: 'Bài giảng', FOLDER: 'Thư mục', ZIP: 'Gói tải về', VIDEO: 'Video', IMAGE: 'Ảnh', MODEL: 'File 3D', LINK: 'Liên kết'
};

// ---------------- Product page ----------------
const ProductPage: React.FC<{ product: PublicProduct; catalog: WorkshopPublicCatalog; onBack: () => void }> = ({ product, catalog, onBack }) => {
  const materials = useMemo(() => new Map(catalog.materials.map(m => [m.code, m])), [catalog.materials]);
  const [kids, setKids] = useState(20);
  const embed = videoEmbed(product.videoUrl);
  const groups: { title: string; hint: string; lines: typeof product.bom }[] = [
    { title: 'Cho mỗi trẻ', hint: 'mỗi sản phẩm', lines: product.bom.filter(l => l.scope === '1 sản phẩm') },
    { title: 'Cho mỗi nhóm', hint: 'dùng chung trong nhóm', lines: product.bom.filter(l => l.scope === '1 nhóm') },
    { title: 'Cho cả lớp', hint: 'giáo viên chuẩn bị', lines: product.bom.filter(l => l.scope === '1 lớp') }
  ].filter(group => group.lines.length);
  const total = (line: PublicProduct['bom'][number]) => {
    if (line.scope === '1 sản phẩm') return line.quantity * kids;
    if (line.scope === '1 nhóm') return line.quantity * Math.ceil(kids / (line.shareCount || 4));
    return line.quantity;
  };

  return (
    <article>
      <div style={matGrid}>
        <div className="mx-auto max-w-6xl px-5 pb-10 pt-6 md:px-8">
          <button onClick={onBack} className="mb-6 inline-flex items-center gap-2 rounded text-sm font-semibold text-white/80 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white"><ArrowLeft size={16} aria-hidden="true" />Tất cả sản phẩm</button>
          <div className="grid items-start gap-8 md:grid-cols-[1.05fr_1fr]">
            <div className="relative">
              <Img url={product.coverUrl} alt={product.name} className="aspect-[4/3] w-full rounded-lg shadow-2xl" width={1400} />
              <CodeLabel code={product.code} className="absolute -left-2 -top-3 text-sm" />
            </div>
            <div className="text-white">
              <p className="text-sm font-semibold text-white/70">{product.topic}</p>
              <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] md:text-5xl" style={display}>{product.name}</h1>
              <p className="mt-5 max-w-[60ch] text-[15px] leading-7 text-white/85">{product.summary}</p>
              <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 text-sm">
                {product.durationMinutes ? <div><dt className="text-white/60">Thời lượng</dt><dd className="text-lg font-bold" style={display}>{product.durationMinutes} phút</dd></div> : null}
                {product.level ? <div><dt className="text-white/60">Mức độ</dt><dd className="text-lg font-bold" style={display}>{product.level}</dd></div> : null}
                <div><dt className="text-white/60">Các bước</dt><dd className="text-lg font-bold" style={display}>{product.steps.length}</dd></div>
              </dl>
              <div className="mt-7 flex flex-wrap gap-2">
                <LinkButton href={product.designFolderUrl} icon={Download} primary>Tải khuôn và thiết kế</LinkButton>
                <LinkButton href={product.docUrl} icon={FileText}>Tài liệu hướng dẫn</LinkButton>
                <LinkButton href={product.photosFolderUrl} icon={ImageIcon}>Ảnh sản phẩm</LinkButton>
              </div>
            </div>
          </div>
        </div>
        <Ruler />
      </div>

      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-12 md:px-8 lg:grid-cols-[1fr_380px]">
        <section aria-labelledby="steps-title">
          <h2 id="steps-title" className="text-3xl font-extrabold" style={{ ...display, color: C.ink }}>Các bước thực hiện</h2>
          {embed ? <div className="mt-6 overflow-hidden rounded-lg bg-black shadow-lg"><iframe src={embed} title={`Video ${product.name}`} className="aspect-video w-full" allow="autoplay; encrypted-media" allowFullScreen /></div> : null}
          <ol className="mt-8 space-y-10">
            {product.steps.map(step => (
              <li key={step.order} className="grid gap-5 sm:grid-cols-[56px_1fr]">
                <div className="flex h-14 w-14 items-center justify-center rounded-full text-2xl font-extrabold text-white" style={{ background: C.mat, ...display }} aria-hidden="true">{step.order}</div>
                <div>
                  <h3 className="text-xl font-bold" style={{ ...display, color: C.ink }}><span className="sr-only">Bước {step.order}: </span>{step.title}</h3>
                  <p className="mt-2 max-w-[68ch] text-[15px] leading-7" style={{ color: C.muted }}>{step.content}</p>
                  {step.imageUrl ? <Img url={step.imageUrl} alt={step.title} width={1000} className="mt-4 aspect-[16/10] w-full max-w-xl rounded-md border" /> : null}
                  <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
                    {isUrl(step.videoUrl) ? <a href={step.videoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline" style={{ color: C.pen }}><Film size={15} aria-hidden="true" />Xem video bước này</a> : null}
                    {isUrl(step.docUrl) ? <a href={step.docUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline" style={{ color: C.pen }}><FileText size={15} aria-hidden="true" />Mở khuôn / tài liệu</a> : null}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {!product.steps.length ? <p className="mt-6" style={{ color: C.muted }}>Các bước đang được biên soạn.</p> : null}
        </section>

        <aside aria-labelledby="bom-title" className="lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-lg bg-white p-5 shadow-[0_1px_0_#d8ded7,0_12px_30px_-18px_rgba(23,32,28,.35)]">
            <h2 id="bom-title" className="text-2xl font-extrabold" style={{ ...display, color: C.ink }}>Chuẩn bị vật tư</h2>
            <label className="mt-4 flex items-center gap-3 rounded-md p-3 text-sm" style={{ background: C.paper }}>
              <Users size={18} style={{ color: C.mat }} aria-hidden="true" />
              <span className="font-semibold" style={{ color: C.ink }}>Tính cho lớp</span>
              <input type="number" min={1} max={200} value={kids} onChange={e => setKids(Math.max(1, Math.min(200, Number(e.target.value) || 1)))}
                className="w-16 rounded border bg-white px-2 py-1 text-center font-bold outline-none focus-visible:ring-2" style={{ borderColor: C.line }} aria-label="Số trẻ" />
              <span style={{ color: C.muted }}>trẻ</span>
            </label>
            {groups.map(group => (
              <div key={group.title} className="mt-5">
                <h3 className="flex items-baseline justify-between border-b pb-1.5 text-sm font-bold" style={{ borderColor: C.line, color: C.ink }}>{group.title}<span className="text-xs font-medium" style={{ color: C.muted }}>{group.hint}</span></h3>
                <ul className="divide-y" style={{ borderColor: C.line }}>
                  {group.lines.map(line => {
                    const material = materials.get(line.materialCode);
                    const unit = material?.unit || '';
                    return (
                      <li key={line.materialCode + line.scope} className="py-2.5 text-sm">
                        <div className="flex justify-between gap-3">
                          <span className="font-semibold" style={{ color: C.ink }}>{material?.name || line.materialCode}{isTool(line.materialCode) ? <span className="ml-1.5 text-xs font-medium" style={{ color: C.muted }}>dụng cụ</span> : null}</span>
                          <span className="shrink-0 text-right tabular-nums"><b>{formatQty(total(line))}</b> {unit}</span>
                        </div>
                        <p className="mt-0.5 text-xs leading-5" style={{ color: C.muted }}>{formatQty(line.quantity)} {unit} / {bomScopeLabel(line)}{line.prepNote ? `. ${line.prepNote}` : ''}</p>
                        {isUrl(material?.buyUrl) ? <a href={material!.buyUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold underline-offset-4 hover:underline" style={{ color: C.pen }}><ShoppingCart size={12} aria-hidden="true" />Gợi ý nơi mua{material?.buyPlace ? ` (${material.buyPlace})` : ''}</a> : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {!groups.length ? <p className="mt-4 text-sm" style={{ color: C.muted }}>Định mức đang được biên soạn.</p> : null}
            <p className="mt-4 text-xs leading-5" style={{ color: C.muted }}>Vật dụng dùng chung tính theo nhóm 4 trẻ nếu không ghi rõ. Số lượng là định mức đề xuất; làm thử một sản phẩm trước buổi học.</p>
          </div>
        </aside>
      </div>
    </article>
  );
};

// ---------------- Module page ----------------
const ModulePage: React.FC<{ module: PublicModule; onBack: () => void }> = ({ module, onBack }) => {
  const groups = useMemo(() => {
    const map = new Map<string, PublicModule['resources']>();
    module.resources.forEach(resource => map.set(resource.group, [...(map.get(resource.group) || []), resource]));
    return [...map.entries()];
  }, [module.resources]);
  return (
    <article>
      <div style={matGrid}>
        <div className="mx-auto max-w-6xl px-5 pb-12 pt-6 text-white md:px-8">
          <button onClick={onBack} className="mb-8 inline-flex items-center gap-2 rounded text-sm font-semibold text-white/80 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white"><ArrowLeft size={16} aria-hidden="true" />Trang chính</button>
          <div className="flex flex-wrap items-center gap-3"><CodeLabel code={module.code} className="text-sm" /><span className="rounded-full border border-white/30 px-3 py-0.5 text-xs font-semibold text-white/85">{module.stage} {module.version}</span></div>
          <h1 className="mt-4 text-5xl font-extrabold leading-none md:text-7xl" style={display}>{module.name}</h1>
          <p className="mt-3 text-xl text-white/80" style={display}>{module.subtitle}</p>
          {module.drivingQuestion ? <blockquote className="mt-8 max-w-3xl border-l-4 pl-5 text-2xl font-semibold leading-snug md:text-3xl" style={{ borderColor: C.tape, ...display }}>{module.drivingQuestion}</blockquote> : null}
          {module.facts.length ? (
            <dl className="mt-10 grid grid-cols-3 gap-x-6 gap-y-5 sm:grid-cols-6">
              {module.facts.map(fact => <div key={fact.id}><dd className="text-3xl font-extrabold" style={{ ...display, color: C.tape }}>{fact.value}</dd><dt className="mt-1 text-xs leading-4 text-white/70">{fact.label}</dt></div>)}
            </dl>
          ) : null}
        </div>
        <Ruler />
      </div>
      <div className="mx-auto max-w-6xl px-5 py-12 md:px-8">
        {module.statusNote ? <p className="mb-10 flex max-w-3xl gap-3 rounded-md border-l-4 bg-amber-50 p-4 text-sm leading-6 text-amber-950" style={{ borderColor: C.tape }}><ShieldAlert size={18} className="mt-0.5 shrink-0" aria-hidden="true" />{module.statusNote}</p> : null}
        <div className="grid gap-12 lg:grid-cols-[1fr_340px]">
          <div>
            <p className="max-w-[65ch] text-lg leading-8" style={{ color: C.ink }}>{module.summary}</p>
            {module.ageBands.length ? (
              <section className="mt-12" aria-labelledby="age-title">
                <h2 id="age-title" className="text-3xl font-extrabold" style={{ ...display, color: C.ink }}>Ba lộ trình theo tuổi</h2>
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  {module.ageBands.map(band => (
                    <div key={band.id} className="border-t-4 pt-4" style={{ borderColor: C.mat }}>
                      <p className="text-2xl font-extrabold" style={{ ...display, color: C.mat }}>{band.label}</p>
                      <p className="mt-1 font-bold" style={{ color: C.ink }}>{band.title}</p>
                      <p className="mt-2 text-sm leading-6" style={{ color: C.muted }}>{band.description}</p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            <section className="mt-14" aria-labelledby="res-title">
              <h2 id="res-title" className="text-3xl font-extrabold" style={{ ...display, color: C.ink }}>Tài liệu tải về</h2>
              {groups.map(([group, list]) => (
                <div key={group} className="mt-8">
                  <h3 className="border-b pb-2 text-sm font-bold" style={{ borderColor: C.line, color: C.muted }}>{group}</h3>
                  <ul className="divide-y" style={{ borderColor: C.line }}>
                    {list.map(resource => {
                      const Icon = KIND_ICON[resource.kind] || ExternalLink;
                      return (
                        <li key={resource.id}>
                          <a href={resource.url} target="_blank" rel="noreferrer" className="group flex items-start gap-4 rounded py-4 outline-none focus-visible:ring-2">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md" style={{ background: C.paper, color: C.mat }}><Icon size={20} aria-hidden="true" /></span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-bold group-hover:underline" style={{ color: C.ink }}>{resource.title}</span>
                              <span className="mt-0.5 block text-sm leading-6" style={{ color: C.muted }}>{resource.description}</span>
                              <span className="mt-1 block text-xs" style={{ color: C.muted }}>{[KIND_LABEL[resource.kind], resource.code, resource.version].filter(Boolean).join(', ')}</span>
                            </span>
                            <ExternalLink size={16} className="mt-1 shrink-0 opacity-40 group-hover:opacity-100" aria-hidden="true" />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
              {!groups.length ? <p className="mt-4" style={{ color: C.muted }}>Tài liệu đang được hoàn thiện.</p> : null}
            </section>
          </div>
          <aside className="space-y-8 lg:sticky lg:top-6 lg:self-start">
            {module.coverUrl ? <Img url={module.coverUrl} alt={module.name} className="aspect-[4/3] w-full rounded-lg" /> : null}
            {module.safetyNotes.length ? (
              <div className="rounded-lg bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-lg font-extrabold" style={{ ...display, color: C.ink }}><ShieldAlert size={18} style={{ color: '#B4531A' }} aria-hidden="true" />An toàn khi tổ chức</h2>
                <ul className="mt-3 space-y-2.5 text-sm leading-6" style={{ color: C.muted }}>{module.safetyNotes.map((note, i) => <li key={i} className="border-l-2 pl-3" style={{ borderColor: C.line }}>{note}</li>)}</ul>
              </div>
            ) : null}
            {module.galleryUrls.length ? <div className="grid grid-cols-2 gap-2">{module.galleryUrls.map(url => <Img key={url} url={url} alt={`Ảnh ${module.name}`} width={600} className="aspect-square w-full rounded-md" />)}</div> : null}
          </aside>
        </div>
      </div>
    </article>
  );
};

// ---------------- Home ----------------
const Home: React.FC<{ catalog: WorkshopPublicCatalog; go: (route: Route) => void }> = ({ catalog, go }) => {
  const [topic, setTopic] = useState('Tất cả');
  const [query, setQuery] = useState('');
  const topics = ['Tất cả', ...Array.from(new Set(catalog.products.map(p => p.topic).filter(Boolean)))];
  const visible = catalog.products.filter(p => (topic === 'Tất cả' || p.topic === topic) && matches(query, p.name, p.summary, p.code, p.topic));
  return (
    <>
      <section style={matGrid} className="text-white">
        <div className="mx-auto max-w-6xl px-5 pb-14 pt-10 md:px-8 md:pb-20 md:pt-16">
          <h1 className="max-w-4xl text-[2.6rem] font-extrabold leading-[1.02] md:text-[4.6rem]" style={display}>Làm bằng tay, hiểu bằng thí nghiệm.</h1>
          <p className="mt-6 max-w-[58ch] text-lg leading-8 text-white/85">
            Thư viện sản phẩm chế tạo của xưởng DAVINCI, Einstein House. Mỗi sản phẩm có khuôn in, định mức vật tư cho cả lớp và từng bước làm kèm ảnh, để giáo viên tổ chức được ngay.
          </p>
          <p className="mt-8 text-sm text-white/70">{catalog.products.length} sản phẩm và {catalog.modules.length} module chuẩn hóa đang mở cho giáo viên.</p>
        </div>
        <Ruler />
      </section>

      {catalog.modules.length ? (
        <section className="mx-auto max-w-6xl px-5 pt-14 md:px-8" aria-labelledby="modules-title">
          <h2 id="modules-title" className="text-3xl font-extrabold" style={{ ...display, color: C.ink }}>Module chuẩn hóa</h2>
          <p className="mt-2 max-w-[60ch]" style={{ color: C.muted }}>Trọn gói cho một trạm hoặc một chuỗi bài: giáo án, thẻ hoạt động, ấn phẩm và hướng dẫn vận hành.</p>
          <div className="mt-6 space-y-5">
            {catalog.modules.map(module => (
              <button key={module.code} onClick={() => go({ view: 'module', code: module.code })}
                className="group grid w-full overflow-hidden rounded-xl bg-white text-left shadow-[0_1px_0_#d8ded7,0_20px_40px_-28px_rgba(23,32,28,.5)] outline-none focus-visible:ring-4 md:grid-cols-[1.2fr_1fr]">
                <div className="p-6 md:p-8">
                  <CodeLabel code={module.code} />
                  <h3 className="mt-4 text-4xl font-extrabold leading-none md:text-5xl" style={{ ...display, color: C.ink }}>{module.name}</h3>
                  <p className="mt-2 text-lg font-semibold" style={{ color: C.mat }}>{module.subtitle}</p>
                  <p className="mt-4 max-w-[56ch] leading-7" style={{ color: C.muted }}>{module.summary}</p>
                  <span className="mt-6 inline-flex items-center gap-2 font-bold group-hover:underline" style={{ color: C.pen }}>Xem module và {module.resources.length} tài liệu</span>
                </div>
                <div className="flex flex-col justify-between gap-6 p-6 text-white md:p-8" style={matGrid}>
                  {module.drivingQuestion ? <p className="text-xl font-semibold leading-snug" style={display}>{module.drivingQuestion}</p> : <span />}
                  <dl className="grid grid-cols-3 gap-4">{module.facts.slice(0, 3).map(f => <div key={f.id}><dd className="text-3xl font-extrabold" style={{ ...display, color: C.tape }}>{f.value}</dd><dt className="text-xs text-white/70">{f.label}</dt></div>)}</dl>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mx-auto max-w-6xl px-5 py-14 md:px-8" aria-labelledby="products-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="products-title" className="text-3xl font-extrabold" style={{ ...display, color: C.ink }}>Sản phẩm chế tạo</h2>
          <label className="flex w-full items-center gap-2 rounded-md border bg-white px-3 py-2 focus-within:ring-2 sm:w-72" style={{ borderColor: C.line }}>
            <Search size={16} style={{ color: C.muted }} aria-hidden="true" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm kính, xe, quạt…" className="w-full bg-transparent text-sm outline-none" aria-label="Tìm sản phẩm" />
            {query ? <button onClick={() => setQuery('')} aria-label="Xóa tìm kiếm"><X size={14} /></button> : null}
          </label>
        </div>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Lọc theo chủ đề">
          {topics.map(t => (
            <button key={t} onClick={() => setTopic(t)} aria-pressed={topic === t}
              className="rounded-full px-3.5 py-1.5 text-sm font-semibold outline-none transition focus-visible:ring-2"
              style={topic === t ? { background: C.ink, color: '#fff' } : { background: '#fff', color: C.ink, boxShadow: `inset 0 0 0 1px ${C.line}` }}>{t}</button>
          ))}
        </div>
        <ul className="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map(product => (
            <li key={product.code}>
              <button onClick={() => go({ view: 'product', code: product.code })} className="group block w-full text-left outline-none focus-visible:ring-4 focus-visible:ring-offset-4 rounded-lg">
                <div className="relative">
                  <Img url={product.coverUrl} alt={product.name} width={800} className="aspect-[4/3] w-full rounded-lg" />
                  <CodeLabel code={product.code} className="absolute -left-1.5 -top-2.5" />
                </div>
                <h3 className="mt-4 text-xl font-bold leading-snug group-hover:underline" style={{ ...display, color: C.ink }}>{product.name}</h3>
                <p className="mt-1.5 line-clamp-2 text-sm leading-6" style={{ color: C.muted }}>{product.summary}</p>
                <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold" style={{ color: C.ink }}>
                  {product.durationMinutes ? <span className="inline-flex items-center gap-1"><Clock3 size={13} aria-hidden="true" />{product.durationMinutes} phút</span> : null}
                  {product.level ? <span className="inline-flex items-center gap-1"><Gauge size={13} aria-hidden="true" />{product.level}</span> : null}
                  <span style={{ color: C.muted }}>{product.topic}</span>
                </p>
              </button>
            </li>
          ))}
        </ul>
        {!visible.length ? <p className="mt-10 rounded-lg border border-dashed p-8 text-center" style={{ borderColor: C.line, color: C.muted }}>{catalog.products.length ? 'Không có sản phẩm khớp bộ lọc. Thử chủ đề khác hoặc xóa từ khóa.' : 'Các sản phẩm đang được duyệt và sẽ sớm xuất hiện tại đây.'}</p> : null}
      </section>
    </>
  );
};

// ---------------- Shell ----------------
export const PublicSite: React.FC<{ catalog: WorkshopPublicCatalog; preview?: boolean; onExitPreview?: () => void }> = ({ catalog, preview, onExitPreview }) => {
  useFonts();
  const [route, setRoute] = useState<Route>(() => preview ? { view: 'home' } : routeFromHash(window.location.hash));
  useEffect(() => {
    if (preview) return;
    const onHash = () => { setRoute(routeFromHash(window.location.hash)); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [preview]);
  const go = (next: Route) => {
    if (preview) { setRoute(next); document.getElementById('workshop-site-top')?.scrollIntoView(); return; }
    window.location.hash = next.view === 'home' ? 'thu-vien' : `thu-vien/${next.code}`;
  };
  const product = route.view === 'product' ? catalog.products.find(p => p.code === route.code) : undefined;
  const module = route.view === 'module' ? catalog.modules.find(m => m.code === route.code) : undefined;

  return (
    <div id="workshop-site-top" className="min-h-screen" style={{ background: C.paper, color: C.ink, ...body }}>
      {preview ? (
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 py-2 text-sm font-semibold" style={{ background: C.tape, color: C.ink }}>
          <span>Xem trước: hiện cả sản phẩm chưa duyệt và tài liệu nội bộ. Trang công khai chỉ có những gì đã phát hành.</span>
          {onExitPreview ? <button onClick={onExitPreview} className="rounded bg-white/70 px-3 py-1 hover:bg-white">Đóng xem trước</button> : null}
        </div>
      ) : null}
      <header style={{ background: C.matDeep }} className="text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 md:px-8">
          <button onClick={() => go({ view: 'home' })} className="flex items-center gap-3 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-md text-lg font-extrabold" style={{ background: C.tape, color: C.ink, ...display }}>DV</span>
            <span><span className="block text-base font-extrabold leading-tight" style={display}>Xưởng chế tạo DAVINCI</span><span className="block text-xs text-white/65">Einstein House</span></span>
          </button>
          <nav className="flex gap-5 text-sm font-semibold text-white/80" aria-label="Điều hướng">
            <button onClick={() => go({ view: 'home' })} className="hover:text-white">Sản phẩm</button>
            {catalog.modules[0] ? <button onClick={() => go({ view: 'module', code: catalog.modules[0].code })} className="hover:text-white">Module</button> : null}
          </nav>
        </div>
      </header>
      <main>
        {product ? <ProductPage product={product} catalog={catalog} onBack={() => go({ view: 'home' })} />
          : module ? <ModulePage module={module} onBack={() => go({ view: 'home' })} />
          : <Home catalog={catalog} go={go} />}
      </main>
      <footer className="border-t" style={{ borderColor: C.line }}>
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-8 text-sm md:px-8" style={{ color: C.muted }}>
          <span>Xưởng chế tạo DAVINCI, Einstein House. Tài liệu dùng cho mục đích giáo dục.</span>
          <span>Cập nhật {new Date(catalog.publishedAt).toLocaleDateString('vi-VN')}</span>
        </div>
      </footer>
    </div>
  );
};

/** Trang công khai độc lập, mở tại địa chỉ …/#thu-vien. Không đăng nhập, chỉ đọc bản đã phát hành. */
export const WorkshopPublicPage: React.FC = () => {
  const [state, setState] = useState<{ catalog?: WorkshopPublicCatalog | null; error?: string }>({});
  useEffect(() => {
    document.title = 'Xưởng chế tạo DAVINCI – Thư viện sản phẩm STEM';
    loadPublicWorkshopCatalog().then(catalog => setState({ catalog }), error => setState({ error: String(error?.message || error) }));
  }, []);
  if (state.catalog) return <PublicSite catalog={state.catalog} />;
  return (
    <div className="flex min-h-screen items-center justify-center p-6 text-center" style={{ ...matGrid, ...body }}>
      <p className="max-w-md text-lg text-white">
        {state.error ? `Không tải được thư viện: ${state.error.replace(/[.\s]+$/, "")}. Tải lại trang để thử lại.`
          : state.catalog === null ? 'Thư viện chưa được phát hành. Quay lại sau nhé.' : 'Đang mở thư viện…'}
      </p>
    </div>
  );
};

export { isWorkshopPublicHash };
export default WorkshopPublicPage;
