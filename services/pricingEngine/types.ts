// EBUS Pricing Master — engine types (spec EBUS_UNIFIED_SYSTEM_SPEC_V1.0, Pricing Master V1.1).
// Money: integer VND for prices; internal costs are integer milli-VND (1 VND = 1000) so the
// fractional allocations of the spec (e.g. 3,760,833.375/day) stay exact. Rates are basis points.

export type ModuleKind = 'STATION' | 'SHOW' | 'WORKSHOP' | 'VEHICLE_CONFIG' | 'ADDON';
export type BookingMode = 'AUTO_CONDITIONAL' | 'REVIEW_ONLY' | 'DISABLED' | 'INCLUDED_CONFIG' | 'ADDON';
export type BillingUnit = 'station_day' | 'vr_pair_day' | 'show_performance' | 'device_day' | 'cluster_20_day' | 'included_config';
export type PriceVersionStatus = 'DRAFT' | 'APPROVED_INTERNAL' | 'PUBLISHED' | 'RETIRED';
export type Severity = 'BLOCK' | 'REVIEW' | 'WARN' | 'INFO';
export type QuoteStatus = 'BLOCKED' | 'REVIEW_REQUIRED' | 'ESTIMATE_READY';

/** Spec 4.1 keys, unchanged so admins recognise them. All values editable per version. */
export interface PricingParams {
  launch_local_price: number;
  minimum_order_standard: number;
  target_margin_bps: number;
  default_commission_bps: number;
  deposit_bps: number;
  monthly_core_salary: number;
  monthly_vehicle_maintenance: number;
  monthly_vehicle_legal: number;
  monthly_vehicle_depreciation: number;
  monthly_asset_maintenance: number;
  monthly_asset_depreciation: number;
  target_revenue_vehicle_days: number;
  monthly_weighted_module_days: number;
  driver_local_day_cost: number;
  driver_province_day_cost: number;
  local_included_round_trip_km: number;
  fuel_l_per_100km: number;
  fuel_price_per_litre: number;
  local_toll_parking_cost: number;
  vehicle_misc_day_cost: number;
  ctv_hourly_cost: number;
  ctv_water_4to7h: number;
  ctv_eh_allowance_8h: number;
  ctv_local_allowance_8h: number;
  default_paid_staff_hours: number;
  province_room_night_cost: number;
  province_meal_day_cost: number;
  round_quote_step: number;
  round_per_student_price_step: number;
  custom_module_bps: number;
  shared_trip_later_launch_discount_cap_bps: number;
  additional_wave_module_bps: number;
  davinci_kit_waste_bps: number;
  risk_reserve_bps: number;
  gift_3d_unit_cost_est: number;
  gift_3d_unit_price: number;
  english_facilitator_surcharge: number;
  bilingual_materials_standard: number;
  rented_vr_pair_surcharge: number;
  tablet_addon_price: number;
  tablets_ebus_capacity: number;
  tablets_eh_possible: number;
  ctv_seats_in_bus: number;
  /** Not in spec 4.1: spec 5.4 says floor adjustments above the minimum need a published fee policy. Off until approved. */
  floor_adjustment_public_approved: boolean;
  /** Spec 4.4: max VR pairs including rentals (8 headsets). */
  vr_max_pairs_total: number;
  show_auto_max_audience: number;
  show_review_max_audience: number;
  standard_activity_minutes: number;
}

export interface ModuleSpec {
  ksCode: string;
  name: string;
  kind: ModuleKind;
  billingUnit: BillingUnit;
  /** Closing price, column O (VND per billing unit). */
  price: number;
  /** Paid CTV per instance per day (CORE is not counted again). */
  ctv: number;
  /** Estimated consumables per wave (stations) or per performance (show), VND. */
  consumables: number;
  /** Asset weight in bps of one weighted module-day (0.80 → 8000). */
  assetWeightBps: number;
  bookingMode: BookingMode;
  reviewReason?: string;
  minAge: number;
  /** BLOCK for safety-critical limits (VR), WARN for recommendations. */
  minAgePolicy: 'BLOCK' | 'WARN';
  committedCapacity: number;
  optimal: number | null;
  surveyMax: number | null;
  activityMinutes: number;
  resetMinutes: number;
  /** Physical copies verified for V1; requests above this go to review. */
  verifiedInstances: number;
  /** Tablets the station uses from the shared pool. */
  tablets: number;
  publicEligible: boolean;
}

export interface WorkshopTier { maxStudents: number; price: number; ctv: number }

export interface WorkshopSku {
  code: string;
  name: string;
  minutes: number;
  kitCost: number;
  kitPrice: number;
  bookingMode: BookingMode;
  note?: string;
}

export interface PriceVersion {
  code: string;
  status: PriceVersionStatus;
  currency: 'VND';
  params: PricingParams;
  modules: ModuleSpec[];
  workshopTiers: WorkshopTier[];
  workshopSkus: WorkshopSku[];
  /** Removed/merged legacy codes kept for history; never quotable. */
  retiredCodes: { ksCode: string; note: string }[];
}

export type Travel =
  | { mode: 'LOCAL'; roundTripKm?: number; days?: number; sharedTripDiscountBps?: number }
  | {
      mode: 'PROVINCE';
      vehicleDays: number;
      driverDays: number;
      roundTripKm: number;
      tollsAndParking: number;
      rooms: { count: number; nights: number }[];
      mealPersonDays: number;
      staffTransport: number;
      otherTravelCosts?: number;
      sharedTripDiscountBps?: number;
    };

export interface ExternalLine {
  code: string;
  label: string;
  /** Approved supplier price to the customer. */
  price?: number;
  /** Internal cost estimate. */
  cost?: number;
}

export interface QuoteRequest {
  students: number;
  ageMin: number;
  ageMax: number;
  eventDate: string; // YYYY-MM-DD (Asia/Ho_Chi_Minh)
  activityMinutes: number;
  participationMode: 'ROTATION' | 'FREE_FLOW';
  waves?: number;
  /** Days the stations operate; local launch is charged per day. */
  eventDays?: number;
  travel: Travel;
  modules: { ksCode: string; instances: number; custom?: boolean }[];
  show?: { performances: number };
  workshop?: { skuCode: string; students: number };
  addons?: { englishStaff?: number; bilingual?: boolean; extraTablets?: number; rentedVrPairs?: number; gift3dStudents?: number };
  /** Sales/admin only. Public requests must not carry these. */
  externals?: ExternalLine[];
  customRdCost?: number;
  commissionBps?: number;
  paidStaffHours?: number;
  ctvSource?: 'EH' | 'LOCAL';
  venueConfirmed?: boolean;
}

export interface QuoteLine {
  code: string;
  label: string;
  lineType: 'LAUNCH_LOCAL' | 'LAUNCH_PROVINCE' | 'LOCAL_EXTRA_KM' | 'STATION' | 'EXTRA_WAVE' | 'SHOW' | 'WORKSHOP_SERVICE'
    | 'WORKSHOP_KIT' | 'CUSTOM' | 'ENGLISH_STAFF' | 'BILINGUAL' | 'EXTRA_TABLET' | 'RENTED_VR' | 'GIFT_3D' | 'EXTERNAL'
    | 'DISCOUNT' | 'MIN_ADJUSTMENT' | 'FLOOR_ADJUSTMENT' | 'ROUNDING';
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface QuoteIssue {
  severity: Severity;
  key: string;
  messagePublic: string;
  messageInternal?: string;
}

export interface CostItem { key: string; label: string; milli: number }

export interface ScheduleSummary {
  mode: 'ROTATION' | 'FREE_FLOW';
  waves: number;
  groupsPerWave: number;
  groupSize: number;
  rounds: number;
  rotationMinutesPerWave: number;
  showMinutes: number;
  totalProgramMinutes: number;
}

export interface WorkshopSummary { clusters: number; ctv: number; tables: number; chairs: number; kitsCharged: number; kitsPrepared: number }

export interface QuoteResult {
  versionCode: string;
  status: QuoteStatus;
  lines: QuoteLine[];
  subtotal: number;
  total: number;
  pricePerStudent: number;
  deposit: number;
  issues: QuoteIssue[];
  schedule: ScheduleSummary | null;
  workshop: WorkshopSummary | null;
  internal: {
    costItems: CostItem[];
    fullCost: number;
    fullCostMilli: number;
    floor: number;
    marginBps: number;
    commissionBps: number;
    /** False when some priced line has no verified cost (rentals, English staff…). */
    costComplete: boolean;
  };
}
