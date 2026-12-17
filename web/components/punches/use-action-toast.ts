"use client"

import { unstable_rethrow } from "next/navigation"
import { useTransition } from "react"
import { toast } from "sonner"

import type { ActionResult } from "@/app/actions"

const UNREACHABLE = "Sem conexão com o servidor. Confira a rede e tente de novo."

/**
 * Awaits a Server Action and turns a call that never completed (offline, server
 * down) into a failed result, so the caller always has something to show.
 */
export async function settleAction<T extends { ok: boolean }>(
  action: () => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  try {
    return await action()
  } catch (error) {
    // An expired session rejects with the redirect to /login: let it through.
    unstable_rethrow(error)
    console.error(error)
    return { ok: false, error: UNREACHABLE }
  }
}

/** Runs a Server Action in a transition and reports the result as a toast. */
export function useActionToast() {
  const [pending, startTransition] = useTransition()
  const run = (action: () => Promise<ActionResult>, onSuccess?: () => void) =>
    startTransition(async () => {
      const result = await settleAction(action)
      if (result.ok) {
        if (result.message) toast.success(result.message)
        onSuccess?.()
      } else {
        toast.error(result.error)
      }
    })
  return { pending, run }
}
