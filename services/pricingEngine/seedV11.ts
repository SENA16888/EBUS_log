import type { ModuleSpec, PriceVersion, PricingParams } from './types';

// Pricing Master V1.1 (spec sections 4.1–4.5). Status APPROVED_INTERNAL: approved for internal use,
// NOT published. Prices are column O; capacity is the conservative "commit" column.

export const PARAMS_V11: PricingParams = {
  launch_local_price: 5_500_000,
  minimum_order_standard: 9_900_000,
  target_margin_bps: 3000,
  default_commission_bps: 0,
  deposit_bps: 5000,
  monthly_core_salary: 20_000_000,
  monthly_vehicle_maintenance: 2_500_000,
  monthly_vehicle_legal: 920_000,
  monthly_vehicle_depreciation: 6_666_667,
  monthly_asset_maintenance: 2_000_000,
  monthly_asset_depreciation: 6_250_000,
  target_revenue_vehicle_days: 8,
  monthly_weighted_module_days: 40,
  driver_local_day_cost: 600_000,
  driver_province_day_cost: 1_000_000,
  local_included_round_trip_km: 40,
  fuel_l_per_100km: 12,
  fuel_price_per_litre: 25_000,
  local_toll_parking_cost: 100_000,
  vehicle_misc_day_cost: 100_000,
  ctv_hourly_cost: 30_000,
  ctv_water_4to7h: 10_000,
  ctv_eh_allowance_8h: 70_000,
  ctv_local_allowance_8h: 20_000,
  default_paid_staff_hours: 5,
  province_room_night_cost: 450_000,
  province_meal_day_cost: 150_000,
  round_quote_step: 100_000,
  round_per_student_price_step: 1_000,
  custom_module_bps: 2000,
  shared_trip_later_launch_discount_cap_bps: 3000,
  additional_wave_module_bps: 4000,
  davinci_kit_waste_bps: 1000,
  risk_reserve_bps: 500,
  gift_3d_unit_cost_est: 7_000,
  gift_3d_unit_price: 10_000,
  english_facilitator_surcharge: 600_000,
  bilingual_materials_standard: 500_000,
  rented_vr_pair_surcharge: 1_100_000,
  tablet_addon_price: 200_000,
  tablets_ebus_capacity: 10,
  tablets_eh_possible: 10,
  ctv_seats_in_bus: 2,
  floor_adjustment_public_approved: false,
  vr_max_pairs_total: 4,
  show_auto_max_audience: 300,
  show_review_max_audience: 500,
  standard_activity_minutes: 180
};

type Row = [ksCode: string, name: string, kind: ModuleSpec['kind'], unit: ModuleSpec['billingUnit'], ctv: number,
  consumables: number, weight: number, price: number, mode: ModuleSpec['bookingMode'], minAge: number, commit: number,
  optimal: number | null, surveyMax: number | null, verified: number, tablets: number, reviewReason?: string];

// prettier-ignore
const ROWS: Row[] = [
  ['KS-001', 'Năng lượng điện', 'STATION', 'station_day', 1, 60_000, 0.80, 1_000_000, 'AUTO_CONDITIONAL', 5, 15, 15, 30, 1, 0],
  ['KS-003', 'Kính hiển vi', 'STATION', 'station_day', 1, 40_000, 0.70, 900_000, 'AUTO_CONDITIONAL', 5, 15, 15, 30, 1, 0],
  ['KS-004', 'IQ SmartGames', 'STATION', 'station_day', 1, 30_000, 0.65, 800_000, 'AUTO_CONDITIONAL', 5, 15, 15, 30, 1, 0],
  ['KS-007', 'Khoang trải nghiệm trên xe', 'VEHICLE_CONFIG', 'included_config', 0, 0, 0, 0, 'INCLUDED_CONFIG', 5, 6, 15, 30, 1, 0],
  ['KS-008', 'Triển lãm khoa học tương tác', 'STATION', 'station_day', 1, 80_000, 1.40, 1_500_000, 'REVIEW_ONLY', 5, 15, 15, 30, 1, 0, 'Cần kiểm khối lượng tải và BOM triển lãm'],
  ['KS-009', 'Wood City & bàn rung động đất', 'STATION', 'station_day', 1, 30_000, 1.00, 1_200_000, 'AUTO_CONDITIONAL', 5, 15, 15, 30, 1, 0],
  ['KS-011', '3D Printing Lab', 'STATION', 'station_day', 1, 100_000, 1.50, 1_600_000, 'AUTO_CONDITIONAL', 6, 15, 15, 15, 1, 0],
  ['KS-013', 'STEM Sports Arena', 'STATION', 'station_day', 1, 80_000, 1.20, 1_200_000, 'AUTO_CONDITIONAL', 6, 15, 15, 30, 1, 0],
  ['KS-014', 'VR – 2 kính', 'STATION', 'vr_pair_day', 1, 60_000, 2.00, 1_800_000, 'AUTO_CONDITIONAL', 10, 10, 10, 20, 1, 0],
  ['KS-015', 'Cánh tay robot', 'STATION', 'station_day', 1, 30_000, 1.50, 1_500_000, 'REVIEW_ONLY', 7, 10, 15, 30, 1, 0, 'Cần người kỹ thuật, thiết bị dễ hỏng'],
  ['KS-016', 'Căn phòng ánh sáng', 'STATION', 'station_day', 1, 30_000, 0.80, 1_000_000, 'AUTO_CONDITIONAL', 5, 15, 15, 30, 1, 0],
  ['KS-018', 'AR – Orboot & thẻ 4D+', 'STATION', 'station_day', 1, 50_000, 1.00, 1_200_000, 'AUTO_CONDITIONAL', 5, 15, 15, 30, 1, 3],
  ['KS-019', 'Thư viện khoa học & thử thách giấy', 'STATION', 'station_day', 1, 100_000, 0.60, 900_000, 'DISABLED', 6, 15, 15, 30, 0, 0, 'Thiếu mô hình, tạm khóa'],
  ['KS-020', 'Science Show 30 phút', 'SHOW', 'show_performance', 1, 500_000, 1.50, 2_900_000, 'AUTO_CONDITIONAL', 3, 300, 300, 500, 1, 0],
  ['KS-021', 'Tablet bổ sung', 'ADDON', 'device_day', 0, 0, 0.35, 200_000, 'ADDON', 0, 0, null, null, 0, 0],
  ['KS-022', 'Robot Alpha 1E', 'STATION', 'station_day', 1, 50_000, 1.70, 1_500_000, 'AUTO_CONDITIONAL', 6, 10, 10, 15, 1, 2],
  ['KS-023', 'Robot Jimu Astrobot/Shootbot', 'STATION', 'station_day', 1, 40_000, 1.30, 1_300_000, 'AUTO_CONDITIONAL', 6, 10, 10, 15, 1, 2],
  ['KS-024', 'Robot UKit lắp ráp & lập trình', 'STATION', 'station_day', 1, 40_000, 1.20, 1_500_000, 'AUTO_CONDITIONAL', 6, 8, 10, 15, 1, 4],
  ['KS-027', 'Kính thiên văn điện tử', 'STATION', 'station_day', 1, 20_000, 1.00, 1_400_000, 'REVIEW_ONLY', 6, 10, 15, 30, 0, 0, 'Buổi tối, phụ thuộc thời tiết'],
  ['KS-028', 'Marble Run gắn bảng – MOD-01', 'STATION', 'station_day', 1, 50_000, 1.00, 1_200_000, 'AUTO_CONDITIONAL', 5, 15, 15, 30, 1, 0],
  ['KS-031', 'Workshop DAVINCI', 'WORKSHOP', 'cluster_20_day', 2, 0, 0.50, 900_000, 'REVIEW_ONLY', 6, 20, 20, 40, 0, 0, 'SKU/kit chưa xác nhận mẫu và BOM']
];

export const MODULES_V11: ModuleSpec[] = ROWS.map(([ksCode, name, kind, billingUnit, ctv, consumables, weight, price, bookingMode,
  minAge, committedCapacity, optimal, surveyMax, verifiedInstances, tablets, reviewReason]) => ({
  ksCode, name, kind, billingUnit, ctv, consumables,
  assetWeightBps: Math.round(weight * 10000),
  price, bookingMode, reviewReason,
  minAge,
  minAgePolicy: ksCode === 'KS-014' ? 'BLOCK' : 'WARN',
  committedCapacity, optimal, surveyMax,
  activityMinutes: kind === 'SHOW' ? 30 : 20,
  resetMinutes: 2,
  verifiedInstances, tablets,
  publicEligible: false
}));

export const VERSION_V11: PriceVersion = {
  code: 'V1.1',
  status: 'APPROVED_INTERNAL',
  currency: 'VND',
  params: PARAMS_V11,
  modules: MODULES_V11,
  workshopTiers: [
    { maxStudents: 20, price: 900_000, ctv: 2 },
    { maxStudents: 30, price: 1_350_000, ctv: 3 },
    { maxStudents: 40, price: 1_800_000, ctv: 4 }
  ],
  workshopSkus: [
    { code: 'DV-SP-001', name: 'Hologram 4 mặt – Hành tinh lơ lửng', minutes: 25, kitCost: 7_000, kitPrice: 15_000, bookingMode: 'REVIEW_ONLY' },
    { code: 'DV-SP-002', name: 'Kính tiềm vọng', minutes: 30, kitCost: 12_000, kitPrice: 25_000, bookingMode: 'REVIEW_ONLY' },
    { code: 'DV-SP-003', name: 'Kính vạn hoa', minutes: 30, kitCost: 18_000, kitPrice: 35_000, bookingMode: 'REVIEW_ONLY' },
    { code: 'DV-SP-006', name: 'Bàn tay robot dây gân', minutes: 45, kitCost: 10_000, kitPrice: 20_000, bookingMode: 'REVIEW_ONLY' },
    { code: 'DV-SP-007', name: 'Ống nhòm', minutes: 45, kitCost: 30_000, kitPrice: 55_000, bookingMode: 'REVIEW_ONLY', note: 'Thấu kính: nguồn mua/mẫu' },
    { code: 'DV-SP-008', name: 'Xe nắp chai – Thử thách đường dốc', minutes: 35, kitCost: 10_000, kitPrice: 20_000, bookingMode: 'REVIEW_ONLY' }
  ],
  retiredCodes: [
    { ksCode: 'KS-002', note: 'Robot & công nghệ gộp → Jimu, VR, UKit và trạm riêng' },
    { ksCode: 'KS-005', note: 'Xe thế năng → DAVINCI' },
    { ksCode: 'KS-006', note: 'Thiết kế kỹ thuật → Marble Run + Wood City' },
    { ksCode: 'KS-010', note: 'Domino chưa đầu tư' },
    { ksCode: 'KS-012', note: 'Makedo bỏ' },
    { ksCode: 'KS-017', note: 'Orboot gộp KS-018' },
    { ksCode: 'KS-025', note: 'Drone tạm bỏ' },
    { ksCode: 'KS-026', note: 'Rubik AI mất' },
    { ksCode: 'KS-029', note: 'Marble Run 3D giữ EH, không bán EBUS' },
    { ksCode: 'KS-030', note: 'Nhà chống động đất gộp KS-009' }
  ]
};
