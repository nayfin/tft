import { FormGroup, AbstractControl } from '@angular/forms';
import {
  CrisprControlConfig,
  ControlValue,
  ControlType,
} from '../models/crispr-field.config';
import {
  afterNextRender,
  computed,
  DestroyRef,
  Directive,
  effect,
  inject,
  Injector,
  input,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CrisprFieldComponent } from './crispr-field.abstract';
import { isLoadedWith, isOmitted, sameContent } from '../load-value';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Directive({
  standalone: true,
})
export class CrisprControlComponent<C extends CrisprControlConfig>
  extends CrisprFieldComponent<C>
  implements OnInit
{
  destroyRef = inject(DestroyRef);
  protected injector = inject(Injector);

  group = input.required<FormGroup>();

  /** The field's control in `group`, or null when the group has no control with the field's `controlName`. */
  control = computed<AbstractControl | null>(() =>
    this.group().get(this.config().controlName)
  );

  readonly valueChanges = output<ControlValue>();

  /**
   * Bumped on every event of the control (value, status, touched, pristine). The state signals below read it, so
   * a template that reads them re-renders when the form changes the control from outside the template (a parent
   * `patchValue`, `markAsTouched`, `setErrors` or an async validator finishing), which `control().valid` alone
   * does not do in an OnPush or zoneless component.
   */
  private readonly controlEventCount = signal(0);
  /** Whether the control is valid. Reactive, so it is safe to read in a template. */
  readonly controlValid = computed(() => {
    this.controlEventCount();
    return this.control()?.valid ?? true;
  });
  /** Whether the control has been touched. Reactive, so it is safe to read in a template. */
  readonly controlTouched = computed(() => {
    this.controlEventCount();
    return this.control()?.touched ?? false;
  });
  /** The control's current value. Reactive, so it is safe to read in a template. */
  readonly controlValue = computed<ControlValue>(() => {
    this.controlEventCount();
    return this.control()?.value;
  });
  /** Whether the control is enabled. Reactive, so it is safe to read in a template. */
  readonly controlEnabled = computed(() => {
    this.controlEventCount();
    return this.control()?.enabled ?? false;
  });
  /** Whether the field's hint is shown: while the control is valid, or the user has not touched it yet. */
  readonly hintVisible = computed(
    () => this.controlValid() || !this.controlTouched()
  );

  value = input<ControlValue>(null);

  constructor() {
    super();
    let isFirst = true;
    let given: ControlValue;
    effect(() => {
      const value = this.value();
      const control = untracked(() => this.control());
      // a copy of the same content is no change, and neither is an entry that is left out for a while
      const isUnchanged =
        sameContent(given, value) || (!!control && isOmitted(control, value));
      if (!isFirst && isUnchanged) return;
      isFirst = false;
      given = value;
      this.setControlValue(value);
    });
  }

  ngOnInit() {
    const control = this.control();
    if (!control) {
      // reading the missing control's events has always thrown here; say which control is missing
      throw new Error(
        `The form group has no control named "${this.config().controlName}"`
      );
    }
    control.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshControlState());
    control.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value: ControlValue) => {
        // a debounced value is emitted as the field is destroyed, when its output is already gone
        if (!this.destroyRef.destroyed) this.valueChanges.emit(value);
      });
    // Computed fields derive their value from sibling controls, which only exist once the whole form has
    // rendered, so re-run validation (and valueChanges) after the first render to compute initial values.
    afterNextRender(
      () => {
        this.control()?.updateValueAndValidity();
      },
      { injector: this.injector }
    );
  }

  /** Re-reads the control's state, for a change that came without a control event. */
  refreshControlState() {
    this.controlEventCount.update((count) => count + 1);
  }

  /**
   * Called with the `value` input when the field loads and when its content changes. In a `<crispr-form>` the form has
   * loaded that value into the control, so this only writes one the form did not: a field used without a form, or an
   * override that passes on a value of its own.
   */
  setControlValue(value: ControlValue) {
    // read the control only for a value, as before, so the effect that calls this tracks the same signals.
    // Only null and undefined mean "no value": false, 0 and '' are values an option or input can hold.
    if (value === null || value === undefined) return;
    const control = this.control();
    if (
      control &&
      this.config().controlType !== ControlType.SUB_GROUP &&
      !isLoadedWith(control, value) &&
      !sameContent(control.value, value)
    ) {
      control.setValue(value);
    }
  }
}
