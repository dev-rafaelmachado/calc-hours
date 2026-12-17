"use client"

import { Coffee, Hourglass, Play, Square, TrendingUp, TriangleAlert, Wallet } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useOptimistic, useRef, useState } from "react"
import { toast } from "sonner"

import { punchNow } from "@/app/actions"
import { KpiCard } from "@/components/kpi-card"
import { AddPunchButton, DayPunches } from "@/components/punches/day-punches"
import { DayTimeline } from "@/components/punches/day-timeline"
import { useActionToast } from "@/components/punches/use-action-toast"
import { WorkDayControls } from "@/components/punches/work-day-controls"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { addDays, weekStart, WEEKDAY_SHORT, type IsoDate } from "@/lib/domain/dates"
import { buildDayRecords, type DayRecord, type WorkDayMeta } from "@/lib/domain/days"
import { todayProjection } from "@/lib/domain/forecast"
import { nationalHolidayName } from "@/lib/domain/holidays"
import { localDate, localMinutes, summarizeDay, type Punch } from "@/lib/domain/punches"
import { minutesToClock, minutesToHuman } from "@/lib/domain/time"
import { currentWeekSummary } from "@/lib/domain/week"
import { formatDayLong, formatDayShort } from "@/lib/format"
import { dayHref } from "@/lib/search-params"
import { cn } from "@/lib/utils"

/** How long the app may sit in the background before its data counts as stale. */
const STALE_AFTER_MS = 5 * 60_000
/** An open interval this long earns a nudge to take a break. */
const LONG_STRETCH_MINUTES = 6 * 60

function useNow(serverNow: string, fast: boolean) {
  const [now, setNow] = useState(() => new Date(serverNow))
  useEffect(() => {
    const tick = () => setNow(new Date())
    const id = setInterval(tick, fast ? 1000 : 30_000)
    // Timers are throttled in the background: catch up as soon as we are back.
    document.addEventListener("visibilitychange", tick)
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", tick)
    }
  }, [fast])
  return now
}

/**
 * Reloads the server data when it went stale under an open page: the app came
 * back after a while in the background (punches may have changed on another
 * device) or the day rolled over, which leaves `today` pointing at yesterday.
 */
function useFreshWorkspace(today: IsoDate, clientToday: IsoDate) {
  const router = useRouter()
  const refreshedFor = useRef<IsoDate | null>(null)
  useEffect(() => {
    if (clientToday === today || refreshedFor.current === clientToday) return
    refreshedFor.current = clientToday
    router.refresh()
  }, [clientToday, today, router])
  useEffect(() => {
    let hiddenAt: number | null = null
    const onChange = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now()
      else if (hiddenAt !== null && Date.now() - hiddenAt > STALE_AFTER_MS) router.refresh()
    }
    document.addEventListener("visibilitychange", onChange)
    return () => document.removeEventListener("visibilitychange", onChange)
  }, [router])
}

const TITLE_CLOCK = /^\d{2}:\d{2} · /

/**
 * Puts the running clock in the tab title, so it shows while working elsewhere.
 * Checked on every tick because the page title itself arrives with the stream
 * and would otherwise overwrite a prefix set too early.
 */
function useTitleClock(clock: string | null, tick: number) {
  useEffect(() => {
    const base = document.title.replace(TITLE_CLOCK, "")
    const wanted = clock ? `${clock} · ${base}` : base
    if (document.title !== wanted) document.title = wanted
  }, [clock, tick])
  useEffect(
    () => () => {
      document.title = document.title.replace(TITLE_CLOCK, "")
    },
    [],
  )
}

/**
 * Marks the moment the day's target is met while the page is open: one toast
 * and one sweep over the progress bar, never again that day.
 */
function useGoalCelebration(goalMet: boolean, today: IsoDate) {
  const shine = useRef<HTMLSpanElement>(null)
  const wasBelow = useRef(!goalMet)
  useEffect(() => {
    if (!goalMet) {
      wasBelow.current = true
      return
    }
    if (!wasBelow.current) return
    wasBelow.current = false
    const key = `hours-commander:goal:${today}`
    if (localStorage.getItem(key)) return
    localStorage.setItem(key, "1")
    toast.success("Meta do dia batida", { description: "O que vier agora é hora extra." })
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    shine.current?.animate(
      [
        { transform: "translateX(-100%)", opacity: 1 },
        { transform: "translateX(300%)", opacity: 1 },
      ],
      { duration: 900, easing: "ease-out" },
    )
  }, [goalMet, today])
  return shine
}

/** Worked time including seconds, for the live clock. */
function workedSeconds(punches: Punch[], now: Date): number {
  const sorted = [...punches].sort((a, b) => Date.parse(a.punchedAt) - Date.parse(b.punchedAt))
  let ms = 0
  for (let i = 0; i < sorted.length; i += 2) {
    const start = Date.parse(sorted[i].punchedAt)
    const end = sorted[i + 1] ? Date.parse(sorted[i + 1].punchedAt) : now.getTime()
    ms += Math.max(end - start, 0)
  }
  return Math.floor(ms / 1000)
}

const clockWithSeconds = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":")

export function TodayDashboard({
  today,
  serverNow,
  timeZone,
  dayTargetMinutes,
  todayPunches: serverPunches,
  todayMeta,
  history,
}: {
  today: IsoDate
  serverNow: string
  timeZone: string
  dayTargetMinutes: number
  todayPunches: Punch[]
  todayMeta: WorkDayMeta | null
  history: DayRecord[]
}) {
  // The punch shows up before the server answers and is dropped if it fails.
  const [todayPunches, addOptimisticPunch] = useOptimistic(
    serverPunches,
    (punches, punchedAt: string): Punch[] => [
      ...punches,
      { id: -1, punchedAt, workDate: today, source: "manual" },
    ],
  )
  const working = todayPunches.length % 2 === 1
  const now = useNow(serverNow, working)
  useFreshWorkspace(today, localDate(now, timeZone))
  const { pending, run } = useActionToast()
  const [punchCount, setPunchCount] = useState(0)

  // With an interval left open yesterday the server may file the first punch of
  // the day under yesterday (overnight shift), so there is nothing to predict.
  const yesterdayOpen =
    history.find((d) => d.date === addDays(today, -1))?.status === "incomplete"
  const predictable = serverPunches.length > 0 || !yesterdayOpen
  const punch = () => {
    navigator.vibrate?.(15)
    setPunchCount((count) => count + 1)
    run(async () => {
      if (predictable) addOptimisticPunch(new Date().toISOString())
      return punchNow()
    })
  }

  const [todayRecord] = buildDayRecords(todayPunches, todayMeta ? [todayMeta] : [], {
    today,
    now,
    timeZone,
  })
  const days = todayRecord ? [...history, todayRecord] : history
  const summary = summarizeDay(todayPunches, { isToday: true, now })
  const nowMinutes = localMinutes(now, timeZone)
  const projection = todayProjection(days, today, nowMinutes, dayTargetMinutes)
  const week = currentWeekSummary(days, today, dayTargetMinutes)
  const details = projection.forecast.details
  const isHoliday = todayMeta?.isHoliday ?? false

  const seconds = workedSeconds(todayPunches, now)
  const progress =
    projection.suggestedMinutes > 0
      ? Math.min((summary.workedMinutes / projection.suggestedMinutes) * 100, 100)
      : 100
  const lastInterval = summary.intervals.at(-1)
  const sortedPunches = [...todayPunches].sort(
    (a, b) => Date.parse(a.punchedAt) - Date.parse(b.punchedAt),
  )
  const lastPunch = sortedPunches.at(-1)
  const pendingDays = history.filter((d) => d.status === "incomplete").slice(-5).reverse()
  const stretchMinutes =
    summary.status === "working" && lastInterval
      ? Math.floor((now.getTime() - Date.parse(lastInterval.start)) / 60_000)
      : 0
  const goalMet = !isHoliday && summary.workedMinutes > 0 && projection.remainingMinutes <= 0
  const shine = useGoalCelebration(goalMet, today)
  useTitleClock(working ? clockWithSeconds(seconds).slice(0, 5) : null, seconds)

  let statusText = "Ainda sem batidas hoje"
  if (todayMeta?.vacation)
    statusText = `Férias até ${formatDayShort(todayMeta.vacation.endDate)}: folga, a menos que você bata ponto`
  else if (isHoliday)
    statusText = todayMeta?.automatic
      ? `${nationalHolidayName(today)}: feriado, a menos que você bata ponto`
      : `${nationalHolidayName(today) ?? "Feriado"}: horas de hoje não contam na meta`
  else if (summary.status === "working" && lastInterval)
    statusText = `Trabalhando desde ${minutesToClock(localMinutes(lastInterval.start, timeZone))}`
  else if (summary.status === "out" && lastPunch)
    statusText = `Fora desde ${minutesToClock(localMinutes(lastPunch.punchedAt, timeZone))}`

  return (
    <div className="flex flex-col gap-6">
      <Card className="relative overflow-visible">
        {punchCount > 0 && (
          <span
            key={punchCount}
            aria-hidden
            className="pointer-events-none absolute inset-0 animate-[punch-ring_700ms_ease-out] rounded-[inherit]"
          />
        )}
        <CardHeader className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-2xl font-semibold tracking-tight">Hoje</CardTitle>
            <CardDescription>{formatDayLong(today)}</CardDescription>
          </div>
          {/* On vacation the day is off by the period, and saving it here would store that. */}
          {!todayMeta?.vacation && (
            <WorkDayControls
              date={today}
              isHoliday={isHoliday}
              workMode={todayMeta?.workMode ?? null}
            />
          )}
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-[1fr_16rem] md:items-end">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <span
                className={cn(
                  "size-2 rounded-full bg-muted-foreground/40",
                  summary.status === "working" && "animate-pulse bg-working",
                  summary.status === "out" && "bg-break",
                  isHoliday && "bg-holiday",
                )}
              />
              {statusText}
            </div>
            {stretchMinutes >= LONG_STRETCH_MINUTES && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-pending">
                <Coffee className="size-3.5" />
                Há {minutesToHuman(stretchMinutes)} sem pausa
              </p>
            )}
            <div className="font-mono text-5xl font-semibold tracking-tight tabular sm:text-6xl">
              {clockWithSeconds(seconds)}
            </div>
            <p className="text-sm text-muted-foreground">
              de <strong className="text-foreground">{minutesToHuman(projection.suggestedMinutes)}</strong>{" "}
              previstas hoje ·{" "}
              {projection.remainingMinutes > 0 ? (
                <>
                  faltam{" "}
                  <strong className="text-foreground">
                    {minutesToHuman(projection.remainingMinutes)}
                  </strong>
                </>
              ) : (
                <span className="text-working">meta do dia batida</span>
              )}
            </p>
            <div className="relative overflow-hidden rounded-full">
              <Progress
                value={progress}
                aria-label="Progresso da meta de hoje"
                className={cn(
                  "[&_[data-slot=progress-track]]:h-2",
                  goalMet && "[&_[data-slot=progress-indicator]]:bg-working",
                )}
              />
              <span
                ref={shine}
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-linear-to-r from-transparent via-white/70 to-transparent opacity-0"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Button
              size="lg"
              className="h-14 text-base transition-transform active:scale-[0.98]"
              variant={summary.nextPunch === "out" ? "secondary" : "default"}
              disabled={pending}
              onClick={punch}
            >
              {summary.nextPunch === "in" ? (
                <Play key="in" className="animate-in duration-200 zoom-in-50 fade-in" />
              ) : (
                <Square key="out" className="animate-in duration-200 zoom-in-50 fade-in" />
              )}
              {summary.nextPunch === "in" ? "Registrar entrada" : "Registrar saída"}
            </Button>
            <div className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-sm">
              <span className="text-muted-foreground">
                {summary.status === "out" ? "Se voltar agora, sai às" : "Saída prevista"}
              </span>
              <span className="font-mono font-semibold tabular">
                {projection.expectedEndMinutes === null
                  ? "—"
                  : minutesToClock(projection.expectedEndMinutes)}
                {projection.expectedEndMinutes !== null && projection.expectedEndMinutes >= 1440 && (
                  <span className="ml-1 font-sans text-xs font-medium text-pending">+1 dia</span>
                )}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Semana"
          icon={TrendingUp}
          value={minutesToHuman(projection.weekWorkedMinutes)}
          hint={`de ${minutesToHuman(week.targetMinutes)} · ${Math.round(
            week.targetMinutes > 0 ? (projection.weekWorkedMinutes / week.targetMinutes) * 100 : 100,
          )}%`}
        />
        <KpiCard
          label="Falta na semana"
          icon={Hourglass}
          value={minutesToHuman(projection.weekMissingMinutes)}
          hint={
            details.previousWeeksDebt > 0
              ? `inclui ${minutesToHuman(details.previousWeeksDebt)} a compensar do mês`
              : "sem compensação pendente"
          }
        />
        <KpiCard
          label="Projeção da semana"
          icon={Wallet}
          value={minutesToHuman(details.projectedWeekTotal)}
          hint="seguindo o plano dos próximos dias"
        />
        <KpiCard
          label="Pausas hoje"
          icon={Coffee}
          value={minutesToHuman(summary.breakMinutes)}
          hint={`${summary.intervals.length} ${summary.intervals.length === 1 ? "período" : "períodos"} de trabalho`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Batidas de hoje</CardTitle>
            <AddPunchButton date={today} defaultTime={minutesToClock(nowMinutes)} />
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <DayTimeline punches={todayPunches} timeZone={timeZone} now={now} isToday />
            <DayPunches
              date={today}
              punches={todayPunches}
              timeZone={timeZone}
              isToday
              now={now}
            />
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <WeekBars
            today={today}
            days={days}
            plan={projection.forecast.plan}
            dayTargetMinutes={dayTargetMinutes}
          />
          {pendingDays.length > 0 && (
            <Card size="sm" className="ring-pending/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-pending">
                  <TriangleAlert className="size-4" />
                  Dias com batida faltando
                </CardTitle>
                <CardDescription>Número ímpar de batidas: só os pares fechados contam.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-1">
                {pendingDays.map((d) => (
                  <Link
                    key={d.date}
                    href={dayHref(d.date)}
                    className="flex justify-between rounded-md px-2 py-1 text-sm hover:bg-muted"
                  >
                    {formatDayShort(d.date)}
                    <span className="text-muted-foreground tabular">{minutesToHuman(d.workedMinutes)}</span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

function WeekBars({
  today,
  days,
  plan,
  dayTargetMinutes,
}: {
  today: IsoDate
  days: DayRecord[]
  plan: { date: IsoDate; minutes: number }[]
  dayTargetMinutes: number
}) {
  const start = weekStart(today)
  const bars = [0, 1, 2, 3, 4].map((i) => {
    const date = addDays(start, i)
    const record = days.find((d) => d.date === date)
    const planned = plan.find((p) => p.date === date)?.minutes ?? 0
    return {
      date,
      label: WEEKDAY_SHORT[i],
      worked: record?.isHoliday ? 0 : (record?.workedMinutes ?? 0),
      planned: date >= today ? planned : 0,
      isHoliday: record?.isHoliday ?? false,
      isVacation: Boolean(record?.vacation),
    }
  })
  const max = Math.max(dayTargetMinutes * 1.25, ...bars.map((b) => Math.max(b.worked, b.planned)), 1)

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Esta semana</CardTitle>
        <CardDescription>Realizado e plano para fechar a meta</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative flex h-36 items-end gap-2">
          <span
            className="absolute inset-x-0 border-t border-dashed border-foreground/20"
            style={{ bottom: `${(dayTargetMinutes / max) * 100}%` }}
          />
          {bars.map((bar) => (
            <div key={bar.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] text-muted-foreground tabular">
                {bar.isHoliday
                  ? bar.isVacation
                    ? "férias"
                    : "feriado"
                  : minutesToHuman(Math.max(bar.worked, bar.planned)).replace(" ", "")}
              </span>
              <div className="relative w-full flex-1">
                {bar.planned > bar.worked && (
                  <span
                    className="absolute inset-x-0 bottom-0 rounded-md border border-dashed border-primary/50 bg-primary/5 transition-[height] duration-500"
                    style={{ height: `${(bar.planned / max) * 100}%` }}
                  />
                )}
                <span
                  className={cn(
                    "absolute inset-x-0 bottom-0 origin-bottom animate-[grow-y_500ms_ease-out] rounded-md bg-primary transition-[height] duration-500",
                    bar.date === today && "bg-working",
                    bar.isHoliday && "h-1.5 bg-holiday",
                  )}
                  style={bar.isHoliday ? undefined : { height: `${(bar.worked / max) * 100}%` }}
                />
              </div>
              <span
                className={cn(
                  "text-xs text-muted-foreground",
                  bar.date === today && "font-semibold text-foreground",
                )}
              >
                {bar.label}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
