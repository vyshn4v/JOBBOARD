import type { LeetCodeStatus, LeetCodeUrgency } from '../contracts/leetcode.js';

export function classifyLeetCodeUrgency(
  status: LeetCodeStatus,
  assignedDate: string,
  todayDate = new Date().toISOString().slice(0, 10)
): { delayDays: number; urgency: LeetCodeUrgency } {
  if (status === 'SOLVED') {
    return { delayDays: 0, urgency: 'SOLVED' };
  }

  const assignedMs = Date.parse(`${assignedDate.slice(0, 10)}T00:00:00Z`);
  const todayMs = Date.parse(`${todayDate.slice(0, 10)}T00:00:00Z`);
  const rawDays =
    Number.isFinite(assignedMs) && Number.isFinite(todayMs)
      ? Math.floor((todayMs - assignedMs) / 86_400_000)
      : 0;
  const delayDays = Math.max(0, rawDays);

  if (delayDays === 0) {
    return { delayDays: 0, urgency: 'TODAY' };
  }
  if (delayDays <= 2) {
    return { delayDays, urgency: 'DELAYED' };
  }
  return { delayDays, urgency: 'TOO_DELAYED' };
}
