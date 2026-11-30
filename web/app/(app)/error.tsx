"use client"

import { RotateCw, TriangleAlert } from "lucide-react"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"

/** Keeps the navigation on screen when a page fails to load its data. */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-xl bg-pending/15 text-pending">
        <TriangleAlert className="size-6" />
      </span>
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Não foi possível carregar esta tela</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Suas batidas continuam salvas. Confira a conexão e tente de novo.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-xs text-muted-foreground">Código: {error.digest}</p>
        )}
      </div>
      <Button onClick={() => retry()}>
        <RotateCw />
        Tentar de novo
      </Button>
    </div>
  )
}
