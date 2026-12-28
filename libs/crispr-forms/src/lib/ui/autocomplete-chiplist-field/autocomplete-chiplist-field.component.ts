/* eslint-disable @nx/enforce-module-boundaries */
import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  ElementRef,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { map, take, tap } from 'rxjs/operators';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
  MatAutocompleteTrigger,
} from '@angular/material/autocomplete';
import { Observable, BehaviorSubject, combineLatest } from 'rxjs';
import { ENTER } from '@angular/cdk/keycodes';
import { FormControl, FormGroup } from '@angular/forms';
import {
  ConnectionPositionPair,
  CdkConnectedOverlay,
  CdkOverlayOrigin,
} from '@angular/cdk/overlay';

import { MatChipInputEvent, MatChipsModule } from '@angular/material/chips';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatOptionModule } from '@angular/material/core';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { OptionComponent } from '../option';
import { MatIconModule } from '@angular/material/icon';
import {
  AutocompleteChiplistFieldConfig,
  AbstractAutocompleteComponent,
  DEFAULT_EMPTY_OPTIONS_MESSAGE,
  SelectOption,
  buildFormGroupFromConfig,
} from '../../utils';
import { FieldContainerComponent } from '../field-container';
import { InfoComponent } from '../info';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { CrisprFieldDirective } from '../../field.directive';
import { isLoadedWith } from '../../utils/load-value';
import { injectFormFieldAppearance } from '../form-field-appearance';

const defaultConfig: Partial<AutocompleteChiplistFieldConfig> = {
  chipsSelectable: true,
  areChipsRemovable: true,
  tabToSelect: true,
  autoActiveFirstOption: true,
  imageUrlParam: 'image',
  typeDebounceTime: 500,
  allowDuplicates: false,
  duplicateCompareFunction: (chip, option) => chip.value === option.value,
  separatorKeyCodes: [ENTER],
  emptyOptionsMessage: DEFAULT_EMPTY_OPTIONS_MESSAGE,
};

/** Sentinel used to detect "Create New" selection — never matches a real SelectOption */
const CREATE_NEW_SENTINEL: unique symbol = Symbol('CREATE_NEW');

/** Whether `values` are the values of `options`, in order */
function holdsValuesOf(options: SelectOption[], values: unknown[]): boolean {
  return (
    options.length === values.length &&
    options.every((option, i) => option.value === values[i])
  );
}

@Component({
  selector: 'crispr-autocomplete-chiplist-field',
  templateUrl: './autocomplete-chiplist-field.component.html',
  styleUrls: ['./autocomplete-chiplist-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    InfoComponent,
    OptionComponent,
    ReactiveFormsModule,
    FieldContainerComponent,
    MatAutocompleteModule,
    MatInputModule,
    MatOptionModule,
    MatChipsModule,
    MatIconModule,
    MatButtonModule,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
    CdkConnectedOverlay,
    CdkOverlayOrigin,
    CrisprFieldDirective,
  ],
  standalone: true,
})
export class AutocompleteChiplistFieldComponent
  extends AbstractAutocompleteComponent<AutocompleteChiplistFieldConfig>
  implements OnInit
{
  override defaultConfig = defaultConfig;
  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );
  /** Whether `chips$` is being updated to match the control, rather than the control to match the chips. */
  private followingControl = false;
  chips$ = new BehaviorSubject<SelectOption[]>([]);
  readonly selectedChip = signal<SelectOption | null>(null);
  controlValue$ = this.chips$.pipe(
    tap((chips) => {
      // when the chips follow the control, it already holds their values
      if (this.followingControl) return;
      this.control()?.setValue(chips.map((chip) => chip.value));
    })
  );
  /** The options without the chips already chosen, unless the config allows duplicates. */
  remainingOptions$: Observable<SelectOption[]> = combineLatest([
    this.chips$,
    this.options$,
  ]).pipe(
    map(([chips, options]) => {
      return this.config().allowDuplicates
        ? options
        : options?.filter((option) => {
            const compare =
              this.config().duplicateCompareFunction ??
              ((chip: SelectOption, opt: SelectOption) =>
                chip.value === opt.value);
            return !chips.some((chip) => compare(chip, option));
          });
    })
  );

  // We need use ViewChild twice on the same template ref to access as different types
  // - the MatAutocompleteTrigger is used to for selecting value on tab
  // - the ElementRef<HTMLInputElement> is used to clear the value from input element on selection
  readonly chipInput = viewChild.required('autoInput', {
    read: MatAutocompleteTrigger,
  });
  readonly chipInputRef =
    viewChild.required<ElementRef<HTMLInputElement>>('autoInput');
  readonly overlayOrigin = viewChild(CdkOverlayOrigin);

  readonly createNewSentinel = CREATE_NEW_SENTINEL;
  showCreateForm = signal(false);
  createFormGroup = new FormGroup({});

  readonly createFormPositions: ConnectionPositionPair[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
  ];

  get overlayWidth(): number {
    return this.overlayOrigin()?.elementRef.nativeElement.offsetWidth ?? 0;
  }

  override ngOnInit() {
    super.ngOnInit();
    this.followControl();
  }

  /** Null clears the chips. Undefined means no value was given, and leaves them alone. */
  override setControlValue(value: SelectOption[] | null | undefined) {
    const control = untracked(() => this.control());
    const values: unknown = control?.value;
    if (value && Array.isArray(values) && holdsValuesOf(value, values)) {
      this.setChipsFromControl(value);
    } else if (
      value &&
      control &&
      isLoadedWith(control, value) &&
      Array.isArray(values) &&
      holdsValuesOf(this.chips$.value, values)
    ) {
      // the user changed the chips, which a new label for a loaded one must not replace
    } else if (value) {
      this.chips$.next(value);
    } else if (value === null && this.chips$.value.length) {
      this.chips$.next([]);
    }
  }

  /**
   * Keeps the chips in step when the control is written from outside the field. Uses `registerOnChange` because
   * the form patches its `[value]` with `emitEvent: false`, which `valueChanges` and `events` don't report.
   */
  private followControl() {
    const control = this.control();
    if (!(control instanceof FormControl)) return;
    // Angular has no public way to unregister, so drop the reference to the field instead
    let listener: ((value: unknown) => void) | null = (value) =>
      untracked(() => this.handleControlWrite(control, value));
    this.destroyRef.onDestroy(() => (listener = null));
    control.registerOnChange((value: unknown) => listener?.(value));
  }

  private handleControlWrite(control: FormControl, value: unknown) {
    if (value === null || value === undefined) {
      // This runs inside the write, which goes on to report the control's value and update its parents
      control.setValue([], {
        emitEvent: false,
        onlySelf: true,
        emitModelToViewChange: false,
      });
      this.setChipsFromControl([]);
    } else if (Array.isArray(value)) {
      if (holdsValuesOf(this.chips$.value, value)) return;
      // the chips need options: those of the chips shown, or of the loaded ones, which the `value` input does not
      // give again when the same options are loaded again
      const known = [...this.chips$.value, ...(this.value() ?? [])];
      const chips = value.map((v) =>
        known.find((option) => option.value === v)
      );
      if (chips.every((chip) => chip !== undefined)) {
        this.setChipsFromControl(chips as SelectOption[]);
      }
      // a value without a known option can't be shown as a chip, so the chips stay as they are
    }
  }

  private setChipsFromControl(chips: SelectOption[]) {
    if (!chips.length && !this.chips$.value.length) return;
    this.followingControl = true;
    this.chips$.next(chips);
    this.followingControl = false;
  }

  handleSelect(event: MatAutocompleteSelectedEvent) {
    if ((event.option.value as unknown) === CREATE_NEW_SENTINEL) {
      this.openCreateForm();
      return;
    }
    const selectedOption: SelectOption = event.option.value as SelectOption;
    this.chips$.next([...this.chips$.value, selectedOption]);
    this.chipInputRef().nativeElement.value = '';
    this.autocompleteInputControl.setValue('');
    // A macrotask is needed here (not a change detection workaround): MatAutocomplete only closes its panel
    // after this selection event has finished, so reopening it synchronously is a no-op.
    setTimeout(() => this.chipInput().openPanel());
  }

  openCreateForm() {
    // the create option is only rendered when the config has createChip
    const createChip = this.config().createChip;
    if (!createChip) return;
    this.createFormGroup = buildFormGroupFromConfig({
      fields: createChip.fields,
    });
    this.chipInputRef().nativeElement.value = '';
    this.autocompleteInputControl.setValue('');
    // Deferred to a macrotask so that the click that opened the form has finished bubbling to the document;
    // otherwise the overlay's outside-click handling would close the form straight away (zone.js or not).
    setTimeout(() => this.showCreateForm.set(true));
  }

  submitNewChip() {
    // the create form is only opened when the config has createChip
    const createChip = this.config().createChip;
    if (!createChip) return;
    createChip
      .submitChip(this.createFormGroup)
      .pipe(take(1))
      .subscribe((newChip) => {
        this.chips$.next([...this.chips$.value, newChip]);
        this.showCreateForm.set(false);
      });
  }

  closeCreateForm() {
    this.showCreateForm.set(false);
  }

  /**
   * To follow ARIA standards we want to select the active option on blur.
   * matChipInputAddOnBlur should do this but it causes buggy behaviour
   */
  handleTab() {
    const chipInput = this.chipInput();
    if (
      chipInput.activeOption &&
      (this.config().tabToSelect || this.config().addChipOnBlur)
    ) {
      const chip = chipInput.activeOption.value;
      this.chips$.next([...this.chips$.value, chip]);
    }
  }

  /**
   * Handles selection via key tokens passed through separatorKeyCodes property
   * NOTE: If TAB is used focus does not move on to next component
   * @param event
   */
  handleTokenEnd(event: MatChipInputEvent) {
    const chipInput = this.chipInput();
    if (chipInput.activeOption) {
      chipInput.activeOption.select();
    }
    event.chipInput?.clear();
  }

  mapToLabel(option: SelectOption) {
    if (!option || (option as unknown) === CREATE_NEW_SENTINEL) return '';
    return option.label ?? '';
  }

  removeChip(removedChip: SelectOption) {
    const remainingChips: SelectOption[] = this.chips$.value.filter(
      (chip) => chip !== removedChip
    );
    this.chips$.next(remainingChips);
  }

  highlightChip(chip: SelectOption) {
    if (this.config().chipsSelectable) {
      this.selectedChip.set(chip);
    }
  }

  blurField() {
    this.selectedChip.set(null);
  }
}
