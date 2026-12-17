"use client"

import { useEffect } from "react"

import "./globals.css"

/** Last resort: replaces the root layout, so it brings its own document and styles. */
export default function GlobalError({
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
    <html lang="pt-BR">
      <body className="grid min-h-svh place-items-center px-4 font-sans antialiased">
        <title>Erro · Hours Commander</title>
        <div className="flex flex-col items-center gap-4 text-center">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Algo deu errado</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              O aplicativo não conseguiu abrir. Suas batidas continuam salvas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => retry()}
            className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Tentar de novo
          </button>
        </div>
      </body>
    </html>
  )
}
