import { describe, expect, it } from "vitest"

import { monthSeries } from "./analytics"
import { buildDayRecords, type WorkDayMeta } from "./days"
import {
  easterSunday,
  isDefaultWorkDay,
  isHolidayByDefault,
  isNationalHoliday,
  nationalHolidayName,
  nationalHolidays,
  NATIONAL_HOLIDAYS_FROM,
  withNationalHolidays,
} from "./holidays"
import { monthMetrics } from "./month"
import { zonedInstant, type Punch } from "./punches"
import { weekTargetMinutes } from "./week"

const CONTEXT = { today: "2026-11-30", now: new Date("2026-11-30T15:00:00Z"), timeZone: "America/Sao_Paulo" }
const records = (meta: WorkDayMeta[]) => buildDayRecords([], meta, CONTEXT)

describe("national holidays", () => {
  it("finds Easter Sunday", () => {
    expect([2024, 2025, 2026, 2027].map(easterSunday)).toEqual([
      "2024-03-31",
      "2025-04-20",
      "2026-04-05",
      "2027-03-28",
    ])
  })

  it("lists the nine fixed dates and Good Friday", () => {
    const year = nationalHolidays(2027)
    expect([...year.keys()].sort()).toEqual([
      "2027-01-01",
      "2027-03-26",
      "2027-04-21",
      "2027-05-01",
      "2027-09-07",
      "2027-10-12",
      "2027-11-02",
      "2027-11-15",
      "2027-11-20",
      "2027-12-25",
    ])
    expect(year.get("2027-03-26")).toBe("Sexta-feira Santa")
    expect(nationalHolidayName("2026-12-25")).toBe("Natal")
  })

  it("leaves out Consciência Negra before 2024, Carnaval and Corpus Christi", () => {
    expect(nationalHolidayName("2023-11-20")).toBeNull()
    expect(nationalHolidayName("2024-11-20")).toBe("Consciência Negra")
    // 2027: Carnaval on 9 February, Corpus Christi on 27 May.
    expect(nationalHolidayName("2027-02-09")).toBeNull()
    expect(nationalHolidayName("2027-05-27")).toBeNull()
  })

  it("only counts by default from the cutoff on", () => {
    expect(NATIONAL_HOLIDAYS_FROM).toBe("2026-12-01")
    expect(nationalHolidayName("2026-11-20")).toBe("Consciência Negra")
    expect(isNationalHoliday("2026-11-20")).toBe(false)
    expect(isNationalHoliday("2026-12-25")).toBe(true)
    expect(isNationalHoliday("2026-12-24")).toBe(false)
  })
})

describe("withNationalHolidays", () => {
  it("adds the holidays of the range and nothing before the cutoff", () => {
    const merged = withNationalHolidays([], "2026-01-01", "2027-01-31")
    expect(merged.map((m) => m.workDate).sort()).toEqual(["2026-12-25", "2027-01-01"])
    expect(merged.every((m) => m.isHoliday && m.workMode === null && m.automatic)).toBe(true)
  })

  it("lets a stored row win, whichever way it points", () => {
    const worked: WorkDayMeta = { workDate: "2026-12-25", isHoliday: false, workMode: "presencial" }
    const bridge: WorkDayMeta = { workDate: "2026-12-24", isHoliday: true, workMode: null }
    const merged = withNationalHolidays([worked, bridge], "2026-12-01", "2026-12-31")
    expect(merged).toEqual([worked, bridge])
  })

  it("takes Christmas off the December target and leaves November alone", () => {
    const days = records(withNationalHolidays([], "2026-11-01", "2026-12-31"))
    // December 2026 has 23 weekdays and the 25th is a Friday.
    expect(monthMetrics(days, "2026-12-01", 480).targetMinutes).toBe(22 * 480)
    // November keeps its 21 weekdays: 2, 15 and 20/11 fall before the cutoff.
    expect(monthMetrics(days, "2026-11-01", 480).targetMinutes).toBe(21 * 480)
    const holidays = new Set(days.filter((d) => d.isHoliday).map((d) => d.date))
    expect(weekTargetMinutes("2026-12-21", "2026-12-27", 480, holidays)).toBe(4 * 480)
  })

  it("gives Análise the same December target as Mês", () => {
    const days = records(withNationalHolidays([], "2026-12-01", "2026-12-31"))
    const [december] = monthSeries(days, { from: "2026-12-01", to: "2026-12-31" }, 480)
    expect(december.targetMinutes).toBe(monthMetrics(days, "2026-12-01", 480).targetMinutes)
    expect(december.targetMinutes).toBe(22 * 480)
  })

  it("counts the hours of a holiday that was unmarked and worked", () => {
    const worked: WorkDayMeta = { workDate: "2026-12-25", isHoliday: false, workMode: null }
    const days = records(withNationalHolidays([worked], "2026-12-01", "2026-12-31"))
    expect(monthMetrics(days, "2026-12-01", 480).targetMinutes).toBe(23 * 480)
  })

  it("treats a national holiday with punches as a normal working day", () => {
    const punches: Punch[] = ["13:00", "17:00"].map((time, id) => ({
      id: id + 1,
      punchedAt: zonedInstant("2026-12-25", Number(time.slice(0, 2)) * 60, CONTEXT.timeZone).toISOString(),
      workDate: "2026-12-25",
      source: "manual",
    }))
    const meta = withNationalHolidays([], "2026-12-01", "2026-12-31", new Set(["2026-12-25"]))
    expect(meta).toEqual([])
    const month = monthMetrics(buildDayRecords(punches, meta, CONTEXT), "2026-12-01", 480)
    // The four hours count, and so does the day: 23 weekdays instead of 22.
    expect(month.totalMinutes).toBe(240)
    expect(month.targetMinutes).toBe(23 * 480)
  })

  it("keeps a worked holiday a holiday when a row says so", () => {
    const marked: WorkDayMeta = { workDate: "2026-12-25", isHoliday: true, workMode: null }
    const meta = withNationalHolidays([marked], "2026-12-01", "2026-12-31", new Set(["2026-12-25"]))
    expect(meta).toEqual([marked])
  })
})

describe("isDefaultWorkDay", () => {
  const plain = { date: "2026-12-10", isHoliday: false, workMode: null, hasPunches: false }
  const christmas = { date: "2026-12-25", isHoliday: true, workMode: null, hasPunches: false }

  it("is true only when the day says nothing beyond its default", () => {
    expect(isDefaultWorkDay(plain)).toBe(true)
    expect(isDefaultWorkDay({ ...plain, note: "  " })).toBe(true)
    expect(isDefaultWorkDay({ ...plain, isHoliday: true })).toBe(false)
    expect(isDefaultWorkDay({ ...plain, workMode: "presencial" })).toBe(false)
    expect(isDefaultWorkDay({ ...plain, note: "médico" })).toBe(false)
  })

  it("keeps the row that unmarks a national holiday", () => {
    expect(isDefaultWorkDay(christmas)).toBe(true)
    expect(isDefaultWorkDay({ ...christmas, isHoliday: false })).toBe(false)
  })

  it("flips the default of a national holiday once it has punches", () => {
    expect(isHolidayByDefault("2026-12-25", false)).toBe(true)
    expect(isHolidayByDefault("2026-12-25", true)).toBe(false)
    expect(isHolidayByDefault("2026-12-24", false)).toBe(false)
    // Worked: saying "not a holiday" is the default, and marking it by hand is what needs a row.
    expect(isDefaultWorkDay({ ...christmas, isHoliday: false, hasPunches: true })).toBe(true)
    expect(isDefaultWorkDay({ ...christmas, hasPunches: true })).toBe(false)
  })

  it("treats a national date before the cutoff as an ordinary day", () => {
    const before = { date: "2026-11-20", workMode: null, hasPunches: false }
    expect(isDefaultWorkDay({ ...before, isHoliday: false })).toBe(true)
    expect(isDefaultWorkDay({ ...before, isHoliday: true })).toBe(false)
  })
})
