/* eslint-disable @nx/enforce-module-boundaries */
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  inject,
  OnInit,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ControlValueAccessor,
  FormControl,
  ReactiveFormsModule,
} from '@angular/forms';
import { MatOptionModule } from '@angular/material/core';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { merge, Observable } from 'rxjs';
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
import { ControlBridgeDirective } from './control-bridge.directive';

const defaultConfig: Partial<UnitConversionFieldConfig> = {};

/** Whether two stored values are the same one, allowing for the rounding of a unit conversion */
function sameStoredValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return (
      Object.is(a, b) ||
      Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b))
    );
  }
  return (a ?? null) === (b ?? null);
}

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
    ControlBridgeDirective,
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
  /** The control that holds the stored value, typed for the bridge's `[formControl]` */
  readonly storedControl = computed(() => this.control() as FormControl);

  private readonly changeDetector = inject(ChangeDetectorRef);
  /** Whether the `value` input's first value was seen. The field is loaded from its control instead. */
  private valueInputSeen = false;

  /** Stores what the user entered. Angular's registered callback applies the control's `updateOn`. */
  private storeViewValue: (value: unknown) => void = (value) =>
    this.control()?.setValue(value);
  private touchControl: () => void = () => this.control()?.markAsTouched();

  /** What the bridge passes between the stored control and the visible inputs */
  readonly controlBridge: Required<ControlValueAccessor> = {
    writeValue: (value) => this.showUnlessRepresented(value),
    registerOnChange: (fn) => (this.storeViewValue = fn),
    registerOnTouched: (fn) => (this.touchControl = fn),
    setDisabledState: (isDisabled) => this.setDisabled(isDisabled),
  };

  override ngOnInit() {
    const config = this.config();
    super.ngOnInit();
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
      this.unitSelectControl.setValue(config.initialDisplayUnit || null);
    }

    const control = this.storedControl();
    const loaded: unknown = control.value;
    this.showStoredValue(loaded);
    // the value is stored once on load, unless it was patched since the form was built
    if (sameStoredValue(loaded, this.value())) {
      control.setValue(this.convertDisplayValue());
    }

    merge(
      this.displayValueControl.valueChanges,
      this.unitSelectControl.valueChanges
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.storeViewValue(this.convertDisplayValue()));
  }

  /** Marks the control touched when the user leaves one of the visible inputs. */
  handleBlur() {
    this.touchControl();
  }

  /**
   * We override the 'setControlValue' we inherited from crisprControlMixin and add our custom logic.
   * It is called when the `value` input changes. The first value is not used: the field is loaded from its control,
   * which was built with it and may have been patched since.
   * @param value the value passed down from the form components input
   */
  override setControlValue(value: ControlValue) {
    // read so the effect that calls this keeps tracking it
    this.config();
    if (!this.valueInputSeen) {
      this.valueInputSeen = true;
      return;
    }
    untracked(() => {
      this.showUnlessRepresented(value);
      this.control()?.setValue(this.convertDisplayValue());
    });
  }

  private get selectedUnit(): unknown {
    return this.config().showUnitSelect
      ? this.unitSelectControl.value
      : undefined;
  }

  /** The stored value the visible inputs stand for */
  private convertDisplayValue(): unknown {
    return this.config().storedValueConversion(
      this.displayValueControl.value,
      this.selectedUnit
    );
  }

  /** Shows a stored value in the selected unit, without storing anything. */
  private showStoredValue(storedValue: unknown) {
    this.displayValueControl.setValue(
      this.config().initialDisplayValueConversion(
        storedValue,
        this.selectedUnit ?? null
      ),
      { emitEvent: false }
    );
    this.changeDetector.markForCheck();
  }

  /** Shows a stored value, leaving the typed text alone when it already stands for that value. */
  private showUnlessRepresented(storedValue: unknown) {
    if (!sameStoredValue(this.convertDisplayValue(), storedValue)) {
      this.showStoredValue(storedValue);
    }
  }

  private setDisabled(isDisabled: boolean) {
    for (const control of [this.displayValueControl, this.unitSelectControl]) {
      if (isDisabled) {
        control.disable({ emitEvent: false });
      } else {
        control.enable({ emitEvent: false });
      }
    }
    this.changeDetector.markForCheck();
  }
}
