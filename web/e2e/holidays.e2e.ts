import { expect, pastWeekdays, test } from "./fixtures"

// Christmas 2026 falls on a Friday, after the date national holidays start to count.
const CHRISTMAS = "2026-12-25"
const CHRISTMAS_WEEK = "/semana?w=2026-12-21"

test("a national holiday counts without being marked and can be unmarked", async ({ page, db }) => {
  await page.goto(CHRISTMAS_WEEK)
  await expect(page.getByText("de 32h 00m na semana")).toBeVisible()
  await expect(page.getByText("Natal", { exact: true })).toBeVisible()

  await page.goto(`/registros?m=2026-12&d=${CHRISTMAS}`)
  const sheet = page.getByRole("dialog")
  const holiday = sheet.getByRole("button", { name: "Feriado" })
  await expect(sheet.getByText("Feriado nacional: Natal")).toBeVisible()
  await expect(holiday).toHaveAttribute("aria-pressed", "true")

  // Worked as a normal day: the row that says so is kept.
  await holiday.click()
  await expect(sheet.getByText("Natal desmarcado: conta como dia normal")).toBeVisible()
  await expect(holiday).toHaveAttribute("aria-pressed", "false")
  const { data: unmarked } = await db.client.from("work_days").select("is_holiday").eq("work_date", CHRISTMAS)
  expect(unmarked).toEqual([{ is_holiday: false }])
  await page.goto(CHRISTMAS_WEEK)
  await expect(page.getByText("de 40h 00m na semana")).toBeVisible()

  // Back to the default, the row has nothing left to say and goes away.
  await page.goto(`/registros?m=2026-12&d=${CHRISTMAS}`)
  await holiday.click()
  await expect(sheet.getByText("Feriado nacional: Natal")).toBeVisible()
  await expect.poll(async () => (await db.client.from("work_days").select("work_date")).data).toEqual([])
})

test("a national holiday that was worked counts as a normal day", async ({ page, db }) => {
  await db.seedDay(CHRISTMAS, ["09:00", "13:00"])
  await page.goto(CHRISTMAS_WEEK)
  // The day is back in the target and its four hours count.
  await expect(page.getByText("de 40h 00m na semana")).toBeVisible()
  await expect(page.getByText("4h 00m", { exact: true }).first()).toBeVisible()

  await page.goto(`/registros?m=2026-12&d=${CHRISTMAS}`)
  const sheet = page.getByRole("dialog")
  const holiday = sheet.getByRole("button", { name: "Feriado" })
  await expect(sheet.getByText("Natal com batidas: conta como dia normal")).toBeVisible()
  await expect(holiday).toHaveAttribute("aria-pressed", "false")
  expect((await db.client.from("work_days").select("work_date")).data).toEqual([])

  // Marking it by hand still wins over the punches, and that needs a row.
  await holiday.click()
  await expect(sheet.getByText("Feriado nacional: Natal")).toBeVisible()
  await expect
    .poll(async () => (await db.client.from("work_days").select("is_holiday").eq("work_date", CHRISTMAS)).data)
    .toEqual([{ is_holiday: true }])
  await page.goto(CHRISTMAS_WEEK)
  await expect(page.getByText("de 32h 00m na semana")).toBeVisible()
})

test("choosing a work mode on a national holiday keeps it a holiday", async ({ page, db }) => {
  await page.goto(`/registros?m=2026-12&d=${CHRISTMAS}`)
  const sheet = page.getByRole("dialog")
  await sheet.getByRole("button", { name: "Presencial" }).click()
  await expect(page.getByText("Dia atualizado")).toBeVisible()
  const { data } = await db.client.from("work_days").select("is_holiday, work_mode").eq("work_date", CHRISTMAS)
  expect(data).toEqual([{ is_holiday: true, work_mode: "presencial" }])
})

test("a note on a day is kept through other changes and cleared when emptied", async ({ page, db }) => {
  const [date] = pastWeekdays(1)
  await db.seedDay(date, ["08:00", "12:00"])
  await page.goto(`/registros?m=${date.slice(0, 7)}&d=${date}`)
  const sheet = page.getByRole("dialog")
  const save = sheet.getByRole("button", { name: "Salvar observação" })
  await expect(save).toBeDisabled()

  await sheet.getByLabel("Observação").fill("médico de manhã")
  await save.click()
  await expect(page.getByText("Observação salva")).toBeVisible()
  // The list sits behind the open sheet, so it is read by its text, not by role.
  await expect(page.locator("li").getByText("médico de manhã")).toBeVisible()

  // Changing the mode writes the same row and must leave the note alone.
  await sheet.getByRole("button", { name: "Home office" }).click()
  await expect(page.getByText("Dia atualizado")).toBeVisible()
  await sheet.getByRole("button", { name: "Home office" }).click()
  await expect(sheet.getByRole("button", { name: "Home office" })).toHaveAttribute("aria-pressed", "false")
  await expect
    .poll(async () => (await db.client.from("work_days").select("note, work_mode").eq("work_date", date)).data)
    .toEqual([{ note: "médico de manhã", work_mode: null }])

  await sheet.getByLabel("Observação").fill("")
  await save.click()
  await expect(page.getByText("Observação removida")).toBeVisible()
  await expect.poll(async () => (await db.client.from("work_days").select("work_date")).data).toEqual([])
})
