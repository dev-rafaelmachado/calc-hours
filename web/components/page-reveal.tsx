import { Suspense, ViewTransition, type ReactNode } from "react"

/** A period link names its direction so the new period comes in from that side. */
const PERIOD_SLIDES = { "period-next": "period-next", "period-prev": "period-prev", default: "none" }

/** The Suspense boundary of a page: the skeleton fades out and the content rises in. */
export function PageReveal({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <ViewTransition exit="fade-out" default="none">
          {fallback}
        </ViewTransition>
      }
    >
      <ViewTransition enter="rise-in" update={PERIOD_SLIDES} default="none">
        {children}
      </ViewTransition>
    </Suspense>
  )
}
