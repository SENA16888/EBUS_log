import type { Event, WebJourney, WebJourneyCategory } from '../types';

// Public collection read by einsteinbus.vn (Firestore REST, no sign-in). Keep it free of internal data.
export const WEB_JOURNEYS = 'webJourneys';
export const WEBSITE_ORIGIN = 'https://einsteinbus.vn';

export const WEB_JOURNEY_CATEGORIES: { key: WebJourneyCategory; label: string }[] = [
  { key: 'school', label: 'Trường học' },
  { key: 'residential', label: 'Khu dân cư' },
  { key: 'community', label: 'Cộng đồng' }
];

const text = (value: unknown, max: number) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

const httpsUrl = (value: unknown) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : '';
  } catch {
    return '';
  }
};

const isoDate = (value: unknown) => {
  const raw = String(value ?? '').trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
};

const category = (value: unknown): WebJourneyCategory =>
  WEB_JOURNEY_CATEGORIES.some(item => item.key === value) ? value as WebJourneyCategory : 'school';

/** Explicit allowlist: whatever the input carries, only these fields reach the public collection. */
export function normalizeJourney(input: Partial<WebJourney> & Record<string, unknown>): WebJourney {
  const journey: WebJourney = {
    id: text(input.id, 120),
    title: text(input.title, 160),
    category: category(input.category),
    description: text(input.description, 400),
    locationLabel: text(input.locationLabel, 160),
    startDate: isoDate(input.startDate),
    endDate: isoDate(input.endDate),
    coverImageUrl: httpsUrl(input.coverImageUrl),
    albumUrl: httpsUrl(input.albumUrl),
    published: input.published === true,
    updatedAt: text(input.updatedAt, 40)
  };
  const eventId = text(input.eventId, 120);
  if (eventId) journey.eventId = eventId;
  return journey;
}

/** Draft for a journey linked to an elog event. Copies public facts only: no client, staff, items or pricing. */
export function journeyFromEvent(event: Pick<Event, 'id' | 'name' | 'location' | 'startDate' | 'endDate' | 'thumbnailUrl'>): Partial<WebJourney> {
  return {
    id: `event-${event.id}`,
    eventId: event.id,
    title: event.name || '',
    locationLabel: event.location || '',
    startDate: isoDate(event.startDate),
    endDate: isoDate(event.endDate),
    coverImageUrl: httpsUrl(event.thumbnailUrl)
  };
}

/** 'upcoming' while the last day has not passed; entries without dates count as past. */
export function journeyStage(journey: Pick<WebJourney, 'startDate' | 'endDate'>, today: string): 'upcoming' | 'past' {
  const last = journey.endDate || journey.startDate;
  return last && last >= today ? 'upcoming' : 'past';
}

export const todayInVietnam = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const slug = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// The 19 destinations hard-coded in ebus_web/case-studies.html before the site read from elog.
const LEGACY: [WebJourneyCategory, string, string, string][] = [
  ['school', 'images/optimized/inline-9dfa9b06a0f311f2-1600.jpg', 'Vinschool Metropolis', 'Ngày hội STEM lưu động với các trạm thực nghiệm, robot và Science Show.'],
  ['school', 'images/optimized/inline-88fa7425512df3c8-1600.jpg', 'Vinschool Imperia (Hải Phòng)', 'Không gian trải nghiệm STEM dành cho học sinh trong khuôn viên trường.'],
  ['school', 'images/optimized/inline-93a43501d5ec608f-1600.jpg', 'Vinschool Harmoni', 'Học sinh khám phá khoang công nghệ, robot và các hoạt động thực nghiệm.'],
  ['school', 'images/optimized/inline-44bc494808b74b44-1600.jpg', 'Liên cấp BMS - Ban Mai', 'Điểm đến tiêu biểu trong chuỗi sự kiện khoa học tại trường liên cấp.'],
  ['school', 'images/optimized/inline-7695b1e96688ab63-1600.jpg', 'Tiểu học Nguyễn Siêu', 'Trải nghiệm học qua hành động với các trạm khoa học trực quan.'],
  ['school', 'images/service-advanced.jpg', 'THPT Phùng Khắc Khoan', 'Hoạt động trải nghiệm STEM kết nối kiến thức lớp học với thực tiễn.'],
  ['school', 'images/optimized/inline-1376840ea4749566-1600.jpg', 'THPT Nguyễn Hồng Lễ (Thanh Hóa)', 'Đưa hoạt động khoa học lưu động đến học sinh tại Thanh Hóa.'],
  ['school', 'images/optimized/inline-0b39cb80a0509eb8-1600.jpg', 'Liên cấp OIS', 'Ngày hội khoa học với luồng trải nghiệm linh hoạt theo nhóm tuổi.'],
  ['school', 'images/about-interior.jpg', 'Liên cấp SENTIA', 'Khám phá công nghệ, robot và thí nghiệm trong mô hình sự kiện trọn gói.'],
  ['school', 'images/service-basic.png', 'THCS Thanh Xuân', 'Không gian STEM lưu động giúp học sinh quan sát và thực hành trực tiếp.'],
  ['school', 'images/optimized/inline-aaf49d90a1b847dd-1600.jpg', 'Trường liên cấp Grit School', 'Điểm dừng chân với các hoạt động khoa học gần gũi thiên nhiên và sáng tạo.'],
  ['school', 'images/optimized/inline-5a5df1457aba5262-1600.jpg', 'Hệ thống Mầm non Green School', 'Các trải nghiệm khoa học được điều chỉnh phù hợp với lứa tuổi nhỏ.'],
  ['residential', 'images/optimized/inline-f8162964cf373559-1600.jpg', 'Chung cư Mulberry', 'Ngày hội khoa học dành cho cư dân nhí trong không gian cộng đồng.'],
  ['residential', 'images/service-premium.jpg', 'Chung cư TSQ', 'Sự kiện cư dân kết hợp giáo dục, giải trí và trải nghiệm công nghệ.'],
  ['residential', 'images/optimized/inline-7f979bb5b4d17a42-1600.jpg', 'Chung cư Season', 'Hoạt động STEM cuối tuần cho gia đình và trẻ em trong khu dân cư.'],
  ['residential', 'images/optimized/inline-5558c6f3c8ddb303-1600.jpg', 'Chung cư Fodacon', 'Einstein Bus biến sảnh cộng đồng thành không gian khoa học tương tác.'],
  ['community', 'images/optimized/inline-4d83dda7f3acb32b-1600.jpg', 'Trung tâm thanh thiếu nhi Ninh Bình', 'Sự kiện cộng đồng đưa trải nghiệm STEM đến đông đảo thiếu nhi địa phương.'],
  ['community', 'images/service-premium.jpg', 'STEAM PARK Nghệ An', 'Không gian khám phá khoa học với các hoạt động trình diễn và thực nghiệm.'],
  ['community', 'images/optimized/inline-1c61fbeb8535aa4b-1600.jpg', 'Chuỗi sự kiện tại 8 Tổ dân phố', 'Đưa khoa học ra khỏi lớp học, đến gần hơn với cộng đồng địa phương.']
];

export const LEGACY_WEB_JOURNEYS: WebJourney[] = LEGACY.map(([cat, image, title, description]) => normalizeJourney({
  id: `legacy-${slug(title)}`,
  title,
  category: cat,
  description,
  coverImageUrl: `${WEBSITE_ORIGIN}/${image}`,
  published: true
}));
