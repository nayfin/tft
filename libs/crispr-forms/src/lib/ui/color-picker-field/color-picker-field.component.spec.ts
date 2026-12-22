import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { of } from 'rxjs';
import {
  ColorOption,
  ColorPickerFieldConfig,
  ControlType,
  DEFAULT_COLOR_PALETTE,
} from '../../utils';
import { ColorPickerFieldComponent } from './color-picker-field.component';
import { getControl, present, query } from '../../../test-helpers';

describe('ColorPickerFieldComponent', () => {
  const baseConfig: ColorPickerFieldConfig = {
    controlName: 'field',
    controlType: ControlType.COLOR_PICKER,
    label: 'Color',
    mode: 'list',
  };

  // jsdom does no layout, so the CDK finds nothing visible, and with it nothing to focus, in the popover
  let getClientRects: jest.SpyInstance;
  beforeEach(() => {
    getClientRects = jest
      .spyOn(HTMLElement.prototype, 'getClientRects')
      .mockReturnValue([new DOMRect(0, 0, 10, 10)] as unknown as DOMRectList);
  });
  afterEach(() => getClientRects.mockRestore());

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ColorPickerFieldComponent],
    }).compileComponents();
  });

  async function render(
    extra: Partial<ColorPickerFieldConfig> = {},
    value: unknown = null,
    control: FormControl = new FormControl(value)
  ) {
    const fixture = TestBed.createComponent(ColorPickerFieldComponent);
    const group = new FormGroup({ field: control });
    fixture.componentRef.setInput('config', { ...baseConfig, ...extra });
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
    return { fixture, group, control: getControl(group, 'field') };
  }

  const el = (f: ComponentFixture<ColorPickerFieldComponent>) =>
    f.nativeElement as HTMLElement;
  const trigger = (f: ComponentFixture<ColorPickerFieldComponent>) =>
    query<HTMLInputElement>(el(f), 'input.crispr-color-picker-input');
  /** The popover lives in the CDK overlay, outside the fixture's element */
  const panel = () =>
    document.querySelector<HTMLElement>('.crispr-color-panel');
  const swatches = () =>
    Array.from(
      document.querySelectorAll<HTMLButtonElement>('.crispr-color-swatch')
    );
  const swatch = (label: string) =>
    present(
      swatches().find(
        (s) =>
          s.querySelector('.crispr-color-swatch-label')?.textContent?.trim() ===
          label
      ),
      `a color labelled "${label}"`
    );

  async function openPanel(f: ComponentFixture<ColorPickerFieldComponent>) {
    trigger(f).click();
    await f.whenStable();
  }

  describe('trigger', () => {
    it('shows the label, the name of the chosen list color and its hex', async () => {
      const { fixture } = await render({}, '#1565C0');

      expect(el(fixture).querySelector('mat-label')?.textContent).toContain(
        'Color'
      );
      expect(trigger(fixture).value).toBe('Blue');
      expect(
        el(fixture).querySelector('.crispr-color-picker-hex')?.textContent
      ).toContain('#1565C0');
    });

    it('colors the dot with the value', async () => {
      const { fixture } = await render({}, '#1565C0');

      const dot = query(el(fixture), '.crispr-color-dot');
      expect(dot.style.backgroundColor).toBe('rgb(21, 101, 192)');
    });

    it('matches the value to a list color ignoring case and a missing #', async () => {
      const { fixture } = await render({}, '1565c0');

      expect(trigger(fixture).value).toBe('Blue');
    });

    it('shows "Custom" for a color that is not in the list', async () => {
      const { fixture } = await render({}, '#123456');

      expect(trigger(fixture).value).toBe('Custom');
      expect(
        el(fixture).querySelector('.crispr-color-picker-hex')?.textContent
      ).toContain('#123456');
    });

    it('shows no name and no hex while there is no color', async () => {
      const { fixture } = await render({}, null);

      expect(trigger(fixture).value).toBe('');
      expect(el(fixture).querySelector('.crispr-color-picker-hex')).toBeNull();
      expect(query(el(fixture), '.crispr-color-dot').classList).toContain(
        'crispr-color-dot-empty'
      );
    });

    it('follows a value set on the control from outside', async () => {
      const { fixture, control } = await render({}, '#1565C0');

      control.setValue('#C62828');
      await fixture.whenStable();

      expect(trigger(fixture).value).toBe('Red');
    });

    it('is a combobox that announces its popover', async () => {
      const { fixture } = await render();

      expect(trigger(fixture).getAttribute('role')).toBe('combobox');
      expect(trigger(fixture).getAttribute('aria-haspopup')).toBe('dialog');
      expect(trigger(fixture).getAttribute('aria-expanded')).toBe('false');
      expect(trigger(fixture).readOnly).toBe(true);
    });

    it('renders the hint', async () => {
      const { fixture } = await render({ hint: 'Shown on the calendar' });

      expect(el(fixture).querySelector('mat-hint')?.textContent).toContain(
        'Shown on the calendar'
      );
    });

    it('uses the outline appearance when configured', async () => {
      const { fixture } = await render({ appearance: 'outline' });

      expect(query(el(fixture), 'mat-form-field').classList).toContain(
        'mat-form-field-appearance-outline'
      );
    });

    it('sets the data-testid on the field', async () => {
      const { fixture } = await render();

      expect(
        query(el(fixture), 'mat-form-field').getAttribute('data-testid')
      ).toBe('field');
    });
  });

  describe('popover', () => {
    it('is closed until the field is clicked', async () => {
      const { fixture } = await render();
      expect(panel()).toBeNull();

      await openPanel(fixture);

      expect(panel()).not.toBeNull();
      expect(panel()?.getAttribute('role')).toBe('dialog');
      expect(panel()?.getAttribute('aria-label')).toBe('Choose Color');
      expect(trigger(fixture).getAttribute('aria-expanded')).toBe('true');
      expect(trigger(fixture).getAttribute('aria-controls')).toBe(panel()?.id);
    });

    it.each(['Enter', ' ', 'ArrowDown'])(
      'opens on %j pressed on the input',
      async (key) => {
        const { fixture } = await render();

        trigger(fixture).dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
        );
        await fixture.whenStable();

        expect(panel()).not.toBeNull();
      }
    );

    it('closes when the field is clicked again', async () => {
      const { fixture } = await render();
      await openPanel(fixture);

      await openPanel(fixture);

      expect(panel()).toBeNull();
    });

    it('closes on Escape and gives focus back to the input', async () => {
      const { fixture } = await render({}, '#1565C0');
      await openPanel(fixture);
      expect(document.activeElement).toBe(swatch('Blue'));

      swatch('Blue').dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
      await fixture.whenStable();

      expect(panel()).toBeNull();
      expect(document.activeElement).toBe(trigger(fixture));
    });

    it('closes on a click outside, and leaves the value alone', async () => {
      const { fixture, control } = await render({}, '#1565C0');
      await openPanel(fixture);

      document.body.click();
      await fixture.whenStable();

      expect(panel()).toBeNull();
      expect(control.value).toBe('#1565C0');
    });

    it('stays closed on a disabled field', async () => {
      const control = new FormControl({ value: '#1565C0', disabled: true });
      const { fixture } = await render({}, null, control);

      await openPanel(fixture);

      expect(panel()).toBeNull();
    });

    it('does not open from the keyboard on a disabled field', async () => {
      const control = new FormControl({ value: null, disabled: true });
      const { fixture } = await render({}, null, control);

      trigger(fixture).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      );
      await fixture.whenStable();

      expect(panel()).toBeNull();
    });
  });

  describe('color list', () => {
    it('lists the default palette, one button per color', async () => {
      const { fixture } = await render();
      await openPanel(fixture);

      expect(swatches().map((s) => s.textContent?.trim())).toEqual(
        DEFAULT_COLOR_PALETTE.map((color) => color.label)
      );
    });

    it('sets the control to the clicked color, marks it dirty and closes', async () => {
      const { fixture, control } = await render({}, '#1565C0');
      await openPanel(fixture);

      swatch('Red').click();
      await fixture.whenStable();

      expect(control.value).toBe('#C62828');
      expect(control.dirty).toBe(true);
      expect(panel()).toBeNull();
      expect(trigger(fixture).value).toBe('Red');
    });

    it('marks the chosen color pressed and gives it a check', async () => {
      const { fixture } = await render({}, '#1565C0');
      await openPanel(fixture);

      expect(swatch('Blue').getAttribute('aria-pressed')).toBe('true');
      expect(swatch('Blue').querySelector('svg')).not.toBeNull();
      expect(swatch('Red').getAttribute('aria-pressed')).toBe('false');
      expect(swatch('Red').querySelector('svg')).toBeNull();
    });

    it('picks black or white for the check by the color it sits on', async () => {
      const colors: ColorOption[] = [
        { label: 'Dark', value: '#212121' },
        { label: 'Light', value: '#FFB300' },
      ];
      const { fixture, control } = await render({ colors }, '#212121');
      await openPanel(fixture);
      expect(swatch('Dark').querySelector('svg')?.getAttribute('fill')).toBe(
        '#FFFFFF'
      );

      control.setValue('#FFB300');
      await fixture.whenStable();
      expect(swatch('Light').querySelector('svg')?.getAttribute('fill')).toBe(
        '#000000'
      );
    });

    it('moves focus to the chosen color when it opens, else to the first', async () => {
      const first = await render({}, '#1565C0');
      await openPanel(first.fixture);
      expect(document.activeElement).toBe(swatch('Blue'));
      first.fixture.destroy();

      const second = await render({}, null);
      await openPanel(second.fixture);
      expect(document.activeElement).toBe(swatch('Red'));
    });

    it('moves focus with the arrow keys, four to a row', async () => {
      const { fixture } = await render({}, '#C62828');
      await openPanel(fixture);

      const press = (key: string) =>
        (document.activeElement as HTMLElement).dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
        );
      press('ArrowRight');
      expect(document.activeElement).toBe(swatch('Orange'));
      press('ArrowDown');
      expect(document.activeElement).toBe(swatch('Blue'));
      press('ArrowLeft');
      press('ArrowUp');
      expect(document.activeElement).toBe(swatch('Red'));
      press('End');
      expect(document.activeElement).toBe(swatch('Black'));
      press('Home');
      expect(document.activeElement).toBe(swatch('Red'));
    });

    describe('with any number of colors', () => {
      const many: ColorOption[] = Array.from({ length: 27 }, (_, i) => ({
        label: `Color ${i + 1}`,
        value: `#${(i * 9).toString(16).padStart(2, '0')}${(255 - i * 9)
          .toString(16)
          .padStart(2, '0')}80`.toUpperCase(),
      }));

      it('renders a button for every color, in a four column grid', async () => {
        const { fixture } = await render({ colors: many });
        await openPanel(fixture);

        expect(swatches().length).toBe(27);
      });

      it('limits the list height to 320px by default and scrolls past it', async () => {
        const { fixture } = await render({ colors: many });
        await openPanel(fixture);

        const list = query(document.body, '.crispr-color-list');
        expect(list.style.maxHeight).toBe('320px');
      });

      it('takes the height to grow to from listMaxHeight', async () => {
        const { fixture } = await render({
          colors: many,
          listMaxHeight: '12rem',
        });
        await openPanel(fixture);

        expect(query(document.body, '.crispr-color-list').style.maxHeight).toBe(
          '12rem'
        );
      });

      it('can choose a color far down the list', async () => {
        const { fixture, control } = await render({ colors: many });
        await openPanel(fixture);

        swatch('Color 27').click();
        await fixture.whenStable();

        expect(control.value).toBe(many[26].value);
      });
    });

    it('takes colors from an observable', async () => {
      const { fixture } = await render({
        colors: of([{ label: 'Sky', value: '#87CEEB' }]),
      });
      await openPanel(fixture);

      expect(swatches().map((s) => s.textContent?.trim())).toEqual(['Sky']);
    });

    it('takes colors from a promise', async () => {
      const { fixture } = await render({
        colors: Promise.resolve([{ label: 'Sky', value: '#87CEEB' }]),
      });
      await openPanel(fixture);

      expect(swatches().map((s) => s.textContent?.trim())).toEqual(['Sky']);
    });

    it('takes colors from a function of the form group', async () => {
      const { fixture } = await render({
        colors: (group) => [
          { label: group ? 'From group' : 'No group', value: '#87CEEB' },
        ],
      });
      await openPanel(fixture);

      expect(swatches().map((s) => s.textContent?.trim())).toEqual([
        'From group',
      ]);
    });

    it('names a color of the configured list, and normalizes its value', async () => {
      const { fixture, control } = await render(
        { colors: [{ label: 'Sky', value: '87ceeb' }] },
        '#87CEEB'
      );
      expect(trigger(fixture).value).toBe('Sky');
      await openPanel(fixture);

      swatch('Sky').click();
      await fixture.whenStable();

      expect(control.value).toBe('#87CEEB');
    });

    it('leaves out a color whose value is not a hex color', async () => {
      const { fixture } = await render({
        colors: [
          { label: 'Good', value: '#87CEEB' },
          { label: 'Bad', value: 'skyblue' },
        ],
      });
      await openPanel(fixture);

      expect(swatches().map((s) => s.textContent?.trim())).toEqual(['Good']);
    });

    it('has every button typed, so none submits the form', async () => {
      const { fixture } = await render();
      await openPanel(fixture);

      for (const button of Array.from(document.querySelectorAll('button'))) {
        expect(button.getAttribute('type')).toBe('button');
      }
    });
  });

  describe('validation', () => {
    it('shows the required error once the field has been left empty', async () => {
      const { fixture } = await render(
        {},
        null,
        new FormControl(null, Validators.required)
      );
      expect(el(fixture).querySelector('p.tft-control-error')).toBeNull();

      trigger(fixture).focus();
      trigger(fixture).blur();
      await fixture.whenStable();

      expect(
        el(fixture).querySelector('p.tft-control-error')?.textContent
      ).toContain('required');
    });

    it('does not touch the field, or show the error, while its popover has the focus', async () => {
      const { fixture, control } = await render(
        {},
        null,
        new FormControl(null, Validators.required)
      );

      trigger(fixture).focus();
      await openPanel(fixture);
      await fixture.whenStable();

      expect(control.touched).toBe(false);
      expect(el(fixture).querySelector('p.tft-control-error')).toBeNull();
    });

    it('clears the required error when a color is chosen', async () => {
      const { fixture, control } = await render(
        {},
        null,
        new FormControl(null, Validators.required)
      );
      trigger(fixture).focus();
      trigger(fixture).blur();
      await fixture.whenStable();
      expect(control.invalid).toBe(true);

      await openPanel(fixture);
      swatch('Red').click();
      await fixture.whenStable();

      expect(control.valid).toBe(true);
      expect(
        el(fixture).querySelector('p.tft-control-error')?.textContent?.trim() ??
          ''
      ).toBe('');
    });
  });
});
