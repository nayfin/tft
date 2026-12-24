import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { CrisprFormComponent } from '../../form/form.component';
import {
  ControlType,
  FormConfig,
  UnitConversionFieldConfig,
} from '../../utils';
import { getControl, query } from '../../../test-helpers';
import { UnitConversionFieldComponent } from './unit-conversion-field.component';

const METERS: Record<string, number> = { ft: 0.3048, in: 0.0254 };

const length = (
  overrides: Partial<UnitConversionFieldConfig> = {}
): UnitConversionFieldConfig =>
  ({
    controlName: 'length',
    controlType: ControlType.UNIT_CONVERSION,
    label: 'Length',
    showUnitSelect: true,
    initialDisplayUnit: 'ft',
    selectableUnits: () => [
      { label: 'feet', value: 'ft' },
      { label: 'inches', value: 'in' },
    ],
    initialDisplayValueConversion: (stored: number | null, unit: string) =>
      stored == null ? null : stored / METERS[unit],
    storedValueConversion: (display: unknown, unit: string) =>
      display === '' || display == null ? null : Number(display) * METERS[unit],
    ...overrides,
  } as UnitConversionFieldConfig);

describe('UnitConversionFieldComponent and its control', () => {
  let fixture: ComponentFixture<CrisprFormComponent>;

  async function createForm(
    config: FormConfig = { fields: [length()] },
    value: Record<string, number | null> | null = { length: 0.3048 },
    beforeRender?: () => void
  ) {
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('value', value);
    if (beforeRender) {
      // builds the form; the field's component is loaded lazily, so it has not rendered yet
      fixture.detectChanges();
      beforeRender();
    }
    await settle();
  }

  async function settle() {
    await fixture.whenStable();
    // the field component is created after its dynamic import resolves
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  const control = () => getControl(fixture.componentInstance.form(), 'length');
  const numberInput = () =>
    query<HTMLInputElement>(fixture.nativeElement, 'input[type="number"]');
  const unitSelect = () =>
    query<HTMLElement>(fixture.nativeElement, 'mat-select');

  async function type(text: string) {
    numberInput().value = text;
    numberInput().dispatchEvent(new Event('input'));
    await settle();
  }

  async function selectUnit(label: string) {
    query(fixture.nativeElement, '.mat-mdc-select-trigger').click();
    await settle();
    const option = Array.from(
      document.querySelectorAll<HTMLElement>('mat-option')
    ).find((el) => el.textContent?.trim() === label);
    option?.click();
    await settle();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CrisprFormComponent],
    }).compileComponents();
  });

  describe('disabled state', () => {
    it('disables the number input and unit select while the control is disabled', async () => {
      await createForm();

      control().disable();
      await settle();

      expect(numberInput().disabled).toBe(true);
      expect(unitSelect().getAttribute('aria-disabled')).toBe('true');

      control().enable();
      await settle();

      expect(numberInput().disabled).toBe(false);
      expect(unitSelect().getAttribute('aria-disabled')).toBe('false');
      expect(control().value).toBeCloseTo(0.3048);
    });

    it('follows disabledCallback, which disables without an event', async () => {
      const disabled$ = new Subject<boolean>();
      await createForm({
        fields: [length({ disabledCallback: () => disabled$ })],
      });

      disabled$.next(true);
      await settle();
      expect(numberInput().disabled).toBe(true);

      disabled$.next(false);
      await settle();
      expect(numberInput().disabled).toBe(false);
    });

    it('starts disabled when the control was disabled before the field rendered', async () => {
      await createForm(undefined, undefined, () => control().disable());

      expect(numberInput().disabled).toBe(true);
    });
  });

  describe('values set on the control', () => {
    it.each([
      ['setValue', () => control().setValue(0.6096)],
      [
        'setValue without an event',
        () => control().setValue(0.6096, { emitEvent: false }),
      ],
      [
        'patchValue on the form',
        () => fixture.componentInstance.form().patchValue({ length: 0.6096 }),
      ],
    ])('shows a value set by %s', async (_name, write) => {
      await createForm();

      write();
      await settle();

      expect(numberInput().value).toBe('2');
      expect(control().value).toBeCloseTo(0.6096);
    });

    it('shows it in the selected unit', async () => {
      await createForm();
      await selectUnit('inches');

      control().setValue(0.0254 * 5);
      await settle();

      expect(Number(numberInput().value)).toBeCloseTo(5);
    });

    it('does not convert the value back and store it again', async () => {
      await createForm({
        fields: [
          length({
            initialDisplayValueConversion: (stored) =>
              stored == null ? null : Math.round(Number(stored)),
          }),
        ],
      });
      const emitted: unknown[] = [];
      control().valueChanges.subscribe((value) => emitted.push(value));

      control().setValue(5.4);
      await settle();

      expect(numberInput().value).toBe('5');
      expect(control().value).toBe(5.4);
      expect(emitted).toEqual([5.4]);
    });

    it('leaves the typed text alone when the written value is the one it stands for', async () => {
      await createForm();
      await type('1.50');

      control().setValue(1.5 * 0.3048);
      await settle();

      expect(numberInput().value).toBe('1.50');
    });

    it('shows the value again after the value input returns to what the field was loaded with', async () => {
      await createForm();
      await type('3');

      // the field's own value input is unchanged, only the form is patched
      fixture.componentRef.setInput('value', { length: 0.3048 });
      await settle();

      expect(numberInput().value).toBe('1');
      expect(control().value).toBeCloseTo(0.3048);
    });

    it('shows a changed value input in the selected unit and keeps the stored value', async () => {
      await createForm();
      await selectUnit('inches');

      fixture.componentRef.setInput('value', { length: 0.0254 * 24 });
      await settle();

      expect(Number(numberInput().value)).toBeCloseTo(24);
      expect(control().value).toBeCloseTo(0.0254 * 24);
    });

    it('stores a changed value input as given, where the conversion rounds', async () => {
      await createForm({
        fields: [
          length({
            initialDisplayValueConversion: (stored) =>
              stored == null ? null : Math.round(Number(stored)),
            storedValueConversion: (display) =>
              display == null ? null : Number(display),
          }),
        ],
      });
      const emitted: unknown[] = [];
      control().valueChanges.subscribe((value) => emitted.push(value));

      fixture.componentRef.setInput('value', { length: 5.4 });
      await settle();

      expect(numberInput().value).toBe('5');
      expect(control().value).toBe(5.4);
      expect(emitted).toEqual([5.4]);
    });

    it('keeps and shows a value patched before the field rendered', async () => {
      await createForm(undefined, { length: 0.3048 }, () =>
        fixture.componentInstance.form().patchValue({ length: 0.9144 })
      );

      expect(Number(numberInput().value)).toBeCloseTo(3);
      expect(control().value).toBe(0.9144);
    });

    it('keeps a value patched before the field rendered when there is no value input', async () => {
      await createForm(undefined, null, () =>
        control().setValue(0.6096, { emitEvent: false })
      );

      expect(Number(numberInput().value)).toBeCloseTo(2);
      expect(control().value).toBe(0.6096);
    });
  });

  describe('typing', () => {
    it('stores the converted value, dirties the control and touches it on blur', async () => {
      await createForm();

      await type('2');

      expect(control().value).toBeCloseTo(0.6096);
      expect(control().dirty).toBe(true);
      expect(control().touched).toBe(false);

      numberInput().dispatchEvent(new Event('blur'));

      expect(control().touched).toBe(true);
    });

    it('is pristine after loading', async () => {
      await createForm();

      expect(control().pristine).toBe(true);
    });
  });

  describe('the loaded value', () => {
    // neither conversion round-trips: a load write would change both values
    const rounding = (name: string) =>
      length({
        controlName: name,
        initialDisplayValueConversion: (stored) =>
          stored == null ? null : Math.round(Number(stored)),
        storedValueConversion: (display) => Number(display),
      });
    /** Subscribes to the form, its output and the named controls before the fields render */
    const record = (emitted: unknown[], paths: string[]) => () => {
      const component = fixture.componentInstance;
      component.valueChanges.subscribe((v) => emitted.push(['output', v]));
      component.form().valueChanges.subscribe((v) => emitted.push(['form', v]));
      paths.forEach((path) =>
        getControl(component.form(), path).valueChanges.subscribe((v) =>
          emitted.push([path, v])
        )
      );
    };

    it('is kept, and emitted unchanged like that of other fields', async () => {
      const emitted: unknown[] = [];
      await createForm(
        { fields: [rounding('length'), rounding('depth')] },
        { length: 5.4 },
        record(emitted, ['length', 'depth'])
      );

      const form = fixture.componentInstance.form();
      expect(fixture.nativeElement.querySelectorAll('input').length).toBe(2);
      expect(form.getRawValue()).toEqual({ length: 5.4, depth: null });
      expect(emitted).toContainEqual(['length', 5.4]);
      expect(emitted).toContainEqual(['depth', null]);
      const loaded = { length: 5.4, depth: null };
      expect(emitted).toContainEqual(['form', loaded]);
      expect(emitted).toContainEqual(['output', loaded]);
      expect(form.pristine).toBe(true);
    });

    it('is kept in a sub group', async () => {
      const emitted: unknown[] = [];
      await createForm(
        {
          fields: [
            {
              controlName: 'box',
              controlType: ControlType.SUB_GROUP,
              fields: [rounding('height')],
            },
          ],
        },
        null,
        () =>
          getControl(
            fixture.componentInstance.form(),
            'box.height'
          ).valueChanges.subscribe((v) => emitted.push(v))
      );
      // the sub group's fields load after the sub group does
      await settle();

      expect(numberInput().value).toBe('');
      expect(fixture.componentInstance.form().getRawValue()).toEqual({
        box: { height: null },
      });
      expect(emitted).toEqual([null]);
    });

    it('is emitted unchanged by the field itself', async () => {
      const group = new FormGroup({ length: new FormControl(5.4) });
      const field = TestBed.createComponent(UnitConversionFieldComponent);
      field.componentRef.setInput('config', rounding('length'));
      field.componentRef.setInput('group', group);
      field.componentRef.setInput('value', 5.4);
      const emitted: unknown[] = [];
      group.valueChanges.subscribe((v) => emitted.push(v));
      getControl(group, 'length').valueChanges.subscribe((v) =>
        emitted.push(v)
      );
      field.componentInstance.valueChanges.subscribe((v) => emitted.push(v));

      await field.whenStable();

      expect(group.getRawValue()).toEqual({ length: 5.4 });
      // the control, the field's output, then the group
      expect(emitted).toEqual([5.4, 5.4, { length: 5.4 }]);
    });

    it('is validated, and the status reported', async () => {
      const statuses: unknown[] = [];
      await createForm({ fields: [length({ max: 1 })] }, { length: 2 }, () =>
        fixture.componentInstance
          .form()
          .statusChanges.subscribe((s) => statuses.push(s))
      );

      expect(control().value).toBe(2);
      expect(control().hasError('max')).toBe(true);
      expect(fixture.componentInstance.form().invalid).toBe(true);
      expect(statuses.at(-1)).toBe('INVALID');
      expect(fixture.componentInstance.invalidFields()).toMatchObject([
        { path: 'length', errorKey: 'max' },
      ]);
      const field = fixture.debugElement.query(
        By.directive(UnitConversionFieldComponent)
      ).componentInstance as UnitConversionFieldComponent;
      expect(field.controlValid()).toBe(false);
    });
  });

  describe('min, max and validators', () => {
    // limits in the stored unit: meters
    const limited = () => ({ fields: [length({ min: 0.3048, max: 3.048 })] });
    const messages = () =>
      Array.from(
        fixture.nativeElement.querySelectorAll('p.tft-control-error')
      ).map((p) => (p as HTMLElement).textContent?.trim());
    const outlined = () =>
      query(fixture.nativeElement, '.number-field').classList.contains(
        'mat-form-field-invalid'
      );

    async function blur() {
      numberInput().dispatchEvent(new Event('blur'));
      await settle();
    }

    it('validates the stored value against min and max', async () => {
      await createForm(limited());

      control().setValue(0.3);
      expect(control().hasError('min')).toBe(true);
      expect(fixture.componentInstance.form().invalid).toBe(true);

      control().setValue(3.1);
      expect(control().hasError('max')).toBe(true);
      expect(control().hasError('min')).toBe(false);

      control().setValue(1);
      expect(control().errors).toBeNull();
    });

    it('uses the same limit in every unit, allowing for the rounding of the conversion', async () => {
      await createForm(limited());
      await selectUnit('inches');

      await type('12');
      expect(control().value).not.toBe(0.3048);
      expect(control().errors).toBeNull();

      await type('11.9');
      expect(control().hasError('min')).toBe(true);
    });

    it('gives the error the limit and the value in the selected unit', async () => {
      await createForm(limited());

      await type('0.5');
      expect(control().errors?.['min']).toEqual({ min: 1, actual: 0.5 });

      await selectUnit('inches');
      expect(control().errors?.['min'].min).toBeCloseTo(12);
      expect(control().errors?.['min'].actual).toBeCloseTo(0.5);
    });

    it('rounds the float noise of the conversion out of the error and the attributes', async () => {
      await createForm(limited());
      await selectUnit('inches');

      await type('11.9');

      expect(control().errors?.['min']).toEqual({ min: 12, actual: 11.9 });
      expect(numberInput().getAttribute('min')).toBe('12');
      expect(numberInput().getAttribute('max')).toBe('120');
    });

    it('swaps the attributes when the conversion decreases', async () => {
      await createForm(
        {
          fields: [
            length({
              min: 2,
              max: 4,
              initialDisplayValueConversion: (stored) =>
                stored == null ? null : 100 / Number(stored),
              storedValueConversion: (display) =>
                display == null || display === ''
                  ? null
                  : 100 / Number(display),
            }),
          ],
        },
        { length: 2.5 }
      );

      expect(numberInput().getAttribute('min')).toBe('25');
      expect(numberInput().getAttribute('max')).toBe('50');
    });

    it('lists a field that breaks a limit as invalid', async () => {
      await createForm(limited());

      await type('20');

      expect(fixture.componentInstance.invalidFields()).toMatchObject([
        { path: 'length', errorKey: 'max' },
      ]);
    });

    it('has no limit error when empty', async () => {
      await createForm(limited());

      await type('');

      expect(control().value).toBeNull();
      expect(control().errors).toBeNull();
    });

    it('keeps the validators of the config', async () => {
      await createForm({
        fields: [length({ min: 0.3048, validators: [Validators.required] })],
      });

      await type('');
      expect(control().errors).toEqual({ required: true });

      await type('0.5');
      expect(control().errors).toMatchObject({ min: {} });
    });

    it('keeps its limits on a control that outlives the field', async () => {
      await createForm(limited());
      const stored = control();

      fixture.destroy();
      stored.setValue(0.1);

      expect(stored.hasError('min')).toBe(true);
      stored.setValue(1);
      expect(stored.errors).toBeNull();
    });

    it('does not stack limit validators when a field is rendered again on its control', async () => {
      await createForm(limited());
      const stored = control();
      const second = TestBed.createComponent(UnitConversionFieldComponent);
      // a looser limit, so one left over from the first field would show
      second.componentRef.setInput('config', length({ min: 0.1 }));
      second.componentRef.setInput('group', fixture.componentInstance.form());
      await second.whenStable();

      stored.setValue(0.2);

      expect(stored.errors).toBeNull();
      second.destroy();
    });

    it('sets the converted limits as attributes of the number input, without validating it', async () => {
      await createForm(limited());

      expect(numberInput().getAttribute('min')).toBe('1');
      expect(Number(numberInput().getAttribute('max'))).toBeCloseTo(10);

      await selectUnit('inches');
      expect(Number(numberInput().getAttribute('min'))).toBeCloseTo(12);

      await type('1');
      const field = fixture.debugElement.query(
        By.directive(UnitConversionFieldComponent)
      ).componentInstance as UnitConversionFieldComponent;
      expect(field.displayValueControl.errors).toBeNull();
    });

    it('shows one message under the field once it is left, with a red outline', async () => {
      await createForm(limited());

      await type('0.5');
      expect(messages()).toEqual([]);
      expect(outlined()).toBe(false);

      await blur();
      expect(messages()).toEqual([
        'The minimum allowed value is 1, actual value is 0.5',
      ]);
      expect(outlined()).toBe(true);

      await type('2');
      expect(messages()).toEqual([]);
      expect(outlined()).toBe(false);
    });

    it('shows the message of a config validator on submit', async () => {
      await createForm(
        { fields: [length({ validators: [Validators.required] })] },
        null
      );
      expect(messages()).toEqual([]);

      fixture.componentInstance.triggerSubmit();
      await settle();

      expect(messages()).toEqual(['This field is required']);
      expect(outlined()).toBe(true);
    });

    it('has no error while disabled', async () => {
      await createForm(limited());
      await type('0.5');
      await blur();

      control().disable({ emitEvent: false });
      await settle();

      expect(control().errors).toBeNull();
      expect(messages()).toEqual([]);
      expect(outlined()).toBe(false);
    });
  });
});
