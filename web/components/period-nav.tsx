import { ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"

import { PeriodKeys } from "./period-keys"

/** Previous / current / next links for a week or month view; ←, → and T do the same. */
export function PeriodNav({
  label,
  prevHref,
  nextHref,
  currentHref,
  isCurrent,
}: {
  label: string
  prevHref: string
  nextHref: string
  currentHref: string
  isCurrent: boolean
}) {
  return (
    <div className="flex items-center gap-1">
      <PeriodKeys />
      <Button
        variant="outline"
        size="icon"
        nativeButton={false}
        render={
          <Link
            href={prevHref}
            transitionTypes={["period-prev"]}
            data-key-link="period-prev"
            aria-label="Anterior"
            title="Anterior (←)"
          />
        }
      >
        <ChevronLeft />
      </Button>
      <span className="min-w-36 text-center text-sm font-medium tabular">{label}</span>
      <Button
        variant="outline"
        size="icon"
        nativeButton={false}
        render={
          <Link
            href={nextHref}
            transitionTypes={["period-next"]}
            data-key-link="period-next"
            aria-label="Próximo"
            title="Próximo (→)"
          />
        }
      >
        <ChevronRight />
      </Button>
      {!isCurrent && (
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link href={currentHref} data-key-link="period-current" title="Hoje (T)" />}>
          Hoje
        </Button>
      )}
    </div>
  )
}
