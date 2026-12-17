"use server"

import { refresh } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { requireUser } from "@/lib/data/auth"
import { getPunches, getSettings, getWorkDays } from "@/lib/data/repository"
import { addDays, diffDays } from "@/lib/domain/dates"
import type { WorkMode } from "@/lib/domain/days"
import { isDefaultWorkDay, isHolidayByDefault, isNationalHoliday } from "@/lib/domain/holidays"
import { formatDateBr } from "@/lib/format"
import { formatIntervals } from "@/lib/format-punches"
import { parsePunchesCsv } from "@/lib/import/csv"
import { parseSolidesTimesheet, planSolidesImport, type DayAction } from "@/lib/import/solides"
import { localDate, localMinutes, zonedInstant } from "@/lib/domain/punches"
import { minutesToClock, parseHHMM } from "@/lib/domain/time"
import { createClient } from "@/lib/supabase/server"

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string }

const UNIQUE_VIOLATION = "23505"
/** An open interval from yesterday this recent is still the same shift. */
const OVERNIGHT_WINDOW_MS = 16 * 60 * 60 * 1000

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
const clockTime = z.string().refine((value) => {
  try {
    parseHHMM(value)
    return true
  } catch {
    return false
  }
}, "Horário inválido, use HH:MM")

function fail(error: unknown, fallback: string): ActionResult {
  if (typeof error === "object" && error && "code" in error && error.code === UNIQUE_VIOLATION) {
    return { ok: false, error: "Já existe uma batida nesse horário." }
  }
  console.error(error)
  return { ok: false, error: fallback }
}

export async function signIn(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const parsed = z
    .object({ email: z.email("E-mail inválido"), password: z.string().min(1, "Informe a senha") })
    .safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) return { ok: false, error: "E-mail ou senha inválidos." }
  redirect("/")
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/login")
}

/** Records a punch at the current time on the right workday. */
export async function punchNow(): Promise<ActionResult> {
  await requireUser()
  const { timezone } = await getSettings()
  const supabase = await createClient()
  const now = new Date()
  const today = localDate(now, timezone)
  const yesterday = addDays(today, -1)

  const { data: recent, error: readError } = await supabase
    .from("punches")
    .select("work_date, punched_at")
    .in("work_date", [yesterday, today])
    .order("punched_at")
  if (readError) return fail(readError, "Não foi possível ler as batidas.")

  // A shift that started yesterday and is still open keeps yesterday's date.
  const fromYesterday = recent.filter((p) => p.work_date === yesterday)
  const fromToday = recent.filter((p) => p.work_date === today)
  const lastYesterday = fromYesterday.at(-1)
  const continuesShift =
    fromToday.length === 0 &&
    fromYesterday.length % 2 === 1 &&
    lastYesterday !== undefined &&
    now.getTime() - Date.parse(lastYesterday.punched_at) < OVERNIGHT_WINDOW_MS
  const workDate = continuesShift ? yesterday : today
  const count = continuesShift ? fromYesterday.length : fromToday.length

  const { error } = await supabase
    .from("punches")
    .insert({ punched_at: now.toISOString(), work_date: workDate, source: "manual" })
  if (error) return fail(error, "Não foi possível registrar a batida.")

  refresh()
  const kind = count % 2 === 0 ? "Entrada" : "Saída"
  return { ok: true, message: `${kind} registrada às ${minutesToClock(localMinutes(now, timezone))}` }
}

const punchInput = z.object({ date: isoDate, time: clockTime })
const punchId = z.number().int().positive()

export async function addPunch(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  await requireUser()
  const parsed = punchInput.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const { timezone } = await getSettings()
  const { date, time } = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.from("punches").insert({
    punched_at: zonedInstant(date, parseHHMM(time), timezone).toISOString(),
    work_date: date,
    source: "manual",
  })
  if (error) return fail(error, "Não foi possível adicionar a batida.")
  refresh()
  return { ok: true, message: `Batida das ${time} adicionada` }
}

export async function updatePunch(
  _: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  await requireUser()
  const parsed = punchInput
    .extend({ id: z.coerce.number().pipe(punchId) })
    .safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const { timezone } = await getSettings()
  const { id, date, time } = parsed.data

  const supabase = await createClient()
  const { error } = await supabase
    .from("punches")
    .update({ punched_at: zonedInstant(date, parseHHMM(time), timezone).toISOString() })
    .eq("id", id)
  if (error) return fail(error, "Não foi possível alterar a batida.")
  refresh()
  return { ok: true, message: `Batida alterada para ${time}` }
}

export async function deletePunch(id: number): Promise<ActionResult> {
  await requireUser()
  const parsed = punchId.safeParse(id)
  if (!parsed.success) return { ok: false, error: "Batida inválida." }
  const supabase = await createClient()
  const { error } = await supabase.from("punches").delete().eq("id", parsed.data)
  if (error) return fail(error, "Não foi possível remover a batida.")
  refresh()
  return { ok: true, message: "Batida removida" }
}

const restoreInput = z.object({
  punchedAt: z.iso.datetime({ offset: true }),
  workDate: isoDate,
  source: z.enum(["manual", "solides", "csv", "ocr", "legacy"]),
})

/** Puts back a punch that was just removed: the "Desfazer" of the removal toast. */
export async function restorePunch(input: z.input<typeof restoreInput>): Promise<ActionResult> {
  await requireUser()
  const parsed = restoreInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: "Batida inválida." }
  const { punchedAt, workDate, source } = parsed.data
  const { timezone } = await getSettings()
  // A punch sits on its own calendar day or, past midnight, on the day before.
  const instantDate = localDate(punchedAt, timezone)
  if (instantDate !== workDate && instantDate !== addDays(workDate, 1)) {
    return { ok: false, error: "Batida inválida." }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("punches")
    .insert({ punched_at: punchedAt, work_date: workDate, source })
  if (error) return fail(error, "Não foi possível desfazer a remoção.")
  refresh()
  return { ok: true, message: "Batida restaurada" }
}

/**
 * Whether the day has punches. Only a national holiday needs the answer, to
 * know if it is a holiday by default, so other days skip the query.
 */
async function dayHasPunches(
  supabase: Awaited<ReturnType<typeof createClient>>,
  date: string,
): Promise<boolean> {
  if (!isNationalHoliday(date)) return false
  const { count, error } = await supabase
    .from("punches")
    .select("id", { count: "exact", head: true })
    .eq("work_date", date)
  if (error) throw error
  return (count ?? 0) > 0
}

const workDayInput = z.object({
  date: isoDate,
  isHoliday: z.boolean(),
  workMode: z.enum(["home_office", "presencial"]).nullable(),
})

export async function saveWorkDay(input: z.input<typeof workDayInput>): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = workDayInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const { date, isHoliday, workMode } = parsed.data

  const supabase = await createClient()
  const { data: stored, error: readError } = await supabase
    .from("work_days")
    .select("note")
    .eq("work_date", date)
    .maybeSingle()
  if (readError) return fail(readError, "Não foi possível salvar o dia.")
  const hasPunches = await dayHasPunches(supabase, date)

  // The note is left out of the upsert, so the stored one stays as it is.
  const { error } = isDefaultWorkDay({ date, isHoliday, workMode, note: stored?.note, hasPunches })
    ? await supabase.from("work_days").delete().eq("work_date", date)
    : await supabase.from("work_days").upsert({
        user_id: user.id,
        work_date: date,
        is_holiday: isHoliday,
        work_mode: workMode,
        updated_at: new Date().toISOString(),
      })
  if (error) return fail(error, "Não foi possível salvar o dia.")
  refresh()
  return { ok: true, message: "Dia atualizado" }
}

const dayNoteInput = z.object({
  date: isoDate,
  note: z.string().trim().max(200, "Observação longa demais (máx. 200 caracteres)"),
})

/** Free text about a day; an empty note clears it. */
export async function saveDayNote(input: z.input<typeof dayNoteInput>): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = dayNoteInput.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const { date, note } = parsed.data

  const supabase = await createClient()
  const { data: stored, error: readError } = await supabase
    .from("work_days")
    .select("is_holiday, work_mode")
    .eq("work_date", date)
    .maybeSingle()
  if (readError) return fail(readError, "Não foi possível salvar a observação.")

  // A day without a row follows the calendar: writing one must not change
  // whether it is a holiday.
  const hasPunches = await dayHasPunches(supabase, date)
  const day = {
    date,
    isHoliday: stored?.is_holiday ?? isHolidayByDefault(date, hasPunches),
    workMode: (stored?.work_mode ?? null) as WorkMode | null,
    note,
    hasPunches,
  }
  const { error } = isDefaultWorkDay(day)
    ? await supabase.from("work_days").delete().eq("work_date", date)
    : await supabase.from("work_days").upsert({
        user_id: user.id,
        work_date: date,
        is_holiday: day.isHoliday,
        work_mode: day.workMode,
        note: note || null,
        updated_at: new Date().toISOString(),
      })
  if (error) return fail(error, "Não foi possível salvar a observação.")
  refresh()
  return { ok: true, message: note ? "Observação salva" : "Observação removida" }
}

const MAX_CSV_BYTES = 1_000_000

export async function importCsv(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const user = await requireUser()
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Escolha um arquivo CSV." }
  if (file.size > MAX_CSV_BYTES) return { ok: false, error: "Arquivo grande demais (máx. 1 MB)." }
  const referenceMonday = isoDate.safeParse(formData.get("referenceMonday"))

  const { punches, skippedRows } = parsePunchesCsv(
    await file.text(),
    referenceMonday.success ? referenceMonday.data : undefined,
  )
  if (punches.length === 0) {
    return { ok: false, error: "Nenhuma batida reconhecida. Confira as colunas do arquivo." }
  }

  const { timezone } = await getSettings()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("punches")
    .upsert(
      punches.map((p) => ({
        user_id: user.id,
        punched_at: zonedInstant(p.date, p.minutes, timezone).toISOString(),
        work_date: p.date,
        source: "csv",
      })),
      { onConflict: "user_id,punched_at", ignoreDuplicates: true },
    )
    .select("id")
  if (error) return fail(error, "Não foi possível importar o arquivo.")

  refresh()
  const inserted = data.length
  const ignored = punches.length - inserted
  const parts = [`${inserted} batida(s) importada(s)`]
  if (ignored > 0) parts.push(`${ignored} já existiam`)
  if (skippedRows > 0) parts.push(`${skippedRows} linha(s) ignorada(s)`)
  return { ok: true, message: parts.join(" · ") }
}

const MAX_SOLIDES_CHARS = 500_000
const solidesText = z.string("Texto inválido.").max(MAX_SOLIDES_CHARS, "Texto grande demais.")

async function buildSolidesPlan(text: string) {
  const days = parseSolidesTimesheet(text)
  if (days.length === 0) return null
  const dates = days.map((d) => d.date).sort()
  const { timezone } = await getSettings()
  const [punches, meta] = await Promise.all([getPunches(dates[0], dates.at(-1)), getWorkDays()])
  const today = localDate(new Date(), timezone)
  return { plans: planSolidesImport(days, punches, meta, { today, timeZone: timezone }), timezone }
}

export interface SolidesPreviewDay {
  date: string
  action: DayAction
  imported: string
  current: string
  importedMinutes: number
  isHoliday: boolean
  workMode: WorkMode | null
  editedCount: number
  warnings: string[]
}

export type SolidesPreview = { ok: true; days: SolidesPreviewDay[] } | { ok: false; error: string }

const SOLIDES_EMPTY =
  "Nenhum dia reconhecido. Copie a tabela da Apropriação de horas a partir da linha com a data."

/** Read-only: what importing the pasted text would change, day by day. */
export async function previewSolidesImport(text: string): Promise<SolidesPreview> {
  await requireUser()
  const parsed = solidesText.safeParse(text)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const built = await buildSolidesPlan(parsed.data)
  if (!built) return { ok: false, error: SOLIDES_EMPTY }
  const clock = (m: number) => minutesToClock(m)
  return {
    ok: true,
    days: built.plans.map((plan) => ({
      date: plan.date,
      action: plan.action,
      imported: plan.imported.intervals
        .map((i) => `${clock(i.start)}–${i.end === null ? "…" : clock(i.end)}`)
        .join(" · "),
      current: formatIntervals(plan.existing, built.timezone),
      importedMinutes: plan.imported.intervals.reduce(
        (sum, i) => sum + (i.end === null ? 0 : (i.end - i.start + 1440) % 1440),
        0,
      ),
      isHoliday: plan.imported.isHoliday,
      workMode: plan.imported.workMode,
      editedCount: plan.imported.intervals.filter((i) => i.edited).length,
      warnings: plan.imported.warnings,
    })),
  }
}

export async function applySolidesImport(text: string): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = solidesText.safeParse(text)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const built = await buildSolidesPlan(parsed.data)
  if (!built) return { ok: false, error: SOLIDES_EMPTY }
  const { plans } = built
  const supabase = await createClient()

  // Insert before deleting, so a failure never leaves a day empty.
  const inserts = plans.flatMap((p) => p.insert)
  if (inserts.length > 0) {
    const { error } = await supabase.from("punches").upsert(
      inserts.map((i) => ({
        user_id: user.id,
        punched_at: i.punchedAt,
        work_date: i.workDate,
        source: "solides",
      })),
      { onConflict: "user_id,punched_at", ignoreDuplicates: true },
    )
    if (error) return fail(error, "Não foi possível gravar as batidas da Sólides.")
  }
  const deleteIds = plans.flatMap((p) => p.deleteIds)
  if (deleteIds.length > 0) {
    const { error } = await supabase.from("punches").delete().in("id", deleteIds)
    if (error) return fail(error, "As batidas novas entraram, mas não foi possível remover as antigas.")
  }
  const relabelIds = plans.flatMap((p) => p.relabelIds)
  if (relabelIds.length > 0) {
    // Only the "Sólides" badge depends on this, so a failure is logged, not fatal.
    const { error } = await supabase.from("punches").update({ source: "solides" }).in("id", relabelIds)
    if (error) console.error("relabel solides punches", error)
  }
  const metas = plans.flatMap((p) => (p.meta ? [p.meta] : []))
  if (metas.length > 0) {
    const { error } = await supabase.from("work_days").upsert(
      metas.map((m) => ({
        user_id: user.id,
        work_date: m.workDate,
        is_holiday: m.isHoliday,
        work_mode: m.workMode,
        updated_at: new Date().toISOString(),
      })),
    )
    if (error) return fail(error, "As batidas entraram, mas não foi possível marcar feriados e modos.")
  }

  refresh()
  const count = (action: DayAction) => plans.filter((p) => p.action === action).length
  const parts = [`${count("new") + count("replace") + count("merge")} dia(s) atualizados`]
  if (count("same") > 0) parts.push(`${count("same")} já estavam iguais`)
  const holidays = metas.filter((m) => m.isHoliday).length
  if (holidays > 0) parts.push(`${holidays} feriado(s) marcado(s)`)
  return { ok: true, message: parts.join(" · ") }
}

const money = z.coerce.number().min(0, "Valores não podem ser negativos")

export async function saveSettings(
  _: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = z
    .object({
      dayTargetHours: z.coerce.number().min(0).max(24),
      pixKey: z.string().trim().max(200),
    })
    .safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const s = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.from("user_settings").upsert({
    user_id: user.id,
    day_target_minutes: Math.round(s.dayTargetHours * 60),
    pix_key: s.pixKey || null,
    updated_at: new Date().toISOString(),
  })
  if (error) return fail(error, "Não foi possível salvar as configurações.")
  refresh()
  return { ok: true, message: "Configurações salvas" }
}

const periodMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido")

/** Creates the rates that apply from a month on, or rewrites the ones of that month. */
export async function saveRemunerationPeriod(
  _: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = z
    .object({
      effectiveMonth: periodMonth,
      valorBase: money,
      valorHora: money,
      valorBonus: money,
      valorAuxTransporte: money,
    })
    .safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const p = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.from("remuneration_periods").upsert({
    user_id: user.id,
    effective_from: `${p.effectiveMonth}-01`,
    valor_base: p.valorBase,
    valor_hora: p.valorHora,
    valor_bonus: p.valorBonus,
    valor_aux_transporte: p.valorAuxTransporte,
    updated_at: new Date().toISOString(),
  })
  if (error) return fail(error, "Não foi possível salvar a remuneração.")
  refresh()
  return { ok: true, message: "Remuneração salva" }
}

export async function deleteRemunerationPeriod(effectiveFrom: string): Promise<ActionResult> {
  await requireUser()
  const parsed = isoDate.safeParse(effectiveFrom)
  if (!parsed.success) return { ok: false, error: "Vigência inválida." }
  const supabase = await createClient()
  const { error } = await supabase
    .from("remuneration_periods")
    .delete()
    .eq("effective_from", parsed.data)
  if (error) return fail(error, "Não foi possível remover a vigência.")
  refresh()
  return { ok: true, message: "Vigência removida" }
}

/** Longer than this is almost surely a typo in the year. */
const MAX_VACATION_DAYS = 366

/** Adds a vacation period; one that overlaps another is refused. */
export async function saveVacationPeriod(
  _: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser()
  const parsed = z
    .object({
      startDate: isoDate,
      endDate: isoDate,
      note: z.string().trim().max(200, "Observação longa demais (máx. 200 caracteres)").default(""),
    })
    .refine((v) => v.endDate >= v.startDate, "O fim tem que ser no dia do início ou depois.")
    .refine(
      (v) => diffDays(v.endDate, v.startDate) < MAX_VACATION_DAYS,
      "Período longo demais (máx. 1 ano). Confira o ano das datas.",
    )
    .safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const { startDate, endDate, note } = parsed.data

  const supabase = await createClient()
  const { data: overlap, error: readError } = await supabase
    .from("vacation_periods")
    .select("start_date, end_date")
    .lte("start_date", endDate)
    .gte("end_date", startDate)
    .limit(1)
    .maybeSingle()
  if (readError) return fail(readError, "Não foi possível salvar as férias.")
  if (overlap) {
    return {
      ok: false,
      error: `Já há férias de ${formatDateBr(overlap.start_date)} a ${formatDateBr(overlap.end_date)} nesse período.`,
    }
  }

  const { error } = await supabase
    .from("vacation_periods")
    .insert({ user_id: user.id, start_date: startDate, end_date: endDate, note: note || null })
  if (error) return fail(error, "Não foi possível salvar as férias.")
  refresh()
  return { ok: true, message: `Férias de ${formatDateBr(startDate)} a ${formatDateBr(endDate)} salvas` }
}

export async function deleteVacationPeriod(id: number): Promise<ActionResult> {
  await requireUser()
  const parsed = z.number().int().positive().safeParse(id)
  if (!parsed.success) return { ok: false, error: "Férias inválidas." }
  const supabase = await createClient()
  const { error } = await supabase.from("vacation_periods").delete().eq("id", parsed.data)
  if (error) return fail(error, "Não foi possível remover as férias.")
  refresh()
  return { ok: true, message: "Férias removidas" }
}
