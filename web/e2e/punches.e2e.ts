import { addDays, eachDay, weekStart } from "../lib/domain/dates"
import { isNationalHoliday } from "../lib/domain/holidays"

import { expect, pastWeekdays, test, today } from "./fixtures"

test("punching in and out from Hoje", async ({ page, db }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Registrar entrada" }).click()
  await expect(page.getByText(/^Trabalhando desde \d{2}:\d{2}$/)).toBeVisible()

  await page.getByRole("button", { name: "Registrar saída" }).click()
  await expect(page.getByText(/^Fora desde \d{2}:\d{2}$/)).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar entrada" })).toBeVisible()
  // The screen now updates before the server answers, so the row may lag behind it.
  await expect.poll(() => db.countPunches()).toBe(2)
})

test("a punch made offline is reported and rolled back", async ({ page, context, db }) => {
  await page.goto("/")
  await expect(page.getByText("Ainda sem batidas hoje")).toBeVisible()

  await context.setOffline(true)
  await page.getByRole("button", { name: "Registrar entrada" }).click()
  await expect(page.getByText("Sem conexão com o servidor. Confira a rede e tente de novo.")).toBeVisible()
  await expect(page.getByText("Ainda sem batidas hoje")).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar entrada" })).toBeEnabled()
  expect(await db.countPunches()).toBe(0)

  await context.setOffline(false)
  await page.getByRole("button", { name: "Registrar entrada" }).click()
  await expect(page.getByText(/^Trabalhando desde \d{2}:\d{2}$/)).toBeVisible()
  await expect.poll(() => db.countPunches()).toBe(1)
})

test("adding, editing and removing punches of a past day", async ({ page, db }) => {
  const [date] = pastWeekdays(1)
  await page.goto(`/registros?m=${date.slice(0, 7)}&d=${date}`)
  const sheet = page.getByRole("dialog")
  await expect(sheet.getByText("Sem batidas")).toBeVisible()

  for (const time of ["08:00", "12:00", "13:00", "17:30"]) {
    await sheet.getByRole("button", { name: "Adicionar batida" }).click()
    await page.getByLabel("Horário").fill(time)
    await page.getByRole("button", { name: "Adicionar", exact: true }).click()
    await expect(page.getByText(`Batida das ${time} adicionada`)).toBeVisible()
    // The popover fades out; until it is gone a second "Horário" field would match.
    await expect(page.getByLabel("Horário")).toHaveCount(0)
  }
  await expect(sheet.getByText("8h 30m trabalhadas · 1h 00m de pausa")).toBeVisible()

  await sheet.getByRole("button", { name: "Editar batida" }).last().click()
  await page.getByLabel("Horário").fill("18:00")
  // Exact: the sheet also has "Salvar observação" now.
  await page.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(sheet.getByText("9h 00m trabalhadas · 1h 00m de pausa")).toBeVisible()

  // Removing no longer asks first: it acts at once and the toast offers the undo.
  await sheet.getByRole("button", { name: "Remover batida" }).last().click()
  await expect(sheet.getByText("4h 00m trabalhadas · 1h 00m de pausa · falta uma batida")).toBeVisible()

  await page.getByRole("button", { name: "Desfazer" }).click()
  await expect(page.getByText("Batida restaurada")).toBeVisible()
  await expect(sheet.getByText("9h 00m trabalhadas · 1h 00m de pausa")).toBeVisible()
  expect(await db.countPunches()).toBe(4)
})

test("a holiday takes 8h off the week target", async ({ page }) => {
  // The week may already hold national holidays, which lower the target on their own.
  const weekdays = eachDay(weekStart(today()), addDays(weekStart(today()), 4))
  const working = weekdays.filter((d) => !isNationalHoliday(d))
  const target = (days: number) => `de ${days * 8}h 00m na semana`
  const monday = working[0]
  await page.goto("/semana")
  await expect(page.getByText(target(working.length))).toBeVisible()

  await page.goto(`/registros?m=${monday.slice(0, 7)}&d=${monday}`)
  const holiday = page.getByRole("dialog").getByRole("button", { name: "Feriado" })
  await holiday.click()
  await expect(holiday).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByText("Dia atualizado")).toBeVisible()

  await page.goto("/semana")
  await expect(page.getByText(target(working.length - 1))).toBeVisible()
})
