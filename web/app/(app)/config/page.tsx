import { Download } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { getRemunerationPeriods, getSettings, getVacationPeriods } from "@/lib/data/repository"
import { localDate } from "@/lib/domain/punches"

import { PeriodsCard } from "./periods-card"
import { SettingsForm } from "./settings-form"
import { VacationsCard } from "./vacations-card"

export const metadata: Metadata = { title: "Ajustes" }

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Ajustes" description="Meta diária, valores do mês, férias e integrações." />
      <div className="flex max-w-3xl flex-col gap-6">
        <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
          <SettingsContent />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
          <PeriodsContent />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
          <VacationsContent />
        </Suspense>
        <Card>
          <CardHeader>
            <CardTitle>Sólides</CardTitle>
            <CardDescription>
              O login da Sólides exige reCAPTCHA, então a importação parte do seu navegador: copie a
              tabela da Apropriação de horas e cole em Registros → Importar → Sólides.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Dias já fechados ficam iguais à Sólides; feriados e o modo do dia (Sede ou Home Office)
            vêm junto.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Backup</CardTitle>
            <CardDescription>
              Todas as suas batidas, dias marcados e ajustes num arquivo JSON, com os mesmos campos
              do banco. Vale baixar de tempos em tempos e guardar fora daqui.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" nativeButton={false} render={<a href="/api/export/backup" download />}>
              <Download />
              Baixar backup
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  )
}

async function SettingsContent() {
  const settings = await getSettings()
  return (
    <SettingsForm
      values={{
        dayTargetHours: settings.dayTargetMinutes / 60,
        pixKey: settings.pixKey,
      }}
    />
  )
}

async function PeriodsContent() {
  const [settings, periods] = await Promise.all([getSettings(), getRemunerationPeriods()])
  const currentMonth = localDate(new Date(), settings.timezone).slice(0, 7)
  return <PeriodsCard periods={periods} currentMonth={currentMonth} />
}

async function VacationsContent() {
  const [settings, periods] = await Promise.all([getSettings(), getVacationPeriods()])
  return <VacationsCard periods={periods} today={localDate(new Date(), settings.timezone)} />
}
