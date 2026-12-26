// Shared pure TypeScript types and UI option constants only.
// NO fake/demo members, trainers, classes, payments, revenue, or notifications.

export type MemberStatus = 'Active' | 'Frozen' | 'Expired' | 'Pending' | 'Rejected';

export const CLASS_TYPES = [
  'Strength',
  'Cardio',
  'HIIT',
  'Yoga',
  'Boxing',
  'Mobility',
  'CrossFit',
  'Other',
] as const;

export type ClassType = (typeof CLASS_TYPES)[number];

export const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export function getTodayDayShort(): DayOfWeek {
  const map: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[new Date().getDay()] || 'Mon';
}
