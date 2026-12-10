

export enum ItemStatus {
  AVAILABLE = 'AVAILABLE',
  IN_USE = 'IN_USE',
  MAINTENANCE = 'MAINTENANCE',
  BROKEN = 'BROKEN',
  LOST = 'LOST'
}

export enum EventStatus {
  UPCOMING = 'UPCOMING',
  ONGOING = 'ONGOING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED'
}

export type EventVenueType = 'EH' | 'EBUS';

export enum TransactionType {
  IMPORT = 'IMPORT',
  EXPORT_EVENT = 'EXPORT_EVENT',
  RETURN_EVENT = 'RETURN_EVENT',
  MAINTENANCE_IN = 'MAINTENANCE_IN',
  MAINTENANCE_OUT = 'MAINTENANCE_OUT',
  REPORT_BROKEN = 'REPORT_BROKEN',
  REPORT_LOST = 'REPORT_LOST',
  FIXED = 'FIXED',
  DISPOSE = 'DISPOSE'
}

export interface InventoryItem {
  lifecycle?: InventoryLifecycle;
  consumableUnit?: string;
  maxUsage?: number;
  id: string;
  barcode?: string;
  name: string;
  category: string;
  description: string;
  imageUrl?: string;
  totalQuantity: number;
  availableQuantity: number;
  inUseQuantity: number;
  maintenanceQuantity: number;
  brokenQuantity: number;
  lostQuantity: number;
  usageCount: number;
  // Số lượng khả dụng đang được lưu thường xuyên trên xe EBUS.
  // Nếu chưa có dữ liệu, hệ thống coi toàn bộ availableQuantity là mốc ban đầu.
  busQuantity?: number;
  location: string;
  rentalPrice: number;
  // Bổ sung quản lý nhập hàng/sản xuất
  purchaseLink?: string; 
  minStock?: number;
  productionNote?: string;
  plannedPurchase?: boolean;
  plannedQuantity?: number;
  plannedEta?: string;
}

export type InventoryLifecycle = 'DEPRECIATION' | 'CONSUMABLE';

export type InventoryReceiptItemMode = 'EXISTING' | 'NEW' | 'PLANNED';

export interface InventoryReceiptItem {
  mode: InventoryReceiptItemMode;
  lifecycle?: InventoryLifecycle;
  consumableUnit?: string;
  maxUsage?: number;
  itemId?: string;
  name: string;
  category: string;
  quantity: number;
  barcode?: string;
  description?: string;
  imageUrl?: string;
  rentalPrice?: number;
  purchaseLink?: string;
  minStock?: number;
  productionNote?: string;
  location?: string;
  plannedEta?: string;
}

export interface InventoryReceipt {
  id: string;
  code: string;
  createdAt: string;
  source: string;
  note?: string;
  createdBy?: {
    id?: string;
    name?: string;
    role?: string;
    phone?: string;
  };
  items: InventoryReceiptItem[];
}

export type InventoryAuditBaseline = 'AVAILABLE' | 'TOTAL';
export type InventoryAuditScope = 'EBUS' | 'ALL';
export type InventoryVarianceReason = 'CONSUMED' | 'BROKEN' | 'LOST' | 'TRANSFER_TO_STORAGE' | 'ADJUSTMENT';

export interface InventoryAuditItem {
  itemId: string;
  barcode?: string;
  name: string;
  category: string;
  location?: string;
  systemQuantity: number;
  countedQuantity: number | null;
  variance: number | null;
  barcodeAttached?: boolean;
  note?: string;
  varianceReason?: InventoryVarianceReason;
  snapshot: {
    totalQuantity: number;
    availableQuantity: number;
    inUseQuantity: number;
    maintenanceQuantity: number;
    brokenQuantity: number;
    lostQuantity: number;
  };
}

export interface InventoryAuditSession {
  id: string;
  code: string;
  createdAt: string;
  title: string;
  baseline: InventoryAuditBaseline;
  scope?: InventoryAuditScope;
  note?: string;
  createdBy?: {
    id?: string;
    name?: string;
    role?: string;
    phone?: string;
  };
  items: InventoryAuditItem[];
  unknownBarcodes?: string[];
  reconciledAt?: string;
  reconciledBy?: {
    id?: string;
    name?: string;
    role?: string;
    phone?: string;
  };
  summary: {
    totalItems: number;
    countedItems: number;
    matchedItems: number;
    varianceItems: number;
    shortageItems: number;
    surplusItems: number;
    missingItems: number;
    shortageUnits: number;
    surplusUnits: number;
  };
}

export type ChecklistDirection = 'OUT' | 'IN';
export type ChecklistStatus = 'OK' | 'DAMAGED' | 'LOST' | 'MISSING';
export type EventPreparationStatus = 'ON_BUS' | 'LOAD_TO_BUS' | 'MISSING';
export type EventInventoryIncidentType = 'CONSUMED' | 'DAMAGED' | 'LOST' | 'RETURN_TO_STORAGE';

export interface EventPreparationEntry {
  status: EventPreparationStatus;
  quantity: number;
  loadQuantity?: number;
  note?: string;
  confirmedAt?: string;
}

export interface EventInventoryIncident {
  id: string;
  itemId: string;
  type: EventInventoryIncidentType;
  quantity: number;
  note?: string;
  createdAt: string;
}

export interface ChecklistSignature {
  name: string;
  title?: string;
  signedAt: string;
  dataUrl?: string;
  note?: string;
  direction?: ChecklistDirection;
}

export interface ChecklistSignaturePair {
  manager?: ChecklistSignature;
  operator?: ChecklistSignature;
  note?: string;
  direction: ChecklistDirection;
}

export interface ChecklistSlipItem {
  itemId: string;
  name?: string;
  orderQty: number;
  scannedOut: number;
  scannedIn: number;
  damaged: number;
  lost: number;
  missing: number;
}

export interface ChecklistSlip {
  id: string;
  direction: ChecklistDirection;
  slipNo?: number;
  createdAt: string;
  manager?: ChecklistSignature;
  operator?: ChecklistSignature;
  note?: string;
  items: ChecklistSlipItem[];
}

export interface ChecklistLogEntry {
  id: string;
  barcode?: string;
  itemId?: string;
  itemName?: string;
  direction: ChecklistDirection;
  status: ChecklistStatus;
  quantity: number;
  note?: string;
  timestamp: string;
}

export interface EventChecklist {
  outbound: Record<string, number>;
  inbound: Record<string, number>;
  damaged: Record<string, number>;
  lost: Record<string, number>;
  notes: Record<string, string>;
  logs: ChecklistLogEntry[];
  preparation?: Record<string, EventPreparationEntry>;
  usageRecorded?: Record<string, number>;
  loadedToBusRecorded?: Record<string, number>;
  incidents?: EventInventoryIncident[];
  finalizedAt?: string;
  signature?: ChecklistSignature; // legacy single signature
  signatures?: {
    outbound?: ChecklistSignaturePair;
    inbound?: ChecklistSignaturePair;
  };
  slips?: ChecklistSlip[];
}

export interface SaleItem {
  id: string;
  name: string;
  category?: string;
  description?: string;
  images?: string[];
  price: number;
  link?: string;
  barcode?: string;
}

export interface SaleOrderLine {
  itemId: string;
  barcode?: string;
  name: string;
  price: number;
  quantity: number;
  soldQuantity?: number;
  discount?: number; // VNĐ discount per unit or per line
  discountPercent?: number; // Percentage discount applied on unit price
  lineTotal?: number;
}

export interface SaleOrder {
  id: string;
  date: string;
  customerName: string;
  customerContact?: string;
  items: SaleOrderLine[];
  subtotal?: number;
  orderDiscount?: number;
  total: number;
  note?: string;
  type?: 'SALE' | 'RETURN';
  relatedOrderId?: string;
  groupType?: 'EVENT' | 'CUSTOMER';
  groupId?: string;
  groupName?: string;
  eventId?: string;
  eventName?: string;
  status?: 'DRAFT' | 'FINALIZED';
  exportConfirmed?: boolean;
  refundConfirmed?: boolean;
  returnConfirmed?: boolean;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  phone: string;
  email?: string;
  avatarUrl?: string;
  baseRate?: number;
  inactive?: boolean;
}

export interface EventStaffAllocation {
  id?: string;
  employeeId: string;
  task: string;
  unit: 'HOUR' | 'DAY' | 'FIXED';
  quantity: number;
  rate: number;
  salary: number; 
  session?: 'MORNING' | 'AFTERNOON' | 'EVENING';
  sessions?: ('MORNING' | 'AFTERNOON' | 'EVENING')[];
  shiftDate?: string;
  stationId?: string;
  stationName?: string;
  source?: 'AUTO_STATION_SLOT' | 'MANUAL';
  autoKey?: string;
  done?: boolean;
}

export interface EventStaffRegistration {
  id: string;
  employeeId: string;
  userId?: string;
  name: string;
  role?: string;
  phone?: string;
  note?: string;
  status: 'REGISTERED' | 'CANCELLED';
  createdAt: string;
  updatedAt?: string;
}

export interface EventExpense {
  id: string;
  category: 'TRANSPORT_GOODS' | 'TRANSPORT_STAFF' | 'FUEL' | 'DRIVER_FEE' | 'ACCOMMODATION' | 'PRINTING' | 'CONSUMABLES' | 'CATERING' | 'MISC';
  subCategory?: string; 
  description: string;
  amount: number;
  vatInvoiceLink?: string;
}

export interface EventOtherRevenue {
  id: string;
  description: string;
  amount: number;
}

export type EventTypeId = 'CAMBRIDGE_DAY' | 'SCIENCE_DAY' | 'BOOK_FAIR' | 'LIBRARY' | 'COMMUNITY';

export interface EventContact {
  name: string;
  phone?: string;
  zalo?: string;
  role?: string;
}

export interface EventProfile {
  code: string;
  organization?: string;
  eventType?: EventTypeId;
  programTimeStart?: string;
  programTimeEnd?: string;
  programSession?: Event['session'];
  addressDetail?: string;
  mapLink?: string;
  setupArea?: string;
  generalGoal?: string;
  salesScope?: 'NO_SALE' | 'LIGHT_ADVICE' | 'SELLING' | 'CUSTOM';
  salesScopeNote?: string;
  audience?: Array<'MN' | 'TIEU_HOC' | 'THCS' | 'THPT' | 'PH'>;
  attendanceMin?: number;
  attendanceMax?: number;
  saleRevenueTarget?: number;
  partnerOrg?: string;
  schoolContact?: EventContact;
  einsteinPic?: string;
}

export interface EventAdvanceRequest {
  id: string;
  title: string;
  note?: string;
  amount: number;
  createdAt?: string;
  source?: 'AUTO_PROFILE' | 'MANUAL';
  autoKey?: string;
}

export interface EventItemAllocation {
  itemId: string;
  quantity: number;
  returnedQuantity: number;
  done?: boolean;
}

export type EventProcessStepId = 'ORDER' | 'PLAN' | 'PACK' | 'EXECUTE' | 'CLOSE';

export interface EventProcessChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface EventProcessStep {
  id: EventProcessStepId;
  title: string;
  checklist: EventProcessChecklistItem[];
}

export type LayoutPackageSource = 'QUOTATION' | 'PACKAGE' | 'CUSTOM';

export interface EventLayoutBlock {
  id: string;
  name: string;
  packageId?: string;
  packageName?: string;
  packageSource?: LayoutPackageSource;
  staffId?: string;
  staffName?: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EventLayout {
  floorplanImage?: string;
  floorplanAspectRatio?: number;
  blocks: EventLayoutBlock[];
}

export type EventTimelinePhase = 'BEFORE' | 'DURING' | 'AFTER';

export interface EventTimelineEntry {
  id: string;
  phase: EventTimelinePhase;
  datetime: string;
  note: string;
  source?: 'AUTO_LOGISTICS' | 'MANUAL';
  autoKey?: string;
}

export type HouseOperationTaskStatus = 'TODO' | 'DOING' | 'DONE' | 'BLOCKED';
export type HouseOperationSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

export interface HouseOperationEquipment {
  itemId?: string;
  name: string;
  quantity: number;
  unit?: string;
  source?: 'INVENTORY' | 'CONSUMABLE' | 'MANUAL';
}

export interface HouseOperationEducationLink {
  activityId: string;
  themeId: string;
}

export interface HouseOperationStation {
  id: string;
  name: string;
  packageId?: string;
  packageIds?: string[];
  packageName?: string;
  areaDescription?: string;
  category: 'SHOW' | 'VR' | 'WORKSHOP' | 'ROBOT' | 'STEM' | 'MEDIA' | 'OTHER';
  durationMinutes: number;
  room?: string;
  objective: string;
  sopVersion?: string;
  checklist: string[];
  equipment: HouseOperationEquipment[];
  educationLink?: HouseOperationEducationLink;
  educationLinks?: HouseOperationEducationLink[];
  script?: string;
  status?: HouseOperationTaskStatus;
}

export interface HouseOperationAgendaBlock {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  sectionCode?: 'A' | 'B' | 'C' | 'C1' | 'C2' | 'D' | 'E' | 'F' | 'G';
  kind?: 'OPENING' | 'COMMON' | 'EXPERIENCE_AM' | 'BREAK' | 'LUNCH' | 'EXPERIENCE_PM' | 'CLOSING';
  stationId?: string;
  stationCount?: number;
  room?: string;
  note?: string;
  warning?: string;
}

export interface HouseOperationRotationGroup {
  id: string;
  name: string;
  studentCount: number;
  route: string[];
  color?: string;
  logoId?: string;
}

export interface HouseOperationTask {
  id: string;
  title: string;
  scope: 'EVENT' | 'STATION' | 'ASSET' | 'STAFF' | 'MEDIA' | 'QUALITY';
  status: HouseOperationTaskStatus;
  ownerId?: string;
  ownerName?: string;
  stationId?: string;
  deadline?: string;
  note?: string;
}

export interface HouseOperationIncident {
  id: string;
  title: string;
  severity: HouseOperationSeverity;
  status: 'OPEN' | 'RESOLVED';
  ownerId?: string;
  ownerName?: string;
  createdAt: string;
  resolvedAt?: string;
  note?: string;
}

export interface HouseOperationMediaTask {
  id: string;
  title: string;
  checked: boolean;
  uploadUrl?: string;
}

export interface HouseOperationFeedback {
  id: string;
  source: 'GUIDE' | 'TEACHER' | 'INTERNAL';
  score?: number;
  note: string;
  createdAt: string;
}

export interface HouseOperationLiveState {
  currentBlockId?: string;
  actualArrivalTime?: string;
  selectedGroupId?: string;
  selectedRoom?: string;
  statusNote?: string;
  lastUpdatedAt?: string;
}

export interface HouseOperationInstance {
  templateVersion: number;
  createdAt: string;
  updatedAt?: string;
  grade?: string;
  theme?: string;
  programType?: string;
  studentCount?: number;
  teacherCount?: number;
  groupCount?: number;
  rooms?: string[];
  stations: HouseOperationStation[];
  agenda: HouseOperationAgendaBlock[];
  timeline?: HouseOperationAgendaBlock[];
  rotations: HouseOperationRotationGroup[];
  tasks: HouseOperationTask[];
  incidents: HouseOperationIncident[];
  mediaTasks: HouseOperationMediaTask[];
  feedback: HouseOperationFeedback[];
  live?: HouseOperationLiveState;
  reportNote?: string;
}

export interface EventContentProgram {
  id: string;
  name: string;
  description?: string;
  date?: string;
  sessions?: ('MORNING' | 'AFTERNOON' | 'EVENING')[];
  layout?: EventLayout;
  houseOperation?: HouseOperationInstance;
  createdAt?: string;
  updatedAt?: string;
}

export interface EventPrimaryContentProgram {
  name?: string;
  description?: string;
  date?: string;
  sessions?: ('MORNING' | 'AFTERNOON' | 'EVENING')[];
  updatedAt?: string;
}

export interface Event {
  id: string;
  name: string;
  client: string;
  location: string;
  organizationVenue?: EventVenueType;
  thumbnailUrl?: string;
  studentCount?: number;
  startDate: string;
  endDate: string;
  status: EventStatus;
  session?: 'MORNING' | 'AFTERNOON' | 'EVENING';
  // Each schedule entry may include multiple sessions in the same date
  schedule?: Array<{ date: string; sessions: ('MORNING' | 'AFTERNOON' | 'EVENING')[] }>;
  items: EventItemAllocation[];
  staff?: EventStaffAllocation[];
  staffRegistrations?: EventStaffRegistration[];
  expenses?: EventExpense[];
  otherRevenues?: EventOtherRevenue[];
  advanceRequests?: EventAdvanceRequest[];
  advancePaidAmount?: number;
  advancePaidDate?: string;
  advancePaidConfirmed?: boolean;
  advanceRefundedConfirmed?: boolean;
  paymentCompleted?: boolean;
  advanceSkipped?: boolean;
  eventProfile?: EventProfile;
  quotationId?: string; 
  isOrderCreated?: boolean; 
  processSteps?: EventProcessStep[];
  layout?: EventLayout;
  saleOrderIds?: string[];
  checklist?: EventChecklist;
  timeline?: EventTimelineEntry[];
  houseOperation?: HouseOperationInstance;
  primaryContentProgram?: EventPrimaryContentProgram;
  contentPrograms?: EventContentProgram[];
}

export interface Transaction {
  id: string;
  date: string;
  type: TransactionType;
  itemId: string;
  eventId?: string;
  quantity: number;
  note?: string;
}

export interface ComboItem {
  itemId: string;
  quantity: number;
}

export type ComboPackageType = 'EDUCATION' | 'EVENT_SUPPORT';

export interface ComboPackage {
  id: string;
  name: string;
  description: string;
  category?: string;
  packageType?: ComboPackageType;
  items: ComboItem[];
  packagePrice: number;
}

export interface QuotationLineItem {
  type: 'ITEM' | 'PACKAGE';
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface QuotationContractInfo {
  fileName?: string;
  fileDataUrl?: string;
  fileType?: string;
  sourceText?: string;
  contractTitle?: string;
  contractDateTime?: string;
  contractAmount?: number;
  contactName?: string;
  note?: string;
}

export interface Quotation {
  id: string;
  clientName: string;
  eventName: string;
  date: string;
  validUntil: string;
  items: QuotationLineItem[];
  discount: number;
  tax: number;
  totalAmount: number;
  note?: string;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED';
  source?: 'QUOTE' | 'CONTRACT';
  contract?: QuotationContractInfo;
}

export interface LogActor {
  id: string;
  name: string;
  role: AccessRole;
  phone?: string;
}

export interface LogEntry {
  id: string;
  timestamp: Date;
  message: string;
  type: 'SUCCESS' | 'INFO' | 'WARNING' | 'ERROR';
  actor?: LogActor;
}

export type AccessRole = 'ADMIN' | 'MANAGER' | 'STAFF';

export type AccessPermission =
  | 'DASHBOARD_VIEW'
  | 'REPORTS_VIEW'
  | 'COURSES_VIEW'
  | 'COURSES_EDIT'
  | 'COURSES_DELETE'
  | 'PRINTING3D_VIEW'
  | 'PRINTING3D_EDIT'
  | 'PRINTING3D_RESET'
  | 'INVENTORY_VIEW'
  | 'INVENTORY_EDIT'
  | 'INVENTORY_DELETE'
  | 'PACKAGES_VIEW'
  | 'PACKAGES_EDIT'
  | 'PACKAGES_DELETE'
  | 'EVENTS_VIEW'
  | 'EVENTS_EDIT'
  | 'EVENTS_DELETE'
  | 'EMPLOYEES_VIEW'
  | 'EMPLOYEES_EDIT'
  | 'EMPLOYEES_DELETE'
  | 'QUOTATIONS_VIEW'
  | 'QUOTATIONS_EDIT'
  | 'QUOTATIONS_DELETE'
  | 'SALES_VIEW'
  | 'SALES_EDIT'
  | 'SALES_DELETE'
  | 'ELEARNING_VIEW'
  | 'ELEARNING_EDIT'
  | 'EDUCATION_VIEW'
  | 'EDUCATION_EDIT'
  | 'INTERACTIVE_DEVICES_VIEW'
  | 'INTERACTIVE_DEVICES_EDIT'
  | 'RND_VIEW'
  | 'RND_EDIT'
  | 'RND_APPROVE'
  | 'RND_ARCHIVE'
  | 'WEBSITE_VIEW'
  | 'WEBSITE_EDIT'
  | 'LOGS_VIEW'
  | 'ACCESS_MANAGE';

export interface UserAccount {
  id: string;
  name: string;
  phone: string;
  role: AccessRole;
  permissions: AccessPermission[];
  permissionsVersion?: number;
  linkedEmployeeId?: string;
  isActive?: boolean;
  createdAt?: string;
}

export type LearningCategory = 'OPERATIONS' | 'CONTENT' | 'SALES' | 'LOGISTICS' | 'LEADERSHIP';

export type LearningQuestionType = 'MULTIPLE_CHOICE' | 'OPEN';

export interface LearningQuestion {
  id: string;
  prompt: string;
  type: LearningQuestionType;
  options?: string[];
  correctOption?: number;
  answerGuide?: string;
  answerKeywords?: string[];
  maxScore?: number;
}

export interface LearningLesson {
  id: string;
  title: string;
  mediaType: 'video' | 'pdf';
  mediaUrl: string;
  videoUrl?: string;
  documentUrl?: string;
  guideUrl?: string;
  duration?: string;
  summary: string;
  skills: string[];
  questions: LearningQuestion[];
}

export interface LearningTrack {
  id: string;
  title: string;
  description: string;
  focus: LearningCategory;
  level: 'BASE' | 'ADVANCED' | 'MASTER';
  badge: string;
  requirements?: {
    minTenureMonths?: number;
    minEvents?: number;
    minScore?: number;
    minScenarioScore?: number;
    mandatoryRoles?: string[];
    requiredLessons?: string[];
  };
  lessons: LearningLesson[];
}

export interface LearningAttempt {
  id: string;
  learnerId: string;
  trackId: string;
  lessonId: string;
  questionId: string;
  type: LearningQuestionType;
  selectedOption?: number;
  answerText?: string;
  score: number;
  feedback: string;
  createdAt: string;
}

export interface LearningProfile {
  id: string;
  name: string;
  employeeId?: string;
  userAccountId?: string;
  userName?: string;
  tenureMonths: number;
  eventsAttended: number;
  scenarioScore: number;
  roleHistory: string[];
  badges?: string[];
  currentRank?: string;
  completedLessons?: string[];
  preferredTracks?: string[];
  progress?: Record<string, unknown>;
  certificates?: string[];
  totalScore?: number;
  rankId?: string | null;
  retakePermissions?: Record<string, number>;
}

export interface CareerRank {
  id: string;
  name: string;
  minTenureMonths: number;
  minEvents: number;
  minAvgScore: number;
  mandatoryRoles?: string[];
  benefits: string[];
}

export interface ActiveSession {
  id: string;
  userId: string;
  userName: string;
  role: AccessRole;
  phone?: string;
  deviceId?: string;
  lastSeen: string;
  online?: boolean;
}

export interface PayrollAdjustment {
  id: string;
  employeeId: string;
  month: string; // YYYY-MM
  bonusAmount: number;
  penaltyAmount?: number;
  note?: string;
  penaltyNote?: string;
}

export type StemProgramType = '3D_MAKER' | 'ROBOTICS' | 'CODING' | 'STEM_OTHER';
export type MakerStudentGender = 'MALE' | 'FEMALE' | 'OTHER';
export type MakerLeadSource = 'FACEBOOK' | 'WEBSITE' | 'EINSTEIN_BUS' | 'REFERRAL' | 'WALK_IN' | 'OTHER';
export type MakerStudentTag =
  | 'POTENTIAL'
  | 'CONSULTED'
  | 'DEPOSITED'
  | 'PAID'
  | 'STUDYING'
  | 'PAUSED'
  | 'GRADUATED';
export type MakerEnrollmentStatus = 'WAITING_START' | 'STUDYING' | 'COMPLETED' | 'PAUSED' | 'DROPPED';
export type MakerAttendanceStatus = 'PRESENT' | 'LATE' | 'EXCUSED_ABSENCE' | 'UNEXCUSED_ABSENCE';
export type MakerPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'QR';
export type MakerSaleStage = 'NEW' | 'CONSULTED' | 'TRIAL_BOOKED' | 'DEPOSITED' | 'ENROLLED' | 'STUDYING' | 'GRADUATED';

export interface MakerStudent {
  id: string;
  code: string;
  fullName: string;
  birthDate: string;
  gender: MakerStudentGender;
  parentName: string;
  parentPhone: string;
  parentEmail?: string;
  parentFacebook?: string;
  address?: string;
  source: MakerLeadSource;
  saleNote?: string;
  tags: MakerStudentTag[];
  saleStage: MakerSaleStage;
  createdAt: string;
  updatedAt?: string;
}

export interface MakerAcademicYear {
  id: string;
  name: string;
  programType: StemProgramType;
  startDate: string;
  endDate: string;
  courseCount: number;
  lessonsPerCourse: number;
  totalLessons: number;
}

export interface MakerClass {
  id: string;
  academicYearId: string;
  courseName: string;
  name: string;
  daysOfWeek: number[];
  slotName: string;
  startTime: string;
  endTime: string;
  teacherName: string;
  maxStudents: number;
  color: string;
  startDate: string;
  endDate: string;
}

export interface MakerClassSession {
  id: string;
  classId: string;
  courseName: string;
  lessonNumber: number;
  date: string;
  startTime: string;
  endTime: string;
  topic: string;
}

export interface MakerEnrollment {
  id: string;
  studentId: string;
  academicYearId: string;
  courseName: string;
  classId: string;
  slotName: string;
  startDate: string;
  endDate: string;
  status: MakerEnrollmentStatus;
  tuitionFee: number;
  createdAt: string;
}

export interface MakerAttendanceRecord {
  id: string;
  sessionId: string;
  enrollmentId: string;
  studentId: string;
  status: MakerAttendanceStatus;
  note?: string;
  makeupRequired?: boolean;
  makeupSessionId?: string;
  checkedAt: string;
}

export interface MakerPayment {
  id: string;
  enrollmentId: string;
  studentId: string;
  amount: number;
  paidAt: string;
  method: MakerPaymentMethod;
  note?: string;
}

export interface MakerStudentProduct {
  id: string;
  studentId: string;
  enrollmentId: string;
  sessionId: string;
  title: string;
  imageUrl: string;
  note?: string;
  uploadedAt: string;
}

export interface MakerCertificate {
  id: string;
  studentId: string;
  enrollmentId: string;
  certificateNo: string;
  issuedAt: string;
  teacherName: string;
  verifyUrl: string;
}

export interface MakerAnnouncement {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  audience: 'INTERNAL' | 'PARENTS' | 'ALL';
}

export interface EducationEquipmentLink {
  type: 'ITEM' | 'PACKAGE' | 'LINK';
  id: string;
  quantity: number;
  note?: string;
  name?: string;
  url?: string;
}

export interface EducationStep {
  id: string;
  title: string;
  text?: string;
  imageUrl?: string;
  linkUrl?: string;
  linkLabel?: string;
}

export interface EducationLessonLink {
  trackId: string;
  lessonId: string;
}

export interface EducationTheme {
  id: string;
  name: string;
  description?: string;
  equipment: EducationEquipmentLink[];
  lessonLinks: EducationLessonLink[];
  usageGuide: string;
  pedagogyContent: string;
  guideScript: string;
  learningObjectives: string[];
  updatedAt?: string;
  imageUrl?: string;
  steps?: EducationStep[];
  duration?: string;
  difficulty?: string;
}

export interface EducationActivity {
  id: string;
  name: string;
  category?: string;
  ageGroup?: string;
  summary?: string;
  themes: EducationTheme[];
  createdAt: string;
  updatedAt?: string;
  coverImageUrl?: string;
}

export type InteractiveDeviceType = 'BROADCAST_CENTER' | 'PROJECTOR' | 'DISPLAY' | 'SOUND_SYSTEM';

export type BroadcastAudioSource = 'UPLOAD' | 'URL' | 'VOICE_AI';

export interface BroadcastAudioAsset {
  id: string;
  title: string;
  source: BroadcastAudioSource;
  category: 'MUSIC' | 'ANNOUNCEMENT' | 'SFX';
  url?: string;
  dataUrl?: string;
  fileName?: string;
  mimeType?: string;
  transcript?: string;
  createdAt: string;
}

export interface BroadcastSchedule {
  id: string;
  title: string;
  time: string;
  enabled: boolean;
  assetId?: string;
  voiceText?: string;
  daysOfWeek?: number[];
  priority: number;
}

export interface BroadcastEventRule {
  id: string;
  title: string;
  enabled: boolean;
  trigger: 'EVENT_START' | 'BLOCK_START' | 'BLOCK_END' | 'BEFORE_BLOCK_END';
  offsetMinutes: number;
  blockKind?: HouseOperationAgendaBlock['kind'];
  assetId?: string;
  messageTemplate: string;
  priority: number;
}

export interface BroadcastPlaybackLog {
  id: string;
  playedAt: string;
  title: string;
  source: 'SCHEDULE' | 'EVENT' | 'MANUAL' | 'FALLBACK';
  detail?: string;
}

export interface BroadcastYoutubeTrack {
  id: string;
  title: string;
  url: string;
}

export type BroadcastBackgroundMode = 'SINGLE' | 'LOOP_ALL';

export interface BroadcastOperatingHours {
  id: string;
  title: string;
  daysOfWeek: number[];
  openTime: string;
  closeTime: string;
  enabled: boolean;
}

export interface BroadcastSilenceWindow {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  daysOfWeek?: number[];
  enabled: boolean;
}

export interface BroadcastEventMusicSetting {
  eventId: string;
  enabled: boolean;
  mode: BroadcastBackgroundMode;
  trackIds: string[];
  note?: string;
}

export interface InteractiveDeviceProfile {
  id: string;
  name: string;
  type: InteractiveDeviceType;
  location: string;
  broadcastVenue?: EventVenueType;
  isAutomationEnabled: boolean;
  volume: number;
  backgroundVolume?: number;
  announcementVolume?: number;
  duckVolume?: number;
  duckFadeMs?: number;
  preAnnouncementAssetId?: string;
  voiceURI?: string;
  backgroundMode?: BroadcastBackgroundMode;
  backgroundTrackId?: string;
  youtubeFallbackUrl?: string;
  youtubePlaylist?: BroadcastYoutubeTrack[];
  operatingHours?: BroadcastOperatingHours[];
  silenceWindows?: BroadcastSilenceWindow[];
  eventMusicSettings?: BroadcastEventMusicSetting[];
  audioAssets: BroadcastAudioAsset[];
  schedules: BroadcastSchedule[];
  eventRules: BroadcastEventRule[];
  playbackLogs: BroadcastPlaybackLog[];
  updatedAt?: string;
}

export type RDPeriodType = 'YEAR' | 'QUARTER' | 'MONTH';
export type RDGoalStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
export type RDProjectLane = 'EH_EXPERIENCE' | 'ENGINEERING' | 'EINSTEIN_BUS' | 'BOOKS_KITS' | 'EXHIBITION_TRANSFER' | 'SHARED_SUPPORT';
export type RDWorkStatus = 'UNSCHEDULED' | 'IN_PROGRESS' | 'WAITING' | 'FINISHED' | 'ARCHIVED';
export type RDProductStage = 'IDEA' | 'PROTOTYPE' | 'FIELD_TEST' | 'READY' | 'VALIDATED';
export type RDTaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'BLOCKED';
export type RDLinkKind = 'EVENT' | 'EDUCATION_ACTIVITY' | 'INVENTORY_ITEM' | 'PACKAGE' | 'MAKER_CLASS' | 'URL';

/** Sync metadata is maintained by the existing versioned persistence layer. */
export interface RDRecord {
  id: string;
  createdAt: string;
  version?: number;
  updatedAt?: string;
}

export interface RDGoal extends RDRecord {
  title: string;
  periodType: RDPeriodType;
  /** YEAR: YYYY; QUARTER: YYYY-Q1; MONTH: YYYY-MM. */
  periodKey: string;
  parentId?: string;
  expectedResult: string;
  targetValue?: number;
  actualValue?: number;
  unit?: string;
  ownerEmployeeId?: string;
  status: RDGoalStatus;
  isMonthlyPriority?: boolean;
}

export interface RDReadinessItem {
  key: string;
  label: string;
  status: 'MISSING' | 'ENOUGH' | 'NOT_APPLICABLE';
  evidenceLinks: string[];
  note?: string;
  notApplicableReason?: string;
}

export interface RDLink {
  kind: RDLinkKind;
  entityId: string;
  label?: string;
  url?: string;
}

export interface RDProject extends RDRecord {
  title: string;
  lane: RDProjectLane;
  tags: string[];
  goalIds: string[];
  ownerEmployeeId?: string;
  expectedOutput: string;
  acceptanceCriteria: string;
  targetCustomer?: string;
  workStatus: RDWorkStatus;
  productStage: RDProductStage;
  startDate?: string;
  dueDate?: string;
  plannedBudgetVnd?: number;
  approvedBudgetVnd?: number;
  actualCostVnd?: number;
  estimatedHours?: number;
  readinessChecklist: RDReadinessItem[];
  links: RDLink[];
  nextDecision?: string;
  followUpDate?: string;
}

export interface RDTask extends RDRecord {
  projectId: string;
  title: string;
  ownerEmployeeId?: string;
  collaboratorIds: string[];
  dueAt?: string;
  estimatedHours?: number;
  status: RDTaskStatus;
  expectedOutput: string;
  blocker?: string;
  waitingForResponse?: boolean;
  followUpOwnerEmployeeId?: string;
  followUpAt?: string;
  evidenceLinks: string[];
  submissionNote?: string;
  acceptedByUserId?: string;
  acceptedAt?: string;
}

export interface RDUpdate extends RDRecord {
  projectId?: string;
  taskId?: string;
  authorUserId: string;
  occurredAt: string;
  kind: 'PROGRESS' | 'DECISION' | 'REVIEW';
  note: string;
  nextAction?: string;
  evidenceLinks: string[];
}

export type RDMutation =
  | { kind: 'goal'; record: RDGoal }
  | { kind: 'project'; record: RDProject }
  | { kind: 'task'; record: RDTask }
  | { kind: 'update'; record: RDUpdate };

export type Printing3dPeriod = '30_DAYS' | 'MONTH';

export interface Printing3dCard {
  id: string;
  barcode: string;
  issuedAt: string;
  membershipId: string;
  assignedAt: string;
  memberName: string;
  parentPhone: string;
  purchasedAt: string | null;
  expiresAt: string | null;
  balanceGrams: number;
  usedGrams: number;
  printCount: number;
  renewalCount: number;
  version: number;
  updatedAt: string;
  publicShareToken?: string | null;
}

export type Printing3dAction =
  | { kind: 'ISSUE'; barcode: string; memberName: string; parentPhone: string }
  | { kind: 'PROFILE'; barcode: string; expectedVersion: number; memberName: string; parentPhone: string }
  | { kind: 'RENEW'; barcode: string; expectedVersion: number; amountVnd: number; period: Printing3dPeriod; note: string }
  | { kind: 'PRINT'; barcode: string; expectedVersion: number; grams: number; printCount: number; note: string }
  | { kind: 'RESET'; barcode: string; expectedVersion: number; memberName: string; parentPhone: string; confirmBarcode: string; note: string };

export interface Printing3dEntry {
  id: string;
  cardId: string;
  membershipId: string;
  kind: Printing3dAction['kind'];
  occurredAt: string;
  memberName: string;
  actor: { id: string; name: string };
  note: string;
  balanceAfterGrams: number;
  grams?: number;
  printCount?: number;
  amountVnd?: number;
  period?: Printing3dPeriod;
  startsAt?: string;
  expiresAt?: string;
  previousMembership?: Printing3dCard;
  previousProfile?: { memberName: string; parentPhone: string };
}

export interface Printing3dPublicCard {
  active: true;
  barcode: string;
  memberName: string;
  assignedAt: string;
  purchasedAt: string | null;
  expiresAt: string | null;
  balanceGrams: number;
  usedGrams: number;
  printCount: number;
  renewalCount: number;
  version: number;
  updatedAt: string;
}

export interface Printing3dPublicEntry {
  id: string;
  kind: 'PRINT' | 'RENEW';
  occurredAt: string;
  balanceAfterGrams: number;
  grams: number;
  note: string;
  printCount?: number;
  period?: Printing3dPeriod;
  startsAt?: string;
  expiresAt?: string;
}


// ===== Xưởng chế tạo DAVINCI (Nội dung GD) — bám cấu trúc sheet "Cơ sở dữ liệu sản phẩm chế tạo" =====
export type WorkshopProductStatus = 'Đang nhập' | 'Chờ duyệt' | 'Cần bổ sung' | 'Đã duyệt';
export type WorkshopBomScope = '1 sản phẩm' | '1 nhóm' | '1 lớp';

/** Tab "Vật tư và dụng cụ": mã DV-VT-xxx (vật tư) và DV-DC-xxx (dụng cụ). */
export interface WorkshopMaterial {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  spec: string;
  buyUrl: string;
  buyPlace: string;
  imageUrl: string;
  internalNote: string;
  updatedAt?: string;
}

/** Tab "Định mức": một dòng cho mỗi cặp mã sản phẩm – mã vật dụng. */
export interface WorkshopBomLine {
  id: string;
  materialCode: string;
  quantity: number;
  scope: WorkshopBomScope;
  shareCount?: number | null;
  prepNote: string;
}

/** Tab "Các bước": đánh số từ 1 cho từng sản phẩm. */
export interface WorkshopStep {
  id: string;
  order: number;
  title: string;
  content: string;
  imageUrl: string;
  videoUrl: string;
  docUrl: string;
}

/** Tab "Sản phẩm": mỗi sản phẩm một mã DV-SP-xxx. */
export interface WorkshopProduct {
  id: string;
  code: string;
  name: string;
  status: WorkshopProductStatus;
  owner: string;
  topic: string;
  durationMinutes: number | null;
  level: string;
  summary: string;
  coverUrl: string;
  photosFolderUrl: string;
  designFolderUrl: string;
  videoUrl: string;
  docUrl: string;
  internalNote: string;
  bom: WorkshopBomLine[];
  steps: WorkshopStep[];
  createdAt: string;
  updatedAt?: string;
}

export type StandardModuleResourceKind = 'PDF' | 'DOC' | 'SHEET' | 'SLIDE' | 'FOLDER' | 'ZIP' | 'VIDEO' | 'IMAGE' | 'MODEL' | 'LINK';

export interface StandardModuleResource {
  id: string;
  group: string;
  code: string;
  title: string;
  description: string;
  url: string;
  kind: StandardModuleResourceKind;
  /** PUBLIC: hiện trên web công khai. INTERNAL: chỉ nhân sự xem. */
  audience: 'PUBLIC' | 'INTERNAL';
  version: string;
}

/** Module chuẩn hóa nhiều tài liệu (MOD-01 Marble Run…). */
export interface StandardModule {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  version: string;
  stage: string;
  statusNote: string;
  published: boolean;
  topic: string;
  summary: string;
  drivingQuestion: string;
  coverUrl: string;
  galleryUrls: string[];
  folderUrl: string;
  ageBands: { id: string; label: string; title: string; description: string }[];
  facts: { id: string; label: string; value: string }[];
  team: { id: string; role: string; name: string }[];
  safetyNotes: string[];
  resources: StandardModuleResource[];
  internalNote: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AppState {
  inventory: InventoryItem[];
  events: Event[];
  transactions: Transaction[];
  packages: ComboPackage[];
  employees: Employee[];
  quotations: Quotation[];
  saleItems?: SaleItem[];
  saleOrders?: SaleOrder[];
  logs: LogEntry[];
  inventoryReceipts?: InventoryReceipt[];
  inventoryAudits?: InventoryAuditSession[];
  learningTracks?: LearningTrack[];
  learningProfiles?: LearningProfile[];
  learningAttempts?: LearningAttempt[];
  careerRanks?: CareerRank[];
  userAccounts?: UserAccount[];
  payrollAdjustments?: PayrollAdjustment[];
  educationActivities?: EducationActivity[];
  workshopProducts?: WorkshopProduct[];
  workshopMaterials?: WorkshopMaterial[];
  standardModules?: StandardModule[];
  interactiveDevices?: InteractiveDeviceProfile[];
  ehRooms?: string[];
  makerStudents?: MakerStudent[];
  makerAcademicYears?: MakerAcademicYear[];
  makerClasses?: MakerClass[];
  makerClassSessions?: MakerClassSession[];
  makerEnrollments?: MakerEnrollment[];
  makerAttendance?: MakerAttendanceRecord[];
  makerPayments?: MakerPayment[];
  makerProducts?: MakerStudentProduct[];
  makerCertificates?: MakerCertificate[];
  makerAnnouncements?: MakerAnnouncement[];
  rdGoals?: RDGoal[];
  rdProjects?: RDProject[];
  rdTasks?: RDTask[];
  rdUpdates?: RDUpdate[];
}

// ── Website einsteinbus.vn ──
// Public record read by the static website. Only allowlisted fields; never client, pricing or staff data.
export type WebJourneyCategory = 'school' | 'residential' | 'community';

export interface WebJourney {
  id: string;
  title: string;
  category: WebJourneyCategory;
  description: string;
  locationLabel: string;
  startDate: string; // YYYY-MM-DD, '' when unknown (legacy entries)
  endDate: string;   // YYYY-MM-DD, '' = same day as startDate
  coverImageUrl: string;
  albumUrl: string;
  published: boolean;
  eventId?: string;
  updatedAt: string;
}
