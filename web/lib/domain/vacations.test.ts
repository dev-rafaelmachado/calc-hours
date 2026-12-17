import { describe, expect, it } from "vitest"

import { monthSeries } from "./analytics"
import { businessDays } from "./dates"
import { buildDayRecords, type WorkDayMeta } from "./days"
import { dayOffLabel, withNationalHolidays } from "./holidays"
import { monthMetrics } from "./month"
import { zonedInstant, type Punch } from "./punches"
import { remunerationBreakdown } from "./remuneration"
import { parseHHMM } from "./time"
import { vacationDays, withVacations, type VacationPeriod } from "./vacations"

const CONTEXT = { today: "2027-02-15", now: new Date("2027-02-15T15:00:00Z"), timeZone: "America/Sao_Paulo" }
const vacation = (startDate: string, endDate: string): VacationPeriod => ({ id: 1, startDate, endDate, note: null })
// Monday 4 to Friday 15 January 2027: ten business days.
const JANUARY = vacation("2027-01-04", "2027-01-15")

let nextId = 0
const worked = (date: string, times = ["09:00", "13:00", "14:00", "18:00"]): Punch[] =>
  times.map((time) => ({
    id: ++nextId,
    punchedAt: zonedInstant(date, parseHHMM(time), CONTEXT.timeZone).toISOString(),
    workDate: date,
    source: "manual",
  }))

describe("withVacations", () => {
  it("turns only the business days of the period into days off", () => {
    const meta = withVacations([], [JANUARY])
    expect(meta.map((m) => m.workDate).sort()).toEqual(businessDays("2027-01-04", "2027-01-15"))
    expect(meta).toHaveLength(10)
    expect(meta.every((m) => m.isHoliday && m.vacation?.endDate === "2027-01-15")).toBe(true)
  })

  it("crosses the turn of the month and leaves a national holiday a holiday", () => {
    const meta = withVacations(withNationalHolidays([], "2026-12-01", "2027-01-31"), [
      vacation("2026-12-28", "2027-01-08"),
    ])
    const days = buildDayRecords([], meta, CONTEXT)
    const newYear = days.find((d) => d.date === "2027-01-01")!
    expect(newYear).toMatchObject({ isHoliday: true, vacation: null })
    expect(dayOffLabel(newYear.date, newYear)).toBe("Confraternização Universal")
    const off = days.filter((d) => d.vacation)
    expect(off.map((d) => d.date)).toEqual([
      ...businessDays("2026-12-28", "2026-12-31"),
      ...businessDays("2027-01-04", "2027-01-08"),
    ])
    expect(dayOffLabel(off[0].date, off[0])).toBe("Férias")
  })

  it("leaves a day with punches a normal working day", () => {
    const punches = worked("2027-01-06")
    const meta = withVacations([], [JANUARY], new Set(["2027-01-06"]))
    expect(meta.map((m) => m.workDate)).not.toContain("2027-01-06")
    const month = monthMetrics(buildDayRecords(punches, meta, CONTEXT), "2027-01-01", 480)
    // 21 weekdays (no national holidays here) less the nine vacation days left:
    // the worked day is back in the target.
    expect(month.targetMinutes).toBe(12 * 480)
    expect(month.totalMinutes).toBe(480)
  })

  it("keeps a stored note and work mode under the vacation", () => {
    const note: WorkDayMeta = { workDate: "2027-01-05", isHoliday: false, workMode: null, note: "viagem" }
    // What a Sólides paste that only fills the mode leaves behind.
    const mode: WorkDayMeta = { workDate: "2027-01-07", isHoliday: false, workMode: "presencial" }
    const days = buildDayRecords([], withVacations([note, mode], [JANUARY]), CONTEXT)
    expect(days.find((d) => d.date === "2027-01-05")).toMatchObject({ isHoliday: true, note: "viagem" })
    expect(days.find((d) => d.date === "2027-01-07")).toMatchObject({
      isHoliday: true,
      workMode: "presencial",
      vacation: { startDate: "2027-01-04", endDate: "2027-01-15" },
    })
    // Without the period, the stored row is an ordinary business day again.
    const [plain] = buildDayRecords([], withVacations([mode], []), CONTEXT)
    expect(plain).toMatchObject({ isHoliday: false, vacation: null })
  })
})

describe("a month with vacation", () => {
  // January 2027 has 21 weekdays and the 1st is a holiday: 20 days, 10 of them on vacation.
  const others = businessDays("2027-01-18", "2027-01-29")
  const meta = withVacations(withNationalHolidays([], "2027-01-01", "2027-01-31"), [JANUARY])
  const days = buildDayRecords(others.flatMap((d) => worked(d)), meta, CONTEXT)

  it("takes the vacation days off the target", () => {
    const month = monthMetrics(days, "2027-01-01", 480)
    expect(month.targetMinutes).toBe(10 * 480)
    expect(month.remainingMinutes).toBe(0)
  })

  it("pays the base in full", () => {
    const rates = { valorBase: 5000, valorHora: 40, valorBonus: 0, valorAuxTransporte: 0 }
    const pay = remunerationBreakdown(days, "2027-01-01", rates, 480, { bonusApplied: false })
    expect(pay.horasFaltantes).toBe(0)
    expect(pay.totalRemuneracao).toBe(5000)
  })

  it("gives Análise the same target as Mês", () => {
    const [january] = monthSeries(days, { from: "2027-01-01", to: "2027-01-31" }, 480)
    expect(january.targetMinutes).toBe(monthMetrics(days, "2027-01-01", 480).targetMinutes)
  })
})

describe("vacationDays", () => {
  it("counts calendar days and the business days off the target", () => {
    expect(vacationDays(JANUARY)).toEqual({ calendar: 12, business: 10 })
    // New Year's Day is a holiday anyway.
    expect(vacationDays(vacation("2026-12-28", "2027-01-08"))).toEqual({ calendar: 12, business: 9 })
  })
})
