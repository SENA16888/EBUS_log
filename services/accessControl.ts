import { AccessPermission, AccessRole, UserAccount } from '../types';

export const ACCESS_PERMISSION_VERSION = 8;

export const ACCESS_PERMISSION_GROUPS: { group: string; items: { key: AccessPermission; label: string }[] }[] = [
  {
    group: 'Tong quan',
    items: [
      { key: 'DASHBOARD_VIEW', label: 'Xem dashboard tong quan' },
      { key: 'REPORTS_VIEW', label: 'Xem bao cao tong hop' }
    ]
  },
  {
    group: 'Khoa hoc STEM',
    items: [
      { key: 'COURSES_VIEW', label: 'Xem quan ly khoa hoc' },
      { key: 'COURSES_EDIT', label: 'Them/sua hoc vien, lop, diem danh, hoc phi' },
      { key: 'COURSES_DELETE', label: 'Xoa du lieu khoa hoc' }
    ]
  },
  {
    group: 'Thành viên in 3D',
    items: [
      { key: 'PRINTING3D_VIEW', label: 'Xem thẻ, số dư nhựa và lịch sử in' },
      { key: 'PRINTING3D_EDIT', label: 'Phát hành thẻ, sửa thông tin, thu tiền gia hạn và ghi nhận in' },
      { key: 'PRINTING3D_RESET', label: 'Reset thẻ để cấp cho người mới' }
    ]
  },
  {
    group: 'Kho hang',
    items: [
      { key: 'INVENTORY_VIEW', label: 'Xem kho hang' },
      { key: 'INVENTORY_EDIT', label: 'Them/sua thiet bi' },
      { key: 'INVENTORY_DELETE', label: 'Xoa thiet bi' }
    ]
  },
  {
    group: 'Goi thiet bi',
    items: [
      { key: 'PACKAGES_VIEW', label: 'Xem goi thiet bi' },
      { key: 'PACKAGES_EDIT', label: 'Tao/sua goi' },
      { key: 'PACKAGES_DELETE', label: 'Xoa goi' }
    ]
  },
  {
    group: 'Su kien & van hanh',
    items: [
      { key: 'EVENTS_VIEW', label: 'Xem su kien & van hanh' },
      { key: 'EVENTS_EDIT', label: 'Cap nhat su kien & van hanh' },
      { key: 'EVENTS_DELETE', label: 'Xoa su kien' }
    ]
  },
  {
    group: 'Nhan su',
    items: [
      { key: 'EMPLOYEES_VIEW', label: 'Xem nhan su' },
      { key: 'EMPLOYEES_EDIT', label: 'Them/sua nhan su' },
      { key: 'EMPLOYEES_DELETE', label: 'Xoa nhan su' }
    ]
  },
  {
    group: 'Bao gia',
    items: [
      { key: 'QUOTATIONS_VIEW', label: 'Xem bao gia' },
      { key: 'QUOTATIONS_EDIT', label: 'Tao/sua bao gia' },
      { key: 'QUOTATIONS_DELETE', label: 'Xoa bao gia' }
    ]
  },
  {
    group: 'Hang ban',
    items: [
      { key: 'SALES_VIEW', label: 'Xem hang ban' },
      { key: 'SALES_EDIT', label: 'Tao/sua hang ban' },
      { key: 'SALES_DELETE', label: 'Xoa hang ban' }
    ]
  },
  {
    group: 'Elearning',
    items: [
      { key: 'ELEARNING_VIEW', label: 'Xem elearning' },
      { key: 'ELEARNING_EDIT', label: 'Lam bai/Cap nhat ho so' }
    ]
  },
  {
    group: 'Noi dung giao duc',
    items: [
      { key: 'EDUCATION_VIEW', label: 'Xem thu vien noi dung giao duc' },
      { key: 'EDUCATION_EDIT', label: 'Tao/sua noi dung giao duc' }
    ]
  },
  {
    group: 'Thiet bi tuong tac',
    items: [
      { key: 'INTERACTIVE_DEVICES_VIEW', label: 'Xem thiet bi tuong tac' },
      { key: 'INTERACTIVE_DEVICES_EDIT', label: 'Cau hinh phat thanh/thiet bi' }
    ]
  },
  {
    group: 'Nghiên cứu & phát triển',
    items: [
      { key: 'RND_VIEW', label: 'Xem mục tiêu, dự án và việc của đội' },
      { key: 'RND_EDIT', label: 'Tạo/sửa mục tiêu, dự án và nhiệm vụ' },
      { key: 'RND_APPROVE', label: 'Nghiệm thu và xác nhận kết quả' },
      { key: 'RND_ARCHIVE', label: 'Lưu trữ dự án' }
    ]
  },
  {
    group: 'Website einsteinbus.vn',
    items: [
      { key: 'WEBSITE_VIEW', label: 'Xem nội dung website (Hành trình)' },
      { key: 'WEBSITE_EDIT', label: 'Thêm/sửa/ẩn nội dung đăng lên website' }
    ]
  },
  {
    group: 'He thong',
    items: [
      { key: 'LOGS_VIEW', label: 'Xem nhat ky he thong' },
      { key: 'ACCESS_MANAGE', label: 'Quan ly phan quyen' }
    ]
  }
];

export const ALL_ACCESS_PERMISSIONS: AccessPermission[] = ACCESS_PERMISSION_GROUPS.flatMap(group => group.items.map(item => item.key));

const LEGACY_ROLE_VIEW_PERMISSIONS: Record<Exclude<AccessRole, 'ADMIN'>, AccessPermission[]> = {
  MANAGER: [
    'DASHBOARD_VIEW',
    'REPORTS_VIEW',
    'INVENTORY_VIEW',
    'COURSES_VIEW',
    'PACKAGES_VIEW',
    'EVENTS_VIEW',
    'EMPLOYEES_VIEW',
    'QUOTATIONS_VIEW',
    'SALES_VIEW',
    'ELEARNING_VIEW',
    'EDUCATION_VIEW',
    'INTERACTIVE_DEVICES_VIEW'
  ],
  STAFF: ['ELEARNING_VIEW']
};

const MODULE_VIEW_DEPENDENCIES: { view: AccessPermission; related: AccessPermission[] }[] = [
  { view: 'PRINTING3D_VIEW', related: ['PRINTING3D_EDIT', 'PRINTING3D_RESET'] },
  { view: 'INVENTORY_VIEW', related: ['INVENTORY_EDIT', 'INVENTORY_DELETE'] },
  { view: 'COURSES_VIEW', related: ['COURSES_EDIT', 'COURSES_DELETE'] },
  { view: 'PACKAGES_VIEW', related: ['PACKAGES_EDIT', 'PACKAGES_DELETE'] },
  { view: 'EVENTS_VIEW', related: ['EVENTS_EDIT', 'EVENTS_DELETE'] },
  { view: 'EMPLOYEES_VIEW', related: ['EMPLOYEES_EDIT', 'EMPLOYEES_DELETE'] },
  { view: 'QUOTATIONS_VIEW', related: ['QUOTATIONS_EDIT', 'QUOTATIONS_DELETE'] },
  { view: 'SALES_VIEW', related: ['SALES_EDIT', 'SALES_DELETE'] },
  { view: 'ELEARNING_VIEW', related: ['ELEARNING_EDIT'] },
  { view: 'EDUCATION_VIEW', related: ['EDUCATION_EDIT'] },
  { view: 'INTERACTIVE_DEVICES_VIEW', related: ['INTERACTIVE_DEVICES_EDIT'] },
  { view: 'RND_VIEW', related: ['RND_EDIT', 'RND_APPROVE', 'RND_ARCHIVE'] },
  { view: 'WEBSITE_VIEW', related: ['WEBSITE_EDIT'] }
];

export const normalizePhone = (value: string) => value.replace(/[^0-9]/g, '');

export const getDefaultPermissionsForRole = (role: AccessRole): AccessPermission[] => {
  if (role === 'MANAGER') {
    return ALL_ACCESS_PERMISSIONS.filter(
      p => !p.endsWith('_DELETE') && p !== 'ACCESS_MANAGE' && p !== 'LOGS_VIEW' && !p.startsWith('RND_')
    );
  }
  if (role === 'STAFF') {
    return ['ELEARNING_VIEW', 'ELEARNING_EDIT'];
  }
  return ALL_ACCESS_PERMISSIONS;
};

export const normalizePermissionsForRole = (
  role: AccessRole,
  permissions: AccessPermission[] | undefined,
  permissionsVersion?: number
): AccessPermission[] => {
  if (role === 'ADMIN') return ALL_ACCESS_PERMISSIONS;

  const nextPermissions = new Set<AccessPermission>(
    (permissions || []).filter((permission): permission is AccessPermission =>
      ALL_ACCESS_PERMISSIONS.includes(permission)
    )
  );

  const hasAnyViewPermission = Array.from(nextPermissions).some(permission => permission.endsWith('_VIEW'));
  const isLegacyPermissions = (permissionsVersion ?? 0) < 6;

  if (isLegacyPermissions && !hasAnyViewPermission) {
    LEGACY_ROLE_VIEW_PERMISSIONS[role].forEach(permission => nextPermissions.add(permission));
  }

  if (isLegacyPermissions && role === 'MANAGER') {
    nextPermissions.add('EDUCATION_VIEW');
    nextPermissions.add('EDUCATION_EDIT');
    nextPermissions.add('INTERACTIVE_DEVICES_VIEW');
    nextPermissions.add('INTERACTIVE_DEVICES_EDIT');
    nextPermissions.add('REPORTS_VIEW');
    nextPermissions.add('COURSES_VIEW');
    nextPermissions.add('COURSES_EDIT');
  }

  if ((permissionsVersion ?? 0) < 7 && role === 'MANAGER') {
    nextPermissions.add('PRINTING3D_VIEW');
    nextPermissions.add('PRINTING3D_EDIT');
    nextPermissions.add('PRINTING3D_RESET');
  }

  if ((permissionsVersion ?? 0) < 8 && role === 'MANAGER') {
    nextPermissions.add('WEBSITE_VIEW');
    nextPermissions.add('WEBSITE_EDIT');
  }

  MODULE_VIEW_DEPENDENCIES.forEach(({ view, related }) => {
    if (related.some(permission => nextPermissions.has(permission))) {
      nextPermissions.add(view);
    }
  });

  return Array.from(nextPermissions);
};

export const hasPermission = (account: UserAccount | null | undefined, permission: AccessPermission): boolean => {
  if (!account) return false;
  if (account.role === 'ADMIN') return true;
  return (account.permissions || []).includes(permission);
};
