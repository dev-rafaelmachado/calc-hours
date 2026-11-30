"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"

import { isActive, NAV_ITEMS } from "./nav-items"

export function SidebarNav() {
  const pathname = usePathname()
  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(pathname, href) ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
            isActive(pathname, href) && "bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary",
          )}
        >
          <Icon className="size-4" />
          {label}
        </Link>
      ))}
    </nav>
  )
}

export function BottomNav() {
  const pathname = usePathname()
  const items = NAV_ITEMS.filter((item) => item.mobile)
  const activeIndex = items.findIndex((item) => isActive(pathname, item.href))
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {/* One marker that slides to the active tab instead of five that blink. */}
      {activeIndex >= 0 && (
        <span
          aria-hidden
          className="absolute top-0 left-0 h-0.5 w-1/5 bg-primary transition-transform duration-300 ease-out"
          style={{ transform: `translateX(${activeIndex * 100}%)` }}
        />
      )}
      <ul className="grid grid-cols-5">
        {items.map(({ href, label, icon: Icon }, i) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={i === activeIndex ? "page" : undefined}
              className={cn(
                "flex flex-col items-center gap-1 py-2 text-[11px] font-medium text-muted-foreground transition-colors",
                i === activeIndex && "text-primary",
              )}
            >
              <Icon className={cn("size-5 transition-transform duration-300", i === activeIndex && "scale-110")} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
