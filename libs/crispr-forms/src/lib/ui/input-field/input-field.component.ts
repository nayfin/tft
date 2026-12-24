/* eslint-disable @nx/enforce-module-boundaries */
import { Component, ChangeDetectionStrategy, OnInit } from '@angular/core';
import { MatInputModule } from '@angular/material/input';

import { ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { FieldContainerComponent } from '../field-container';
import { InfoComponent } from '../info';
import { InputFieldConfig } from '../../utils';
import { MatIconModule } from '@angular/material/icon';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { injectFormFieldAppearance } from '../form-field-appearance';
import { DebouncedInputDirective } from '../../debounce/debounced-input.directive';

@Component({
  selector: 'crispr-input-field',
  templateUrl: './input-field.component.html',
  styleUrls: ['./input-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    InfoComponent,
    ReactiveFormsModule,
    FieldContainerComponent,
    MatFormFieldModule,
    MatInputModule,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
    MatIconModule,
    DebouncedInputDirective,
  ],
})
export class InputFieldComponent
  extends CrisprControlComponent<InputFieldConfig>
  implements OnInit
{
  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );
  override defaultConfig: Partial<InputFieldConfig> = { inputType: 'text' };
  constructor() {
    super();
  }

  override ngOnInit() {
    super.ngOnInit();
  }
}
