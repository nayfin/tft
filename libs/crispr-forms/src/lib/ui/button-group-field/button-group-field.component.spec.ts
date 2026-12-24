import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { MatButtonToggleGroup } from '@angular/material/button-toggle';
import { By } from '@angular/platform-browser';
import { BehaviorSubject, of, Subject } from 'rxjs';
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  MatFormFieldAppearance,
} from '@angular/material/form-field';
import {
  ButtonGroupFieldConfig,
  ButtonGroupOption,
  ControlType,
} from '../../utils';
import { ButtonGroupFieldComponent } from './button-group-field.component';
import { getControl, present, query } from '../../../test-helpers';

describe('ButtonGroupFieldComponent', () => {
  const options: ButtonGroupOption[] = [
    { label: 'Low', value: 'low' },
    { label: 'Medium', value: 'medium' },
    { label: 'High', value: 'high' },
  ];

  const baseConfig: ButtonGroupFieldConfig = {
    controlName: 'field',
    controlType: ControlType.BUTTON_GROUP,
    options,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ButtonGroupFieldComponent],
    }).compileComponents();
  });

  async function render(
    extra: Partial<ButtonGroupFieldConfig> = {},
    value: unknown = null,
    name = 'field'
  ) {
    const fixture = TestBed.createComponent(ButtonGroupFieldComponent);
    const group = new FormGroup({ [name]: new FormControl(value) });
    fixture.componentRef.setInput('config', {
      ...baseConfig,
      controlName: name,
      ...extra,
    });
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
    return { fixture, group, control: getControl(group, name) };
  }

  const el = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
    f.nativeElement as HTMLElement;
  const toggleGroup = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
    query(el(f), 'mat-button-toggle-group');
  const toggleGroupInstance = (
    f: ComponentFixture<ButtonGroupFieldComponent>
  ) =>
    f.debugElement
      .query(By.directive(MatButtonToggleGroup))
      .injector.get(MatButtonToggleGroup);
  const buttons = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
    Array.from(
      el(f).querySelectorAll<HTMLButtonElement>(
        'button.mat-button-toggle-button'
      )
    );
  /** The button for an option, found by its visible label */
  const button = (
    f: ComponentFixture<ButtonGroupFieldComponent>,
    label: string
  ) =>
    present(
      buttons(f).find(
        (b) =>
          b
            .querySelector('.crispr-button-group-option-label')
            ?.textContent?.trim() === label
      ),
      `a button labelled "${label}"`
    );
  const indicatorText = (
    f: ComponentFixture<ButtonGroupFieldComponent>,
    label: string
  ) =>
    button(f, label)
      .querySelector('.crispr-button-group-indicator')
      ?.textContent?.trim() ?? null;

  async function click(
    f: ComponentFixture<ButtonGroupFieldComponent>,
    label: string
  ) {
    button(f, label).click();
    await f.whenStable();
  }

  it('renders a button for each option', async () => {
    const { fixture } = await render();

    expect(buttons(fixture).length).toBe(3);
  });

  describe('single mode', () => {
    it('sets the value on click and replaces it when another button is clicked', async () => {
      const { fixture, control } = await render();

      await click(fixture, 'Low');
      expect(control.value).toBe('low');

      await click(fixture, 'High');
      expect(control.value).toBe('high');
    });

    it('is a radiogroup', async () => {
      const { fixture } = await render();

      expect(toggleGroup(fixture).getAttribute('role')).toBe('radiogroup');
    });
  });

  describe('multiple mode', () => {
    it('holds an array of the clicked values and removes one clicked again', async () => {
      const { fixture, control } = await render({ multiple: true });

      await click(fixture, 'Low');
      await click(fixture, 'High');
      expect(control.value).toEqual(['low', 'high']);

      await click(fixture, 'Low');
      expect(control.value).toEqual(['high']);
    });
  });

  describe('order of a loaded multiple value', () => {
    /** Renders with a loaded value, recording what the control emits from the start */
    async function load(
      value: string[],
      source: ButtonGroupFieldConfig['options'] = options
    ) {
      const fixture = TestBed.createComponent(ButtonGroupFieldComponent);
      const control = new FormControl<unknown>(value);
      const emitted: unknown[] = [];
      control.valueChanges.subscribe((v) => emitted.push(v));
      fixture.componentRef.setInput('config', {
        ...baseConfig,
        multiple: true,
        options: source,
      });
      fixture.componentRef.setInput('group', new FormGroup({ field: control }));
      await fixture.whenStable();
      return { fixture, control, emitted };
    }

    it('keeps it when one is picked', async () => {
      const { fixture, control } = await load(['high', 'low']);

      await click(fixture, 'Medium');

      expect(control.value).toEqual(['high', 'low', 'medium']);
    });

    it('keeps it when one is unpicked', async () => {
      const { fixture, control } = await load(['high', 'medium', 'low']);

      await click(fixture, 'Medium');

      expect(control.value).toEqual(['high', 'low']);
    });

    it('neither emits, dirties nor touches the control on load', async () => {
      const { control, emitted } = await load(['high', 'low']);

      // the field's own validation after the first render
      expect(emitted).toEqual([['high', 'low']]);
      expect(control.value).toEqual(['high', 'low']);
      expect(control.pristine).toBe(true);
      expect(control.untouched).toBe(true);
    });

    it('keeps it with options that arrive later', async () => {
      const options$ = new Subject<ButtonGroupOption[]>();
      const { fixture, control, emitted } = await load(
        ['high', 'low'],
        options$
      );

      options$.next(options);
      await fixture.whenStable();
      expect(emitted.length).toBe(1);
      expect(control.pristine).toBe(true);
      await click(fixture, 'Medium');

      expect(control.value).toEqual(['high', 'low', 'medium']);
    });

    it('keeps it when an option is added to those shown', async () => {
      const options$ = new BehaviorSubject(options.slice(0, 2));
      const { fixture, control } = await load(['high', 'low'], options$);

      options$.next(options);
      await fixture.whenStable();
      await click(fixture, 'Medium');

      expect(control.value).toEqual(['high', 'low', 'medium']);
    });

    // a toggle click also reports the touch, so 'blur' commits it at once; 'submit' holds the pick back
    it.each(['blur', 'submit'] as const)(
      "keeps the order picked under updateOn: '%s' when the options change",
      async (updateOn) => {
        const options$ = new BehaviorSubject(options.slice(0, 2));
        const fixture = TestBed.createComponent(ButtonGroupFieldComponent);
        const control = new FormControl<unknown>(['low', 'medium'], {
          updateOn,
        });
        fixture.componentRef.setInput('config', {
          ...baseConfig,
          multiple: true,
          options: options$,
        });
        fixture.componentRef.setInput(
          'group',
          new FormGroup({ field: control })
        );
        await fixture.whenStable();

        await click(fixture, 'Low');
        await click(fixture, 'Low');
        expect(control.value).toEqual(
          updateOn === 'blur' ? ['medium', 'low'] : ['low', 'medium']
        );
        options$.next(options);
        await fixture.whenStable();
        await click(fixture, 'High');

        const picked = ['medium', 'low', 'high'];
        expect(toggleGroupInstance(fixture).value as unknown).toEqual(picked);
      }
    );
  });

  describe('selection indicator', () => {
    it('shows a check on selected buttons and an empty circle on the others in multiple mode', async () => {
      const { fixture } = await render({ multiple: true });

      await click(fixture, 'Medium');

      expect(indicatorText(fixture, 'Medium')).toBe('check_circle');
      expect(indicatorText(fixture, 'Low')).toBe('radio_button_unchecked');
      expect(indicatorText(fixture, 'High')).toBe('radio_button_unchecked');
    });

    it('follows a value set on the control from outside the group', async () => {
      const { fixture, control } = await render({ multiple: true });

      control.setValue(['low', 'high']);
      await fixture.whenStable();

      expect(indicatorText(fixture, 'Low')).toBe('check_circle');
      expect(indicatorText(fixture, 'Medium')).toBe('radio_button_unchecked');
      expect(indicatorText(fixture, 'High')).toBe('check_circle');
    });

    it('is hidden with hideSelectionIndicator', async () => {
      const { fixture } = await render({
        multiple: true,
        hideSelectionIndicator: true,
      });

      expect(
        el(fixture).querySelectorAll('.crispr-button-group-indicator').length
      ).toBe(0);
    });

    it('is never shown in single mode', async () => {
      const { fixture } = await render();

      await click(fixture, 'Low');

      expect(
        el(fixture).querySelectorAll('.crispr-button-group-indicator').length
      ).toBe(0);
    });

    it("hides Material's own check indicator", async () => {
      const { fixture } = await render({ multiple: true });

      await click(fixture, 'Low');

      expect(el(fixture).querySelector('mat-pseudo-checkbox')).toBeNull();
    });
  });

  describe('disabled option', () => {
    it('disables its button, and clicking it leaves the value unchanged', async () => {
      const { fixture, control } = await render({
        options: [
          { label: 'Low', value: 'low' },
          { label: 'High', value: 'high', disabled: true },
        ],
      });

      expect(button(fixture, 'High').disabled).toBe(true);
      expect(button(fixture, 'Low').disabled).toBe(false);

      await click(fixture, 'High');
      expect(control.value).toBeNull();
    });
  });

  describe('accessible name and description', () => {
    const visibleLabel = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
      el(f).querySelector<HTMLElement>('.crispr-button-group-label');
    const hint = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
      el(f).querySelector<HTMLElement>('.crispr-button-group-hint');

    it('renders the label visibly and points the group at it with aria-labelledby', async () => {
      const { fixture } = await render({ label: 'Watering' });

      const label = present(visibleLabel(fixture), 'a visible label');
      expect(label.textContent?.trim()).toBe('Watering');
      expect(label.id).toBeTruthy();
      expect(toggleGroup(fixture).getAttribute('aria-labelledby')).toBe(
        label.id
      );
      expect(toggleGroup(fixture).hasAttribute('aria-label')).toBe(false);
    });

    it('names the group with its heading label when there is no label', async () => {
      const { fixture } = await render({ heading: { label: 'Watering' } });

      expect(toggleGroup(fixture).getAttribute('aria-label')).toBe('Watering');
      expect(toggleGroup(fixture).hasAttribute('aria-labelledby')).toBe(false);
      expect(visibleLabel(fixture)).toBeNull();
    });

    it('renders the hint and points the group at it with aria-describedby', async () => {
      const { fixture } = await render({ hint: 'Pick how often to water' });

      const shownHint = present(hint(fixture), 'a hint');
      expect(shownHint.textContent?.trim()).toBe('Pick how often to water');
      expect(shownHint.id).toBeTruthy();
      expect(toggleGroup(fixture).getAttribute('aria-describedby')).toBe(
        shownHint.id
      );
    });

    it('sets no aria-describedby when there is no hint', async () => {
      const { fixture } = await render();

      expect(hint(fixture)).toBeNull();
      expect(toggleGroup(fixture).hasAttribute('aria-describedby')).toBe(false);
    });

    it('gives the labels and hints of two groups different ids', async () => {
      const first = await render({ label: 'First', hint: 'a' }, null, 'first');
      const second = await render(
        { label: 'Second', hint: 'b' },
        null,
        'second'
      );

      const firstLabel = present(visibleLabel(first.fixture), 'a label');
      const secondLabel = present(visibleLabel(second.fixture), 'a label');
      const firstHint = present(hint(first.fixture), 'a hint');
      const secondHint = present(hint(second.fixture), 'a hint');
      expect(firstLabel.id).not.toBe(secondLabel.id);
      expect(firstHint.id).not.toBe(secondHint.id);
    });
  });

  describe('options sources', () => {
    it('renders options given as an Observable', async () => {
      const { fixture } = await render({ options: of(options) });

      expect(buttons(fixture).length).toBe(3);
    });

    it('renders options given as a Promise', async () => {
      const { fixture } = await render({ options: Promise.resolve(options) });
      // the async pipe marks the view once the promise resolves; let that render settle
      await fixture.whenStable();

      expect(buttons(fixture).length).toBe(3);
    });
  });

  describe('value input', () => {
    // A falsy option value (false, 0, '') must preset the control like any other value
    it.each([
      [
        false,
        'No',
        [
          { label: 'No', value: false },
          { label: 'Yes', value: true },
        ],
      ],
      [
        0,
        'None',
        [
          { label: 'None', value: 0 },
          { label: 'One', value: 1 },
        ],
      ],
    ] as const)(
      'presets the control with the falsy value %p',
      async (value, label, falsyOptions) => {
        const fixture = TestBed.createComponent(ButtonGroupFieldComponent);
        const group = new FormGroup({ field: new FormControl<unknown>(null) });
        fixture.componentRef.setInput('config', {
          ...baseConfig,
          options: [...falsyOptions],
        });
        fixture.componentRef.setInput('group', group);
        fixture.componentRef.setInput('value', value);
        await fixture.whenStable();

        expect(getControl(group, 'field').value).toBe(value);
        expect(
          button(fixture, label).closest('mat-button-toggle')?.classList
        ).toContain('mat-button-toggle-checked');
      }
    );
  });

  describe('alignment', () => {
    // The multiple class left-aligns the options (a checklist column); without it they are centred
    const isMultiple = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
      toggleGroup(f).classList.contains('crispr-button-group-multiple');

    it.each(['fill', 'outline'] as const)(
      'left-aligns in multiple mode with the %s appearance',
      async (appearance) => {
        const { fixture } = await render({ multiple: true, appearance });

        expect(isMultiple(fixture)).toBe(true);
      }
    );

    it.each(['fill', 'outline'] as const)(
      'centres in single mode with the %s appearance',
      async (appearance) => {
        const { fixture } = await render({ appearance });

        expect(isMultiple(fixture)).toBe(false);
      }
    );
  });

  describe('appearance', () => {
    const classes = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
      toggleGroup(f).classList;
    const label = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
      query(el(f), '.crispr-button-group-label').classList;
    /** Sets the app's form field defaults, as an app would with MAT_FORM_FIELD_DEFAULT_OPTIONS */
    const provideDefaultAppearance = (appearance: MatFormFieldAppearance) =>
      TestBed.overrideProvider(MAT_FORM_FIELD_DEFAULT_OPTIONS, {
        useValue: { appearance },
      });

    it('is fill when neither the config nor the app sets one', async () => {
      const { fixture } = await render({ label: 'Watering' });

      expect(classes(fixture).contains('crispr-button-group-fill')).toBe(true);
      expect(classes(fixture).contains('crispr-button-group-outline')).toBe(
        false
      );
      expect(label(fixture).contains('crispr-button-group-label-fill')).toBe(
        true
      );
    });

    it("follows the app's MAT_FORM_FIELD_DEFAULT_OPTIONS appearance, like the form fields", async () => {
      provideDefaultAppearance('outline');
      const { fixture } = await render({ label: 'Watering' });

      expect(classes(fixture).contains('crispr-button-group-outline')).toBe(
        true
      );
      expect(classes(fixture).contains('crispr-button-group-fill')).toBe(false);
      expect(label(fixture).contains('crispr-button-group-label-outline')).toBe(
        true
      );
    });

    it("prefers the config's appearance over the app's default", async () => {
      provideDefaultAppearance('outline');
      const { fixture } = await render({ appearance: 'fill' });

      expect(classes(fixture).contains('crispr-button-group-fill')).toBe(true);
      expect(classes(fixture).contains('crispr-button-group-outline')).toBe(
        false
      );
    });

    it('stays fill in multiple mode, so appearance does not follow multiple', async () => {
      const { fixture } = await render({ multiple: true });

      expect(classes(fixture).contains('crispr-button-group-fill')).toBe(true);
      expect(classes(fixture).contains('crispr-button-group-outline')).toBe(
        false
      );
    });

    it('is outline when set', async () => {
      const { fixture } = await render({ appearance: 'outline' });

      expect(classes(fixture).contains('crispr-button-group-outline')).toBe(
        true
      );
      expect(classes(fixture).contains('crispr-button-group-fill')).toBe(false);
    });
  });

  describe('columns', () => {
    const gridColumns = (f: ComponentFixture<ButtonGroupFieldComponent>) =>
      toggleGroup(f).style.gridTemplateColumns;

    it('lays the buttons out in that many equal columns', async () => {
      const { fixture } = await render({ columns: 2 });

      expect(gridColumns(fixture)).toBe('repeat(2, minmax(0, 1fr))');
    });

    it('leaves the single row when columns is not set', async () => {
      const { fixture } = await render();

      expect(gridColumns(fixture)).toBe('');
    });

    it.each([0, 1.5])(
      'ignores columns: %p and keeps the single row',
      async (columns) => {
        const { fixture } = await render({ columns });

        expect(gridColumns(fixture)).toBe('');
      }
    );
  });

  describe('icon and badge', () => {
    it('renders the icon and badge when given', async () => {
      const { fixture } = await render({
        options: [
          { label: 'Loamy', value: 'loamy', icon: 'grass', badge: 'Primary' },
        ],
      });

      const loamy = button(fixture, 'Loamy');
      expect(
        query(loamy, '.crispr-button-group-icon').textContent?.trim()
      ).toBe('grass');
      expect(
        query(loamy, '.crispr-button-group-badge').textContent?.trim()
      ).toBe('Primary');
    });

    it('renders neither when not given', async () => {
      const { fixture } = await render();

      expect(el(fixture).querySelector('.crispr-button-group-icon')).toBeNull();
      expect(
        el(fixture).querySelector('.crispr-button-group-badge')
      ).toBeNull();
    });
  });
});
