// Brazilian national holidays. A national holiday with no punches is a holiday
// without being marked by hand. Punching on it makes it a normal working day:
// the hours count and so does the day's target. A stored work_days row always
// wins over both, so a holiday can still be forced on or off by hand.

import { addDays, type IsoDate } from "./dates"
import type { VacationRange, WorkDayMeta, WorkMode } from "./days"

/**
 * National holidays only apply from this date on. Earlier months are closed and
 * invoiced with the holidays that were marked by hand, and must not change.
 */
export const NATIONAL_HOLIDAYS_FROM: IsoDate = "2026-12-01"

/**
 * Month-day → name. Lei 662/1949 (as rewritten by Lei 10.607/2002) lists seven
 * dates, Lei 6.802/1980 adds 12/10 and Lei 14.759/2023 adds 20/11.
 */
const FIXED: Record<string, string> = {
  "01-01": "Confraternização Universal",
  "04-21": "Tiradentes",
  "05-01": "Dia do Trabalho",
  "09-07": "Independência do Brasil",
  "10-12": "Nossa Senhora Aparecida",
  "11-02": "Finados",
  "11-15": "Proclamação da República",
  "11-20": "Consciência Negra",
  "12-25": "Natal",
}
/** 20/11 became a national holiday in 2024. */
const CONSCIENCIA_NEGRA_SINCE = 2024

/** Easter Sunday of a year (anonymous Gregorian algorithm). */
export function easterSunday(year: number): IsoDate {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

const byYear = new Map<number, Map<IsoDate, string>>()

/**
 * The national holidays of a year. Carnaval and Corpus Christi are left out on
 * purpose: they are optional days off decided by each employer or city, so they
 * stay a manual mark.
 */
export function nationalHolidays(year: number): Map<IsoDate, string> {
  let holidays = byYear.get(year)
  if (!holidays) {
    holidays = new Map(
      Object.entries(FIXED)
        .filter(([monthDay]) => monthDay !== "11-20" || year >= CONSCIENCIA_NEGRA_SINCE)
        .map(([monthDay, name]) => [`${year}-${monthDay}`, name]),
    )
    // A religious holiday under Lei 9.093/1995, observed in the whole country.
    holidays.set(addDays(easterSunday(year), -2), "Sexta-feira Santa")
    byYear.set(year, holidays)
  }
  return holidays
}

/** The name of the national holiday on this date, whatever the year. */
export function nationalHolidayName(date: IsoDate): string | null {
  return nationalHolidays(Number(date.slice(0, 4))).get(date) ?? null
}

/** What to call a day off: "Férias", the national holiday's name or "Feriado". */
export function dayOffLabel(date: IsoDate, day?: { vacation?: VacationRange | null } | null): string {
  if (day?.vacation) return "Férias"
  return nationalHolidayName(date) ?? "Feriado"
}

/** Whether the calendar makes this date a national holiday that counts by itself. */
export function isNationalHoliday(date: IsoDate): boolean {
  return date >= NATIONAL_HOLIDAYS_FROM && nationalHolidayName(date) !== null
}

/**
 * Whether the date is a holiday when nothing is stored for it: a national
 * holiday that was not worked.
 */
export function isHolidayByDefault(date: IsoDate, hasPunches: boolean): boolean {
  return !hasPunches && isNationalHoliday(date)
}

/**
 * The stored metadata plus a holiday entry for every national holiday in
 * [from, to] that has neither a row of its own nor punches.
 */
export function withNationalHolidays(
  meta: WorkDayMeta[],
  from: IsoDate,
  to: IsoDate,
  punchedDates: ReadonlySet<IsoDate> = new Set(),
): WorkDayMeta[] {
  const stored = new Set(meta.map((m) => m.workDate))
  const start = from < NATIONAL_HOLIDAYS_FROM ? NATIONAL_HOLIDAYS_FROM : from
  const added: WorkDayMeta[] = []
  for (let year = Number(start.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
    for (const date of nationalHolidays(year).keys()) {
      if (date >= start && date <= to && !stored.has(date) && !punchedDates.has(date)) {
        added.push({ workDate: date, isHoliday: true, workMode: null, automatic: true })
      }
    }
  }
  return [...meta, ...added]
}

/**
 * True when a day says nothing beyond its default, so its work_days row can be
 * deleted. Every place that writes a row decides with this one rule.
 */
export function isDefaultWorkDay(day: {
  date: IsoDate
  isHoliday: boolean
  workMode: WorkMode | null
  note?: string | null
  hasPunches: boolean
}): boolean {
  return (
    day.isHoliday === isHolidayByDefault(day.date, day.hasPunches) &&
    day.workMode === null &&
    !day.note?.trim()
  )
}
