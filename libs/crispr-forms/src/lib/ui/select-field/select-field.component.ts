/* eslint-disable @nx/enforce-module-boundaries */
import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  AfterViewInit,
  afterNextRender,
  signal,
  viewChild,
} from '@angular/core';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

import { MatSelect, MatSelectModule } from '@angular/material/select';
import { ThemePalette } from '@angular/material/core';
import { CommonModule } from '@angular/common';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { OptionComponent } from '../option';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { InfoComponent } from '../info';
import { FieldContainerComponent } from '../field-container';
import {
  observablifyOptions,
  SelectFieldConfig,
  SelectOption,
} from '../../utils';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { injectFormFieldAppearance } from '../form-field-appearance';

@Component({
  selector: 'crispr-select-field',
  templateUrl: './select-field.component.html',
  styleUrls: ['./select-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    InfoComponent,
    OptionComponent,
    MatCheckboxModule,
    MatSelectModule,
    ReactiveFormsModule,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
    FieldContainerComponent,
    MatFormFieldModule,
  ],
  standalone: true,
})
export class SelectFieldComponent
  extends CrisprControlComponent<SelectFieldConfig>
  implements OnInit, AfterViewInit
{
  override defaultConfig = {
    enableToggleAll: false,
    color: 'primary' as ThemePalette,
  };
  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );
  // set in ngOnInit, which calls the config's options function
  options$: Observable<SelectOption[]> | undefined;
  readonly allSelected = signal(false);

  readonly selectField = viewChild.required<MatSelect>('selectField');

  override ngOnInit() {
    super.ngOnInit();
    // options$ can be passed as an array, promise that resolves array, or observable that resolves array
    // this functions accounts for all possibilities and converts to observable that resolves array
    this.options$ = observablifyOptions(
      this.config().options,
      this.group()
    ).pipe(
      tap(() => {
        // mat-select.writeValue() runs before async options render, so _setSelectionByValue
        // finds no matches. Re-apply the value after options are in the DOM.
        afterNextRender(
          () => {
            const ctrl = this.control();
            if (ctrl?.value != null) {
              ctrl.setValue(ctrl.value, { emitEvent: false });
            }
          },
          { injector: this.injector }
        );
      })
    );
  }

  ngAfterViewInit() {
    if (
      this.config().multiple &&
      this.config().enableToggleAll &&
      this.selectField().options?.length === this.value()?.length
    ) {
      this.allSelected.set(true);
    }
  }

  toggleAll(isSelected: boolean) {
    if (isSelected) {
      this.selectField().options.forEach((option) => option.deselect());
    } else {
      this.selectField().options.forEach((option) => option.select());
    }
    this.allSelected.update((selected) => !selected);
  }
}
