"use client"

import { LogOut, Settings } from "lucide-react"
import Link from "next/link"
import { useTransition } from "react"
import { toast } from "sonner"

import { signOut } from "@/app/actions"
import { settleAction } from "@/components/punches/use-action-toast"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export function UserMenuButton({ email, compact }: { email: string; compact: boolean }) {
  const initial = email.charAt(0).toUpperCase()
  const [leaving, startTransition] = useTransition()
  const leave = () =>
    startTransition(async () => {
      // Success never returns: the action redirects to /login.
      const result = await settleAction(async () => {
        await signOut()
        return { ok: true as const }
      })
      if (!result.ok) toast.error(result.error)
    })
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label={compact ? "Menu da conta" : undefined}
            className={compact ? "size-8 rounded-full p-0" : "h-9 min-w-0 flex-1 justify-start gap-2 px-2"}
          />
        }
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
          {initial}
        </span>
        {!compact && <span className="truncate text-xs text-muted-foreground">{email}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {/* Base UI throws when a label is rendered outside a group. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/config" />}>
          <Settings />
          Ajustes
        </DropdownMenuItem>
        <DropdownMenuItem closeOnClick={false} disabled={leaving} onClick={leave}>
          <LogOut />
          {leaving ? "Saindo…" : "Sair"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
