"use client"

import { useRouter } from "next/navigation"
import { addTransitionType, startTransition, useEffect } from "react"

const OVERLAYS = '[role="dialog"], [role="menu"], [role="listbox"]'

/**
 * True while typing, with a modifier held or with more than `allowedOverlays`
 * dialogs, menus or lists open: moments when the arrows mean something else.
 */
export function keysAreBusy(event: KeyboardEvent, allowedOverlays = 0): boolean {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return true
  const target = event.target
  if (target instanceof HTMLElement) {
    if (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true
  }
  return document.querySelectorAll(OVERLAYS).length > allowedOverlays
}

/** ← and → move one period back or forward; T returns to the current one. */
export function PeriodKeys({
  prevHref,
  nextHref,
  currentHref,
}: {
  prevHref: string
  nextHref: string
  currentHref: string | null
}) {
  const router = useRouter()
  useEffect(() => {
    const go = (href: string, type?: string) =>
      startTransition(() => {
        if (type) addTransitionType(type)
        router.push(href)
      })
    const onKey = (event: KeyboardEvent) => {
      if (keysAreBusy(event)) return
      if (event.key === "ArrowLeft") go(prevHref, "period-prev")
      else if (event.key === "ArrowRight") go(nextHref, "period-next")
      else if (event.key.toLowerCase() === "t" && currentHref) go(currentHref)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router, prevHref, nextHref, currentHref])
  return null
}
