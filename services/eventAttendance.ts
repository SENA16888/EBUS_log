import { Event } from '../types';

// The operation count can be revised after the event's initial estimate.
// Do not add program counts: the same students may attend several programs.
export const getEventStudentCount = (event: Event) => {
  const value = event.houseOperation?.studentCount
    ?? event.studentCount
    ?? event.eventProfile?.attendanceMax
    ?? event.eventProfile?.attendanceMin;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
};
