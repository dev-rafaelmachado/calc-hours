import { Compass } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { Button } from "@/components/ui/button"

export const metadata: Metadata = { title: "Página não encontrada" }

export default function NotFound() {
  return (
    <div className="grid min-h-svh place-items-center bg-muted/40 px-4">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-primary/15 text-primary">
          <Compass className="size-6" />
        </span>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Página não encontrada</h1>
          <p className="mt-1 text-sm text-muted-foreground">Esse endereço não existe no Hours Commander.</p>
        </div>
        <Button nativeButton={false} render={<Link href="/" />}>
          Ir para Hoje
        </Button>
      </div>
    </div>
  )
}
