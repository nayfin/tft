import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, of } from 'rxjs';
import { FormGroup } from '@angular/forms';
import { tap, distinctUntilChanged } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { HeadingComponent } from '../heading';
// eslint-disable-next-line @nx/enforce-module-boundaries
import type { CrisprControlConfig } from '../../utils';

@Component({
  selector: 'crispr-field-container',
  templateUrl: './field-container.component.html',
  styleUrls: ['./field-container.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [CommonModule, HeadingComponent],
  host: {
    '[style.display]': 'isHidden() ? "none" : ""',
    '[class.crispr-field-hidden]': 'isHidden()',
  },
})
export class FieldContainerComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  // the configuration object for the field
  config = input.required<CrisprControlConfig>();
  // the parent formGroup
  group = input.required<FormGroup>();
  // boolean whether field-container is inline
  inlineField = input(false);
  // used to determine whether or not field should be shown; set in ngOnInit
  disabled$: Observable<boolean> | undefined;

  private readonly isDisabled = signal(false);
  readonly isHidden = computed(
    () => this.isDisabled() && !!this.config().hideDisabled
  );

  ngOnInit() {
    const disabled$ = this.connectDisabledCallback(this.group(), this.config());
    this.disabled$ = disabled$;
    disabled$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((disabled) => this.isDisabled.set(disabled));
    // we tried moving this into afterViewChecked and afterContentChecked lifecycle hooks without any luck
    const computeValue = this.config().computeValue;
    if (computeValue) {
      computeValue(this.group())
        .pipe(
          distinctUntilChanged(),
          tap((computedValue) => {
            const controlName = this.config().controlName;
            const control = this.group().get(controlName);
            if (!control) {
              // setting the missing control's value has always thrown here; say which control is missing
              throw new Error(
                `The form group has no control named "${controlName}"`
              );
            }
            control.setValue(computedValue);
          }),
          takeUntilDestroyed(this.destroyRef)
        )
        .subscribe();
    }
  }
  /**
   * Connects user defined disabledCallback function to the the view, so that the control is enabled/disabled
   * appropriately. It also will hide disabled fields in the UI unless `hideDisabled` is set to
   * false in the controls config
   * @param group used to get valueChanges from control
   * @param config configuration object used to
   */
  connectDisabledCallback(
    group: FormGroup,
    config: CrisprControlConfig
  ): Observable<boolean> {
    // the control is looked up once, so a later replacement in the group is not picked up
    const control = group.get(config.controlName);
    // If the disabled$ function exists on the field config then call it with the disabledCallbackConfig
    // as a parameter otherwise return an observable of true.
    return config.disabledCallback &&
      config.disabledCallback instanceof Function
      ? config.disabledCallback(group as FormGroup).pipe(
          // This enables/disables when callback conditions are met
          tap((shouldDisable) => {
            if (!control) {
              // disabling the missing control has always thrown here; say which control is missing
              throw new Error(
                `The form group has no control named "${config.controlName}"`
              );
            }
            if (shouldDisable) {
              control.disable({ emitEvent: false });
            } else {
              control.enable({ emitEvent: false });
            }
          })
        )
      : of(false);
  }
}
