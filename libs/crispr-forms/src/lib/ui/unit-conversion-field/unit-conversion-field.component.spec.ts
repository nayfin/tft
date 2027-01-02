import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { MatSelect } from '@angular/material/select';
import { By } from '@angular/platform-browser';
import { BehaviorSubject } from 'rxjs';
import { ControlType, UnitConversionFieldConfig } from '../../utils';
import { UnitConversionFieldComponent } from './unit-conversion-field.component';
import { getControl, query } from '../../../test-helpers';

describe('UnitConversionFieldComponent', () => {
  let component: UnitConversionFieldComponent;
  let fixture: ComponentFixture<UnitConversionFieldComponent>;
  let group: FormGroup;

  const config: UnitConversionFieldConfig = {
    controlName: 'field',
    controlType: ControlType.UNIT_CONVERSION,
    label: 'Length',
    showUnitSelect: false,
    initialDisplayValueConversion: (value) => Number(value),
    storedValueConversion: (value) => Number(value),
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UnitConversionFieldComponent],
    }).compileComponents();

    group = new FormGroup({ field: new FormControl(null) });
    fixture = TestBed.createComponent(UnitConversionFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the label', () => {
    expect(fixture.nativeElement.textContent).toContain('Length');
  });

  it('should store the converted display value on the control', async () => {
    component.displayValueControl.setValue('5');
    await fixture.whenStable();

    expect(getControl(group, 'field').value).toBe(5);
  });

  describe('storedValueConversion returning null', () => {
    beforeEach(async () => {
      fixture = TestBed.createComponent(UnitConversionFieldComponent);
      component = fixture.componentInstance;
      group = new FormGroup({ field: new FormControl(null) });
      const nullableConfig: UnitConversionFieldConfig = {
        ...config,
        storedValueConversion: (value) =>
          value === '' || value == null ? null : Number(value),
      };
      fixture.componentRef.setInput('config', nullableConfig);
      fixture.componentRef.setInput('group', group);
      await fixture.whenStable();
    });

    it('stores null, not 0, when the display value is emptied', async () => {
      component.displayValueControl.setValue('5');
      await fixture.whenStable();
      component.displayValueControl.setValue('');
      await fixture.whenStable();

      expect(getControl(group, 'field').value).toBeNull();
    });

    it('still stores a typed 0 as 0', async () => {
      component.displayValueControl.setValue('0');
      await fixture.whenStable();

      expect(getControl(group, 'field').value).toBe(0);
    });
  });

  describe('selectableUnits', () => {
    const units = [
      { label: 'feet', value: 'ft' },
      { label: 'inches', value: 'in' },
    ];

    async function render(selectableUnits: unknown) {
      fixture = TestBed.createComponent(UnitConversionFieldComponent);
      component = fixture.componentInstance;
      group = new FormGroup({ field: new FormControl(null) });
      // an untyped config (a SUB_GROUP's fields are untyped) can pass anything; setInput takes it as it is
      fixture.componentRef.setInput('config', {
        ...config,
        showUnitSelect: true,
        initialDisplayUnit: 'ft',
        selectableUnits,
      });
      fixture.componentRef.setInput('group', group);
      await fixture.whenStable();
    }

    async function renderedOptions(): Promise<string[]> {
      query(fixture.nativeElement, '.mat-mdc-select-trigger').click();
      await fixture.whenStable();
      return Array.from(document.querySelectorAll('mat-option')).map(
        (option) => option.textContent?.trim() ?? ''
      );
    }

    it('renders the options of a selectableUnits function', async () => {
      await render(() => units);

      expect(await renderedOptions()).toEqual(['feet', 'inches']);
    });

    it('renders the options of a selectableUnits array, which an untyped config can pass', async () => {
      await render(units);

      expect(await renderedOptions()).toEqual(['feet', 'inches']);
    });

    it('keeps the rendered options when new objects have the same values', async () => {
      const copy = () => units.map((unit) => ({ ...unit }));
      const units$ = new BehaviorSubject(copy());
      await render(() => units$);
      const rendered = () =>
        (
          fixture.debugElement.query(By.directive(MatSelect))
            .componentInstance as MatSelect
        ).options.toArray();
      const before = rendered();

      units$.next(copy());
      await fixture.whenStable();

      expect(before.length).toBe(2);
      rendered().forEach((option, i) => expect(option).toBe(before[i]));
    });
  });

  describe('null and 0 on load', () => {
    const setup = async (initialValue: number | null) => {
      fixture = TestBed.createComponent(UnitConversionFieldComponent);
      component = fixture.componentInstance;
      // as the form builds it: with the field's value
      group = new FormGroup({
        field: new FormControl(initialValue, Validators.required),
      });
      const nullableConfig: UnitConversionFieldConfig = {
        ...config,
        initialDisplayValueConversion: (value) =>
          value == null ? null : Number(value),
        storedValueConversion: (value) =>
          value === '' || value == null ? null : Number(value),
      };
      fixture.componentRef.setInput('config', nullableConfig);
      fixture.componentRef.setInput('group', group);
      fixture.componentRef.setInput('value', initialValue);
      await fixture.whenStable();
    };

    it('keeps a stored 0 as 0', async () => {
      await setup(0);

      expect(component.displayValueControl.value).toBe(0);
      expect(getControl(group, 'field').value).toBe(0);
    });

    it('keeps a missing value null, so a required field is invalid', async () => {
      await setup(null);

      expect(component.displayValueControl.value).toBeNull();
      expect(getControl(group, 'field').value).toBeNull();
      expect(getControl(group, 'field').valid).toBe(false);
    });
  });
});
