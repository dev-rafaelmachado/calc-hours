// Ported from hours_app/services.py (remuneration_breakdown).

import { monthEnd, monthStart, type IsoDate } from "./dates"
import type { DayRecord } from "./days"
import { monthMetrics } from "./month"

export interface RemunerationConfig {
  valorBase: number
  valorHora: number
  valorBonus: number
  valorAuxTransporte: number
}

/** A set of rates and the first day of the month it starts to apply. */
export interface RemunerationPeriod extends RemunerationConfig {
  effectiveFrom: IsoDate
}

export const NO_RATES: RemunerationConfig = {
  valorBase: 0,
  valorHora: 0,
  valorBonus: 0,
  valorAuxTransporte: 0,
}

/**
 * The rates in force in a month: the latest period that started on or before
 * it. A month older than every period takes the earliest one, so history that
 * predates the first configuration is still valued. Null without any period.
 */
export function ratesFor(periods: RemunerationPeriod[], month: IsoDate): RemunerationPeriod | null {
  const first = monthStart(month)
  const sorted = [...periods].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1))
  return sorted.findLast((p) => p.effectiveFrom <= first) ?? sorted[0] ?? null
}

export interface RemunerationBreakdown extends RemunerationConfig {
  workedHours: number
  targetHours: number
  horasExcedentes: number
  horasFaltantes: number
  ajusteHoras: number
  presencialDays: number
  auxTransporteTotal: number
  bonusTotal: number
  totalRemuneracao: number
}

export function remunerationBreakdown(
  days: DayRecord[],
  month: IsoDate,
  config: RemunerationConfig,
  dayTargetMinutes: number,
  { bonusApplied }: { bonusApplied: boolean },
): RemunerationBreakdown {
  const metrics = monthMetrics(days, month, dayTargetMinutes)
  const { totalMinutes, targetMinutes } = metrics

  let horasExcedentes = 0
  let horasFaltantes = 0
  let ajusteHoras: number
  if (totalMinutes >= targetMinutes) {
    horasExcedentes = (totalMinutes - targetMinutes) / 60
    ajusteHoras = config.valorHora * horasExcedentes
  } else {
    horasFaltantes = (targetMinutes - totalMinutes) / 60
    ajusteHoras = -config.valorHora * horasFaltantes
  }

  const first = monthStart(month)
  const last = monthEnd(month)
  // Counts every presencial day in the month, with or without punches, like
  // the legacy rule that also counted day markers.
  const presencialDays = days.filter(
    (d) => d.date >= first && d.date <= last && !d.isHoliday && d.workMode === "presencial",
  ).length

  const auxTransporteTotal = presencialDays * config.valorAuxTransporte
  const bonusTotal = bonusApplied ? config.valorBonus : 0

  return {
    ...config,
    workedHours: totalMinutes / 60,
    targetHours: targetMinutes / 60,
    horasExcedentes,
    horasFaltantes,
    ajusteHoras,
    presencialDays,
    auxTransporteTotal,
    bonusTotal,
    totalRemuneracao: config.valorBase + ajusteHoras + bonusTotal + auxTransporteTotal,
  }
}
