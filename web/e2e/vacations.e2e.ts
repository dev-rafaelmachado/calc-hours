import { expect, test } from "./fixtures"

// September 2026 has 22 weekdays and no holiday that counts by itself. The
// period runs Monday 14 to Friday 25: ten business days.
const START = "2026-09-14"
const END = "2026-09-25"

test("a vacation period takes its business days off the month and can be removed", async ({ page, db }) => {
  await page.goto("/config")
  const card = page.locator("[data-slot=card]", { has: page.getByText("Férias", { exact: true }) })
  await card.getByLabel("Início").fill(START)
  await card.getByLabel("Fim (último dia de férias)").fill(END)
  await card.getByLabel("Observação (opcional)").fill("viagem")
  await card.getByRole("button", { name: "Salvar férias" }).click()
  await expect(page.getByText("Férias de 14/09/2026 a 25/09/2026 salvas")).toBeVisible()
  await expect(card.getByText("12 corridos · 10 úteis")).toBeVisible()

  // Another period over the same days is refused, naming the one in the way.
  await card.getByLabel("Início").fill("2026-09-21")
  await card.getByLabel("Fim (último dia de férias)").fill("2026-09-30")
  await card.getByRole("button", { name: "Salvar férias" }).click()
  await expect(page.getByText("Já há férias de 14/09/2026 a 25/09/2026 nesse período.")).toBeVisible()

  await page.goto("/mes?m=2026-09")
  // 22 weekdays less 10 of vacation.
  await expect(page.getByText("96:00", { exact: true }).first()).toBeVisible()
  await expect(page.getByRole("link", { name: /^Segunda, 14 de setembro, férias$/ })).toBeVisible()

  // The day sheet explains the day and leaves the mode alone.
  await page.goto(`/registros?m=2026-09&d=2026-09-15`)
  const sheet = page.getByRole("dialog")
  await expect(sheet.getByText(/^Férias de 14\/09 a 25\/09/)).toBeVisible()
  await expect(sheet.getByRole("button", { name: "Presencial" })).toHaveCount(0)

  // A day worked during the vacation counts as a normal day again.
  await db.seedDay("2026-09-16", ["09:00", "13:00", "14:00", "18:00"])
  await page.goto("/mes?m=2026-09")
  await expect(page.getByText("104:00", { exact: true }).first()).toBeVisible()
  await expect(page.getByRole("link", { name: /^Quarta, 16 de setembro, 8h 00m$/ })).toBeVisible()

  await page.goto("/config")
  await card.getByRole("button", { name: "Remover férias: 14/09/2026 a 25/09/2026" }).click()
  await expect(page.getByText("Férias removidas")).toBeVisible()
  await expect.poll(async () => (await db.client.from("vacation_periods").select("id")).data).toEqual([])
  await page.goto("/mes?m=2026-09")
  await expect(page.getByText("176:00", { exact: true }).first()).toBeVisible()
  // Nothing was ever written to the days themselves.
  expect((await db.client.from("work_days").select("work_date")).data).toEqual([])
})

test("Registros has a shortcut to add a vacation", async ({ page, db }) => {
  await page.goto("/registros?m=2026-09")
  await page.getByRole("button", { name: "Férias" }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Início").fill(START)
  await dialog.getByLabel("Fim (último dia de férias)").fill(END)
  await dialog.getByRole("button", { name: "Salvar férias" }).click()
  await expect(page.getByText("Férias de 14/09/2026 a 25/09/2026 salvas")).toBeVisible()
  await expect(dialog).toBeHidden()
  expect((await db.client.from("vacation_periods").select("start_date, end_date, note")).data).toEqual([
    { start_date: START, end_date: END, note: null },
  ])
  // Ten business days, each listed as off.
  await expect(page.locator("li").getByText("Férias", { exact: true })).toHaveCount(20)
})
