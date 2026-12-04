import { getEventStudentCount } from './eventAttendance';
export { getEventStudentCount } from './eventAttendance';
import { AppState, Event, EventExpense, EventStatus, InventoryItem, PayrollAdjustment, Quotation, SaleOrder } from '../types';
import { calcLineTotal } from './pricing';
import { getStaffCostGroups } from './staffCompensation';

type ConsumableAggregate = {
  itemId: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  events: Set<string>;
  eventName: string;
};

type EquipmentUsageAggregate = {
  itemId: string;
  name: string;
  category: string;
  quantity: number;
  events: Set<string>;
  totalUsage: number;
  maxUsage?: number;
  totalQuantity: number;
};

type MoneyRow = {
  label: string;
  value: number;
  note?: string;
};

type ServiceRevenueRow = {
  eventId: string;
  eventName: string;
  eventDate: string;
  quotationId: string;
  source: string;
  amount: number;
};

export type VenueFilter = 'ALL' | 'EH' | 'EBUS';

export const EXPENSE_LABELS: Record<EventExpense['category'], string> = {
  TRANSPORT_GOODS: 'Vận chuyển hàng',
  TRANSPORT_STAFF: 'Di chuyển nhân sự',
  FUEL: 'Tiền dầu',
  DRIVER_FEE: 'Tiền tài xế',
  ACCOMMODATION: 'Lưu trú',
  PRINTING: 'In ấn',
  CONSUMABLES: 'Vật tư tiêu hao',
  CATERING: 'Ăn uống',
  MISC: 'Khác'
};

export const STATUS_LABELS: Record<EventStatus, string> = {
  [EventStatus.UPCOMING]: 'Sắp tới',
  [EventStatus.ONGOING]: 'Đang chạy',
  [EventStatus.COMPLETED]: 'Hoàn thành',
  [EventStatus.CANCELLED]: 'Đã hủy'
};

const STATUS_COLORS: Record<EventStatus, string> = {
  [EventStatus.UPCOMING]: '#2563eb',
  [EventStatus.ONGOING]: '#16a34a',
  [EventStatus.COMPLETED]: '#0f766e',
  [EventStatus.CANCELLED]: '#94a3b8'
};

export const formatNumber = (value: number) => value.toLocaleString('vi-VN');
export const formatCurrency = (value: number) => `${Math.round(value || 0).toLocaleString('vi-VN')} đ`;
export const currentMonth = () => new Date().toISOString().slice(0, 7);
const monthToIndex = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  return year * 12 + monthNumber - 1;
};

const normalizeMonthRange = (startMonth: string, endMonth: string) => {
  const fallback = currentMonth();
  const start = startMonth || fallback;
  const end = endMonth || start;
  return monthToIndex(start) <= monthToIndex(end)
    ? { startMonth: start, endMonth: end }
    : { startMonth: end, endMonth: start };
};

const formatMonthLabel = (month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  if (!year || !monthNumber) return month;
  return `Tháng ${monthNumber}/${year}`;
};

const formatRangeLabel = (startMonth: string, endMonth: string) =>
  startMonth === endMonth
    ? formatMonthLabel(startMonth)
    : `${formatMonthLabel(startMonth)} - ${formatMonthLabel(endMonth)}`;

const safeDate = (value?: string) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const isDateInRange = (value: string | undefined, startMonth: string, endMonth: string) => {
  if (!value) return false;
  const monthValue = value.slice(0, 7);
  return monthToIndex(monthValue) >= monthToIndex(startMonth) && monthToIndex(monthValue) <= monthToIndex(endMonth);
};

const isEventInRange = (event: Event, startMonth: string, endMonth: string) => {
  if ((event.schedule || []).some(item => isDateInRange(item.date, startMonth, endMonth))) return true;
  const [startYear, startMonthNumber] = startMonth.split('-').map(Number);
  const [endYear, endMonthNumber] = endMonth.split('-').map(Number);
  const periodStart = new Date(startYear, startMonthNumber - 1, 1).getTime();
  const periodEnd = new Date(endYear, endMonthNumber, 0, 23, 59, 59, 999).getTime();
  const start = safeDate(event.startDate)?.getTime();
  const end = safeDate(event.endDate || event.startDate)?.getTime();
  if (!start && !end) return false;
  const rangeStart = start ?? end ?? 0;
  const rangeEnd = end ?? start ?? 0;
  return rangeStart <= periodEnd && rangeEnd >= periodStart;
};

const getLocalDateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getEventDateKeys = (event: Event) => {
  const scheduleDates = (event.schedule || [])
    .map(item => item.date)
    .filter((date): date is string => Boolean(date))
    .sort();
  if (scheduleDates.length > 0) return scheduleDates;
  return [event.startDate, event.endDate]
    .filter((date): date is string => Boolean(date))
    .sort();
};

const getEffectiveEventStatus = (event: Event, todayKey = getLocalDateKey()): EventStatus => {
  if (event.status === EventStatus.CANCELLED) return EventStatus.CANCELLED;
  const dates = getEventDateKeys(event);
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  if (!firstDate && !lastDate) return event.status;
  if (lastDate && lastDate < todayKey) return EventStatus.COMPLETED;
  if (firstDate && firstDate <= todayKey && (!lastDate || lastDate >= todayKey)) return EventStatus.ONGOING;
  return EventStatus.UPCOMING;
};

const getEventVenue = (event: Pick<Event, 'organizationVenue'>) => event.organizationVenue || 'EH';

const getVenueLabel = (venue: VenueFilter) => {
  if (venue === 'EH') return 'Einstein House (EH)';
  if (venue === 'EBUS') return 'EBUS';
  return 'Tất cả EH + EBUS';
};

const allocatePenaltyBySmallerSource = (ehAmount: number, ebusAmount: number, penaltyAmount: number) => {
  let remaining = Math.max(0, Number(penaltyAmount) || 0);
  const penalties: Record<'EH' | 'EBUS', number> = { EH: 0, EBUS: 0 };
  const sources = [
    { venue: 'EH' as const, amount: Math.max(0, Number(ehAmount) || 0) },
    { venue: 'EBUS' as const, amount: Math.max(0, Number(ebusAmount) || 0) }
  ]
    .filter(source => source.amount > 0)
    .sort((a, b) => a.amount - b.amount);

  sources.forEach(source => {
    if (remaining <= 0) return;
    const deduction = Math.min(source.amount, remaining);
    penalties[source.venue] += deduction;
    remaining -= deduction;
  });

  return {
    ehPenalty: penalties.EH,
    ebusPenalty: penalties.EBUS,
    unappliedPenalty: remaining
  };
};

const getOrderRevenue = (order: SaleOrder) => {
  const subtotal = (order.items || []).reduce((acc, item) => {
    const quantity = item.soldQuantity ?? item.quantity ?? 0;
    return acc + calcLineTotal(item.price || 0, quantity, item.discount || 0, item.discountPercent || 0);
  }, 0);
  return Math.max(0, subtotal - (order.orderDiscount || 0));
};

const getQuotationRevenue = (quotation?: AppState['quotations'][number] | null) => {
  if (!quotation) return 0;
  return Math.max(0, Number(quotation.totalAmount) || Number(quotation.contract?.contractAmount) || 0);
};

export const buildReport = (appState: AppState, startMonth: string, endMonth: string, venueFilter: VenueFilter) => {
    const period = normalizeMonthRange(startMonth, endMonth);
    const periodLabel = formatRangeLabel(period.startMonth, period.endMonth);
    const venueLabel = getVenueLabel(venueFilter);
    const inventoryMap = new Map<string, InventoryItem>(appState.inventory.map(item => [item.id, item]));
    const quotationMap = new Map<string, Quotation>(appState.quotations.map(quotation => [quotation.id, quotation]));
    const allLinkedQuotationIds = new Set(appState.events.map(event => event.quotationId).filter((id): id is string => Boolean(id)));
    const allMonthlyEvents = appState.events
      .filter(event => isEventInRange(event, period.startMonth, period.endMonth))
      .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
    const monthlyEvents = allMonthlyEvents
      .filter(event => venueFilter === 'ALL' || getEventVenue(event) === venueFilter)
      .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
    const studentTotal = monthlyEvents.reduce((sum, event) => sum + getEventStudentCount(event), 0);
    const monthlyEventIds = new Set(monthlyEvents.map(event => event.id));
    const todayKey = getLocalDateKey();
    const eventStatusById = new Map(monthlyEvents.map(event => [event.id, getEffectiveEventStatus(event, todayKey)]));
    const saleOrderById = new Map((appState.saleOrders || []).map(order => [order.id, order]));

    const periodSaleOrders = (appState.saleOrders || []).filter(order => isDateInRange(order.date, period.startMonth, period.endMonth));
    const eventById = new Map(appState.events.map(event => [event.id, event]));
    const orderEvent = (order: SaleOrder) => eventById.get(order.eventId || '')
      || appState.events.find(event => event.saleOrderIds?.includes(order.id));
    const saleOrders = periodSaleOrders.filter(order => {
      if (venueFilter === 'ALL') return true;
      const linkedEvent = orderEvent(order);
      if (linkedEvent) return getEventVenue(linkedEvent) === venueFilter;
      if (!order.relatedOrderId) return false;
      const sourceOrder = saleOrderById.get(order.relatedOrderId);
      const sourceEvent = sourceOrder && orderEvent(sourceOrder);
      return Boolean(sourceEvent && getEventVenue(sourceEvent) === venueFilter);
    });
    const sales = saleOrders.filter(order => (order.type || 'SALE') !== 'RETURN');
    const returns = saleOrders.filter(order => (order.type || '') === 'RETURN');
    const finalizedSales = sales.filter(order => order.status === 'FINALIZED');
    const saleRevenue = finalizedSales.reduce((sum, order) => sum + getOrderRevenue(order), 0);
    const returnedUnits = returns.reduce((sum, order) =>
      sum + (order.items || []).reduce((itemSum, item) => itemSum + (item.quantity || 0), 0), 0);
    const netSaleRevenue = saleRevenue;

    const countedServiceQuotationIds = new Set<string>();
    const serviceRevenueRows = monthlyEvents.flatMap((event): ServiceRevenueRow[] => {
      if (!event.quotationId || countedServiceQuotationIds.has(event.quotationId)) return [];
      const quotation = quotationMap.get(event.quotationId);
      if (!quotation) return [];
      countedServiceQuotationIds.add(event.quotationId);
      return [{
        eventId: event.id,
        eventName: event.name,
        eventDate: event.startDate || event.endDate || quotation.date,
        quotationId: quotation.id,
        source: quotation.source === 'CONTRACT' ? 'Hợp đồng' : 'Báo giá',
        amount: getQuotationRevenue(quotation)
      }];
    });
    const serviceRevenue = serviceRevenueRows.reduce((sum, row) => sum + row.amount, 0);
    const serviceRevenueByEvent = new Map(serviceRevenueRows.map(row => [row.eventId, row.amount]));
    const acceptedQuotations = appState.quotations.filter(q =>
      venueFilter === 'ALL'
      && !allLinkedQuotationIds.has(q.id)
      && q.status === 'ACCEPTED'
      && isDateInRange(q.date, period.startMonth, period.endMonth)
      && !countedServiceQuotationIds.has(q.id)
    );
    const acceptedQuotationRevenue = acceptedQuotations.reduce((sum, q) => sum + getQuotationRevenue(q), 0);
    const quotedRevenue = serviceRevenue + acceptedQuotationRevenue;
    const otherRevenueRows = monthlyEvents.flatMap(event => (event.otherRevenues || []).map(row => ({
      ...row, amount: Number(row.amount) || 0, eventId: event.id, eventName: event.name
    })));
    const otherRevenue = otherRevenueRows.reduce((sum, row) => sum + row.amount, 0);
    const saleRevenueByEvent = new Map<string, number>();
    finalizedSales.forEach(order => {
      const event = orderEvent(order);
      if (event) saleRevenueByEvent.set(event.id, (saleRevenueByEvent.get(event.id) || 0) + getOrderRevenue(order));
    });
    const otherRevenueByEvent = new Map(monthlyEvents.map(event => [event.id,
      otherRevenueRows.filter(row => row.eventId === event.id).reduce((sum, row) => sum + row.amount, 0)]));
    const eventRevenueById = new Map(monthlyEvents.map(event => [event.id,
      (serviceRevenueByEvent.get(event.id) || 0) + (saleRevenueByEvent.get(event.id) || 0) + (otherRevenueByEvent.get(event.id) || 0)]));
    const recognizedRevenue = netSaleRevenue + quotedRevenue + otherRevenue;

    const expenseRows = monthlyEvents.flatMap(event =>
      (event.expenses || []).map(expense => ({
        ...expense,
        eventId: event.id,
        eventName: event.name,
        eventDate: event.startDate
      }))
    );
    const expenseTotal = expenseRows.reduce((sum, expense) => sum + (expense.amount || 0), 0);
    const expenseChart = Object.entries(EXPENSE_LABELS).map(([key, label]) => ({
      name: label,
      value: expenseRows
        .filter(expense => expense.category === key)
        .reduce((sum, expense) => sum + (expense.amount || 0), 0)
    })).filter(item => item.value > 0);

    const buildStaffEntries = (sourceEvents: Event[]) => sourceEvents.flatMap(event =>
      getStaffCostGroups(event.staff || []).map(group => {
        const staff = group.items[0].allocation;
        const date = staff.shiftDate || event.startDate || event.endDate || '';
        if (staff.shiftDate && !isDateInRange(staff.shiftDate, period.startMonth, period.endMonth)) return null;
        const employee = appState.employees.find(emp => emp.id === staff.employeeId);
        const salary = group.totalSalary;
        return {
          employeeId: staff.employeeId,
          eventId: event.id,
          employeeName: employee?.name || staff.employeeId,
          role: employee?.role || '',
          eventName: event.name,
          date,
          month: date.slice(0, 7),
          venue: getEventVenue(event),
          task: staff.task,
          salary: Number.isFinite(salary) ? salary : 0
        };
      }).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    );

    const staffEntries = buildStaffEntries(monthlyEvents);
    const staffCostByEvent = new Map(monthlyEvents.map(event => [event.id,
      staffEntries.filter(entry => entry.eventId === event.id).reduce((sum, entry) => sum + entry.salary, 0)]));
    const allPayrollStaffEntries = buildStaffEntries(allMonthlyEvents);
    const payrollBaseByEmployeeMonth = allPayrollStaffEntries.reduce((map, entry) => {
      if (!entry.month) return map;
      const key = `${entry.employeeId}::${entry.month}`;
      const current = map.get(key) || { employeeId: entry.employeeId, month: entry.month, eh: 0, ebus: 0 };
      if (entry.venue === 'EBUS') current.ebus += entry.salary;
      else current.eh += entry.salary;
      map.set(key, current);
      return map;
    }, new Map<string, { employeeId: string; month: string; eh: number; ebus: number }>());
    const payrollAdjustmentMap = new Map<string, PayrollAdjustment>((appState.payrollAdjustments || [])
      .map(adjustment => [`${adjustment.employeeId}::${adjustment.month}`, adjustment]));
    const payrollAllocationByEmployeeMonth = Array.from(payrollBaseByEmployeeMonth.values()).reduce((map, base) => {
      const key = `${base.employeeId}::${base.month}`;
      const adjustment = payrollAdjustmentMap.get(key);
      const penaltyAmount = Number(adjustment?.penaltyAmount) || 0;
      const penaltyAllocation = allocatePenaltyBySmallerSource(base.eh, base.ebus, penaltyAmount);
      map.set(key, {
        bonusAmount: Number(adjustment?.bonusAmount) || 0,
        penaltyAmount,
        ...penaltyAllocation
      });
      return map;
    }, new Map<string, { bonusAmount: number; penaltyAmount: number; ehPenalty: number; ebusPenalty: number; unappliedPenalty: number }>());

    const staffRowMap = staffEntries.reduce((map, entry) => {
      const current = map.get(entry.employeeId) || {
        employeeId: entry.employeeId,
        employeeName: entry.employeeName,
        role: entry.role,
        shifts: 0,
        salary: 0,
        grossSalary: 0,
        bonusAmount: 0,
        penaltyAmount: 0,
        unappliedPenalty: 0,
        events: new Set<string>()
      };
      current.shifts += 1;
      current.salary += entry.salary;
      current.grossSalary += entry.salary;
      current.events.add(entry.eventName);
      map.set(entry.employeeId, current);
      return map;
    }, new Map<string, { employeeId: string; employeeName: string; role: string; shifts: number; salary: number; grossSalary: number; bonusAmount: number; penaltyAmount: number; unappliedPenalty: number; events: Set<string> }>());
    const visiblePayrollSlices = staffEntries.reduce((map, entry) => {
      const key = `${entry.employeeId}::${entry.month}::${entry.venue}`;
      const current = map.get(key) || { employeeId: entry.employeeId, month: entry.month, venue: entry.venue, salary: 0 };
      current.salary += entry.salary;
      map.set(key, current);
      return map;
    }, new Map<string, { employeeId: string; month: string; venue: 'EH' | 'EBUS'; salary: number }>());
    visiblePayrollSlices.forEach(slice => {
      const row = staffRowMap.get(slice.employeeId);
      const allocation = payrollAllocationByEmployeeMonth.get(`${slice.employeeId}::${slice.month}`);
      if (!row || !allocation) return;
      const sourcePenalty = slice.venue === 'EBUS' ? allocation.ebusPenalty : allocation.ehPenalty;
      const appliedPenalty = Math.min(slice.salary, sourcePenalty);
      row.salary -= appliedPenalty;
      row.penaltyAmount += appliedPenalty;
    });
    const visibleEmployeeMonths = Array.from(staffEntries.reduce((map, entry) => {
      if (entry.month) map.set(`${entry.employeeId}::${entry.month}`, { employeeId: entry.employeeId, month: entry.month });
      return map;
    }, new Map<string, { employeeId: string; month: string }>()).values());
    if (venueFilter === 'ALL') {
      visibleEmployeeMonths.forEach(({ employeeId, month }) => {
        const row = staffRowMap.get(employeeId);
        const allocation = payrollAllocationByEmployeeMonth.get(`${employeeId}::${month}`);
        if (!row || !allocation) return;
        row.unappliedPenalty += allocation.unappliedPenalty;
        row.salary += allocation.bonusAmount;
        row.bonusAmount += allocation.bonusAmount;
      });
    }
    const staffRows = Array.from(staffRowMap.values())
      .map(row => ({ ...row, events: Array.from(row.events) }))
      .sort((a, b) => b.salary - a.salary);
    const staffCost = staffRows.reduce((sum, row) => sum + row.salary, 0);
    const staffAdjustmentSummary = staffRows.reduce((sum, row) => ({
      bonus: sum.bonus + row.bonusAmount,
      penalty: sum.penalty + row.penaltyAmount,
      unappliedPenalty: sum.unappliedPenalty + row.unappliedPenalty
    }), { bonus: 0, penalty: 0, unappliedPenalty: 0 });

    const advances = monthlyEvents.flatMap(event =>
      (event.advanceRequests || []).map(advance => ({
        ...advance,
        eventName: event.name,
        paid: !!event.advancePaidConfirmed
      }))
    );
    const confirmedAdvance = monthlyEvents.reduce((sum, event) =>
      sum + (event.advancePaidConfirmed ? (event.advancePaidAmount || 0) : 0), 0);

    const consumableRows = monthlyEvents.flatMap(event =>
      (event.items || []).map(allocation => {
        const item = inventoryMap.get(allocation.itemId);
        if (!item || item.lifecycle !== 'CONSUMABLE') return null;
        const preparedQuantity = event.checklist?.preparation?.[allocation.itemId]?.quantity;
        const legacyCarried = event.checklist?.outbound?.[allocation.itemId] || allocation.quantity || 0;
        const carriedQuantity = Math.max(0, preparedQuantity ?? legacyCarried);
        if (carriedQuantity <= 0) return null;
        return {
          itemId: item.id,
          name: item.name,
          category: item.category,
          unit: item.consumableUnit || 'cái',
          eventName: event.name,
          quantity: carriedQuantity
        };
      }).filter((row): row is NonNullable<typeof row> => Boolean(row))
    );
    const carriedAggregateMap = consumableRows.reduce((map, row) => {
      const current = map.get(row.itemId) || { ...row, quantity: 0, events: new Set<string>() };
      current.quantity += row.quantity;
      current.events.add(row.eventName);
      map.set(row.itemId, current);
      return map;
    }, new Map<string, ConsumableAggregate>());
    const consumableCarriedSummary = Array.from(carriedAggregateMap.values() as IterableIterator<ConsumableAggregate>)
      .map(row => ({ ...row, events: Array.from(row.events) }))
      .sort((a, b) => b.quantity - a.quantity);

    const actualConsumptionRows = [
      ...monthlyEvents.flatMap(event => (event.checklist?.incidents || [])
        .filter(incident => incident.type === 'CONSUMED')
        .map(incident => {
          const item = inventoryMap.get(incident.itemId);
          if (!item || item.lifecycle !== 'CONSUMABLE') return null;
          return {
            itemId: item.id,
            name: item.name,
            category: item.category,
            unit: item.consumableUnit || 'cái',
            eventName: event.name,
            quantity: incident.quantity || 0
          };
        })
        .filter((row): row is NonNullable<typeof row> => Boolean(row))),
      ...((venueFilter === 'EH' ? [] : appState.inventoryAudits || [])
        .filter(audit => !!audit.reconciledAt && isDateInRange(audit.reconciledAt || audit.createdAt, period.startMonth, period.endMonth))
        .flatMap(audit => (audit.items || [])
          .filter(row => row.varianceReason === 'CONSUMED' && (row.variance || 0) < 0)
          .map(row => {
            const item = inventoryMap.get(row.itemId);
            if (!item || item.lifecycle !== 'CONSUMABLE') return null;
            return {
              itemId: item.id,
              name: item.name,
              category: item.category,
              unit: item.consumableUnit || 'cái',
              eventName: audit.code,
              quantity: Math.abs(row.variance || 0)
            };
          })
          .filter((row): row is NonNullable<typeof row> => Boolean(row)))
      )
    ];
    const actualAggregateMap = actualConsumptionRows.reduce((map, row) => {
      const current = map.get(row.itemId) || { ...row, quantity: 0, events: new Set<string>() };
      current.quantity += row.quantity;
      current.events.add(row.eventName);
      map.set(row.itemId, current);
      return map;
    }, new Map<string, ConsumableAggregate>());
    const actualConsumableSummary = Array.from(actualAggregateMap.values() as IterableIterator<ConsumableAggregate>)
      .map(row => ({
        ...row,
        events: Array.from(row.events),
        carriedQuantity: consumableCarriedSummary.find(carried => carried.itemId === row.itemId)?.quantity || 0
      }))
      .sort((a, b) => b.quantity - a.quantity);
    const consumableSummary = [
      ...actualConsumableSummary,
      ...consumableCarriedSummary
        .filter(carried => !actualConsumableSummary.some(actual => actual.itemId === carried.itemId))
        .map(carried => ({ ...carried, quantity: 0, carriedQuantity: carried.quantity }))
    ].sort((a, b) => b.quantity - a.quantity || b.carriedQuantity - a.carriedQuantity);

    const equipmentUsageMap = monthlyEvents.flatMap(event =>
      (event.items || []).map(allocation => {
        const item = inventoryMap.get(allocation.itemId);
        if (!item || item.lifecycle === 'CONSUMABLE') return null;
        const prepared = event.checklist?.preparation?.[allocation.itemId];
        const legacyQuantity = event.checklist?.outbound?.[allocation.itemId] || 0;
        const quantity = prepared
          ? (prepared.status === 'MISSING' && prepared.quantity === 0 ? 0 : prepared.quantity)
          : legacyQuantity;
        if (quantity <= 0) return null;
        return { item, eventName: event.name, quantity };
      }).filter((row): row is NonNullable<typeof row> => Boolean(row))
    ).reduce((map, row) => {
      const current = map.get(row.item.id) || {
        itemId: row.item.id,
        name: row.item.name,
        category: row.item.category,
        quantity: 0,
        events: new Set<string>(),
        totalUsage: row.item.usageCount || 0,
        maxUsage: row.item.maxUsage,
        totalQuantity: row.item.totalQuantity || 0
      };
      current.quantity += row.quantity;
      current.events.add(row.eventName);
      map.set(row.item.id, current);
      return map;
    }, new Map<string, EquipmentUsageAggregate>());
    const equipmentUsageSummary = Array.from(equipmentUsageMap.values() as IterableIterator<EquipmentUsageAggregate>)
      .map(row => ({ ...row, events: Array.from(row.events) }))
      .sort((a, b) => b.quantity - a.quantity);

    const damageByItem = new Map<string, { itemId: string; name: string; category: string; damaged: number; lost: number; sources: Set<string> }>();
    const addDamage = (itemId: string, damaged: number, lost: number, source: string) => {
      if (!itemId || (damaged <= 0 && lost <= 0)) return;
      const item = inventoryMap.get(itemId);
      const current = damageByItem.get(itemId) || {
        itemId,
        name: item?.name || itemId,
        category: item?.category || '',
        damaged: 0,
        lost: 0,
        sources: new Set<string>()
      };
      current.damaged += damaged;
      current.lost += lost;
      current.sources.add(source);
      damageByItem.set(itemId, current);
    };

    monthlyEvents.forEach(event => {
      Object.entries(event.checklist?.damaged || {}).forEach(([itemId, qty]) => addDamage(itemId, Number(qty) || 0, 0, event.name));
      Object.entries(event.checklist?.lost || {}).forEach(([itemId, qty]) => addDamage(itemId, 0, Number(qty) || 0, event.name));
    });
    (appState.transactions || [])
      .filter(tx => isDateInRange(tx.date, period.startMonth, period.endMonth))
      .filter(tx => venueFilter === 'ALL' || (tx.eventId ? monthlyEventIds.has(tx.eventId) : false))
      .forEach(tx => {
        if (tx.type === 'REPORT_BROKEN') addDamage(tx.itemId, tx.quantity || 0, 0, tx.note || 'Giao dịch kho');
        if (tx.type === 'REPORT_LOST') addDamage(tx.itemId, 0, tx.quantity || 0, tx.note || 'Giao dịch kho');
      });
    const damageRows = Array.from(damageByItem.values())
      .map(row => ({ ...row, sources: Array.from(row.sources) }))
      .sort((a, b) => (b.damaged + b.lost) - (a.damaged + a.lost));

    const receipts = (venueFilter === 'ALL' ? (appState.inventoryReceipts || []) : [])
      .filter(receipt => isDateInRange(receipt.createdAt, period.startMonth, period.endMonth))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const receiptUnits = receipts.reduce((sum, receipt) =>
      sum + (receipt.items || []).reduce((itemSum, item) => itemSum + (item.quantity || 0), 0), 0);
    const vatInvoiceRows = expenseRows.filter(expense => !!expense.vatInvoiceLink);
    const missingInvoiceExpenses = expenseRows.filter(expense => !expense.vatInvoiceLink);

    const eventStatusRows = Object.values(EventStatus).map(status => ({
      name: STATUS_LABELS[status],
      value: monthlyEvents.filter(event => eventStatusById.get(event.id) === status).length,
      color: STATUS_COLORS[status]
    }));

    const monthlyInventorySnapshot = appState.inventory.reduce((acc, item) => ({
      broken: acc.broken + (item.brokenQuantity || 0),
      lost: acc.lost + (item.lostQuantity || 0),
      consumables: acc.consumables + (item.lifecycle === 'CONSUMABLE' ? (item.availableQuantity || 0) : 0)
    }), { broken: 0, lost: 0, consumables: 0 });
    const staffCostNote = [
      `${staffEntries.length} lượt phân công`,
      staffAdjustmentSummary.bonus > 0 ? `thưởng ${formatCurrency(staffAdjustmentSummary.bonus)}` : '',
      staffAdjustmentSummary.penalty > 0 ? `đã trừ phạt ${formatCurrency(staffAdjustmentSummary.penalty)}` : '',
      staffAdjustmentSummary.unappliedPenalty > 0 ? `chưa trừ hết ${formatCurrency(staffAdjustmentSummary.unappliedPenalty)}` : ''
    ].filter(Boolean).join(', ');

    const financialRows: MoneyRow[] = [
      { label: 'Doanh thu đơn bán đã chốt', value: saleRevenue, note: `${finalizedSales.length}/${sales.length} đơn đã chốt` },
      { label: 'Hàng bán trả về kho', value: 0, note: `${returns.length} phiếu trả • ${returnedUnits} sản phẩm` },
      { label: 'Doanh thu dịch vụ theo sự kiện', value: serviceRevenue, note: `${serviceRevenueRows.length} sự kiện đã gắn báo giá/hợp đồng` },
      { label: 'Doanh thu khác / bán ngoài tại sự kiện', value: otherRevenue, note: `${otherRevenueRows.length} khoản thu` },
      { label: 'Báo giá đã chấp nhận chưa gắn sự kiện', value: acceptedQuotationRevenue, note: `${acceptedQuotations.length} báo giá` },
      { label: 'Chi phí sự kiện', value: -expenseTotal, note: `${expenseRows.length} khoản chi` },
      { label: 'Chi phí nhân sự', value: -staffCost, note: staffCostNote },
      { label: 'Tạm ứng đã xác nhận (theo dõi riêng)', value: confirmedAdvance, note: `${advances.length} đề nghị; không trừ thêm vào chi phí/lãi lỗ` }
    ];

    return {
      period,
      periodLabel,
      venueFilter,
      venueLabel,
      eventStatusById,
      monthlyEvents,
      studentTotal,
      sales,
      finalizedSales,
      saleRevenueRows: finalizedSales.map(order => ({ id: order.id, date: order.date, customerName: order.customerName, amount: getOrderRevenue(order) })),
      acceptedQuotationRows: acceptedQuotations.map(quotation => ({ id: quotation.id, date: quotation.date, amount: getQuotationRevenue(quotation) })),
      returns,
      saleRevenue,
      returnedUnits,
      netSaleRevenue,
      serviceRevenueRows,
      serviceRevenue,
      serviceRevenueByEvent,
      acceptedQuotations,
      acceptedQuotationRevenue,
      quotedRevenue,
      recognizedRevenue,
      otherRevenue,
      otherRevenueRows,
      saleRevenueByEvent,
      otherRevenueByEvent,
      eventRevenueById,
      expenseRows,
      expenseTotal,
      expenseChart,
      staffEntries,
      staffRows,
      staffCost,
      staffCostByEvent,
      staffAdjustmentSummary,
      confirmedAdvance,
      advances,
      consumableRows,
      consumableCarriedSummary,
      consumableSummary,
      equipmentUsageSummary,
      damageRows,
      receipts,
      receiptUnits,
      vatInvoiceRows,
      missingInvoiceExpenses,
      eventStatusRows,
      monthlyInventorySnapshot,
      financialRows
    };
};
