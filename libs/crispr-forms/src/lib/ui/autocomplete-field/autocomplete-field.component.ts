/* eslint-disable @nx/enforce-module-boundaries */
import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  ElementRef,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  MatAutocompleteTrigger,
  MatAutocompleteSelectedEvent,
  MatAutocompleteModule,
} from '@angular/material/autocomplete';

import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import { MatOptionModule } from '@angular/material/core';
import { OptionComponent } from '../option';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';

import { FieldContainerComponent } from '../field-container';
import {
  SelectOption,
  AbstractAutocompleteComponent,
  AutocompleteFieldConfig,
  DEFAULT_EMPTY_OPTIONS_MESSAGE,
} from '../../utils';
import { InfoComponent } from '../info';
import { isLoadedWith, sameContent } from '../../utils/load-value';
import { injectFormFieldAppearance } from '../form-field-appearance';

const defaultConfig: Partial<AutocompleteFieldConfig> = {
  autoActiveFirstOption: true,
  typeDebounceTime: 500,
  emptyOptionsMessage: DEFAULT_EMPTY_OPTIONS_MESSAGE,
};

@Component({
  selector: 'crispr-autocomplete-field',
  templateUrl: './autocomplete-field.component.html',
  styleUrls: ['./autocomplete-field.component.scss'],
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
    ControlErrorContainerDirective,
    ControlErrorsDirective,
  ],
  standalone: true,
})
export class AutocompleteFieldComponent
  extends AbstractAutocompleteComponent<AutocompleteFieldConfig>
  implements OnInit
{
  override defaultConfig = defaultConfig;
  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );
  /** The value whose label the input shows, unless the user is typing a search */
  private labelledValue: unknown = null;
  private loadedOption: SelectOption | null = null;
  readonly autoInput = viewChild('autoInput', { read: MatAutocompleteTrigger });
  readonly autoInputRef =
    viewChild.required<ElementRef<HTMLInputElement>>('autoInput');

  override ngOnInit() {
    super.ngOnInit();
    this.autocompleteInputControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((text: string | null) => {
        if (typeof text === 'string' && text.trim() === '') {
          this.labelledValue = null;
          // null already when a [value] cleared it, which clears the text after the control
          if (this.control()?.value !== null) this.control()?.setValue(null);
        }
      });
  }

  /** The control holds the option's value; this shows its label. */
  override setControlValue(option: SelectOption) {
    const control = this.control();
    const isRelabelled = !!option && this.loadedOption?.value === option.value;
    this.loadedOption = option;
    if (!control) return;
    if (!option) {
      const isCleared = control.value === null && this.labelledValue !== null;
      if (isCleared) this.autocompleteInputControl.setValue('');
      return;
    }
    const value = option.value ?? '';
    if (!isLoadedWith(control, option)) control.setValue(value);
    // the user picked another option, which a new label for the loaded one must not replace
    if (!sameContent(control.value, value)) return;
    // when the option the user picked comes back its label is shown already, and they may be searching again
    if (this.labelledValue === value && !isRelabelled) return;
    this.labelledValue = value;
    this.autocompleteInputControl.setValue(option.label || '');
  }

  /**
   * The material autocomplete defaults to displaying the options value instead of its label.
   * We only have the value from the selected option to work with, so we have to pass the options
   * through a function called in the template and return the function that the material displayWith
   * input is expecting.
   * @param options the array of options to search for option with corresponding value
   */
  displayLabel(options: SelectOption[] | null): (value: unknown) => string {
    const displayWith = this.config().displayWith;
    if (displayWith) {
      // the async pipe gives null until the options first load, and displayWith is declared to receive an array
      return displayWith(options ?? []);
    }
    // MatAutocomplete shows '' for a null or undefined display value, and the input shows the text of any other value
    return (value: unknown) => {
      if (Array.isArray(options)) {
        return (
          options.find(
            (option) => JSON.stringify(option.value) === JSON.stringify(value)
          )?.label ?? ''
        );
      }
      return value == null ? '' : String(value);
    };
  }

  handleSelect(event: MatAutocompleteSelectedEvent) {
    this.control()?.setValue(event.option.value);
    this.labelledValue = event.option.value;
    this.autoInputRef().nativeElement.blur();
  }
}
