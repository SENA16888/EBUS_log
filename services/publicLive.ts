import type { AppState, ComboPackage, Employee, EducationActivity, Event, InventoryItem } from '../types';

// Public LIVE page (?ehLive=<eventId>) data (Phase 1B).
// The public page used to download the whole database. Now staff publish publicLive/{eventId}: an
// allowlisted copy of only what the LIVE board shows. No money, contacts, staff phones or notes.

export const PUBLIC_LIVE = 'publicLive';
export const PUBLIC_LIVE_SCHEMA = 1;
/** Firestore documents are capped at 1 MiB; stay well below. */
export const PUBLIC_LIVE_MAX_BYTES = 900_000;
/** Events published ahead of / after their dates, so shared links work before and on the day. */
export const PUBLIC_LIVE_WINDOW_DAYS = { before: 30, after: 2 };

export interface PublicLiveSnapshot {
  schemaVersion: number;
  eventId: string;
  events: Event[];
  inventory: InventoryItem[];
  employees: Employee[];
  packages: ComboPackage[];
  ehRooms: string[];
  educationActivities: EducationActivity[];
}

const pick = <T extends object, K extends keyof T>(source: T, keys: K[]): Pick<T, K> => {
  const out = {} as Pick<T, K>;
  for (const key of keys) if (source[key] !== undefined && source[key] !== null) out[key] = source[key];
  return out;
};

const EVENT_FIELDS: (keyof Event)[] = [
  'id', 'name', 'client', 'location', 'organizationVenue', 'thumbnailUrl', 'studentCount', 'startDate', 'endDate',
  'status', 'session', 'schedule', 'layout', 'houseOperation', 'primaryContentProgram', 'contentPrograms'
];

export function toPublicEvent(event: Event): Event {
  const out = pick(event, EVENT_FIELDS) as Event;
  out.items = (event.items || []).map(item => ({ itemId: item.itemId, quantity: item.quantity, returnedQuantity: 0 }));
  if (event.eventProfile) {
    out.eventProfile = pick(event.eventProfile, [
      'code', 'organization', 'eventType', 'programTimeStart', 'programTimeEnd', 'programSession', 'generalGoal',
      'audience', 'attendanceMin', 'attendanceMax'
    ]) as Event['eventProfile'];
  }
  return out;
}

/** Every calendar date an event (or one of its content programs) runs on. */
export function eventDates(event: Event): string[] {
  const dates = new Set<string>();
  const add = (d?: string) => { if (d && /^\d{4}-\d{2}-\d{2}/.test(d)) dates.add(d.slice(0, 10)); };
  add(event.startDate);
  add(event.endDate);
  (event.schedule || []).forEach(entry => add(entry.date));
  add(event.primaryContentProgram?.date);
  (event.contentPrograms || []).forEach(program => add(program.date));
  return [...dates].sort();
}

const isEh = (event: Event) => (event.organizationVenue || 'EH') === 'EH';

export function buildPublicLiveSnapshot(
  state: Pick<AppState, 'events' | 'inventory' | 'employees' | 'packages'> & { ehRooms?: string[] },
  eventId: string,
  educationActivities: EducationActivity[]
): PublicLiveSnapshot | null {
  const source = state.events.find(event => event.id === eventId);
  if (!source) return null;
  // The EH board shows every EH event on the same day, so they travel together.
  const dates = new Set(eventDates(source));
  const related = isEh(source)
    ? state.events.filter(event => event.id === source.id || (isEh(event) && eventDates(event).some(date => dates.has(date))))
    : [source];
  const events = related.map(toPublicEvent);

  const packageIds = new Set<string>();
  const referenced = JSON.stringify(events);
  const packages = (state.packages || [])
    .filter(pkg => (pkg.packageType || 'EDUCATION') === 'EDUCATION' || referenced.includes(pkg.id))
    .map(pkg => {
      packageIds.add(pkg.id);
      return { id: pkg.id, name: pkg.name, description: pkg.description || '', category: pkg.category, packageType: pkg.packageType,
        items: (pkg.items || []).map(item => ({ itemId: item.itemId, quantity: item.quantity })), packagePrice: 0 } as ComboPackage;
    });
  const lookup = referenced + JSON.stringify(packages);
  const inventory = (state.inventory || [])
    .filter(item => lookup.includes(item.id))
    .map(item => pick(item, ['id', 'name', 'category', 'imageUrl', 'availableQuantity', 'totalQuantity'] as (keyof InventoryItem)[]) as InventoryItem);
  const employees = (state.employees || [])
    .filter(emp => referenced.includes(emp.id))
    .map(emp => ({ id: emp.id, name: emp.name, role: emp.role }) as Employee);
  const activities = educationActivities.filter(activity => referenced.includes(activity.id));

  return {
    schemaVersion: PUBLIC_LIVE_SCHEMA,
    eventId,
    events,
    inventory,
    employees,
    packages,
    ehRooms: [...(state.ehRooms || [])],
    educationActivities: activities
  };
}

/** Stored as one JSON string: Firestore rejects undefined values and arrays inside arrays. */
export const encodePublicLive = (snapshot: PublicLiveSnapshot) => JSON.stringify(snapshot);

export function decodePublicLive(payload: unknown): PublicLiveSnapshot | null {
  if (typeof payload !== 'string') return null;
  try {
    const data = JSON.parse(payload);
    if (data?.schemaVersion !== PUBLIC_LIVE_SCHEMA || !Array.isArray(data.events)) return null;
    return data as PublicLiveSnapshot;
  } catch {
    return null;
  }
}

/** Events whose dates fall in the publishing window around today (YYYY-MM-DD). */
export function eventsToPublish(events: Event[], today: string): Event[] {
  const day = 86_400_000;
  const t = Date.parse(`${today}T00:00:00Z`);
  const from = new Date(t - PUBLIC_LIVE_WINDOW_DAYS.after * day).toISOString().slice(0, 10);
  const to = new Date(t + PUBLIC_LIVE_WINDOW_DAYS.before * day).toISOString().slice(0, 10);
  return events.filter(event => String(event.status) !== 'CANCELLED' && eventDates(event).some(date => date >= from && date <= to));
}
