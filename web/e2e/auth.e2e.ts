import { expect, test } from "@playwright/test"

import { E2E_USER } from "./env"

test.use({ storageState: { cookies: [], origins: [] } })

test("pages and exports require a session", async ({ page, request }) => {
  for (const path of ["/", "/semana", "/mes", "/analise", "/registros", "/config"]) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/login$/)
  }
  for (const route of ["backup", "report?m=2026-09", "month-csv?m=2026-09", "metrics-csv?m=2026-09"]) {
    const response = await request.get(`/api/export/${route}`, { maxRedirects: 0 })
    expect(response.status(), route).toBe(307)
    expect(response.headers().location, route).toMatch(/\/login$/)
  }
})

test("the install manifest and its icons are public", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest", { maxRedirects: 0 })
  expect(manifest.status()).toBe(200)
  const { name, display, icons } = await manifest.json()
  expect(name).toBe("Hours Commander")
  expect(display).toBe("standalone")

  for (const src of [...icons.map((icon: { src: string }) => icon.src), "/apple-icon.png", "/icon.svg"]) {
    const icon = await request.get(src, { maxRedirects: 0 })
    expect(icon.status(), src).toBe(200)
  }
})

test("a wrong password shows an error", async ({ page }) => {
  await page.goto("/login")
  await page.getByLabel("E-mail").fill(E2E_USER.email)
  await page.getByLabel("Senha").fill("wrong-password")
  await page.getByRole("button", { name: "Entrar" }).click()
  await expect(page.getByText("E-mail ou senha inválidos.")).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
})
