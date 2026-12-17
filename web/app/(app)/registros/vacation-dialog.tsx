"use client"

import { TreePalm } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { VacationForm } from "@/components/vacations/vacation-form"
import type { IsoDate } from "@/lib/domain/dates"

/** Shortcut to add a vacation period from Registros; the list lives in Ajustes. */
export function VacationDialog({ today }: { today: IsoDate }) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <TreePalm />
        Férias
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Cadastrar férias</DialogTitle>
          <DialogDescription>
            Os dias úteis do período saem da meta e não contam como falta.{" "}
            <Link href="/config" className="underline underline-offset-2" onClick={() => setOpen(false)}>
              Ver todas em Ajustes
            </Link>
          </DialogDescription>
        </DialogHeader>
        <VacationForm today={today} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
