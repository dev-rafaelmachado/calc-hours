import { expect, test } from "./fixtures"

// "R$" and the amount are joined by a non-breaking space.
const brl = (amount: string) => new RegExp(`R\\$\\s${amount.replace(".", "\\.")}`)

test("each month is paid at the rates in force in it", async ({ page, db }) => {
  await db.seedPeriod("2000-01-01", { base: 5000, hora: 40 })
  await db.seedPeriod("2026-10-01", { base: 6000, hora: 50 })
  // The same single 8h day in each month, so only the rates differ.
  await db.seedDay("2026-09-01", ["08:00", "12:00", "13:00", "17:00"])
  await db.seedDay("2026-10-01", ["08:00", "12:00", "13:00", "17:00"])

  await page.goto("/mes?m=2026-09")
  const september = page.locator("dl")
  await expect(page.getByText("Com os valores iniciais.")).toBeVisible()
  await expect(september.getByText(brl("5.000,00"))).toBeVisible()
  await expect(september.getByText(/h faltantes × R\$\s40,00/)).toBeVisible()

  await page.goto("/mes?m=2026-10")
  const october = page.locator("dl")
  await expect(page.getByText("Com os valores em vigor desde outubro de 2026.")).toBeVisible()
  await expect(october.getByText(brl("6.000,00"))).toBeVisible()
  await expect(october.getByText(/h faltantes × R\$\s50,00/)).toBeVisible()
})

test("a new pay period is added and removed in Ajustes", async ({ page, db }) => {
  await db.seedPeriod("2000-01-01", { base: 5000, hora: 40 })
  await page.goto("/config")
  await expect(page.getByRole("cell", { name: "Desde o início", exact: true })).toBeVisible()
  // The form starts from the values in force, ready to be adjusted.
  await expect(page.getByLabel("Valor base mensal (R$)")).toHaveValue("5000")

  await page.getByLabel("Valores a partir de").fill("2027-01")
  await page.getByLabel("Valor base mensal (R$)").fill("5500")
  await page.getByLabel("Valor por hora (R$)").fill("44.5")
  await page.getByRole("button", { name: "Salvar remuneração" }).click()
  await expect(page.getByText("Remuneração salva")).toBeVisible()

  const row = page.getByRole("row", { name: /Janeiro de 2027/ })
  await expect(row.getByText(brl("5.500,00"))).toBeVisible()
  await expect(row.getByText(brl("44,50"))).toBeVisible()
  const { data } = await db.client
    .from("remuneration_periods")
    .select("effective_from, valor_base, valor_hora")
    .order("effective_from")
  expect(data).toEqual([
    { effective_from: "2000-01-01", valor_base: 5000, valor_hora: 40 },
    { effective_from: "2027-01-01", valor_base: 5500, valor_hora: 44.5 },
  ])

  await page.getByRole("button", { name: "Remover vigência: Janeiro de 2027" }).click()
  await expect(page.getByText("Vigência removida")).toBeVisible()
  await expect(row).toHaveCount(0)
})

test("saving the daily target leaves the pay rates alone", async ({ page, db }) => {
  await db.seedPeriod("2000-01-01", { base: 5000, hora: 40 })
  await page.goto("/config")
  await page.getByLabel("Horas por dia útil").fill("6")
  await page.getByLabel("Chave PIX").fill("chave-de-teste")
  await page.getByRole("button", { name: "Salvar ajustes" }).click()
  await expect(page.getByText("Configurações salvas")).toBeVisible()

  await page.reload()
  await expect(page.getByLabel("Horas por dia útil")).toHaveValue("6")
  await expect(page.getByLabel("Chave PIX")).toHaveValue("chave-de-teste")

  await page.goto("/semana?w=2026-09-07")
  await expect(page.getByText("de 30h 00m na semana")).toBeVisible()
  const { data } = await db.client.from("remuneration_periods").select("valor_base")
  expect(data).toEqual([{ valor_base: 5000 }])
})
