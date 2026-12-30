import {
  test,
  expect,
  getError,
  getInput,
  submitForm,
  Locator,
  Page,
} from '@tft/crispr-forms-testing';

/** The page's lists, in the order they are on it */
const notesList = (page: Page) => page.locator('crispr-form-group-list').nth(1);
const plantsList = (page: Page) =>
  page.locator('crispr-form-group-list').nth(2);
const tagsList = (page: Page) => page.locator('crispr-form-group-list').nth(3);

const button = (list: Locator, name: string) =>
  list.getByRole('button', { name, exact: true });

/** The element's bounding box; fails the test when the element isn't rendered */
async function box(locator: Locator) {
  const result = await locator.boundingBox();
  if (!result) {
    throw new Error(`${locator} has no bounding box`);
  }
  return result;
}

async function expectNoOverlap(first: Locator, second: Locator) {
  const a = await box(first);
  const b = await box(second);
  const overlaps =
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height;
  expect(overlaps, `${first} overlaps ${second}`).toBe(false);
}

test.describe('Group List Field', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/group-list');
  });

  test('passes initial item values to nested fields', async ({ page }) => {
    // plain input receives its initial value
    await expect(getInput(page, 'list[0].description')).toHaveValue('x');

    // chiplist (which only reads its `value` input) renders the initial chip
    const species = page.locator('[data-testid="list[0].species"]');
    await expect(
      species.locator('mat-chip-row').filter({ hasText: 'Kale' })
    ).toBeVisible();
  });

  test('initial chiplist value satisfies a required validator', async ({
    page,
  }) => {
    await expect(
      page
        .locator('[data-testid="list[0].species"] mat-chip-row')
        .filter({ hasText: 'Kale' })
    ).toBeVisible();

    await submitForm(page);

    await expect(
      getError(page, 'list[0].species', 'autocomplete-chiplist')
    ).toHaveCount(0);
  });
});

test.describe('Group List edited on demand', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/group-list');
    await expect(button(notesList(page), 'Edit Note 2')).toBeVisible();
  });

  test('loaded items start closed', async ({ page }) => {
    const notes = notesList(page);

    await expect(notes.locator('.display-item-row')).toHaveCount(2);
    await expect(getInput(page, 'notes[0].title')).toBeHidden();
    await expect(getInput(page, 'notes[1].title')).toBeHidden();
  });

  for (const key of ['Enter', 'Space']) {
    test(`${key} on a closed item's Delete deletes it`, async ({ page }) => {
      const notes = notesList(page);

      await button(notes, 'Delete Note 1').press(key);

      await expect(notes.locator('.display-item-row')).toHaveCount(1);
      await expect(notes).not.toContainText('Water the kale');
      await expect(notes).toContainText('Order seeds');
      await expect(button(notes, 'Add note')).toBeFocused();
    });

    test(`${key} on the open item's Delete deletes it`, async ({ page }) => {
      const notes = notesList(page);
      await button(notes, 'Edit Note 1').click();
      await expect(getInput(page, 'notes[0].title')).toBeVisible();

      await button(notes, 'Delete Note 1').press(key);

      await expect(notes.locator('.display-item-row')).toHaveCount(1);
      await expect(notes.locator('.item-header')).toHaveCount(0);
      await expect(notes).not.toContainText('Water the kale');
    });
  }

  test('one click on Done closes a new item whose value commits on blur', async ({
    page,
  }) => {
    const notes = notesList(page);
    await button(notes, 'Add note').click();
    const title = getInput(page, 'notes[2].title');
    await expect(title).toBeFocused();
    const done = button(notes, 'Done Note 3');
    await expect(done).toBeDisabled();

    await title.pressSequentially('Weed the beds');
    // not committed yet, so Done is still disabled when the click starts
    await expect(done).toBeDisabled();
    // aria-disabled only: a real click reaches it, which Playwright has to be told to allow
    await done.click({ force: true });

    await expect(notes.locator('.display-item-row')).toHaveCount(3);
    await expect(notes).toContainText('Weed the beds');
    await expect(button(notes, 'Edit Note 3')).toBeFocused();
  });

  test('one click on Done keeps an edit that commits on blur', async ({
    page,
  }) => {
    const notes = notesList(page);
    await button(notes, 'Edit Note 1').click();
    const title = getInput(page, 'notes[0].title');
    await expect(title).toBeFocused();

    await title.fill('Mulch the kale');
    await button(notes, 'Done Note 1').click();

    await expect(notes.locator('.display-item-row')).toHaveCount(2);
    await expect(notes).toContainText('Mulch the kale');
  });

  test("an empty closed item's buttons don't overlap the Add button", async ({
    page,
  }) => {
    for (const [list, label, add] of [
      [plantsList(page), 'Plant 2', 'Add plant'],
      [tagsList(page), 'Tag set 2', 'Add tag set'],
    ] as const) {
      await button(list, add).click();
      await button(list, `Done ${label}`).click();
      await expect(list.locator('.display-item-row')).toHaveCount(2);

      for (const name of [`Edit ${label}`, `Delete ${label}`]) {
        await expectNoOverlap(button(list, name), button(list, add));
      }
    }
  });

  test('a new item focuses its autocomplete, not the hidden error anchor', async ({
    page,
  }) => {
    await button(plantsList(page), 'Add plant').click();

    await expect(
      page.locator('[data-testid="plants[1].name"] input[type="textbox"]')
    ).toBeFocused();
  });

  test('an opened item focuses its chiplist, not the hidden error anchor', async ({
    page,
  }) => {
    await button(tagsList(page), 'Edit Tag set 1').click();

    await expect(
      page.locator('[data-testid="tags[0].tags"] input:focus')
    ).toBeVisible();
  });

  test("a text Add button's icon is in the icon slot, not the label", async ({
    page,
  }) => {
    const add = button(notesList(page), 'Add note');

    await expect(add.locator(':scope > mat-icon')).toHaveText('add');
  });

  test('the Add button can be at the start', async ({ page }) => {
    const notes = notesList(page);

    const add = await box(button(notes, 'Add note'));
    const list = await box(notes);

    expect(add.x - list.x).toBeLessThan(2);
  });

  test('an icon Add button shows only its icon, at the end', async ({
    page,
  }) => {
    const tags = tagsList(page);
    const addButton = button(tags, 'Add tag set');

    await expect(addButton).toHaveText('add');
    const add = await box(addButton);
    const list = await box(tags);

    expect(add.width).toBe(add.height);
    expect(list.x + list.width - (add.x + add.width)).toBeLessThan(2);
  });
});
