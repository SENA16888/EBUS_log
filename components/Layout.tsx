
import React from 'react';
import { 
  LayoutDashboard, Package, CalendarDays, 
  Settings, Layers, Users, FileText, BookOpen, ShoppingBag, LucideIcon, GraduationCap, LogOut, ClipboardList, ScanBarcode, LibraryBig, RadioTower, ChartNoAxesCombined, Cuboid, Globe
} from 'lucide-react';
import { ActivityLog } from './ActivityLog';
import { LogEntry, UserAccount } from '../types';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: 'dashboard' | 'reports' | 'courses' | 'printing3d' | 'inventory' | 'stocktake' | 'events' | 'education' | 'interactiveDevices' | 'packages' | 'employees' | 'quotations' | 'sales' | 'elearning' | 'website' | 'logs';
  onTabChange: (tab: LayoutProps['activeTab']) => void;
  logs: LogEntry[];
  currentUser?: UserAccount | null;
  canManageAccess?: boolean;
  canViewLogs?: boolean;
  canViewDashboard?: boolean;
  canViewReports?: boolean;
  canViewCourses?: boolean;
  canViewPrinting3d?: boolean;
  canViewWebsite?: boolean;
  canViewInventory?: boolean;
  canViewStocktake?: boolean;
  canViewPackages?: boolean;
  canViewQuotations?: boolean;
  canViewSales?: boolean;
  canViewEvents?: boolean;
  canViewEducation?: boolean;
  canViewInteractiveDevices?: boolean;
  canViewElearning?: boolean;
  canViewEmployees?: boolean;
  onOpenAccess?: () => void;
  onLogout?: () => void;
}

export const Layout: React.FC<LayoutProps> = ({ 
  children, 
  activeTab, 
  onTabChange, 
  logs, 
  currentUser, 
  canManageAccess, 
  canViewLogs, 
  canViewDashboard = true,
  canViewReports = true,
  canViewCourses = true,
  canViewPrinting3d = false,
  canViewWebsite = false,
  canViewInventory = true,
  canViewStocktake = true,
  canViewPackages = true,
  canViewQuotations = true,
  canViewSales = true,
  canViewEvents = true,
  canViewEducation = true,
  canViewInteractiveDevices = true,
  canViewElearning = true,
  canViewEmployees = true, 
  onOpenAccess, 
  onLogout 
}) => {
  const availableTabs: { key: LayoutProps['activeTab']; label: string; icon: LucideIcon }[] = [
    { key: 'courses', label: 'Khóa học STEM', icon: Cuboid },
    { key: 'printing3d', label: 'Thành viên in 3D', icon: ScanBarcode },
    { key: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    { key: 'reports', label: 'Báo cáo', icon: ChartNoAxesCombined },
    { key: 'inventory', label: 'Kho hàng', icon: Package },
    { key: 'stocktake', label: 'Kiểm kho', icon: ScanBarcode },
    { key: 'packages', label: 'Gói thiết bị', icon: Layers },
    { key: 'quotations', label: 'Báo giá', icon: FileText },
    { key: 'sales', label: 'Hàng bán', icon: ShoppingBag },
    { key: 'events', label: 'Sự kiện & vận hành', icon: CalendarDays },
    { key: 'education', label: 'Nội dung GD', icon: LibraryBig },
    { key: 'interactiveDevices', label: 'Thiết bị tương tác', icon: RadioTower },
    { key: 'employees', label: 'Nhân sự', icon: Users },
    { key: 'elearning', label: 'Elearning', icon: GraduationCap },
    { key: 'website', label: 'Website', icon: Globe }
  ];
  const tabs = availableTabs.filter(tab =>
    (tab.key !== 'courses' || canViewCourses) &&
    (tab.key !== 'printing3d' || canViewPrinting3d) &&
    (tab.key !== 'dashboard' || canViewDashboard) &&
    (tab.key !== 'reports' || canViewReports) &&
    (tab.key !== 'inventory' || canViewInventory) &&
    (tab.key !== 'stocktake' || canViewStocktake) &&
    (tab.key !== 'packages' || canViewPackages) &&
    (tab.key !== 'quotations' || canViewQuotations) &&
    (tab.key !== 'sales' || canViewSales) &&
    (tab.key !== 'events' || canViewEvents) &&
    (tab.key !== 'education' || canViewEducation) &&
    (tab.key !== 'interactiveDevices' || canViewInteractiveDevices) &&
    (tab.key !== 'elearning' || canViewElearning) &&
    (tab.key !== 'employees' || canViewEmployees) &&
    (tab.key !== 'website' || canViewWebsite)
  );
  if (canViewLogs) {
    tabs.push({ key: 'logs', label: 'Nhật ký', icon: ClipboardList });
  }
  const activeTabLabel = tabs.find(t => t.key === activeTab)?.label || 'Menu';

  return (
    <div className="flex h-screen bg-slate-50 text-[13px] md:text-[14px]">
      {/* Sidebar */}
      <aside className="w-56 shrink-0 bg-slate-900 text-white flex flex-col hidden md:flex">
        <div className="p-4">
          <h1 className="text-lg font-bold bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">
            EINSTEIN BUS _ AI
          </h1>
          <p className="text-[11px] text-slate-400 mt-1">Quản lý kho sự kiện thông minh</p>
        </div>

        <nav className="flex-1 min-h-0 overflow-y-auto px-3 space-y-1 mt-3">
          {tabs.map(tab => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => onTabChange(tab.key)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-sm ${
                  isActive ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <tab.icon size={20} className="shrink-0" />
                <span className="font-medium text-sm text-left">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
           <button
             onClick={canManageAccess ? onOpenAccess : undefined}
             className={`w-full flex items-center gap-3 px-3 py-2.5 transition ${
               canManageAccess ? 'text-slate-400 hover:text-white' : 'text-slate-600 cursor-not-allowed'
             }`}
             title={canManageAccess ? 'Quan ly phan quyen' : 'Khong du quyen'}
           >
             <Settings size={20} />
             <span className="font-medium text-sm">Cài đặt</span>
           </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <header className="h-14 bg-white border-b border-slate-200 flex justify-between items-center px-4 z-20">
          <div className="md:hidden flex items-center gap-2 font-bold text-gray-800 text-sm">
            <span>EINSTEIN BUS _ AI</span>
            <span className="px-2 py-1 rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">{activeTabLabel}</span>
          </div>
          <div className="flex items-center gap-3 ml-auto">
             <a 
               href="/huong-dan.html" 
               target="_blank" 
               rel="noreferrer" 
               className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-blue-700 border border-blue-100 rounded-lg hover:bg-blue-50 hover:border-blue-200 transition"
             >
               <BookOpen size={16} />
               <span className="hidden sm:inline">Hướng dẫn sử dụng</span>
               <span className="sm:hidden">Hướng dẫn</span>
             </a>
             <ActivityLog logs={logs} />
             {currentUser && (
               <div className="hidden sm:flex items-center gap-2 bg-slate-100 px-2 py-1 rounded-full text-xs font-semibold text-slate-700">
                 <span>{currentUser.name}</span>
                 <span className="text-[10px] uppercase text-slate-500">{currentUser.role}</span>
                 {onLogout && (
                   <button onClick={onLogout} className="text-slate-500 hover:text-slate-800" title="Dang xuat">
                     <LogOut size={14} />
                   </button>
                 )}
               </div>
             )}
             <div className="w-7 h-7 bg-blue-100 rounded-full flex items-center justify-center text-blue-700 font-bold text-xs">
                {currentUser?.name?.slice(0, 2).toUpperCase() || 'NA'}
             </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-3 md:p-4 pb-28 md:pb-6">
          {children}
        </div>

        <footer className="px-4 py-3 border-t border-slate-200 bg-white/80 text-center text-[11px] text-slate-400">
          © Trần Nhân • Thiết kế và lập trình
        </footer>
      </main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-slate-200 shadow-[0_-8px_32px_rgba(15,23,42,0.12)]">
        <div className="flex overflow-x-auto px-1 py-2 gap-1">
          {tabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => onTabChange(tab.key)}
                className={`flex-1 min-w-[90px] flex flex-col items-center justify-center gap-1 px-2 py-2 rounded-xl text-[11px] font-semibold transition ${
                  isActive ? 'bg-blue-50 text-blue-700 border border-blue-100 shadow-sm' : 'text-slate-500 border border-transparent'
                }`}
              >
                <Icon size={18} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
