import { test, expect, Page } from '@playwright/test';
import type {
  ButtonGroupFieldConfig,
  ButtonGroupOption,
} from '@tft/crispr-forms';
import { Validators } from '@angular/forms';
import {
  getButtonGroup,
  getButtonGroupHint,
  getButtonGroupOption,
  getError,
  selectButtonGroupOption,
  submitForm,
} from '../helpers/form.helpers';

const CHECKED = /mat-button-toggle-checked/;

/**
 * Registers Playwright tests for a BUTTON_GROUP field config.
 * Call inside a `test.describe` block that has already navigated to the page.
 *
 * Tests generated based on config:
 * - Always: renders the group
 * - If `label`: renders the label, and the group's accessible name is the label
 * - If `heading`: renders the heading, and without a `label` the group's accessible name is the heading text
 * - If `hint`: renders the hint, and it is the group's accessible description
 * - If `options` is an array: renders every option; disabled options are disabled and clicking one selects nothing;
 *   single mode: selecting an option selects it and unselects the others;
 *   multiple mode: clicking options adds each one, and clicking one again removes it
 * - If `Validators.required`: shows the required error under the group on submit, and clears it once an option is selected
 *
 * Options that are an observable, promise or function are not checked, the same as in `testSelectField`.
 * The required tests skip themselves when an option is already selected (an initial value).
 */
export function testButtonGroupField(config: ButtonGroupFieldConfig) {
  /** The `crispr-button-group-field` wrapper of this field, which holds its label, heading and hint. */
  const field = (page: Page) =>
    page
      .locator('crispr-button-group-field')
      .filter({ has: getButtonGroup(page, config.controlName) });
  const groupRole = config.multiple ? 'group' : 'radiogroup';

  test('renders the button group', async ({ page }) => {
    await expect(getButtonGroup(page, config.controlName)).toBeVisible();
  });

  // read into consts so the narrowing from each `if` holds inside the test callbacks
  const label = config.label;
  const headingLabel = config.heading?.label;
  const hint = config.hint;

  if (label) {
    test('renders label', async ({ page }) => {
      await expect(field(page).getByText(label, { exact: true })).toBeVisible();
    });

    test('has the label as its accessible name', async ({ page }) => {
      await expect(
        page.getByRole(groupRole, { name: label, exact: true })
      ).toHaveAttribute('data-testid', config.controlName);
    });
  }

  if (headingLabel) {
    test('renders heading', async ({ page }) => {
      await expect(
        field(page).getByText(headingLabel, { exact: true })
      ).toBeVisible();
    });

    if (!label) {
      test('has the heading as its accessible name', async ({ page }) => {
        await expect(
          page.getByRole(groupRole, { name: headingLabel, exact: true })
        ).toHaveAttribute('data-testid', config.controlName);
      });
    }
  }

  if (hint) {
    test('renders hint', async ({ page }) => {
      await expect(getButtonGroupHint(page, config.controlName)).toHaveText(
        hint
      );
    });

    test('has the hint as its accessible description', async ({ page }) => {
      await expect(
        getButtonGroup(page, config.controlName)
      ).toHaveAccessibleDescription(hint);
    });
  }

  if (Array.isArray(config.options)) {
    const options = config.options as ButtonGroupOption[];
    const enabled = options.filter((option) => !option.disabled);
    const disabled = options.filter((option) => option.disabled);
    const option = (page: Page, optionLabel: string) =>
      getButtonGroupOption(page, config.controlName, optionLabel);

    test('renders every option', async ({ page }) => {
      await expect(
        getButtonGroup(page, config.controlName).locator('mat-button-toggle')
      ).toHaveCount(options.length);
      for (const each of options) {
        await expect(option(page, each.label)).toHaveCount(1);
      }
    });

    if (disabled.length) {
      test('disables the disabled options, and clicking one selects nothing', async ({
        page,
      }) => {
        for (const each of disabled) {
          const button = option(page, each.label).locator('button');
          await expect(button).toBeDisabled();
          // force: a disabled button ignores the click, which is what this checks
          await button.click({ force: true });
          await expect(option(page, each.label)).not.toHaveClass(CHECKED);
        }
      });
    }

    if (config.multiple && enabled.length) {
      test('clicking options adds each one, and clicking one again removes it', async ({
        page,
      }) => {
        for (const each of enabled) {
          // an option selected by the initial value is already checked, and clicking it would unselect it
          const checked = await option(page, each.label).evaluate((el) =>
            el.classList.contains('mat-button-toggle-checked')
          );
          if (!checked) {
            await selectButtonGroupOption(page, config.controlName, each.label);
          }
        }
        for (const each of enabled) {
          await expect(option(page, each.label)).toHaveClass(CHECKED);
        }

        const [first, ...rest] = enabled;
        await selectButtonGroupOption(page, config.controlName, first.label);
        await expect(option(page, first.label)).not.toHaveClass(CHECKED);
        for (const each of rest) {
          await expect(option(page, each.label)).toHaveClass(CHECKED);
        }
      });
    } else if (!config.multiple) {
      test('selecting an option selects it and unselects the others', async ({
        page,
      }) => {
        for (const each of enabled) {
          await selectButtonGroupOption(page, config.controlName, each.label);
          await expect(option(page, each.label)).toHaveClass(CHECKED);
          await expect(
            option(page, each.label).getByRole('radio')
          ).toHaveAttribute('aria-checked', 'true');
          for (const other of options.filter((o) => o !== each)) {
            await expect(option(page, other.label)).not.toHaveClass(CHECKED);
          }
        }
      });
    }
  }

  if (config.validators?.includes(Validators.required)) {
    /** Skips the test when an option is already selected, as the error needs an empty group. Waits for the options first. */
    const skipIfPreselected = async (page: Page) => {
      const group = getButtonGroup(page, config.controlName);
      await expect(group.locator('mat-button-toggle').first()).toBeAttached();
      const selected = await group
        .locator('.mat-button-toggle-checked')
        .count();
      test.skip(
        selected > 0,
        'the group starts with an option selected, so it cannot show the required error'
      );
    };

    test('shows required error under the group when submitted with nothing selected', async ({
      page,
    }) => {
      await skipIfPreselected(page);
      await submitForm(page);
      await expect(
        getError(page, config.controlName, 'button-group')
      ).toBeVisible();
    });

    test('clears the required error once an option is selected', async ({
      page,
    }) => {
      await skipIfPreselected(page);
      await submitForm(page);
      await expect(
        getError(page, config.controlName, 'button-group')
      ).toBeVisible();

      await getButtonGroup(page, config.controlName)
        .locator('button:not([disabled])')
        .first()
        .click();

      await expect(
        getError(page, config.controlName, 'button-group')
      ).toHaveCount(0);
    });
  }
}
