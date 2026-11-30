"use client"

import { useRouter } from "next/navigation"
import { addTransitionType, startTransition, useEffect } from "react"

/** True while typing somewhere or with a dialog open, when arrows mean something else. */
export function keysAreBusy(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return true
  const target = event.target
  if (target instanceof HTMLElement) {
    if (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true
  }
  return document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]') !== null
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
