"use client"

import { useEffect } from "react"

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

/**
 * Follows the link on screen that carries `data-key-link={name}`. The keys go
 * through the DOM instead of holding the hrefs themselves: effects run late
 * while a view transition plays, so a second quick press would otherwise still
 * see the links of the period that just left.
 */
export function followKeyLink(name: string, scope: ParentNode = document) {
  scope.querySelector<HTMLAnchorElement>(`a[data-key-link="${name}"]`)?.click()
}

/** ← and → move one period back or forward; T returns to the current one. */
export function PeriodKeys() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (keysAreBusy(event)) return
      if (event.key === "ArrowLeft") followKeyLink("period-prev")
      else if (event.key === "ArrowRight") followKeyLink("period-next")
      else if (event.key.toLowerCase() === "t") followKeyLink("period-current")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  return null
}
