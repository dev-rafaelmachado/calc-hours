import { expect, test } from "@playwright/test"

import { E2E_LOGOUT_USER } from "./env"

test.use({ storageState: { cookies: [], origins: [] } })

test("signing out ends the session", async ({ page }) => {
  await page.goto("/login")
  await page.getByLabel("E-mail").fill(E2E_LOGOUT_USER.email)
  await page.getByLabel("Senha").fill(E2E_LOGOUT_USER.password)
  await page.getByRole("button", { name: "Entrar" }).click()
  await expect(page).toHaveURL("/")

  // By keyboard: in development the Next.js badge sits on top of this corner.
  // The first key may land before the page hydrates, so it is pressed until the menu opens.
  const leave = page.getByRole("menuitem", { name: "Sair" })
  await expect(async () => {
    await page.getByRole("button", { name: E2E_LOGOUT_USER.email }).focus()
    await page.keyboard.press("Enter")
    await expect(leave).toBeVisible({ timeout: 1000 })
  }).toPass()
  await leave.focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/login$/)

  await page.goto("/semana")
  await expect(page).toHaveURL(/\/login$/)
})
