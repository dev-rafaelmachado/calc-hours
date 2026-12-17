"use client"

import { Trash2 } from "lucide-react"

import { deleteVacationPeriod } from "@/app/actions"
import { useActionToast } from "@/components/punches/use-action-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { VacationForm } from "@/components/vacations/vacation-form"
import type { IsoDate } from "@/lib/domain/dates"
import { vacationDays, type VacationPeriod } from "@/lib/domain/vacations"
import { formatDateBr } from "@/lib/format"

const range = (period: VacationPeriod) => `${formatDateBr(period.startDate)} a ${formatDateBr(period.endDate)}`

function RemoveVacationButton({ period }: { period: VacationPeriod }) {
  const { pending, run } = useActionToast()
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`Remover férias: ${range(period)}`}
      className="text-muted-foreground hover:text-destructive"
      disabled={pending}
      onClick={() => run(() => deleteVacationPeriod(period.id))}
    >
      <Trash2 />
    </Button>
  )
}

/** Vacation periods: each business day in them is a paid day off. */
export function VacationsCard({ periods, today }: { periods: VacationPeriod[]; today: IsoDate }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Férias</CardTitle>
        <CardDescription>
          Cada dia útil do período vale como folga remunerada: sai da meta e não conta como falta.
          Se você bater ponto num desses dias, ele volta a contar como dia normal.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {periods.length > 0 && (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Período</TableHead>
                  <TableHead className="text-right">Dias</TableHead>
                  <TableHead className="hidden sm:table-cell">Observação</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...periods].reverse().map((period) => {
                  const days = vacationDays(period)
                  return (
                    <TableRow key={period.id}>
                      <TableCell className="whitespace-nowrap">{range(period)}</TableCell>
                      <TableCell className="text-right tabular">
                        {days.calendar} corridos · {days.business} úteis
                      </TableCell>
                      <TableCell className="hidden max-w-48 truncate text-muted-foreground sm:table-cell">
                        {period.note}
                      </TableCell>
                      <TableCell className="text-right">
                        <RemoveVacationButton period={period} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <VacationForm today={today} />
      </CardContent>
    </Card>
  )
}
