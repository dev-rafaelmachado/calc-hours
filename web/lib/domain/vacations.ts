// Vacation periods. Every Monday to Friday inside a period is a paid day off,
// like a holiday: its target is zero and it never counts as missing. The days
// are laid over the stored rows when they are read and never written back, so
// a note or a work mode on the day stays as it was and removing the period
// gives the day back.

import { businessDays, diffDays, type IsoDate } from "./dates"
import type { WorkDayMeta } from "./days"
import { isNationalHoliday } from "./holidays"

export interface VacationPeriod {
  id: number
  startDate: IsoDate
  endDate: IsoDate
  note: string | null
}

/**
 * The metadata with the business days of each period turned into days off. A
 * day with punches was worked, so it stays a normal day. A day that is already
 * a holiday stays one, under the holiday's name; the target is the same.
 */
export function withVacations(
  meta: WorkDayMeta[],
  periods: VacationPeriod[],
  punchedDates: ReadonlySet<IsoDate> = new Set(),
): WorkDayMeta[] {
  if (periods.length === 0) return meta
  const byDate = new Map(meta.map((m) => [m.workDate, m]))
  for (const { startDate, endDate } of periods) {
    for (const date of businessDays(startDate, endDate)) {
      const day = byDate.get(date)
      if (punchedDates.has(date) || day?.isHoliday) continue
      byDate.set(date, {
        ...(day ?? { workDate: date, workMode: null }),
        isHoliday: true,
        vacation: { startDate, endDate },
      })
    }
  }
  return [...byDate.values()]
}

/** Calendar days in the period, and the business days it takes off the target. */
export function vacationDays(period: Pick<VacationPeriod, "startDate" | "endDate">): {
  calendar: number
  business: number
} {
  return {
    calendar: diffDays(period.endDate, period.startDate) + 1,
    business: businessDays(period.startDate, period.endDate).filter((d) => !isNationalHoliday(d)).length,
  }
}
