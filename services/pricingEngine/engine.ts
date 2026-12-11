import type {
  CostItem, ModuleSpec, PriceVersion, PricingParams, QuoteIssue, QuoteLine, QuoteRequest, QuoteResult, QuoteStatus,
  ScheduleSummary, Severity, WorkshopSummary
} from './types';

// Deterministic quote engine for Pricing Master V1.1 (spec section 5, 6.2 basics, 9).
// Same code runs in the admin simulator and, later, in the server API. No I/O, no clock: `today` is passed in.

export class QuoteInputError extends Error {
  constructor(public readonly reasons: string[]) {
    super(`Yêu cầu báo giá không hợp lệ: ${reasons.join('; ')}`);
    this.name = 'QuoteInputError';
  }
}

const MILLI = 1000;
const BPS = 10_000;
const MAX_STUDENTS = 5000;

const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b);
const ceilStep = (value: number, step: number) => Math.ceil(value / step) * step;
/** value × bps / 10000, rounded half up to an integer. */
const applyBps = (value: number, bps: number) => Math.round((value * bps) / BPS);
const toVnd = (milli: number) => Math.round(milli / MILLI);
const isInt = (v: unknown, min: number, max = Number.MAX_SAFE_INTEGER): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

// ── Cost building blocks (spec 5.1) ──

export function derivedCosts(p: PricingParams) {
  const vehicleMonth = p.monthly_core_salary + p.monthly_vehicle_maintenance + p.monthly_vehicle_legal + p.monthly_vehicle_depreciation;
  const assetMonth = p.monthly_asset_maintenance + p.monthly_asset_depreciation;
  const vehicleDayMilli = Math.round((vehicleMonth * MILLI) / p.target_revenue_vehicle_days);
  const assetWeightDayMilli = Math.round((assetMonth * MILLI) / p.monthly_weighted_module_days);
  const fuelPerKm = (p.fuel_l_per_100km * p.fuel_price_per_litre) / 100;
  const localDirectDay = p.driver_local_day_cost + p.local_included_round_trip_km * fuelPerKm + p.local_toll_parking_cost + p.vehicle_misc_day_cost;
  return { vehicleMonth, assetMonth, vehicleDayMilli, assetWeightDayMilli, fuelPerKm, localDirectDay };
}

/** Spec 5.1: hourly CTV cost with daily allowance. */
export function ctvCost(hours: number, source: 'EH' | 'LOCAL', p: PricingParams): number {
  const allowance = hours < 4 ? 0 : hours < 8 ? p.ctv_water_4to7h : source === 'EH' ? p.ctv_eh_allowance_8h : p.ctv_local_allowance_8h;
  return Math.round(p.ctv_hourly_cost * hours) + allowance;
}

const assertMargin = (p: PricingParams, commissionBps: number) => {
  if (commissionBps < 0 || p.target_margin_bps < 0 || p.target_margin_bps + commissionBps >= BPS) {
    throw new QuoteInputError(['Tổng biên mục tiêu và hoa hồng phải nhỏ hơn 100%']);
  }
};

/** Price that keeps the target margin on revenue: cost / (1 − margin − commission), rounded up to the quote step. */
const priceForCost = (costMilli: number, p: PricingParams, commissionBps: number) => {
  assertMargin(p, commissionBps);
  return ceilStep(ceilDiv(costMilli * BPS, (BPS - p.target_margin_bps - commissionBps) * MILLI), p.round_quote_step);
};

/** Spec 5.4 order floor (input in milli-VND). */
export function orderFloor(fullCostMilli: number, p: PricingParams, commissionBps: number): number {
  try {
    return priceForCost(fullCostMilli, p, commissionBps);
  } catch {
    throw new Error('Biên mục tiêu + hoa hồng phải nhỏ hơn 100% (kiểm tra biên).');
  }
}

/** Spec 5.4: raise to minimum, then to floor, then round — each step its own line, never counted twice. */
export function applyMinimumAndFloor(subtotal: number, floor: number, p: PricingParams) {
  const afterMin = Math.max(subtotal, p.minimum_order_standard);
  const afterFloor = Math.max(afterMin, floor);
  const total = ceilStep(afterFloor, p.round_quote_step);
  return { total, minAdjustment: afterMin - subtotal, floorAdjustment: afterFloor - afterMin, rounding: total - afterFloor };
}

/** Largest-remainder split of an integer amount; parts always sum to the total (spec 5.3, allocation). */
export function allocateSharedCost(total: number, weights: number[]): number[] {
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (!Number.isInteger(total) || weights.length === 0 || weightSum <= 0 || weights.some(w => w < 0)) {
    throw new Error('Phân bổ cần tổng nguyên và trọng số dương.');
  }
  const raw = weights.map(w => (total * w) / weightSum);
  const parts = raw.map(Math.floor);
  let remainder = total - parts.reduce((a, b) => a + b, 0);
  raw.map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index)
    .forEach(({ index }) => { if (remainder > 0) { parts[index] += 1; remainder -= 1; } });
  return parts;
}

// ── Validation ──

function validate(request: QuoteRequest | null | undefined, version: PriceVersion, today: string): string[] {
  if (!request || typeof request !== 'object') return ['Thiếu nội dung yêu cầu'];
  const r = request;
  const reasons: string[] = [];
  if (!isInt(r.students, 1, MAX_STUDENTS)) reasons.push(`Số học sinh phải là số nguyên từ 1 đến ${MAX_STUDENTS}`);
  if (!isInt(r.ageMin, 2, 18) || !isInt(r.ageMax, 2, 18) || r.ageMin > r.ageMax) reasons.push('Độ tuổi không hợp lệ (tuổi nhỏ nhất ≤ tuổi lớn nhất, 2–18)');
  if (!isDate(r.eventDate)) reasons.push('Ngày sự kiện phải có dạng YYYY-MM-DD');
  else if (r.eventDate < today) reasons.push('Ngày sự kiện đã qua');
  if (!isInt(r.activityMinutes, 15, 960)) reasons.push('Thời lượng hoạt động phải từ 15 đến 960 phút');
  if (r.participationMode !== 'ROTATION' && r.participationMode !== 'FREE_FLOW') reasons.push('Hình thức phải là ROTATION hoặc FREE_FLOW');
  if (r.waves !== undefined && !isInt(r.waves, 1, 10)) reasons.push('Số đợt phải từ 1 đến 10');
  if (r.eventDays !== undefined && !isInt(r.eventDays, 1, 10)) reasons.push('Số ngày phải từ 1 đến 10');
  if (r.paidStaffHours !== undefined && !(typeof r.paidStaffHours === 'number' && r.paidStaffHours > 0 && r.paidStaffHours <= 16)) reasons.push('Giờ công CTV không hợp lệ');
  if (r.commissionBps !== undefined && !isInt(r.commissionBps, 0, 9999)) reasons.push('Hoa hồng không hợp lệ');
  if (!Array.isArray(r.modules)) reasons.push('Danh sách trạm không hợp lệ');
  else {
    const seen = new Set<string>();
    for (const m of r.modules) {
      if (!m || typeof m.ksCode !== 'string') { reasons.push('Mã trạm không hợp lệ'); continue; }
      if (seen.has(m.ksCode)) reasons.push(`${m.ksCode} bị chọn hai lần`);
      seen.add(m.ksCode);
      const retired = version.retiredCodes.find(item => item.ksCode === m.ksCode);
      if (retired) reasons.push(`${m.ksCode} đã ngừng (${retired.note})`);
      else if (!version.modules.some(item => item.ksCode === m.ksCode)) reasons.push(`${m.ksCode} không có trong bảng giá ${version.code}`);
      if (!isInt(m.instances, 1, 10)) reasons.push(`${m.ksCode}: số bản trạm phải từ 1 đến 10`);
    }
  }
  if (r.show !== undefined && !isInt(r.show?.performances, 1, 6)) reasons.push('Số suất show phải từ 1 đến 6');
  if (r.workshop !== undefined) {
    if (!version.workshopSkus.some(s => s.code === r.workshop?.skuCode)) reasons.push('Sản phẩm workshop không có trong danh mục');
    if (!isInt(r.workshop?.students, 1, MAX_STUDENTS)) reasons.push('Số học sinh workshop không hợp lệ');
  }
  const a = r.addons || {};
  for (const [key, value] of Object.entries({ englishStaff: a.englishStaff, extraTablets: a.extraTablets, rentedVrPairs: a.rentedVrPairs, gift3dStudents: a.gift3dStudents })) {
    if (value !== undefined && !isInt(value, 0, MAX_STUDENTS)) reasons.push(`${key} phải là số nguyên không âm`);
  }
  for (const ext of r.externals || []) {
    if (!ext || typeof ext.label !== 'string') reasons.push('Khoản thuê ngoài thiếu tên');
    if (ext?.price !== undefined && !isInt(ext.price, 0)) reasons.push(`${ext.label}: giá không hợp lệ`);
    if (ext?.cost !== undefined && !isInt(ext.cost, 0)) reasons.push(`${ext.label}: chi phí không hợp lệ`);
  }
  if (r.customRdCost !== undefined && !isInt(r.customRdCost, 0)) reasons.push('Chi phí R&D không hợp lệ');
  const t = r.travel as QuoteRequest['travel'] | undefined;
  if (!t || (t.mode !== 'LOCAL' && t.mode !== 'PROVINCE')) reasons.push('Thiếu thông tin di chuyển');
  else if (t.mode === 'LOCAL') {
    if (t.roundTripKm !== undefined && !isInt(t.roundTripKm, 0, 2000)) reasons.push('Km khứ hồi không hợp lệ');
    if (t.days !== undefined && !isInt(t.days, 1, 10)) reasons.push('Số ngày xe không hợp lệ');
  } else {
    if (!isInt(t.vehicleDays, 1, 30) || !isInt(t.driverDays, 0, 30)) reasons.push('Số ngày xe/tài xế không hợp lệ');
    if (!isInt(t.roundTripKm, 1, 5000)) reasons.push('Km khứ hồi không hợp lệ');
    if (!isInt(t.tollsAndParking, 0) || !isInt(t.mealPersonDays, 0) || !isInt(t.staffTransport, 0)) reasons.push('Chi phí tuyến không hợp lệ');
    if (!Array.isArray(t.rooms) || t.rooms.some(room => !isInt(room?.count, 0, 50) || !isInt(room?.nights, 0, 30))) reasons.push('Số phòng/đêm không hợp lệ');
  }
  if (t && t.sharedTripDiscountBps !== undefined && !isInt(t.sharedTripDiscountBps, 0, BPS)) reasons.push('Giảm chuyến ghép không hợp lệ');
  return reasons;
}

// ── Quote ──

const PUBLIC_MESSAGES: Record<string, string> = {
  VENUE_PENDING: 'Cần xác nhận bàn ghế, điện, diện tích và nhân sự hỗ trợ của đơn vị.',
  FAIR_NO_FULL_COVERAGE: 'Hình thức ngày hội tự do: học sinh tham gia theo lượt, không bảo đảm mỗi em qua đủ tất cả trạm.'
};

export function quote(request: QuoteRequest, version: PriceVersion, options: { today: string }): QuoteResult {
  const reasons = validate(request, version, options.today);
  if (reasons.length) throw new QuoteInputError(reasons);
  const p = version.params;
  const d = derivedCosts(p);
  const commissionBps = request.commissionBps ?? p.default_commission_bps;
  assertMargin(p, commissionBps);

  const lines: QuoteLine[] = [];
  const costs: CostItem[] = [];
  const issues: QuoteIssue[] = [];
  let costComplete = true;
  const issue = (severity: Severity, key: string, messagePublic: string, messageInternal?: string) => {
    if (!issues.some(i => i.key === key && i.messagePublic === messagePublic)) issues.push({ severity, key, messagePublic, messageInternal });
  };
  const addLine = (l: Omit<QuoteLine, 'total'> & { total?: number }) => lines.push({ ...l, total: l.total ?? l.unitPrice * l.quantity });
  const addCost = (key: string, label: string, milli: number) => { if (milli) costs.push({ key, label, milli }); };

  const waves = request.waves ?? 1;
  const hours = request.paidStaffHours ?? p.default_paid_staff_hours;
  const source = request.ctvSource ?? 'EH';
  const ctvDay = ctvCost(hours, source, p);
  const students = request.students;
  const findModule = (code: string) => version.modules.find(m => m.ksCode === code) as ModuleSpec;

  // Travel / launch (spec 5.2, 5.3). Exactly one launch type per order.
  let launchPrice = 0;
  let stationDays = request.eventDays ?? 1;
  const travel = request.travel;
  if (travel.mode === 'LOCAL') {
    const days = travel.days ?? stationDays;
    stationDays = request.eventDays ?? days;
    launchPrice = p.launch_local_price * days;
    addLine({ code: 'LAUNCH_LOCAL', label: 'Phí khởi hành nội thành (gồm 40 km khứ hồi)', lineType: 'LAUNCH_LOCAL', quantity: days, unitPrice: p.launch_local_price });
    addCost('VEHICLE_ALLOC', 'Phân bổ CORE + xe', d.vehicleDayMilli * days);
    addCost('LOCAL_DIRECT', 'Tài xế, nhiên liệu 40 km, cầu đường, phụ trợ', d.localDirectDay * MILLI * days);
    const km = travel.roundTripKm ?? p.local_included_round_trip_km;
    const extraKm = Math.max(0, km - p.local_included_round_trip_km);
    if (extraKm > 0) {
      const extraCostMilli = Math.round(extraKm * d.fuelPerKm * MILLI) * days;
      addCost('LOCAL_EXTRA_KM', `Nhiên liệu ${extraKm} km vượt mức`, extraCostMilli);
      const price = priceForCost(extraCostMilli, p, commissionBps);
      addLine({ code: 'LOCAL_EXTRA_KM', label: `Phát sinh tuyến ${extraKm} km vượt mức bao gồm`, lineType: 'LOCAL_EXTRA_KM', quantity: 1, unitPrice: price });
      if (travel.roundTripKm === undefined) issue('REVIEW', 'ROUTE_KM_UNKNOWN', 'Cần xác nhận quãng đường khứ hồi.');
    }
  } else {
    const t = travel;
    const roomCost = t.rooms.reduce((s, room) => s + room.count * room.nights * p.province_room_night_cost, 0);
    const tripMilli = d.vehicleDayMilli * t.vehicleDays
      + MILLI * (t.driverDays * p.driver_province_day_cost
        + Math.round(t.roundTripKm * d.fuelPerKm)
        + t.tollsAndParking
        + t.vehicleDays * p.vehicle_misc_day_cost
        + roomCost
        + t.mealPersonDays * p.province_meal_day_cost
        + t.staffTransport
        + (t.otherTravelCosts ?? 0));
    addCost('TRIP', 'Chi phí tuyến tỉnh', tripMilli);
    launchPrice = priceForCost(tripMilli, p, commissionBps);
    addLine({ code: 'LAUNCH_PROVINCE', label: `Phí khởi hành ngoại tỉnh (${t.vehicleDays} ngày xe, ${t.roundTripKm} km)`, lineType: 'LAUNCH_PROVINCE', quantity: 1, unitPrice: launchPrice });
    issue('REVIEW', 'ROUTE_REVIEW', 'Cần xác nhận tuyến, số phòng và nhân sự đi tỉnh trước khi chốt.');
  }
  if (travel.sharedTripDiscountBps) {
    const bps = Math.min(travel.sharedTripDiscountBps, p.shared_trip_later_launch_discount_cap_bps);
    const discount = applyBps(launchPrice, bps);
    addLine({ code: 'SHARED_TRIP_DISCOUNT', label: 'Giảm phí khởi hành chuyến ghép', lineType: 'DISCOUNT', quantity: 1, unitPrice: -discount });
    issue('REVIEW', 'SHARED_TRIP_REVIEW', 'Ưu đãi chuyến ghép cần xác nhận lịch chuyến chung.',
      `Giảm ${bps / 100}% phí khởi hành (trần ${p.shared_trip_later_launch_discount_cap_bps / 100}%); kiểm biên cả chuyến.`);
  }

  // Modules (stations, VR, show handled separately).
  const stationEntries: { spec: ModuleSpec; instances: number; custom: boolean }[] = [];
  for (const m of request.modules) {
    const spec = findModule(m.ksCode);
    if (spec.bookingMode === 'INCLUDED_CONFIG') {
      issue('INFO', 'VEHICLE_CONFIG_INCLUDED', `${spec.name} đã gồm trong phí khởi hành, tối đa ${spec.committedCapacity} em cùng lúc.`);
      continue;
    }
    if (spec.kind === 'SHOW' || spec.kind === 'ADDON' || spec.kind === 'WORKSHOP') {
      issue('BLOCK', 'MODULE_WRONG_SECTION', `${spec.name} được chọn ở mục riêng (show/workshop/thiết bị bổ sung).`);
      continue;
    }
    if (spec.bookingMode === 'DISABLED') {
      issue('BLOCK', 'MODULE_DISABLED', `${spec.name} hiện tạm ngừng nhận đặt.`, spec.reviewReason);
      continue;
    }
    if (spec.bookingMode === 'REVIEW_ONLY') issue('REVIEW', 'MODULE_REVIEW_ONLY', `${spec.name} cần đội vận hành xác nhận.`, spec.reviewReason);
    if (m.instances > spec.verifiedInstances) {
      issue('REVIEW', 'INSTANCES_UNVERIFIED', `${spec.name}: chưa xác nhận đủ ${m.instances} bộ thiết bị.`,
        `Nhân bản đã xác minh: ${spec.verifiedInstances}.`);
    }
    if (request.ageMin < spec.minAge) {
      if (spec.minAgePolicy === 'BLOCK') issue('BLOCK', 'AGE_BELOW_MINIMUM', `${spec.name} chỉ dành cho học sinh từ ${spec.minAge} tuổi.`);
      else issue('WARN', 'AGE_RECOMMENDATION', `${spec.name} khuyến nghị từ ${spec.minAge} tuổi.`);
    }
    if (spec.ksCode === 'KS-014' && request.ageMin < 13 && request.ageMin >= spec.minAge) {
      issue('REVIEW', 'VR_SUPERVISION_REVIEW', 'Học sinh 10–12 tuổi dùng kính VR cần người lớn giám sát và xác nhận của nhà trường.');
    }
    stationEntries.push({ spec, instances: m.instances, custom: Boolean(m.custom) });

    const unitLabel = spec.billingUnit === 'vr_pair_day' ? 'cặp kính/ngày' : 'trạm/ngày';
    addLine({ code: spec.ksCode, label: `${spec.name} (${unitLabel})`, lineType: 'STATION', quantity: m.instances * stationDays, unitPrice: spec.price });
    // Cost per physical instance per day: CTV + consumables per wave + asset weight once per day (no per-rotation charge).
    const perInstanceMilli = MILLI * (spec.ctv * ctvDay + spec.consumables * waves) + Math.round((d.assetWeightDayMilli * spec.assetWeightBps) / BPS);
    addCost(`STATION_${spec.ksCode}`, spec.name, perInstanceMilli * m.instances * stationDays);
  }
  if (waves > 1 && stationEntries.length) {
    const extra = stationEntries.reduce((s, e) => s + applyBps(e.spec.price, p.additional_wave_module_bps) * e.instances * stationDays * (waves - 1), 0);
    addLine({ code: 'EXTRA_WAVE', label: `Đợt bổ sung cùng ngày (+${p.additional_wave_module_bps / 100}% giá trạm × ${waves - 1} đợt)`, lineType: 'EXTRA_WAVE', quantity: 1, unitPrice: extra });
  }
  const customEntries = stationEntries.filter(e => e.custom);
  if (customEntries.length) {
    const customBase = customEntries.reduce((s, e) => s + e.spec.price * e.instances * stationDays, 0);
    addLine({ code: 'CUSTOM', label: `Tùy biến nội dung ${customEntries.length} trạm (+${p.custom_module_bps / 100}%)`, lineType: 'CUSTOM', quantity: 1, unitPrice: applyBps(customBase, p.custom_module_bps) });
    issue('REVIEW', 'CUSTOM_REVIEW', 'Nội dung tùy biến cần chuẩn bị tối thiểu 7 ngày và xác nhận nguồn lực.');
  }
  if (request.customRdCost) addCost('CUSTOM_RD', 'Chi phí R&D tùy biến', request.customRdCost * MILLI);

  // Show (spec 5.2 SHOW, 6.4): price per performance; materials per performance; staff and asset once per day.
  if (request.show) {
    const spec = findModule('KS-020');
    const perf = request.show.performances;
    addLine({ code: 'KS-020', label: `${spec.name} (suất)`, lineType: 'SHOW', quantity: perf, unitPrice: spec.price });
    addCost('SHOW', spec.name, MILLI * (spec.ctv * ctvDay + spec.consumables * perf) + Math.round((d.assetWeightDayMilli * spec.assetWeightBps) / BPS) * stationDays);
    const audience = Math.ceil(students / perf);
    if (audience > p.show_review_max_audience) issue('BLOCK', 'SHOW_AUDIENCE_TOO_LARGE', `Mỗi suất show tối đa ${p.show_review_max_audience} khán giả; cần thêm suất.`);
    else if (audience > p.show_auto_max_audience) issue('REVIEW', 'SHOW_AUDIENCE_REVIEW', `Suất show trên ${p.show_auto_max_audience} khán giả cần kiểm tra sân khấu và an toàn.`);
  }

  // Workshop DAVINCI (spec 4.5): service per cluster ≤ 40, kit per confirmed student, kits prepared +10%.
  let workshop: WorkshopSummary | null = null;
  if (request.workshop) {
    const sku = version.workshopSkus.find(s => s.code === request.workshop!.skuCode)!;
    const n = request.workshop.students;
    const maxCluster = version.workshopTiers[version.workshopTiers.length - 1].maxStudents;
    const clusters = Math.ceil(n / maxCluster);
    const sizes = Array.from({ length: clusters }, (_, i) => Math.floor(n / clusters) + (i < n % clusters ? 1 : 0));
    const spec = findModule('KS-031');
    let service = 0;
    let ctv = 0;
    for (const size of sizes) {
      const tier = version.workshopTiers.find(t => size <= t.maxStudents)!;
      service += tier.price;
      ctv += tier.ctv;
    }
    const kitsPrepared = ceilDiv(n * (BPS + p.davinci_kit_waste_bps), BPS);
    addLine({ code: 'WORKSHOP_SERVICE', label: `Tổ chức workshop ${sku.name} (${clusters} cụm)`, lineType: 'WORKSHOP_SERVICE', quantity: 1, unitPrice: service });
    addLine({ code: sku.code, label: `Bộ kit ${sku.name}`, lineType: 'WORKSHOP_KIT', quantity: n, unitPrice: sku.kitPrice });
    addCost('WORKSHOP', 'Workshop: CTV + phân bổ tài sản', MILLI * ctv * ctvDay + Math.round((d.assetWeightDayMilli * spec.assetWeightBps) / BPS) * clusters);
    addCost('WORKSHOP_KIT', `Kit ${sku.code} (${kitsPrepared} bộ chuẩn bị)`, MILLI * sku.kitCost * kitsPrepared);
    workshop = { clusters, ctv, tables: sizes.reduce((s, size) => s + Math.ceil(size / 2), 0), chairs: n, kitsCharged: n, kitsPrepared };
    issue('REVIEW', 'WORKSHOP_SKU_REVIEW', `Workshop ${sku.name} cần xác nhận mẫu và vật tư trước khi chốt.`, sku.note);
    if (clusters > 1) issue('REVIEW', 'WORKSHOP_MULTI_CLUSTER', `Workshop ${n} học sinh chia ${clusters} cụm; cần xếp lịch và nhân sự.`);
  }

  // Add-ons.
  const addons = request.addons || {};
  if (addons.extraTablets) {
    addLine({ code: 'KS-021', label: 'Tablet bổ sung (máy/ngày)', lineType: 'EXTRA_TABLET', quantity: addons.extraTablets * stationDays, unitPrice: p.tablet_addon_price });
    addCost('EXTRA_TABLET', 'Tablet bổ sung', Math.round((d.assetWeightDayMilli * findModule('KS-021').assetWeightBps) / BPS) * addons.extraTablets * stationDays);
  }
  const tabletDemand = stationEntries.reduce((s, e) => s + e.spec.tablets * e.instances, 0) + (addons.extraTablets ?? 0);
  if (tabletDemand > p.tablets_ebus_capacity) {
    issue('BLOCK', 'TABLET_POOL_EXCEEDED', `Cấu hình cần ${tabletDemand} tablet, vượt ${p.tablets_ebus_capacity} máy sẵn có. Hãy bỏ hoặc đổi trạm, hoặc xác nhận thêm nguồn tablet.`);
  }
  if (addons.rentedVrPairs) {
    const vr = stationEntries.find(e => e.spec.ksCode === 'KS-014');
    if (!vr) issue('BLOCK', 'VR_RENTAL_WITHOUT_STATION', 'Kính VR thuê thêm chỉ đi kèm trạm VR.');
    const totalPairs = (vr?.instances ?? 0) + addons.rentedVrPairs;
    if (totalPairs > p.vr_max_pairs_total) issue('BLOCK', 'VR_PAIRS_EXCEEDED', `Tối đa ${p.vr_max_pairs_total} cặp kính VR (gồm kính thuê).`);
    addLine({ code: 'RENTED_VR', label: 'Kính VR thuê thêm (cặp/ngày)', lineType: 'RENTED_VR', quantity: addons.rentedVrPairs * stationDays, unitPrice: p.rented_vr_pair_surcharge });
    issue('REVIEW', 'VR_RENTAL_REVIEW', 'Kính VR thuê thêm cần xác nhận nhà cung cấp, nhân sự và diện tích (4 m²/kính).', 'Chưa có cost thuê đã xác minh.');
    costComplete = false;
  }
  if (addons.englishStaff) {
    addLine({ code: 'ENGLISH_STAFF', label: 'Hướng dẫn viên tiếng Anh (người/đợt)', lineType: 'ENGLISH_STAFF', quantity: addons.englishStaff * waves, unitPrice: p.english_facilitator_surcharge });
    issue('REVIEW', 'ENGLISH_STAFF_REVIEW', 'Hướng dẫn viên tiếng Anh cần xác nhận nhân sự.', 'Cost thực tế chưa có.');
    costComplete = false;
  }
  if (addons.bilingual) {
    addLine({ code: 'BILINGUAL', label: 'Học liệu song ngữ (phạm vi chuẩn)', lineType: 'BILINGUAL', quantity: 1, unitPrice: p.bilingual_materials_standard });
    costComplete = false;
  }
  if (addons.gift3dStudents) {
    addLine({ code: 'GIFT_3D', label: 'Quà in 3D cho học sinh', lineType: 'GIFT_3D', quantity: addons.gift3dStudents, unitPrice: p.gift_3d_unit_price });
    addCost('GIFT_3D', 'Quà in 3D (dự toán)', MILLI * p.gift_3d_unit_cost_est * addons.gift3dStudents);
    issue('REVIEW', 'GIFT_3D_REVIEW', 'Quà in 3D cần xác nhận mẫu và số lượng trước khi chốt; không in tại chỗ.');
  }

  // Externals: approved supplier price, or cost + margin; never a silent zero (Q18).
  for (const ext of request.externals || []) {
    if (ext.price === undefined && ext.cost === undefined) {
      issue('REVIEW', 'EXTERNAL_UNPRICED', `${ext.label}: cần báo giá nhà cung cấp.`);
      continue;
    }
    const price = ext.price ?? priceForCost(ext.cost! * MILLI, p, commissionBps);
    addLine({ code: ext.code, label: ext.label, lineType: 'EXTERNAL', quantity: 1, unitPrice: price });
    if (ext.cost !== undefined) addCost(`EXTERNAL_${ext.code}`, ext.label, ext.cost * MILLI);
    else { costComplete = false; issue('REVIEW', 'EXTERNAL_UNCOSTED', `${ext.label}: cần xác nhận chi phí.`); }
  }

  // Capacity (spec 6.2 basics; full slot scheduler in Phase 2).
  let schedule: ScheduleSummary | null = null;
  const showMinutes = request.show ? request.show.performances * 30 : 0;
  if (stationEntries.length) {
    const perWave = Math.ceil(students / waves);
    if (request.participationMode === 'ROTATION') {
      const groups = stationEntries.reduce((s, e) => s + e.instances, 0);
      const groupSize = Math.ceil(perWave / groups);
      const rounds = Math.max(...stationEntries.map(e => Math.ceil(groups / e.instances)));
      const activity = Math.max(...stationEntries.map(e => e.spec.activityMinutes));
      const reset = Math.max(...stationEntries.map(e => e.spec.resetMinutes));
      const rotationMinutes = rounds * activity + (rounds - 1) * reset;
      schedule = { mode: 'ROTATION', waves, groupsPerWave: groups, groupSize, rounds, rotationMinutesPerWave: rotationMinutes, showMinutes,
        totalProgramMinutes: rotationMinutes * waves + showMinutes };
      const cap = Math.min(...stationEntries.map(e => e.spec.committedCapacity));
      if (groupSize > cap) {
        issue('BLOCK', 'CAPACITY_GROUP_SIZE', `Mỗi nhóm ${groupSize} học sinh, vượt mức ${cap} em/trạm. Hãy chia thêm đợt, thêm trạm hoặc chọn hình thức ngày hội tự do.`);
      }
      if (new Set(stationEntries.map(e => e.instances)).size > 1) {
        issue('REVIEW', 'ROTATION_UNEVEN_INSTANCES', 'Số bản trạm không đều; đội vận hành sẽ xếp lịch xoay chi tiết.');
      }
      if (schedule.totalProgramMinutes > request.activityMinutes) {
        issue('BLOCK', 'SCHEDULE_TOO_LONG', `Lịch cần khoảng ${schedule.totalProgramMinutes} phút, vượt thời lượng ${request.activityMinutes} phút.`);
      }
    } else {
      const groups = stationEntries.reduce((s, e) => s + e.instances, 0);
      schedule = { mode: 'FREE_FLOW', waves, groupsPerWave: groups, groupSize: Math.ceil(perWave / groups), rounds: 0,
        rotationMinutesPerWave: 0, showMinutes, totalProgramMinutes: request.activityMinutes };
      issue('WARN', 'FAIR_NO_FULL_COVERAGE', PUBLIC_MESSAGES.FAIR_NO_FULL_COVERAGE);
    }
  }
  if (request.activityMinutes > p.standard_activity_minutes) {
    issue('REVIEW', 'EXTENDED_HOURS', `Chương trình dài hơn ${p.standard_activity_minutes / 60} giờ chuẩn; cần xác nhận nhân sự và chi phí.`);
  }
  if (students >= 500) issue('REVIEW', 'TRANSPORT_LOAD_REVIEW', 'Quy mô từ 500 học sinh cần kiểm tra phương án chở thiết bị.');
  if (request.venueConfirmed !== true) issue('REVIEW', 'VENUE_PENDING', PUBLIC_MESSAGES.VENUE_PENDING);

  // Totals (spec 5.4).
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const fullCostMilli = costs.reduce((s, c) => s + c.milli, 0);
  const floor = priceForCost(fullCostMilli, p, commissionBps);
  const t = applyMinimumAndFloor(subtotal, floor, p);
  if (t.minAdjustment) addLine({ code: 'MIN_ADJUSTMENT', label: `Điều chỉnh tới giá trị đơn tối thiểu ${p.minimum_order_standard.toLocaleString('vi-VN')}đ`, lineType: 'MIN_ADJUSTMENT', quantity: 1, unitPrice: t.minAdjustment });
  if (t.floorAdjustment) {
    addLine({ code: 'FLOOR_ADJUSTMENT', label: 'Phí điều chỉnh cấu hình', lineType: 'FLOOR_ADJUSTMENT', quantity: 1, unitPrice: t.floorAdjustment });
    if (!p.floor_adjustment_public_approved) {
      issue('REVIEW', 'FLOOR_ADJUSTMENT_REVIEW', 'Cấu hình cần đội kinh doanh xác nhận giá.', `Tổng dưới giá sàn ${floor.toLocaleString('vi-VN')}đ; chính sách phí điều chỉnh chưa công bố.`);
    }
  }
  if (t.rounding) addLine({ code: 'ROUNDING', label: 'Làm tròn', lineType: 'ROUNDING', quantity: 1, unitPrice: t.rounding });

  const total = t.total;
  const status: QuoteStatus = issues.some(i => i.severity === 'BLOCK') ? 'BLOCKED'
    : issues.some(i => i.severity === 'REVIEW') ? 'REVIEW_REQUIRED' : 'ESTIMATE_READY';
  const marginBps = Math.round(BPS - (fullCostMilli * BPS) / (total * MILLI) - commissionBps);

  return {
    versionCode: version.code,
    status,
    lines,
    subtotal,
    total,
    pricePerStudent: Math.round(total / students),
    deposit: applyBps(total, p.deposit_bps),
    issues,
    schedule,
    workshop,
    internal: { costItems: costs, fullCost: toVnd(fullCostMilli), fullCostMilli, floor, marginBps, commissionBps, costComplete }
  };
}
