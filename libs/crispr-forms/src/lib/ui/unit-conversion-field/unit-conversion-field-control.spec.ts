import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { CrisprFormComponent } from '../../form/form.component';
import {
  ControlType,
  FormConfig,
  UnitConversionFieldConfig,
} from '../../utils';
import { getControl, query } from '../../../test-helpers';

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
});
