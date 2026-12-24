import { DestroyRef, inject, Injectable } from '@angular/core';
import { AbstractControl, FormControl } from '@angular/forms';
import type { ControlErrorsDirective } from '@tft/form-validation-handler';

/** What a `<crispr-form>` shares with its debounced fields. */
@Injectable()
export class CrisprFormContext {
  /** The form config's `debounceTime`, for the fields that set none */
  debounceTime: () => number | undefined = () => undefined;
  private readonly pending = new Set<PendingEmit>();

  add(emit: PendingEmit) {
    this.pending.add(emit);
  }

  delete(emit: PendingEmit) {
    this.pending.delete(emit);
  }

  /** Emits every value that is still waiting out its debounce time. */
  flush() {
    [...this.pending].forEach((emit) => emit.flush());
  }
}

/** Whether the control and the groups around it are still part of their parents */
function isAttached(control: AbstractControl): boolean {
  const parent = control.parent;
  if (!parent) return true;
  return Object.values(parent.controls).includes(control) && isAttached(parent);
}

/**
 * The debounce of one field. What the user types reaches the control at once, and is validated, but without events.
 * The control emits it once, after a pause, or when it is flushed.
 */
export class PendingEmit {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private control: AbstractControl | undefined;

  constructor(
    private readonly fieldDebounceTime: () => number | undefined,
    private readonly context: CrisprFormContext | null
  ) {}

  /** The time to wait for, or 0 when the control is not debounced. */
  waitFor(control: AbstractControl): number {
    // 'blur' and 'submit' already hold the value back, through Angular's own pipeline
    if (control.updateOn !== 'change') return 0;
    return this.fieldDebounceTime() ?? this.context?.debounceTime() ?? 0;
  }

  /** Sets what the user typed on the control and (re)starts the wait to emit it. */
  hold(control: FormControl, value: unknown) {
    control.setValue(value, {
      emitEvent: false,
      emitModelToViewChange: false,
    });
    control.markAsDirty();
    this.cancel();
    this.control = control;
    this.timer = setTimeout(() => this.flush(), this.waitFor(control));
    this.context?.add(this);
  }

  /** Emits the waiting value now, if there is one. */
  flush() {
    const control = this.control;
    this.cancel();
    // a control removed from the form, such as with its group list item, has nothing to report
    if (control && isAttached(control)) control.updateValueAndValidity();
  }

  /** Drops the waiting emit. The control keeps its value. */
  cancel() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.control = undefined;
    this.context?.delete(this);
  }
}

/** A field's `PendingEmit`, flushed when the field is destroyed. Call it in an injection context. */
export function injectPendingEmit(
  fieldDebounceTime: () => number | undefined
): PendingEmit {
  const emit = new PendingEmit(
    fieldDebounceTime,
    inject(CrisprFormContext, { optional: true })
  );
  inject(DestroyRef).onDestroy(() => emit.flush());
  return emit;
}

/**
 * Updates the field's error message, which follows the control's events, after a value was set without them.
 * The same touched rule as the error display's own applies.
 */
export function refreshErrorMessage(
  errors: ControlErrorsDirective | null | undefined
) {
  if (errors?.ngControl.touched) {
    errors.setError(errors.getErrorMessage());
  }
}
