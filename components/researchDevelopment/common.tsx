import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { Employee, RDGoal, RDProject, RDTask } from '../../types';

export const LANES: Record<RDProject['lane'], string> = {
  EH_EXPERIENCE: 'Trải nghiệm EH', ENGINEERING: 'Chương trình Kỹ sư', EINSTEIN_BUS: 'Einstein Bus',
  BOOKS_KITS: 'Sách và kit', EXHIBITION_TRANSFER: 'Triển lãm và chuyển giao', SHARED_SUPPORT: 'Hỗ trợ chung'
};
export const WORK_STATUSES: Record<RDProject['workStatus'], string> = {
  UNSCHEDULED: 'Chưa lên lịch', IN_PROGRESS: 'Đang làm', WAITING: 'Chờ', FINISHED: 'Kết thúc', ARCHIVED: 'Lưu trữ'
};
export const STAGES: Record<RDProject['productStage'], string> = {
  IDEA: 'Ý tưởng', PROTOTYPE: 'Làm mẫu', FIELD_TEST: 'Thử thực tế', READY: 'Sẵn sàng triển khai', VALIDATED: 'Đã kiểm chứng'
};
export const TASK_STATUSES: Record<RDTask['status'], string> = {
  TODO: 'Cần làm', IN_PROGRESS: 'Đang làm', IN_REVIEW: 'Chờ nghiệm thu', DONE: 'Hoàn thành', BLOCKED: 'Đang vướng'
};
export const GOAL_STATUSES: Record<RDGoal['status'], string> = {
  PLANNED: 'Dự kiến', ACTIVE: 'Đang thực hiện', COMPLETED: 'Hoàn thành', ARCHIVED: 'Lưu trữ'
};
export const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-500';
export const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50';
export const primaryClass = 'inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50';
export const cardClass = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5';
export const uid = (kind: string) => `rd-${kind}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
export const numberOrEmpty = (value: string) => value === '' ? undefined : Number(value);
export const lines = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean);
export const employeeName = (employees: Employee[], id?: string) => id ? employees.find(employee => employee.id === id)?.name || 'Nhân sự không còn trong danh mục' : 'Chưa giao người';
export const formatDate = (value?: string) => {
  if (!value) return 'Chưa có hạn';
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00+07:00` : value);
  return Number.isNaN(date.getTime()) ? 'Ngày không hợp lệ' : new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
};
export const formatTime = (value?: string | null) => {
  if (!value) return 'Chưa tải';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${formatDate(value)} (cả ngày)`;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Ngày không hợp lệ' : new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' }).format(date);
};
export const formatMoney = (value?: number) => value == null ? 'Chưa nhập' : `${new Intl.NumberFormat('vi-VN').format(value)} đ`;

export function Field({ label, children, wide = false, hint }: { label: string; children: React.ReactNode; wide?: boolean; hint?: string }) {
  const controls = React.Children.map(children, child => {
    if (!React.isValidElement(child)) return child;
    const element = child as React.ReactElement<Record<string, unknown>>;
    return ['input', 'select', 'textarea'].includes(element.type as string) || element.type === EmployeeSelect
      ? React.cloneElement(element, { 'aria-label': label }) : child;
  });
  return <label className={`block space-y-1.5 text-sm font-medium text-slate-700 ${wide ? 'sm:col-span-2' : ''}`}><span>{label}</span>{controls}{hint && <span className="block text-xs font-normal leading-relaxed text-slate-500">{hint}</span>}</label>;
}

export function EmployeeSelect({ employees, value, onChange, required = false, label = 'Chưa giao người', ...accessibility }: { employees: Employee[]; value?: string; onChange: (value: string) => void; required?: boolean; label?: string; 'aria-label'?: string }) {
  return <select aria-label={accessibility['aria-label']} className={inputClass} value={value || ''} required={required} onChange={event => onChange(event.target.value)}>
    <option value="">{label}</option>
    {!!value && !employees.some(employee => employee.id === value) && <option value={value}>Nhân sự không còn trong danh mục</option>}
    {employees.filter(employee => !employee.inactive || employee.id === value).map(employee => <option key={employee.id} value={employee.id}>{employee.name}{employee.inactive ? ' (ngừng hoạt động)' : ''}</option>)}
  </select>;
}

export function Badge({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'warning' | 'success' | 'brand' }) {
  const colors = { neutral: 'bg-slate-100 text-slate-600', warning: 'bg-amber-50 text-amber-800', success: 'bg-emerald-50 text-emerald-700', brand: 'bg-indigo-50 text-indigo-700' };
  return <span className={`inline-flex rounded-lg px-2 py-1 text-xs font-medium ${colors[tone]}`}>{children}</span>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-7 text-center"><p className="font-medium text-slate-700">{title}</p>{children && <p className="mt-2 text-sm text-slate-500">{children}</p>}</div>;
}

export function Modal({ title, children, onClose, busy = false }: { title: string; children: React.ReactNode; onClose: () => void; busy?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => { node?.close(); };
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-3xl overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-slate-900/45">
    <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-200 bg-white p-4 sm:px-6"><h2 className="text-lg font-semibold text-slate-900">{title}</h2><button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50" type="button" disabled={busy} aria-label="Đóng" onClick={onClose}><X size={20} /></button></div>
    <div className="p-4 sm:p-6">{children}</div>
  </dialog>;
}
