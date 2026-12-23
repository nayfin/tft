import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CrisprFormComponent } from '../../form/form.component';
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

type ColorPickerDensity = 0 | -1 | -2 | -3 | -4 | -5;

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
      // projected into the form field's suffix slot, not left in its infix
      expect(
        el(fixture).querySelector(
          '.mat-mdc-form-field-icon-suffix .crispr-color-picker-hex'
        )?.textContent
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

  describe('mode', () => {
    const tabs = () =>
      Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]'));
    const wheel = () =>
      document.querySelector<HTMLButtonElement>('.crispr-color-wheel');

    it('shows both tabs, on the list, by default', async () => {
      const { fixture } = await render({ mode: undefined });
      await openPanel(fixture);

      expect(tabs().map((tab) => tab.textContent?.trim())).toEqual([
        'Color list',
        'Color wheel',
      ]);
      expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
      expect(swatches().length).toBe(12);
      expect(wheel()).toBeNull();
    });

    it("shows only the list, without tabs, for 'list'", async () => {
      const { fixture } = await render({ mode: 'list' });
      await openPanel(fixture);

      expect(tabs().length).toBe(0);
      expect(swatches().length).toBe(12);
      expect(wheel()).toBeNull();
    });

    it("shows only the wheel, without tabs, for 'wheel'", async () => {
      const { fixture } = await render({ mode: 'wheel' });
      await openPanel(fixture);

      expect(tabs().length).toBe(0);
      expect(swatches().length).toBe(0);
      expect(wheel()).not.toBeNull();
    });

    it('switches panels when a tab is clicked, and back', async () => {
      const { fixture } = await render({ mode: 'both' });
      await openPanel(fixture);

      tabs()[1].click();
      await fixture.whenStable();
      expect(wheel()).not.toBeNull();
      expect(swatches().length).toBe(0);
      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
      expect(tabs()[0].getAttribute('aria-selected')).toBe('false');

      tabs()[0].click();
      await fixture.whenStable();
      expect(swatches().length).toBe(12);
      expect(wheel()).toBeNull();
    });

    it('moves between tabs with the arrow keys, Home and End', async () => {
      const { fixture } = await render({ mode: 'both' });
      await openPanel(fixture);
      const press = async (key: string) => {
        (document.activeElement as HTMLElement).dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
        );
        await fixture.whenStable();
      };
      expect(document.activeElement).toBe(tabs()[0]);

      await press('ArrowRight');
      expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(tabs()[1]);
      await press('ArrowLeft');
      expect(document.activeElement).toBe(tabs()[0]);
      await press('End');
      expect(document.activeElement).toBe(tabs()[1]);
      await press('Home');
      expect(document.activeElement).toBe(tabs()[0]);
    });

    it('keeps only the selected tab in the tab order, and links each tab to its panel', async () => {
      const { fixture } = await render({ mode: 'both' });
      await openPanel(fixture);

      expect(tabs().map((tab) => tab.getAttribute('tabindex'))).toEqual([
        '0',
        '-1',
      ]);
      const panelEl = present(
        document.getElementById(
          present(tabs()[0].getAttribute('aria-controls'), 'aria-controls')
        ),
        'the list panel'
      );
      expect(panelEl.getAttribute('role')).toBe('tabpanel');
      expect(panelEl.getAttribute('aria-labelledby')).toBe(tabs()[0].id);
    });

    it('opens on the list again after it was closed on the wheel', async () => {
      const { fixture } = await render({ mode: 'both' });
      await openPanel(fixture);
      tabs()[1].click();
      await fixture.whenStable();
      await openPanel(fixture); // closes it

      await openPanel(fixture);

      expect(swatches().length).toBe(12);
    });

    it("focuses the wheel when it opens in 'wheel' mode", async () => {
      const { fixture } = await render({ mode: 'wheel' });
      await openPanel(fixture);

      expect(document.activeElement).toBe(wheel());
    });
  });

  describe('color wheel', () => {
    const wheel = () =>
      present(
        document.querySelector<HTMLButtonElement>('.crispr-color-wheel'),
        'the wheel'
      );
    const hexInput = () =>
      query<HTMLInputElement>(document.body, 'input.crispr-color-hex-input');
    const okButton = () =>
      query<HTMLButtonElement>(document.body, '.crispr-color-ok');
    const cancelButton = () =>
      query<HTMLButtonElement>(document.body, '.crispr-color-cancel');
    const thumb = () => query(document.body, '.crispr-color-wheel-thumb');

    async function renderWheel(value: unknown = '#FF0000', extra = {}) {
      const result = await render({ mode: 'wheel', ...extra }, value);
      await openPanel(result.fixture);
      return result;
    }

    async function press(
      f: ComponentFixture<ColorPickerFieldComponent>,
      key: string,
      target: HTMLElement = wheel()
    ) {
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
      await f.whenStable();
    }

    /** A pointer event; jsdom has no PointerEvent, and the handlers read only these fields of it */
    function pointer(
      type: string,
      clientX: number,
      clientY: number,
      buttons = 1
    ) {
      return new MouseEvent(type, { clientX, clientY, buttons, bubbles: true });
    }

    beforeEach(() => {
      // a 200px disc at the origin, which jsdom's zero-size layout can't give
      jest
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockReturnValue(new DOMRect(0, 0, 200, 200));
    });
    afterEach(() => jest.restoreAllMocks());

    it('starts from the current color', async () => {
      await renderWheel('#00FF00');

      expect(hexInput().value).toBe('#00FF00');
      expect(parseFloat(thumb().style.left)).toBeCloseTo(
        50 + 50 * Math.sin((120 * Math.PI) / 180),
        3
      );
      expect(parseFloat(thumb().style.top)).toBeCloseTo(75, 3);
      expect(thumb().style.backgroundColor).toBe('rgb(0, 255, 0)');
    });

    it('puts the thumb at the angle and distance of the color', async () => {
      await renderWheel('#0000FF'); // hue 240, full saturation: left of the center

      expect(parseFloat(thumb().style.left)).toBeCloseTo(
        50 - 50 * Math.sin(Math.PI / 3),
        3
      );
      expect(parseFloat(thumb().style.top)).toBeCloseTo(50 + 50 * 0.5, 3);
    });

    it('starts from white when the field has no color', async () => {
      await renderWheel(null);

      expect(hexInput().value).toBe('#FFFFFF');
    });

    it('describes the hue and saturation to assistive technology', async () => {
      await renderWheel('#FF0000');

      expect(wheel().getAttribute('aria-label')).toBe(
        'Hue 0 degrees, saturation 100 percent. Use the arrow keys to adjust.'
      );
    });

    it('turns the hue 5 degrees with Right and Left, wrapping around', async () => {
      const { fixture } = await renderWheel('#FF0000');

      await press(fixture, 'ArrowRight');
      expect(wheel().getAttribute('aria-label')).toContain('Hue 5 degrees');
      expect(hexInput().value).toBe('#FF1500');

      await press(fixture, 'ArrowLeft');
      await press(fixture, 'ArrowLeft');
      expect(wheel().getAttribute('aria-label')).toContain('Hue 355 degrees');
    });

    it('changes the saturation by 5 percent with Up and Down, within 0 and 100', async () => {
      const { fixture } = await renderWheel('#FF0000');

      await press(fixture, 'ArrowDown');
      expect(wheel().getAttribute('aria-label')).toContain(
        'saturation 95 percent'
      );
      await press(fixture, 'ArrowUp');
      await press(fixture, 'ArrowUp');
      expect(wheel().getAttribute('aria-label')).toContain(
        'saturation 100 percent'
      );
    });

    it('ignores other keys, leaving them to the browser', async () => {
      const { fixture } = await renderWheel('#FF0000');
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
      });

      wheel().dispatchEvent(event);
      await fixture.whenStable();

      expect(event.defaultPrevented).toBe(false);
      expect(hexInput().value).toBe('#FF0000');
    });

    it('sets hue and saturation from a pointer press, by angle and distance from the center', async () => {
      const { fixture } = await renderWheel('#FF0000');

      // the right edge, level with the center: hue 90, full saturation
      wheel().dispatchEvent(pointer('pointerdown', 200, 100));
      await fixture.whenStable();

      expect(hexInput().value).toBe('#80FF00');
    });

    it('limits the saturation to 100 percent outside the disc', async () => {
      const { fixture } = await renderWheel('#FF0000');

      wheel().dispatchEvent(pointer('pointerdown', 900, 100));
      await fixture.whenStable();

      expect(wheel().getAttribute('aria-label')).toContain(
        'saturation 100 percent'
      );
    });

    it('follows the pointer while it is dragged, and not when no button is down', async () => {
      const { fixture } = await renderWheel('#FF0000');
      wheel().dispatchEvent(pointer('pointerdown', 200, 100));

      wheel().dispatchEvent(pointer('pointermove', 100, 200)); // bottom: hue 180
      await fixture.whenStable();
      expect(hexInput().value).toBe('#00FFFF');

      wheel().dispatchEvent(pointer('pointermove', 100, 0, 0)); // hovering
      await fixture.whenStable();
      expect(hexInput().value).toBe('#00FFFF');
    });

    it('sets the brightness from the slider', async () => {
      const { fixture } = await renderWheel('#FF0000');
      const slider = query<HTMLInputElement>(
        document.body,
        'input[matSliderThumb]'
      );
      expect(slider.getAttribute('aria-label')).toBe('Brightness');
      expect(slider.value).toBe('100');

      slider.value = '50';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await fixture.whenStable();

      expect(hexInput().value).toBe('#800000');
    });

    it('darkens the disc as the brightness falls', async () => {
      const { fixture } = await renderWheel('#800000');

      expect(
        parseFloat(
          query(document.body, '.crispr-color-wheel-shade').style.opacity
        )
      ).toBeCloseTo(1 - 128 / 255, 3);
      fixture.destroy();
    });

    describe('hex input', () => {
      async function type(
        f: ComponentFixture<ColorPickerFieldComponent>,
        text: string
      ) {
        hexInput().value = text;
        hexInput().dispatchEvent(new Event('input', { bubbles: true }));
        await f.whenStable();
      }

      it('takes #RRGGBB, and RRGGBB in either case, as the draft', async () => {
        const { fixture } = await renderWheel('#FF0000');

        await type(fixture, '#00ff00');
        expect(thumb().style.backgroundColor).toBe('rgb(0, 255, 0)');

        await type(fixture, '0000ff');
        expect(thumb().style.backgroundColor).toBe('rgb(0, 0, 255)');
        expect(okButton().disabled).toBe(false);
      });

      it('flags something that is not a color, and keeps OK off until it is one', async () => {
        const { fixture } = await renderWheel('#FF0000');

        await type(fixture, '#12');

        expect(hexInput().getAttribute('aria-invalid')).toBe('true');
        expect(document.body.textContent).toContain('Enter 6 hex digits');
        expect(okButton().disabled).toBe(true);
        // the draft is still the last color
        expect(thumb().style.backgroundColor).toBe('rgb(255, 0, 0)');

        await type(fixture, '#123456');
        expect(hexInput().getAttribute('aria-invalid')).toBe('false');
        expect(okButton().disabled).toBe(false);
      });

      it('keeps flagged text when the input is left, and shows a valid color as #RRGGBB', async () => {
        const { fixture } = await renderWheel('#FF0000');

        await type(fixture, '12');
        hexInput().dispatchEvent(new Event('blur'));
        await fixture.whenStable();
        expect(hexInput().value).toBe('12');

        await type(fixture, 'abcdef');
        hexInput().dispatchEvent(new Event('blur'));
        await fixture.whenStable();
        expect(hexInput().value).toBe('#ABCDEF');
      });

      it('commits a valid color on Enter', async () => {
        const { fixture, control } = await renderWheel('#FF0000');
        await type(fixture, '#00ff00');

        hexInput().dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
        );
        await fixture.whenStable();

        expect(control.value).toBe('#00FF00');
        expect(panel()).toBeNull();
      });

      it('does not commit on Enter while the text is not a color', async () => {
        const { fixture, control } = await renderWheel('#FF0000');
        await type(fixture, '#12');

        hexInput().dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
        );
        await fixture.whenStable();

        expect(control.value).toBe('#FF0000');
        expect(panel()).not.toBeNull();
      });
    });

    describe('OK and Cancel', () => {
      it('OK sets the control to the draft, marks it dirty and closes', async () => {
        const { fixture, control } = await renderWheel('#FF0000');
        await press(fixture, 'ArrowRight');
        expect(control.value).toBe('#FF0000');

        okButton().click();
        await fixture.whenStable();

        expect(control.value).toBe('#FF1500');
        expect(control.dirty).toBe(true);
        expect(panel()).toBeNull();
        expect(trigger(fixture).value).toBe('Custom');
      });

      it('Cancel closes without changing the control', async () => {
        const { fixture, control } = await renderWheel('#FF0000');
        await press(fixture, 'ArrowRight');

        cancelButton().click();
        await fixture.whenStable();

        expect(control.value).toBe('#FF0000');
        expect(control.dirty).toBe(false);
        expect(panel()).toBeNull();
      });

      it('Escape closes without changing the control', async () => {
        const { fixture, control } = await renderWheel('#FF0000');
        await press(fixture, 'ArrowRight');

        await press(fixture, 'Escape');

        expect(control.value).toBe('#FF0000');
        expect(panel()).toBeNull();
      });

      it('starts the wheel over from the control after a Cancel', async () => {
        const { fixture } = await renderWheel('#FF0000');
        await press(fixture, 'ArrowRight');
        cancelButton().click();
        await fixture.whenStable();

        await openPanel(fixture);

        expect(hexInput().value).toBe('#FF0000');
      });

      it('names a wheel color that is in the list by its label', async () => {
        const { fixture } = await renderWheel('#FF0000');
        await type_(fixture, '#c62828');

        okButton().click();
        await fixture.whenStable();

        expect(trigger(fixture).value).toBe('Red');
      });

      async function type_(
        f: ComponentFixture<ColorPickerFieldComponent>,
        text: string
      ) {
        hexInput().value = text;
        hexInput().dispatchEvent(new Event('input', { bubbles: true }));
        await f.whenStable();
      }
    });

    it('commits a wheel color in both mode, from the wheel tab', async () => {
      const { fixture, control } = await render({ mode: 'both' }, '#FF0000');
      await openPanel(fixture);
      Array.from(
        document.querySelectorAll<HTMLElement>('[role="tab"]')
      )[1].click();
      await fixture.whenStable();

      await press(fixture, 'ArrowRight');
      okButton().click();
      await fixture.whenStable();

      expect(control.value).toBe('#FF1500');
    });
  });

  describe('density', () => {
    /** The picker in a form with the given density; the field loads lazily, so wait until it is there */
    async function renderInForm(density?: ColorPickerDensity) {
      const fixture = TestBed.createComponent(CrisprFormComponent);
      fixture.componentRef.setInput('config', {
        density,
        fields: [
          {
            ...baseConfig,
            mode: 'both',
            controlType: ControlType.COLOR_PICKER,
          },
        ],
      });
      fixture.componentRef.setInput('form', new FormGroup({}));
      for (let i = 0; i < 5; i++) await fixture.whenStable();
      const input = query<HTMLInputElement>(
        fixture.nativeElement,
        'input.crispr-color-picker-input'
      );
      input.click();
      for (let i = 0; i < 3; i++) await fixture.whenStable();
      return fixture;
    }

    afterEach(() => {
      document
        .querySelectorAll('.cdk-overlay-container')
        .forEach((c) => (c.innerHTML = ''));
    });

    // The form sets Material's density tokens on its host, which the overlay (under <body>) does not inherit from,
    // so the popover carries the form's density itself and its styles set the tokens under it.
    it.each([-1, -3, -5] as const)(
      'gives the popover the form density %i',
      async (density) => {
        await renderInForm(density);

        expect(panel()?.getAttribute('data-density')).toBe(String(density));
      }
    );

    it('leaves the popover at the default density in a form without one', async () => {
      await renderInForm();

      expect(panel()).not.toBeNull();
      expect(panel()?.hasAttribute('data-density')).toBe(false);
    });

    it('leaves the popover at the default density outside a form', async () => {
      const { fixture } = await render();
      await openPanel(fixture);

      expect(panel()?.hasAttribute('data-density')).toBe(false);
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
