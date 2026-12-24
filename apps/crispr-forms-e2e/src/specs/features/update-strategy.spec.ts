import { test, expect } from '@tft/crispr-forms-testing';

test.describe('Update strategy', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/features/update-strategy');
  });

  test('a debounced field emits once after typing pauses', async ({ page }) => {
    const input = page.getByTestId('name').locator('input');
    const count = page.getByTestId('change-count');
    await expect(input).toBeVisible();
    // each field emits once as it first renders
    await expect(count).toHaveText('2');

    await input.pressSequentially('Ada', { delay: 30 });

    await expect(page.getByTestId('last-change')).toContainText('"Ada"');
    await expect(count).toHaveText('3');
  });

  test('a blur field emits once when it is left', async ({ page }) => {
    const textarea = page.getByTestId('notes').locator('textarea');
    const count = page.getByTestId('change-count');
    await expect(textarea).toBeVisible();
    await expect(count).toHaveText('2');

    await textarea.pressSequentially('hello');
    await expect(count).toHaveText('2');
    await textarea.blur();

    await expect(page.getByTestId('last-change')).toContainText('"hello"');
    await expect(count).toHaveText('3');
  });
});
