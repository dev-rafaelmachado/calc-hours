"use client"

import { Copy, Download, FileSpreadsheet } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import type { RemunerationBreakdown } from "@/lib/domain/remuneration"
import { formatCurrency, formatHours, formatMonth } from "@/lib/format"

/** Copies what goes into the invoice or the bank app; the clipboard may refuse. */
async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(done)
  } catch {
    toast.error("Não foi possível copiar.")
  }
}

/** Monthly pay preview; the bonus switch also drives the Excel report. */
export function RemunerationCard({
  month,
  withoutBonus,
  withBonus,
  configured,
  pixKey,
  ratesSince,
}: {
  month: string
  withoutBonus: RemunerationBreakdown
  withBonus: RemunerationBreakdown
  configured: boolean
  pixKey: string
  /** First day of the month these rates started, when there is more than one period. */
  ratesSince: string | null
}) {
  const [bonus, setBonus] = useState(false)
  const b = bonus ? withBonus : withoutBonus
  const hoursDetail =
    b.horasExcedentes > 0
      ? `${formatHours(b.horasExcedentes)}h extras × ${formatCurrency(b.valorHora)}`
      : b.horasFaltantes > 0
        ? `${formatHours(b.horasFaltantes)}h faltantes × ${formatCurrency(b.valorHora)}`
        : "meta exata"

  const lines = [
    ["Remuneração base", "valor fixo", b.valorBase],
    ["Ajuste de horas", hoursDetail, b.ajusteHoras],
    ["Bonificação", bonus ? "meta batida" : "não aplicada", b.bonusTotal],
    [
      "Auxílio-transporte",
      `${b.presencialDays} dia(s) presencial × ${formatCurrency(b.valorAuxTransporte)}`,
      b.auxTransporteTotal,
    ],
  ] as const

  return (
    <Card>
      <CardHeader>
        <CardTitle>Remuneração estimada</CardTitle>
        <CardDescription>
          {configured ? (
            <>
              Prévia do valor da nota fiscal do mês.
              {ratesSince &&
                (ratesSince < "2001-01-01"
                  ? " Com os valores iniciais."
                  : ` Com os valores em vigor desde ${formatMonth(ratesSince).toLowerCase()}.`)}
            </>
          ) : (
            <>
              Configure os valores em{" "}
              <Link href="/config" className="underline">
                Ajustes
              </Link>{" "}
              para ver a prévia.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="text-3xl font-semibold tracking-tight tabular">{formatCurrency(b.totalRemuneracao)}</div>
          {configured && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => copy(formatHours(b.totalRemuneracao), "Valor copiado")}
            >
              <Copy />
              Copiar valor
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Switch id="bonus" checked={bonus} onCheckedChange={setBonus} />
          <Label htmlFor="bonus">Bateu a meta (aplica bônus)</Label>
        </div>
        <dl className="flex flex-col divide-y text-sm">
          {lines.map(([label, detail, value]) => (
            <div key={label} className="flex items-start justify-between gap-3 py-2">
              <div>
                <dt>{label}</dt>
                <dd className="text-xs text-muted-foreground">{detail}</dd>
              </div>
              <span className={`font-mono tabular ${value < 0 ? "text-destructive" : ""}`}>
                {formatCurrency(value)}
              </span>
            </div>
          ))}
        </dl>
        {pixKey && (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <div className="min-w-0">
              <div className="text-xs text-muted-foreground">Chave Pix</div>
              <div className="truncate font-mono text-xs">{pixKey}</div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => copy(pixKey, "Chave Pix copiada")}>
              <Copy />
              Copiar
            </Button>
          </div>
        )}
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        <Button
          nativeButton={false}
          render={<a href={`/api/export/report?m=${month}&bonus=${bonus ? 1 : 0}`} />}
        >
          <FileSpreadsheet />
          Relatório Excel
        </Button>
        <Button variant="outline" nativeButton={false} render={<a href={`/api/export/month-csv?m=${month}`} />}>
          <Download />
          CSV do mês
        </Button>
        <Button variant="outline" nativeButton={false} render={<a href={`/api/export/metrics-csv?m=${month}`} />}>
          <Download />
          CSV de métricas
        </Button>
      </CardFooter>
    </Card>
  )
}
