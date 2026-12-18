import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('button', { name: 'Sök överallt' })).toBeVisible()
})

test('demoläge, jämförelse mellan två kataloger och gruppmedlemmar', async ({ page }) => {
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('Elsa')
  await expect(dialog.getByText('Elsa Lindberg')).toHaveCount(2)
  await dialog.getByRole('button', { name: /Elsa Lindberg Entra ID/ }).click()
  await dialog.getByText('Jämför AD och Entra ID').click()
  await expect(dialog.getByText('Hybridkontroll')).toBeVisible()
  await dialog.getByText('Öppna träffen i lokal AD').click()
  await expect(dialog.getByText('AD-sökväg')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('navigation').getByText('Grupper').click()
  await page.getByText('Marknad', { exact: true }).click()
  await dialog.getByText('Visa gruppmedlemmar').click()
  await expect(dialog.getByText('Elsa Lindberg')).toBeVisible()
  await dialog.getByText('Elsa Lindberg').click()
  await expect(dialog.getByText(/Business Premium/)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('navigation').getByText('Enheter').click()
  await page.getByRole('combobox').selectOption({ label: 'Avvikelse' })
  await expect(page.locator('button.table-row')).toHaveCount(2)
})

test('anslutning och oegentliga indata ger lokal återkoppling', async ({ page }) => {
  await page.getByRole('button', { name: 'Anslut domän' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Hybrid', { exact: true }).click()
  await expect(dialog.getByText('Hämta för Windows')).toHaveAttribute('href', /Victor-Windows.zip$/)
  await dialog.getByText('Så registrerar du Victor i Entra').click()
  await expect(dialog.getByText('http://localhost:47321/redirect.html')).toBeVisible()
  await dialog.getByText('Moln', { exact: true }).click()
  await dialog.getByPlaceholder('foretag.se').fill('https://invalid.invalid/path')
  await dialog.getByPlaceholder('Program-ID från Microsoft Entra').fill('ogiltigt')
  await dialog.getByText('Logga in med Microsoft').click()
  await expect(page.getByRole('alert')).toContainText('verifierad domän')
  await page.keyboard.press('Escape')
  await expect(page.getByText('Elsa Lindberg')).toBeVisible()
})

test('egna genvägar, anteckningar i minnet och felkoder', async ({ page }) => {
  await page.getByText('Anpassa', { exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('PowerShell').click()
  await dialog.getByText('Ny anteckning').click()
  await dialog.getByText('Spara genvägar').click()
  await page.reload()
  await page.getByText('Ny anteckning').click()
  await page.getByLabel('Problem', { exact: true }).fill('Simulerat fel i Office')
  await expect(page.locator('.tb-preview')).toContainText('Simulerat fel i Office')
  await page.getByText('Alla verktyg').click()
  await page.getByText('Felkoder', { exact: true }).click()
  await page.getByLabel('Sök felkod').fill('AADSTS50011')
  await expect(page.getByText('Omdirigeringsadressen är fel')).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Simulerat fel i Office')
})

for (const width of [320, 390, 768, 1024, 1440]) {
  test('navigation och layout vid ' + width + ' pixlar', async ({ page }) => {
    await page.setViewportSize({ width, height: 840 })
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    for (const text of [
      'Användare',
      'Grupper',
      'Enheter',
      'Licenser',
      'Driftstatus',
      'Verktygslåda',
      'Fjärrsupport',
      'Adminportaler',
      'Supportguider',
      'Inställningar',
      'Översikt',
    ]) {
      if (width <= 960) await page.getByRole('button', { name: 'Öppna meny' }).click()
      await page.locator('aside').getByText(text, { exact: true }).click()
      await expect(page.locator('h1')).toContainText(text)
      expect(await page.evaluate(() => document.body.scrollWidth), text).toBeLessThanOrEqual(width)
    }
    await page.getByRole('button', { name: 'Anslut domän' }).click()
    await page.getByText('Så registrerar du Victor i Entra').click()
    expect(
      await page.locator('dialog').evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1)
    expect(errors).toEqual([])
  })
}
