import React from 'react';
import { ExternalLink } from 'lucide-react';
import { imageSrc, isUrl } from '../../services/workshop/catalog';

export const ACCENT = '#1E5A48';

export const Section: React.FC<{ title: string; hint?: string; actions?: React.ReactNode; children: React.ReactNode; id?: string }> = ({ title, hint, actions, children, id }) => (
  <section id={id} className="rounded-xl border border-slate-200 bg-white">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
      <div>
        <h3 className="text-[15px] font-bold text-slate-900">{title}</h3>
        {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
    <div className="p-5">{children}</div>
  </section>
);

export const Field: React.FC<{ label: string; hint?: string; className?: string; children: React.ReactNode }> = ({ label, hint, className = '', children }) => (
  <label className={`block ${className}`}>
    <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
    {children}
    {hint ? <span className="mt-1 block text-[11px] text-slate-400">{hint}</span> : null}
  </label>
);

export const inputClass = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-300 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 disabled:bg-slate-50 disabled:text-slate-500';

export const TextInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({ className = '', ...props }) => <input {...props} className={`${inputClass} ${className}`} />;
export const TextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className = '', ...props }) => <textarea {...props} className={`${inputClass} leading-6 ${className}`} />;

export const UrlInput: React.FC<{ value: string; onChange: (value: string) => void; placeholder?: string; disabled?: boolean; preview?: boolean }> = ({ value, onChange, placeholder = 'https://…', disabled, preview }) => (
  <div className="flex items-center gap-2">
    {preview && isUrl(value) ? <img src={imageSrc(value, 160)} alt="" referrerPolicy="no-referrer" className="h-9 w-12 shrink-0 rounded object-cover ring-1 ring-slate-200" onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} /> : null}
    <input value={value} onChange={e => onChange(e.target.value.trim())} placeholder={placeholder} disabled={disabled}
      className={`${inputClass} ${value && !isUrl(value) ? 'border-orange-300 bg-orange-50' : ''}`} />
    {isUrl(value) ? <a href={value} target="_blank" rel="noreferrer" title="Mở liên kết" className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><ExternalLink size={16} /></a> : null}
  </div>
);

export const Button: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'outline'; icon?: React.ElementType }> = ({ variant = 'outline', icon: Icon, className = '', children, ...props }) => {
  const styles = {
    primary: 'bg-[#1E5A48] text-white hover:bg-[#174838] disabled:bg-slate-300',
    outline: 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:text-slate-300',
    ghost: 'text-slate-600 hover:bg-slate-100 disabled:text-slate-300',
    danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:text-red-200'
  }[variant];
  return (
    <button type="button" {...props} className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-emerald-700/40 disabled:cursor-not-allowed ${styles} ${className}`}>
      {Icon ? <Icon size={16} aria-hidden="true" /> : null}{children}
    </button>
  );
};

export const StatusBadge: React.FC<{ tone: string; children: React.ReactNode }> = ({ tone, children }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${tone}`}>{children}</span>
);

export const SaveBar: React.FC<{ dirty: boolean; onSave: () => void; onDiscard: () => void; disabled?: boolean }> = ({ dirty, onSave, onDiscard, disabled }) => !dirty ? null : (
  <div className="sticky bottom-3 z-10 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-2xl">
    <span>Có thay đổi chưa lưu</span>
    <div className="flex gap-2">
      <button onClick={onDiscard} className="rounded-lg px-3 py-1.5 font-semibold text-white/80 hover:bg-white/10">Bỏ thay đổi</button>
      <button onClick={onSave} disabled={disabled} className="rounded-lg bg-[#F3C53C] px-3 py-1.5 font-bold text-slate-900 hover:bg-[#f6d062]">Lưu (Ctrl+S)</button>
    </div>
  </div>
);

/** Ctrl/Cmd+S để lưu khi có thay đổi. */
export const useSaveShortcut = (enabled: boolean, onSave: () => void) => {
  React.useEffect(() => {
    if (!enabled) return;
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); onSave(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled, onSave]);
};
