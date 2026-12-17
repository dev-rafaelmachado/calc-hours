import { expect, test } from "./fixtures"

test.beforeEach(async ({ db }) => {
  await db.seedDay("2026-09-01", ["08:00", "12:00", "13:00", "17:00"], { mode: "presencial" })
  await db.seedDay("2026-09-02", ["09:00", "12:30", "13:30", "18:30"], { mode: "home_office" })
  await db.seedDay("2026-09-03", ["09:00"])
  await db.seedDay("2026-09-07", [], { holiday: true })
  await db.seedPeriod("2000-01-01", { base: 5000, hora: 40, bonus: 300, transporte: 18 })
})

test("the month shows its totals, calendar and weeks", async ({ page }) => {
  await page.goto("/mes?m=2026-09")
  await expect(page.getByText("Setembro de 2026").first()).toBeVisible()
  // 8h + 8h30; the open punch of the 3rd counts nothing.
  await expect(page.getByText("16:30", { exact: true }).first()).toBeVisible()
  // 22 weekdays minus the holiday marked on the 7th.
  await expect(page.getByText("168:00", { exact: true }).first()).toBeVisible()

  await expect(page.getByRole("link", { name: /^Terça, 1 de setembro, 8h 00m, presencial$/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /^Quinta, 3 de setembro, sem horas, falta uma batida$/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /^Segunda, 7 de setembro, feriado/ })).toBeVisible()

  const firstWeek = page.getByRole("row", { name: /01\/09 a 06\/09/ })
  await expect(firstWeek.getByText("16:30")).toBeVisible()

  await page.getByRole("link", { name: /^Terça, 1 de setembro/ }).click()
  await expect(page).toHaveURL(/\/registros\?m=2026-09&d=2026-09-01$/)
})

test("the pay preview applies the bonus to the screen and to the report", async ({ page }) => {
  await page.goto("/mes?m=2026-09")
  const lines = page.locator("dl")
  await expect(lines.getByText("1 dia(s) presencial ×")).toBeVisible()
  await expect(lines.getByText("não aplicada")).toBeVisible()
  const report = page.getByRole("button", { name: "Relatório Excel" })
  await expect(report).toHaveAttribute("href", "/api/export/report?m=2026-09&bonus=0")

  await page.getByRole("switch", { name: "Bateu a meta (aplica bônus)" }).click()
  await expect(lines.getByText("meta batida")).toBeVisible()
  await expect(lines.getByText(/R\$\s300,00/)).toBeVisible()
  await expect(report).toHaveAttribute("href", "/api/export/report?m=2026-09&bonus=1")
})
