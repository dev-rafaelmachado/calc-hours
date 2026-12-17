import { addDays, eachDay, weekStart } from "../lib/domain/dates"
import { isNationalHoliday } from "../lib/domain/holidays"

import { expect, test, today } from "./fixtures"

test("a past week shows its totals, chart and days", async ({ page, db }) => {
  // The week of 7 September 2026, with two days worked.
  await db.seedDay("2026-09-08", ["08:00", "12:00", "13:00", "18:00"], { mode: "presencial" })
  await db.seedDay("2026-09-09", ["09:00", "12:00", "13:00", "17:00"])
  await page.goto("/semana?w=2026-09-07")

  await expect(page.getByText("Semana de 07/09")).toBeVisible()
  await expect(page.getByText("16h 00m", { exact: true })).toBeVisible()
  await expect(page.getByText("de 40h 00m na semana")).toBeVisible()
  await expect(page.getByText("-24h 00m")).toBeVisible()
  await expect(page.getByText("Dias trabalhados")).toBeVisible()
  await expect(page.locator("svg.recharts-surface")).toBeVisible()

  const tuesday = page.getByRole("row", { name: /08\/09/ })
  await expect(tuesday.getByText("08:00–12:00 · 13:00–18:00")).toBeVisible()
  await expect(tuesday.getByText("Presencial")).toBeVisible()
  await expect(tuesday.getByText("9h 00m")).toBeVisible()

  // Only the current week can be planned or simulated.
  await expect(page.getByText("Plano para fechar a semana")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Simular semana" })).toHaveCount(0)
})

test("the current week has a closing plan and a simulator that saves nothing", async ({ page, db }) => {
  const working = eachDay(weekStart(today()), addDays(weekStart(today()), 4)).filter((d) => !isNationalHoliday(d))
  await page.goto("/semana")
  await expect(page.getByText("Plano para fechar a semana")).toBeVisible()

  await page.getByRole("button", { name: "Simular semana" }).click()
  const sheet = page.getByRole("dialog")
  await expect(sheet.getByRole("heading", { name: "Simulador da semana" })).toBeVisible()
  const fields = sheet.getByRole("textbox")
  await expect(fields).toHaveCount(working.length)

  await fields.first().fill("8h")
  await expect(sheet.getByText("Use o formato HH:MM em todos os dias.")).toBeVisible()

  for (const field of await fields.all()) await field.fill("09:00")
  await expect(sheet.getByText("Use o formato HH:MM em todos os dias.")).toHaveCount(0)
  const total = sheet.locator("dl > div").filter({ hasText: "Total da semana" })
  await expect(total).toContainText(`${working.length * 9}h 00m`)
  expect(await db.countPunches()).toBe(0)
})
