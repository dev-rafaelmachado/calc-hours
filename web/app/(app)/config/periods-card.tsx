"use client"

import { Trash2 } from "lucide-react"
import { useActionState, useEffect } from "react"
import { toast } from "sonner"

import { deleteRemunerationPeriod, saveRemunerationPeriod } from "@/app/actions"
import { useActionToast } from "@/components/punches/use-action-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { RemunerationPeriod } from "@/lib/domain/remuneration"
import { formatCurrency, formatMonth } from "@/lib/format"

import { Field } from "./settings-form"

/** The backfill of the rates that existed before periods did starts here. */
const SINCE_THE_START = "2001-01-01"

const since = (period: RemunerationPeriod) =>
  period.effectiveFrom < SINCE_THE_START ? "Desde o início" : formatMonth(period.effectiveFrom)

function RemovePeriodButton({ period }: { period: RemunerationPeriod }) {
  const { pending, run } = useActionToast()
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Remover vigência: ${since(period)}`}
      className="text-muted-foreground hover:text-destructive"
      disabled={pending}
      onClick={() => run(() => deleteRemunerationPeriod(period.effectiveFrom))}
    >
      <Trash2 />
    </Button>
  )
}

/** Pay rates by the month they start; a new period leaves earlier months as they were. */
export function PeriodsCard({
  periods,
  currentMonth,
}: {
  periods: RemunerationPeriod[]
  /** "YYYY-MM", the month a new period starts in by default. */
  currentMonth: string
}) {
  const [state, action, pending] = useActionState(saveRemunerationPeriod, null)
  const latest = periods.at(-1)

  useEffect(() => {
    if (!state) return
    if (state.ok) toast.success(state.message)
    else toast.error(state.error)
  }, [state])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Remuneração</CardTitle>
        <CardDescription>
          Usada na prévia do mês, no relatório Excel e na Análise. Cada mês usa os valores que
          estavam em vigor nele, então um reajuste não altera os meses anteriores.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {periods.length > 0 && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Em vigor</TableHead>
                  <TableHead className="text-right">Base</TableHead>
                  <TableHead className="text-right">Hora</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Bônus</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Transporte</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {periods.map((period) => (
                  <TableRow key={period.effectiveFrom}>
                    <TableCell>{since(period)}</TableCell>
                    <TableCell className="text-right font-mono tabular">{formatCurrency(period.valorBase)}</TableCell>
                    <TableCell className="text-right font-mono tabular">{formatCurrency(period.valorHora)}</TableCell>
                    <TableCell className="hidden text-right font-mono tabular sm:table-cell">
                      {formatCurrency(period.valorBonus)}
                    </TableCell>
                    <TableCell className="hidden text-right font-mono tabular sm:table-cell">
                      {formatCurrency(period.valorAuxTransporte)}
                    </TableCell>
                    <TableCell className="text-right">
                      <RemovePeriodButton period={period} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {/* Keyed by the latest period so the fields start from the values just saved. */}
        <form id="period-form" key={latest?.effectiveFrom ?? "empty"} action={action} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field
              id="effectiveMonth"
              label="Valores a partir de"
              hint="Um mês que já tem valores é reescrito com estes."
              type="month"
              defaultValue={currentMonth}
              required
            />
          </div>
          <Field
            id="valorBase"
            label="Valor base mensal (R$)"
            type="number"
            step="0.01"
            min="0"
            defaultValue={latest?.valorBase ?? 0}
          />
          <Field
            id="valorHora"
            label="Valor por hora (R$)"
            hint="Soma por hora extra e desconta por hora faltante no mês."
            type="number"
            step="0.01"
            min="0"
            defaultValue={latest?.valorHora ?? 0}
          />
          <Field
            id="valorBonus"
            label="Bônus por meta (R$)"
            type="number"
            step="0.01"
            min="0"
            defaultValue={latest?.valorBonus ?? 0}
          />
          <Field
            id="valorAuxTransporte"
            label="Auxílio-transporte por dia presencial (R$)"
            type="number"
            step="0.01"
            min="0"
            defaultValue={latest?.valorAuxTransporte ?? 0}
          />
        </form>
      </CardContent>
      <CardFooter className="justify-end">
        <Button type="submit" form="period-form" disabled={pending}>
          {pending ? "Salvando…" : "Salvar remuneração"}
        </Button>
      </CardFooter>
    </Card>
  )
}
