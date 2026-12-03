/* eslint-disable @nx/enforce-module-boundaries */
import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  AfterContentInit,
  computed,
} from '@angular/core';
import {
  DateFilterFn,
  MatCalendarCellClassFunction,
  MatDatepickerModule,
} from '@angular/material/datepicker';
import { MatDateFnsModule } from '@angular/material-date-fns-adapter';
import { Observable, of } from 'rxjs';
import { ComponentPortal, Portal, PortalModule } from '@angular/cdk/portal';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { FieldContainerComponent } from '../field-container';
import { DatepickerFieldConfig } from '../../utils';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { injectFormFieldAppearance } from '../form-field-appearance';

const defaultConfig: Partial<DatepickerFieldConfig> = {
  startView: 'month',
};

@Component({
  selector: 'crispr-datepicker-field',
  templateUrl: './datepicker-field.component.html',
  styleUrls: ['./datepicker-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FieldContainerComponent,
    MatDatepickerModule,
    MatFormFieldModule,
    ReactiveFormsModule,
    MatInputModule,
    MatButtonModule,
    MatDateFnsModule,
    PortalModule,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
  ],
  standalone: true,
})
export class DatepickerFieldComponent
  extends CrisprControlComponent<DatepickerFieldConfig>
  implements OnInit, AfterContentInit
{
  override defaultConfig = defaultConfig;
  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );

  // the template reads these after ngOnInit, which sets them
  dateClass: MatCalendarCellClassFunction<Date> | null = null;
  /** Gives no cell a class, as the calendar does when it has no dateClass */
  readonly noDateClass: MatCalendarCellClassFunction<Date> = () => '';
  dateClass$: Observable<MatCalendarCellClassFunction<Date>> | undefined;
  startAt$: Observable<Date | null> | undefined;

  /** A portal containing the footer component type for this calendar, when the config has `datepickerActions`. */
  calendarFooterPortal: Portal<unknown> | undefined;

  /**
   * The configured `datepickerFilter`, adapted to the `DateFilterFn<Date | null>` that
   * `matDatepickerFilter` takes. The public config types the filter as `(date: Date) => boolean`,
   * and that stays as it is, so a `null` date (nothing to filter) passes without calling it,
   * and real dates go to the consumer's filter unchanged.
   */
  readonly datepickerFilter = computed<DateFilterFn<Date | null> | undefined>(
    () => {
      const filter = this.config().datepickerFilter;
      return filter && ((date) => date === null || filter(date));
    }
  );

  /** Whether the control holds a date. `null`, `undefined` and `''` count as no value. */
  readonly hasValue = computed(() => {
    const value = this.controlValue();
    return value !== null && value !== undefined && value !== '';
  });

  /**
   * Empties the control and marks it dirty and touched, so a required field shows its required error.
   * The control is marked touched before the value changes: the error display only reacts to value and status
   * changes, and ignores them while the control is untouched.
   */
  clear() {
    const control = this.control();
    if (!control) return;
    control.markAsTouched();
    control.markAsDirty();
    control.setValue(null);
  }

  override ngOnInit() {
    super.ngOnInit();
    const config = this.config();
    this.startAt$ =
      config.startAt instanceof Date
        ? of(config.startAt)
        : config.startAt instanceof Function
        ? config.startAt(this.group())
        : of(null);
    this.dateClass = config.cellClassFunction || null;
    this.dateClass$ = config.dateClass
      ? config.dateClass(this.group())
      : of(() => '');
  }

  ngAfterContentInit() {
    const datepickerActions = this.config().datepickerActions;
    if (datepickerActions) {
      this.calendarFooterPortal = new ComponentPortal(datepickerActions);
    }
  }

  // handleSelectedChange(event, picker: MatDatepicker<unknown>) {
  //   console.log({event, picker})
  //   if(this.config.selectedChange) {
  //     this.config.selectedChange(event, picker);
  //   }
  // }
}
