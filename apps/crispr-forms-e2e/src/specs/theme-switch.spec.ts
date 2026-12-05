import { test, expect, Page } from '@tft/crispr-forms-testing';

// The docs header's System → Light → Dark switch. The docs app's Jest suites don't load (and CI skips them),
// so the switch is covered here.

const STORAGE_KEY = 'tft-docs-theme';

function themeSwitch(page: Page) {
  return page.getByRole('button', { name: /^Theme:/ });
}

function colorScheme(page: Page) {
  return page.evaluate(() => document.documentElement.style.colorScheme);
}

function bodyBackground(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

test.describe('Docs theme switch', () => {
  test('defaults to system, follows the OS, and cycles system → light → dark → system', async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    const button = themeSwitch(page);

    await expect(button).toHaveAccessibleName(
      'Theme: system (click for light)'
    );
    await expect.poll(() => colorScheme(page)).toBe('light dark');
    const systemLightBackground = await bodyBackground(page);

    await button.click();
    await expect(button).toHaveAccessibleName('Theme: light (click for dark)');
    await expect.poll(() => colorScheme(page)).toBe('light');
    const lightBackground = await bodyBackground(page);
    expect(lightBackground).toBe(systemLightBackground);

    await button.click();
    await expect(button).toHaveAccessibleName('Theme: dark (click for system)');
    await expect.poll(() => colorScheme(page)).toBe('dark');
    const darkBackground = await bodyBackground(page);
    expect(darkBackground).not.toBe(lightBackground);

    await button.click();
    await expect(button).toHaveAccessibleName(
      'Theme: system (click for light)'
    );
    await expect.poll(() => colorScheme(page)).toBe('light dark');
    expect(await bodyBackground(page)).toBe(lightBackground);

    // In system mode the page follows the OS setting
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await bodyBackground(page)).toBe(darkBackground);
  });

  test('keeps the chosen mode across a reload', async ({ page }) => {
    await page.goto('/');
    await themeSwitch(page).click();
    await themeSwitch(page).click();
    await expect(themeSwitch(page)).toHaveAccessibleName(/^Theme: dark/);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)
    ).toBe('dark');

    await page.reload();
    await expect(themeSwitch(page)).toHaveAccessibleName(
      'Theme: dark (click for system)'
    );
    await expect.poll(() => colorScheme(page)).toBe('dark');
  });

  test('falls back to system when the stored value is unknown', async ({
    page,
  }) => {
    await page.addInitScript(
      (key) => localStorage.setItem(key, 'purple'),
      STORAGE_KEY
    );
    await page.goto('/');

    await expect(themeSwitch(page)).toHaveAccessibleName(
      'Theme: system (click for light)'
    );
    await expect.poll(() => colorScheme(page)).toBe('light dark');
  });

  test('falls back to system and still switches when storage throws', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Storage.prototype.getItem = () => {
        throw new Error('storage blocked');
      };
      Storage.prototype.setItem = () => {
        throw new Error('storage blocked');
      };
    });
    await page.goto('/');
    const button = themeSwitch(page);

    await expect(button).toHaveAccessibleName(
      'Theme: system (click for light)'
    );
    await expect.poll(() => colorScheme(page)).toBe('light dark');

    await button.click();
    await expect(button).toHaveAccessibleName('Theme: light (click for dark)');
    await expect.poll(() => colorScheme(page)).toBe('light');
  });
});
