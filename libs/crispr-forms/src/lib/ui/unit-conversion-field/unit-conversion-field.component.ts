/* eslint-disable @nx/enforce-module-boundaries */
import { CommonModule } from '@angular/common';
import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule, FormControl } from '@angular/forms';
import { MatOptionModule } from '@angular/material/core';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { combineLatest, Observable } from 'rxjs';
import { startWith } from 'rxjs/operators';
import { OptionComponent } from '../option';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { FieldContainerComponent } from '../field-container';
import { InfoComponent } from '../info';
import {
  ControlValue,
  observablifyOptions,
  SelectOption,
  UnitConversionFieldConfig,
} from '../../utils';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { injectFormFieldAppearance } from '../form-field-appearance';

const defaultConfig: Partial<UnitConversionFieldConfig> = {};

/** The display value, as the config's `storedValueConversion` declares it */
type DisplayValue = Parameters<
  UnitConversionFieldConfig['storedValueConversion']
>[0];

@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'crispr-unit-conversion-field',
  templateUrl: './unit-conversion-field.component.html',
  styleUrls: ['./unit-conversion-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    InfoComponent,
    OptionComponent,
    ReactiveFormsModule,
    FieldContainerComponent,
    MatInputModule,
    MatSelectModule,
    MatOptionModule,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
  ],
  standalone: true,
})
export class UnitConversionFieldComponent
  extends CrisprControlComponent<UnitConversionFieldConfig>
  implements OnInit
{
  override defaultConfig = defaultConfig;
  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );

  displayValueControl = new FormControl();
  unitSelectControl = new FormControl();
  /** The units to choose from. Only set (in ngOnInit) when the config has `showUnitSelect`. */
  unitOptions$: Observable<SelectOption[]> | undefined;

  override ngOnInit() {
    const config = this.config();
    super.ngOnInit();
    // TODO: Validators need work. validation is tricky because the input needs to be validated against but the validator will compare against the controls value
    // this.displayValueControl.setValidators(this.config.validators);

    const displayValue$ = this.displayValueControl.valueChanges.pipe(
      startWith(this.displayValueControl.value)
    );
    // setup all required pieces when showing a field for selecting units
    let values$: Observable<[DisplayValue] | [DisplayValue, unknown]> =
      combineLatest([displayValue$]);
    if (config.showUnitSelect === true) {
      const group = this.group();
      const selectableUnits = config.selectableUnits;
      // observablifyOptions calls a function with the group it is given, here the same group. The config type only
      // allows a function, but an untyped config (a SUB_GROUP's fields, say) can pass an array, promise or observable,
      // which observablifyOptions has always accepted, so anything else is passed through unchanged.
      this.unitOptions$ = observablifyOptions(
        typeof selectableUnits === 'function'
          ? () => selectableUnits(group)
          : selectableUnits,
        group
      );
      values$ = combineLatest([
        displayValue$,
        this.unitSelectControl.valueChanges.pipe(
          startWith(config.initialDisplayUnit || null)
        ),
      ]);
      this.unitSelectControl.setValue(config.initialDisplayUnit || null);
    }

    values$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([displayValue, unitValue]) => {
        const computedValue = this.config().storedValueConversion(
          displayValue,
          unitValue
        );
        this.control()?.setValue(computedValue);
      });
  }

  setInitialDisplayValue(storedValue: unknown, unit: unknown) {
    const initialDisplayValue = this.config().initialDisplayValueConversion(
      storedValue,
      unit
    );
    this.displayValueControl.setValue(initialDisplayValue);
  }

  /**
   * We override the 'setControlValue' we inherited from crisprControlMixin and add our custom logic,
   * This function gets called onInit because were object oriented. it's so great, so great that I'm
   * typing a paragraph to explain what the hell is going on...
   * @param value the initial value for the control passed down from the form components input
   */
  override setControlValue(value: ControlValue) {
    const config = this.config();
    const initialUnitValue = config.showUnitSelect
      ? config?.initialDisplayUnit
      : null;
    this.setInitialDisplayValue(value, initialUnitValue);
  }
}
