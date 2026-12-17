"use client"

import { useId } from "react"

import { saveVacationPeriod } from "@/app/actions"
import { useActionToast } from "@/components/punches/use-action-toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { IsoDate } from "@/lib/domain/dates"

/** Start and end of a vacation, both included, and an optional note. */
export function VacationForm({ today, onSaved }: { today: IsoDate; onSaved?: () => void }) {
  const id = useId()
  const { pending, run } = useActionToast()

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const formData = new FormData(form)
        run(
          () => saveVacationPeriod(null, formData),
          () => {
            form.reset()
            onSaved?.()
          },
        )
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-start`}>Início</Label>
        <Input id={`${id}-start`} name="startDate" type="date" defaultValue={today} required />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-end`}>Fim (último dia de férias)</Label>
        <Input id={`${id}-end`} name="endDate" type="date" required />
      </div>
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <Label htmlFor={`${id}-note`}>Observação (opcional)</Label>
        <Input id={`${id}-note`} name="note" maxLength={200} placeholder="ex.: férias de fim de ano" />
      </div>
      <Button type="submit" disabled={pending} className="sm:col-span-2 sm:justify-self-end">
        {pending ? "Salvando…" : "Salvar férias"}
      </Button>
    </form>
  )
}
