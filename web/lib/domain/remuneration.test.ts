import { describe, expect, it } from "vitest"

import { buildDayRecords } from "./days"
import { zonedInstant, type Punch } from "./punches"
import { ratesFor, remunerationBreakdown, type RemunerationPeriod } from "./remuneration"
import { parseHHMM } from "./time"

const TZ = "America/Sao_Paulo"
const period = (effectiveFrom: string, valorHora: number): RemunerationPeriod => ({
  effectiveFrom,
  valorBase: 5000,
  valorHora,
  valorBonus: 300,
  valorAuxTransporte: 18,
})

describe("ratesFor", () => {
  const periods = [period("2026-10-01", 50), period("2000-01-01", 40), period("2027-01-01", 60)]

  it("takes the latest period that started on or before the month", () => {
    expect(ratesFor(periods, "2026-09-01")?.valorHora).toBe(40)
    expect(ratesFor(periods, "2026-10-01")?.valorHora).toBe(50)
    expect(ratesFor(periods, "2026-12-15")?.valorHora).toBe(50)
    expect(ratesFor(periods, "2027-01-01")?.valorHora).toBe(60)
  })

  it("values a month older than every period at the earliest one", () => {
    expect(ratesFor([period("2026-10-01", 50)], "2026-03-01")?.valorHora).toBe(50)
  })

  it("is null when nothing was configured", () => {
    expect(ratesFor([], "2026-10-01")).toBeNull()
  })

  it("pays the same hours differently on each side of a change", () => {
    // One 9h day in each month: the hours missing against the target are the
    // same share of a different rate.
    let id = 0
    const day = (date: string): Punch[] =>
      ["08:00", "17:00"].map((time) => ({
        id: ++id,
        punchedAt: zonedInstant(date, parseHHMM(time), TZ).toISOString(),
        workDate: date,
        source: "manual",
      }))
    const days = buildDayRecords([...day("2026-09-01"), ...day("2026-10-01")], [], {
      today: "2026-11-30",
      now: new Date("2026-11-30T15:00:00Z"),
      timeZone: TZ,
    })
    const pay = (month: string) =>
      remunerationBreakdown(days, month, ratesFor(periods, month)!, 480, { bonusApplied: false })
    const september = pay("2026-09-01")
    const october = pay("2026-10-01")
    // Both months have 22 weekdays, so the same 167 hours are missing.
    expect(september.horasFaltantes).toBe(october.horasFaltantes)
    expect(september.ajusteHoras).toBe(-40 * september.horasFaltantes)
    expect(october.ajusteHoras).toBe(-50 * october.horasFaltantes)
  })
})
