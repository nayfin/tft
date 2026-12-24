/* eslint-disable @nx/enforce-module-boundaries */
import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  ControlValueAccessor,
  FormControl,
  ReactiveFormsModule,
  ValidatorFn,
} from '@angular/forms';
import { ErrorStateMatcher, MatOptionModule } from '@angular/material/core';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Observable } from 'rxjs';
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
import {
  injectPendingEmit,
  refreshErrorMessage,
} from '../../debounce/pending-emit';

const defaultConfig: Partial<UnitConversionFieldConfig> = {};

type Limit = 'min' | 'max';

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

/** Drops the float noise of a unit conversion from a number that is shown, such as 12.000000000000002 */
function roundForDisplay(value: number | null): number | null {
  return typeof value === 'number' ? Number(value.toPrecision(12)) : value;
}

/** The limit validators on each control, so a field rendered again replaces them */
const limitValidators = new WeakMap<AbstractControl, ValidatorFn[]>();

/**
 * Validates the stored value against `min` or `max`, which are in the stored unit. It stays on the control after the
 * field is gone, so it refers to the config and the unit, not to the field.
 */
function limitValidator(
  config: UnitConversionFieldConfig,
  unitSelectControl: FormControl,
  limit: Limit
): ValidatorFn {
  return ({ value }) => {
    const bound = config[limit];
    if (bound === undefined || value === null || value === undefined) {
      return null;
    }
    if (value === '') return null;
    const stored = Number(value);
    const beyond = limit === 'min' ? stored < bound : stored > bound;
    if (!beyond || sameStoredValue(stored, bound)) return null;
    // the message is read by the user, so it is given in the unit they see
    const unit = config.showUnitSelect ? unitSelectControl.value : null;
    const toDisplay = (storedValue: number) =>
      roundForDisplay(
        config.initialDisplayValueConversion(storedValue, unit ?? null)
      );
    return {
      [limit]: { [limit]: toDisplay(bound), actual: toDisplay(stored) },
    };
  };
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

  /** Shows the number input as invalid when the stored control is, under the usual touched rules */
  readonly errorStateMatcher = computed<ErrorStateMatcher>(() => {
    // a new matcher for a change of state, so the input is checked again
    this.controlValid();
    this.controlTouched();
    return {
      isErrorState: (_, form) => {
        const control = this.control();
        return (
          !!control && control.invalid && (control.touched || !!form?.submitted)
        );
      },
    };
  });

  private readonly changeDetector = inject(ChangeDetectorRef);
  /** The bridge element, which the stored control's errors are shown for */
  private readonly bridge = viewChild<ElementRef<HTMLElement>>('bridge');
  /** The error display of the stored control, on the bridge element */
  private readonly errorDisplay = viewChild('bridge', {
    read: ControlErrorsDirective,
  });
  private readonly pending = injectPendingEmit(
    () => this.config().debounceTime
  );
  /** Whether the `value` input's first value was seen. The field is loaded from its control instead. */
  private valueInputSeen = false;

  /** Stores what the user entered. Angular's registered callback applies the control's `updateOn`. */
  private storeViewValue: (value: unknown) => void = (value) =>
    this.control()?.setValue(value);
  private touchControl: () => void = () => this.control()?.markAsTouched();

  /** What the bridge passes between the stored control and the visible inputs */
  readonly controlBridge: Required<ControlValueAccessor> = {
    writeValue: (value) => {
      // a value set by code takes the place of the one that was waiting
      this.pending.cancel();
      this.showUnlessRepresented(value);
    },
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
    // left on the control when the field is destroyed: a form that is kept still has its limits
    control.removeValidators(limitValidators.get(control) ?? []);
    const limits = (['min', 'max'] as const).map((limit) =>
      limitValidator(config, this.unitSelectControl, limit)
    );
    limitValidators.set(control, limits);
    control.addValidators(limits);

    // only shown: the control keeps the value it was loaded with until the user changes it
    this.showStoredValue(control.value);

    this.displayValueControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.handleTyped());
    // choosing a unit is not typing, so it is stored at once
    this.unitSelectControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.handleUnitChosen());
  }

  /** Validates the loaded value without emitting it: loading is not a change. */
  protected override validateAfterRender() {
    const control = this.storedControl();
    control.updateValueAndValidity({ emitEvent: false });
    // setting the errors it has reports the status, here and in the groups around it, without a value change
    control.setErrors(control.errors);
  }

  /** Marks the control touched and shows its error when the user leaves one of the visible inputs. */
  handleBlur() {
    this.pending.flush();
    this.touchControl();
    this.refreshError();
  }

  /** A configured limit in the selected unit, for the number input's attributes */
  displayLimit(limit: Limit): number | null {
    const [min, max] = (['min', 'max'] as const).map((key) => {
      const bound = this.config()[key];
      return bound === undefined
        ? null
        : roundForDisplay(this.toDisplayValue(bound));
    });
    // a conversion that decreases turns the smallest stored value into the largest number shown
    const reversed = min !== null && max !== null && min > max;
    return (limit === 'min') === reversed ? max : min;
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
    // stored as given: converting it to display units and back would change it where the conversion rounds.
    // The bridge's writeValue shows it.
    untracked(() => this.control()?.setValue(value));
  }

  /** Stores what was typed, after the debounce time when the field has one. */
  private handleTyped() {
    const control = this.storedControl();
    const value = this.convertDisplayValue();
    if (!this.pending.waitFor(control)) {
      this.storeViewValue(value);
      return;
    }
    this.pending.hold(control, value);
    refreshErrorMessage(this.errorDisplay());
    this.refreshControlState();
  }

  /** A chosen unit is not held back by `updateOn: 'blur'`, like other picked values. */
  private handleUnitChosen() {
    this.pending.cancel();
    const control = this.storedControl();
    const value = this.convertDisplayValue();
    if (control.updateOn !== 'blur') {
      this.storeViewValue(value);
      return;
    }
    control.markAsDirty();
    control.setValue(value, { emitModelToViewChange: false });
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

  private toDisplayValue(storedValue: unknown): number | null {
    return this.config().initialDisplayValueConversion(
      storedValue,
      this.selectedUnit ?? null
    );
  }

  /** Makes the error display, which listens for blur on the bridge element, read the control again. */
  private refreshError() {
    this.bridge()?.nativeElement.dispatchEvent(new Event('blur'));
  }

  /** Shows a stored value in the selected unit, without storing anything. */
  private showStoredValue(storedValue: unknown) {
    this.displayValueControl.setValue(this.toDisplayValue(storedValue), {
      emitEvent: false,
    });
    this.changeDetector.markForCheck();
  }

  /** Shows a stored value, leaving the typed text alone when it already stands for that value. */
  private showUnlessRepresented(storedValue: unknown) {
    if (!sameStoredValue(this.convertDisplayValue(), storedValue)) {
      this.showStoredValue(storedValue);
    }
  }

  private setDisabled(isDisabled: boolean) {
    if (isDisabled) this.pending.cancel();
    for (const control of [this.displayValueControl, this.unitSelectControl]) {
      if (isDisabled) {
        control.disable({ emitEvent: false });
      } else {
        control.enable({ emitEvent: false });
      }
    }
    this.changeDetector.markForCheck();
    // a disabled control has no errors, and may have been disabled without an event
    this.refreshError();
  }
}
