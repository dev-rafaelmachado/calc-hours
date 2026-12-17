import { expect, test } from "./fixtures"

test("an unknown address shows the way back to Hoje", async ({ page }) => {
  const response = await page.goto("/nao-existe")
  expect(response?.status()).toBe(404)
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible()

  // Buttons rendered as links keep the button role across the app.
  await page.getByRole("button", { name: "Ir para Hoje" }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole("button", { name: "Registrar entrada" })).toBeVisible()
})
