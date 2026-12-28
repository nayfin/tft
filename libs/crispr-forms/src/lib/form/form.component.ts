import {
  ChangeDetectionStrategy,
  Component,
  Signal,
  computed,
  effect,
  input,
  signal,
  OnInit,
  output,
  untracked,
  ElementRef,
  viewChild,
  inject,
} from '@angular/core';
import {
  outputFromObservable,
  takeUntilDestroyed,
  toObservable,
} from '@angular/core/rxjs-interop';
import {
  ReactiveFormsModule,
  AbstractControl,
  FormGroup,
  StatusChangeEvent,
} from '@angular/forms';
import {
  distinctUntilChanged,
  filter,
  skip,
  startWith,
  switchMap,
} from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { MatSnackBar } from '@angular/material/snack-bar';
import { CrisprFieldDirective } from '../field.directive';
import {
  ControlErrorContainerDirective,
  ControlErrorsFormDirective,
} from '@tft/form-validation-handler';
import { InitialControlValuePipe } from '../pipes/initial-control-value.pipe';
import {
  ControlGroupValue,
  FormConfig,
  ImageProcessingState,
  InvalidField,
  buildFormGroupFromConfig,
  getInvalidFields,
  getProcessingState,
} from '../utils';
import { loadValue } from '../utils/load-value';
import { CrisprFormContext } from '../debounce/pending-emit';
import { InvalidFieldsSnackBarComponent } from './invalid-fields-snack-bar/invalid-fields-snack-bar.component';

const DEFAULT_INVALID_ERRORS_DURATION = 8000;
const DEFAULT_INVALID_ERRORS_MAX = 5;
const DEFAULT_INVALID_ERRORS_DISMISS_LABEL = 'Dismiss';

/** Whether two lists describe the same invalid fields, so `invalidFields` keeps its array when nothing observable changed. */
function sameInvalidFields(a: InvalidField[], b: InvalidField[]): boolean {
  return (
    a.length === b.length &&
    a.every((field, i) => {
      const other = b[i];
      return (
        field.control === other.control &&
        field.path === other.path &&
        field.label === other.label &&
        field.message === other.message &&
        field.errorKey === other.errorKey
      );
    })
  );
}

/** Whether the control, or any control under it, updates on blur */
function updatesOnBlur(control: AbstractControl): boolean {
  return (
    control.updateOn === 'blur' ||
    ('controls' in control &&
      Object.values(control.controls as Record<string, AbstractControl>).some(
        updatesOnBlur
      ))
  );
}

@Component({
  selector: 'crispr-form',
  styleUrls: ['form.component.scss'],
  templateUrl: 'form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  providers: [CrisprFormContext],
  host: {
    '[attr.data-density]': 'config().density ?? null',
  },
  imports: [
    CommonModule,
    CrisprFieldDirective,
    ReactiveFormsModule,
    ControlErrorContainerDirective,
    ControlErrorsFormDirective,
    InitialControlValuePipe,
  ],
})
export class CrisprFormComponent implements OnInit {
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  config = input.required<FormConfig>();
  form = input<FormGroup>(new FormGroup({}));
  /**
   * The value to load, by `controlName`. When it changes, only the controls whose entry changed are written, so the
   * other fields keep what the user is typing. Entries are compared by content: passing a copy of the same value does
   * not reset the form. To show another record, recreate the form. An omitted entry, or `null` for the whole value,
   * changes nothing; `null` for an entry clears its field.
   */
  value = input<ControlGroupValue | null>(null);

  private readonly context = inject(CrisprFormContext);

  submitted = output<FormGroup>();
  /**
   * Emits the invalid fields (the same list as `invalidFields`) when the form is submitted while invalid.
   * `submitted` still emits too, as it does for every submit.
   */
  invalidSubmit = output<InvalidField[]>();

  /**
   * Bumped on every status change of the form (a value change, `setErrors`, enable/disable, an added or removed control),
   * so `invalidFields` re-evaluates. Reading `form.errors` alone is not reactive in an OnPush or zoneless component.
   * Other events, such as touched or pristine changes, cannot change what is invalid.
   */
  private readonly formEventCount = signal(0);
  private readonly formEventsSubscription = toObservable(this.form)
    .pipe(
      switchMap((f) =>
        f.events.pipe(filter((event) => event instanceof StatusChangeEvent))
      ),
      takeUntilDestroyed()
    )
    .subscribe(() => this.bumpFormEventCount());

  /**
   * What is wrong with the form right now: one entry per invalid field, in config order, whether or not
   * the user has touched it. Reactive, so it is safe to read in a template.
   */
  readonly invalidFields: Signal<InvalidField[]> = computed(
    () => {
      this.formEventCount();
      const config = this.config();
      return getInvalidFields(config, this.form(), config.errorDictionary);
    },
    { equal: sameInvalidFields }
  );

  /**
   * The aggregate of the image upload fields in the form: `'processing'` when any field is processing an image, else
   * `'uploading'` when any is uploading one, else `'failed'` when any failed to process or upload its image, otherwise
   * `'idle'`, which is also the state of a form without image fields.
   * Use it to disable a Save button outside the form. Reactive, so it is safe to read in a template.
   */
  readonly processingState: Signal<ImageProcessingState> = computed(() => {
    this.formEventCount();
    return getProcessingState(this.form());
  });

  /**
   * Emits the new `processingState` whenever it changes. It does not emit the initial `'idle'`: seeding with
   * `'idle'` makes the first emission of `toObservable` a repeat that is dropped, while a form that is already
   * processing when it first emits is still reported.
   */
  processingStateChange = outputFromObservable(
    toObservable(this.processingState).pipe(
      startWith<ImageProcessingState>('idle'),
      distinctUntilChanged(),
      skip(1)
    )
  );

  /** Loads a new [value]. Only the controls whose entry changed are written, and those emit. */
  private patchValueEffect = effect(() => {
    const value = this.value();
    untracked(() => {
      if (value) loadValue(this.config().fields, value, this.form());
    });
  });

  // proxy value and status change events through to consuming component
  valueChanges = outputFromObservable(
    toObservable(this.form).pipe(switchMap((f) => f.valueChanges))
  );
  statusChanges = outputFromObservable(
    toObservable(this.form).pipe(switchMap((f) => f.statusChanges))
  );

  readonly submitTrigger =
    viewChild.required<ElementRef<HTMLButtonElement>>('submitTrigger');

  ngOnInit() {
    this.context.debounceTime = () => this.config().debounceTime;
    // build out the form, note that we pass in the form as the third argument and the function modifies it
    buildFormGroupFromConfig(this.config(), this.value(), this.form());
    // the new controls hold their entries, so this only remembers those; it also reaches controls without a field
    loadValue(this.config().fields, this.value(), this.form());
    // the form was built before the events subscription may have started, so make sure invalidFields sees it
    this.bumpFormEventCount();
  }

  handleSubmit() {
    this.commitFocusedInput();
    this.context.flush();
    this.form().markAllAsTouched();
    this.submitted.emit(this.form());
    if (this.form().invalid) {
      // re-evaluate, so a change that emitted no event (such as `emitEvent: false`) is not missed
      this.bumpFormEventCount();
      const invalidFields = this.invalidFields();
      this.invalidSubmit.emit(invalidFields);
      this.openInvalidErrors(invalidFields);
    }
  }

  /**
   * A control with `updateOn: 'blur'` gets its value when its input is left. Angular does not do that for a submit,
   * such as with the Enter key, so the focused input is told it was left before the form is read.
   */
  private commitFocusedInput() {
    const host = this.host.nativeElement;
    const focused = host.ownerDocument.activeElement;
    if (focused && host.contains(focused) && updatesOnBlur(this.form())) {
      focused.dispatchEvent(new FocusEvent('blur'));
    }
  }

  /** Lists the invalid fields in a snack bar when the config opts in. Opening one replaces any that is open. */
  private openInvalidErrors(invalidFields: InvalidField[]) {
    const option = this.config().showInvalidErrors;
    if (!option || !invalidFields.length) {
      return;
    }
    const options = option === true ? {} : option;
    this.snackBar.openFromComponent(InvalidFieldsSnackBarComponent, {
      duration: options.duration ?? DEFAULT_INVALID_ERRORS_DURATION,
      data: {
        fields: invalidFields,
        maxErrors: options.maxErrors ?? DEFAULT_INVALID_ERRORS_MAX,
        dismissLabel:
          options.dismissLabel ?? DEFAULT_INVALID_ERRORS_DISMISS_LABEL,
      },
    });
  }

  private bumpFormEventCount() {
    this.formEventCount.update((count) => count + 1);
  }

  triggerSubmit() {
    this.submitTrigger().nativeElement.click();
  }
}
