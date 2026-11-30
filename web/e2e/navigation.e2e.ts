import { addDays, weekStart } from "../lib/domain/dates"
import { formatDayLong, formatDayShort } from "../lib/format"

import { expect, pastWeekdays, test, today } from "./fixtures"

test("arrow keys move between weeks and T returns to the current one", async ({ page }) => {
  const monday = weekStart(today())
  await page.goto("/semana")
  await expect(page.getByRole("heading", { name: "Semana" })).toBeVisible()

  // The first key may land before the page hydrates, so it is pressed until it takes.
  await expect(async () => {
    if (!page.url().includes("w=")) await page.keyboard.press("ArrowLeft")
    await expect(page).toHaveURL(new RegExp(`w=${addDays(monday, -7)}$`), { timeout: 1000 })
  }).toPass()
  // The keys follow the links on screen, so each press waits for the week it landed on.
  const shown = (weeks: number) => page.getByText(`Semana de ${formatDayShort(addDays(monday, weeks * 7))}`)
  await expect(shown(-1)).toBeVisible()
  await page.keyboard.press("ArrowLeft")
  await expect(page).toHaveURL(new RegExp(`w=${addDays(monday, -14)}$`))
  await expect(shown(-2)).toBeVisible()
  await page.keyboard.press("ArrowRight")
  await expect(page).toHaveURL(new RegExp(`w=${addDays(monday, -7)}$`))
  await expect(shown(-1)).toBeVisible()
  await page.keyboard.press("t")
  await expect(page).toHaveURL(/\/semana$/)
})

test("the day sheet walks from day to day and suggests the next punch", async ({ page, db }) => {
  const [first] = pastWeekdays(1)
  await db.seedDay(first, ["08:00", "12:00"])
  await page.goto(`/registros?m=${first.slice(0, 7)}&d=${first}`)
  const sheet = page.getByRole("dialog")
  await expect(sheet.getByRole("heading", { name: formatDayLong(first) })).toBeVisible()

  // An hour after the last punch of a past day, not a fixed 09:00.
  await sheet.getByRole("button", { name: "Adicionar batida" }).click()
  await expect(page.getByLabel("Horário")).toHaveValue("13:00")
  await page.keyboard.press("Escape")
  await expect(page.getByLabel("Horário")).toHaveCount(0)

  await sheet.getByRole("button", { name: "Próximo dia" }).click()
  await expect(sheet.getByRole("heading", { name: formatDayLong(addDays(first, 1)) })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`d=${addDays(first, 1)}$`))

  await page.keyboard.press("ArrowLeft")
  await expect(sheet.getByRole("heading", { name: formatDayLong(first) })).toBeVisible()
  await expect(sheet.getByText("4h 00m trabalhadas")).toBeVisible()

  // Today is the last day there is: no way forward from it.
  await page.goto(`/registros?m=${today().slice(0, 7)}&d=${today()}`)
  await expect(sheet.getByRole("button", { name: "Próximo dia" })).toBeDisabled()
})

test("the account menu on a phone leads to Ajustes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")
  // Ajustes is not in the bottom bar, so this menu is the only way there.
  const settings = page.getByRole("menuitem", { name: "Ajustes" })
  await expect(async () => {
    if (!(await settings.isVisible())) await page.getByRole("button", { name: "Menu da conta" }).click()
    await expect(settings).toBeVisible({ timeout: 1000 })
  }).toPass()
  await settings.click()
  await expect(page).toHaveURL(/\/config$/)
  await expect(page.getByRole("heading", { name: "Ajustes" })).toBeVisible()
})
