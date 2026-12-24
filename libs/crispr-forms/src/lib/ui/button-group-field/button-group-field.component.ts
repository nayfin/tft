/* eslint-disable @nx/enforce-module-boundaries */
import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  computed,
  afterRenderEffect,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Observable } from 'rxjs';

import {
  MatButtonToggle,
  MatButtonToggleGroup,
  MatButtonToggleModule,
} from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { FieldContainerComponent } from '../field-container';
import {
  ButtonGroupFieldConfig,
  ButtonGroupOption,
  observablifyOptions,
} from '../../utils';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { injectFormFieldAppearance } from '../form-field-appearance';

/** Gives each button group's label and hint unique ids, for `aria-labelledby` and `aria-describedby`. */
let nextId = 0;

@Component({
  selector: 'crispr-button-group-field',
  templateUrl: './button-group-field.component.html',
  styleUrls: ['./button-group-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AsyncPipe,
    ReactiveFormsModule,
    FieldContainerComponent,
    MatButtonToggleModule,
    MatIconModule,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
  ],
  standalone: true,
})
export class ButtonGroupFieldComponent
  extends CrisprControlComponent<ButtonGroupFieldConfig>
  implements OnInit
{
  override defaultConfig = {};
  /** The group's control, typed for the `[formControl]` binding. */
  readonly buttonGroupControl = computed(() => this.control() as FormControl);
  // set in ngOnInit, which calls the config's options function
  options$: Observable<ButtonGroupOption[]> | undefined;
  /** The id of the visible label, which the group points to with `aria-labelledby`. */
  private readonly idSuffix = nextId++;
  readonly labelId = `crispr-button-group-label-${this.idSuffix}`;
  /** The id of the hint, which the group points to with `aria-describedby`. */
  readonly hintId = `crispr-button-group-hint-${this.idSuffix}`;
  /** Names the group when there is no `label` to point at: the heading's text, so a heading-only group is not unnamed. */
  readonly ariaLabel = computed(() =>
    this.config().label ? null : this.config().heading?.label ?? null
  );
  readonly multiple = computed(() => this.config().multiple ?? false);
  /**
   * Resolved like the form fields' appearance (config, then the app's MAT_FORM_FIELD_DEFAULT_OPTIONS, then 'fill'),
   * so a group matches the form fields next to it. It deliberately does not follow `multiple`.
   */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );
  /** Only a whole number of at least one makes a grid; anything else keeps the single row. */
  readonly columns = computed(() => {
    const columns = this.config().columns;
    return columns !== undefined && Number.isInteger(columns) && columns >= 1
      ? columns
      : null;
  });
  /** `minmax(0, 1fr)`, not `1fr`, so a long label wraps inside its column instead of widening it. */
  readonly gridTemplateColumns = computed(() => {
    const columns = this.columns();
    return columns ? `repeat(${columns}, minmax(0, 1fr))` : null;
  });
  readonly showSelectionIndicator = computed(
    () => this.multiple() && !this.config().hideSelectionIndicator
  );
  /**
   * The selected option values in multiple mode, read from the control so the indicators also follow a value set
   * from outside the group (a parent `patchValue`), not only clicks.
   */
  readonly selectedValues = computed(() => {
    const value: unknown = this.controlValue();
    return new Set<unknown>(Array.isArray(value) ? value : []);
  });

  private readonly toggleGroup = viewChild(MatButtonToggleGroup);
  private readonly toggles = viewChildren(MatButtonToggle);

  /**
   * Material selects the toggles that render after the value was written in option order, and emits them in that order
   * on the next pick. Writing the value again after they render restores its order. Writing to the group emits nothing.
   */
  private readonly restoreValueOrder = afterRenderEffect(() => {
    const toggles = this.toggles();
    untracked(() => {
      const group = this.toggleGroup();
      const value: unknown = this.control()?.value;
      if (!group || !this.multiple() || !Array.isArray(value)) return;
      const rendered = toggles.map((toggle) => toggle.value);
      const expected = value.filter((v) => rendered.includes(v));
      const selected = group.value as unknown[];
      // only the order: a selection the control does not have yet (`updateOn: 'blur'`) is left as it is
      if (
        expected.length === selected.length &&
        expected.every((v) => selected.includes(v))
      ) {
        group.writeValue(value);
      }
    });
  });

  override ngOnInit() {
    super.ngOnInit();
    // options can be passed as an array, promise that resolves array, or observable that resolves array
    // this functions accounts for all possibilities and converts to observable that resolves array
    this.options$ = observablifyOptions(this.config().options, this.group());
  }
}
