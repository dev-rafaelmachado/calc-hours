import { expect, test } from "./fixtures"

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

test("choosing a work mode on a national holiday keeps it a holiday", async ({ page, db }) => {
  await page.goto(`/registros?m=2026-12&d=${CHRISTMAS}`)
  const sheet = page.getByRole("dialog")
  await sheet.getByRole("button", { name: "Presencial" }).click()
  await expect(page.getByText("Dia atualizado")).toBeVisible()
  const { data } = await db.client.from("work_days").select("is_holiday, work_mode").eq("work_date", CHRISTMAS)
  expect(data).toEqual([{ is_holiday: true, work_mode: "presencial" }])
})
