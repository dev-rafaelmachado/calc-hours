"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useState } from "react"

import { saveDayNote } from "@/app/actions"
import { followKeyLink, keysAreBusy } from "@/components/period-keys"
import { AddPunchButton, DayPunches } from "@/components/punches/day-punches"
import { DayTimeline } from "@/components/punches/day-timeline"
import { useActionToast } from "@/components/punches/use-action-toast"
import { WorkDayControls } from "@/components/punches/work-day-controls"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { addDays, type IsoDate } from "@/lib/domain/dates"
import type { WorkDayMeta } from "@/lib/domain/days"
import { isNationalHoliday, nationalHolidayName } from "@/lib/domain/holidays"
import { localMinutes, summarizeDay, type Punch } from "@/lib/domain/punches"
import { minutesToClock, minutesToHuman } from "@/lib/domain/time"
import { formatDayLong, formatDayShort } from "@/lib/format"
import { dayHref } from "@/lib/search-params"

const LAST_MINUTE = 23 * 60 + 59

/** The time a new punch most likely has: now, or an hour after the day's last one. */
function suggestedTime(punches: Punch[], isToday: boolean, now: Date, timeZone: string): string {
  if (isToday) return minutesToClock(localMinutes(now, timeZone))
  const last = punches.reduce<Punch | null>(
    (latest, p) => (latest && Date.parse(latest.punchedAt) >= Date.parse(p.punchedAt) ? latest : p),
    null,
  )
  if (!last) return "09:00"
  return minutesToClock(Math.min(localMinutes(last.punchedAt, timeZone) + 60, LAST_MINUTE))
}

/** Free text about the day, saved on its own so it never rides on another change. */
function DayNote({ date, note }: { date: IsoDate; note: string }) {
  const [value, setValue] = useState(note)
  const { pending, run } = useActionToast()
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        run(() => saveDayNote({ date, note: value }))
      }}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Label htmlFor={`note-${date}`}>Observação</Label>
        <Input
          id={`note-${date}`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={200}
          placeholder="Ex.: médico de manhã, ponte"
        />
      </div>
      <Button type="submit" variant="outline" disabled={pending || value.trim() === note}>
        Salvar observação
      </Button>
    </form>
  )
}

/** Editor for one day, opened from the `d` query parameter. */
export function DaySheet({
  date,
  closeHref,
  punches,
  meta,
  timeZone,
  today,
  serverNow,
}: {
  date: IsoDate
  closeHref: string
  punches: Punch[]
  meta: WorkDayMeta | null
  timeZone: string
  today: IsoDate
  serverNow: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const now = new Date(serverNow)
  const isToday = date === today
  const summary = summarizeDay(punches, { isToday, now })
  const isHoliday = meta?.isHoliday ?? false
  const vacation = meta?.vacation
  // Only a date that is a holiday by default needs explaining either way.
  const national = !vacation && isNationalHoliday(date) ? nationalHolidayName(date) : null
  const prevHref = dayHref(addDays(date, -1))
  const nextHref = date < today ? dayHref(addDays(date, 1)) : null

  // ← and → walk the days without closing the sheet, to fix several in a row.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // The sheet itself is the one dialog allowed; a popover on top takes the keys.
      if (keysAreBusy(event, 1)) return
      if (event.key === "ArrowLeft") followKeyLink("day-prev")
      else if (event.key === "ArrowRight") followKeyLink("day-next")
    }
    // Capture phase: the dialog stops key events from bubbling out of it.
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [])

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && pathname === "/registros") router.replace(closeHref, { scroll: false })
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <div className="mb-2 flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              nativeButton={false}
              render={
                <Link
                  href={prevHref}
                  replace
                  scroll={false}
                  data-key-link="day-prev"
                  aria-label="Dia anterior"
                  title="Dia anterior (←)"
                />
              }
            >
              <ChevronLeft />
            </Button>
            {nextHref ? (
              <Button
                variant="outline"
                size="icon-sm"
                nativeButton={false}
                render={
                  <Link
                    href={nextHref}
                    replace
                    scroll={false}
                    data-key-link="day-next"
                    aria-label="Próximo dia"
                    title="Próximo dia (→)"
                  />
                }
              >
                <ChevronRight />
              </Button>
            ) : (
              <Button variant="outline" size="icon-sm" aria-label="Próximo dia" disabled>
                <ChevronRight />
              </Button>
            )}
          </div>
          <SheetTitle>{formatDayLong(date)}</SheetTitle>
          <SheetDescription>
            {summary.intervals.length > 0
              ? `${minutesToHuman(summary.workedMinutes)} trabalhadas · ${minutesToHuman(summary.breakMinutes)} de pausa`
              : "Sem batidas"}
            {summary.status === "incomplete" && " · falta uma batida"}
          </SheetDescription>
          {vacation && (
            <p className="text-sm text-holiday">
              Férias de {formatDayShort(vacation.startDate)} a {formatDayShort(vacation.endDate)}: uma
              batida faz o dia contar como normal. O período fica em Ajustes.
            </p>
          )}
          {national && (
            <p className={isHoliday ? "text-sm text-holiday" : "text-sm text-muted-foreground"}>
              {isHoliday
                ? `Feriado nacional: ${national}`
                : punches.length > 0
                  ? `${national} com batidas: conta como dia normal`
                  : `${national} desmarcado: conta como dia normal`}
            </p>
          )}
        </SheetHeader>
        {/* Keyed by day: an open popover or a half-typed time never follows to the next day. */}
        <div key={date} className="flex flex-col gap-5 px-4 pb-6">
          {/* On vacation the day is off by the period, and saving it here would store that. */}
          {!vacation && (
            <WorkDayControls
              key={`${date}-${meta?.isHoliday}-${meta?.workMode}`}
              date={date}
              isHoliday={isHoliday}
              workMode={meta?.workMode ?? null}
              className="self-start"
            />
          )}
          <DayTimeline punches={punches} timeZone={timeZone} now={now} isToday={isToday} />
          <DayPunches date={date} punches={punches} timeZone={timeZone} isToday={isToday} now={now} />
          <AddPunchButton date={date} defaultTime={suggestedTime(punches, isToday, now, timeZone)} />
          <DayNote date={date} note={meta?.note ?? ""} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
