/* eslint-disable @nx/enforce-module-boundaries */
import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

import { MatCheckboxModule } from '@angular/material/checkbox';
import { ReactiveFormsModule } from '@angular/forms';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { FieldContainerComponent } from '../field-container';
import { CheckboxFieldConfig } from '../../utils';
import { InfoComponent } from '../info';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';

const defaultConfig: Partial<CheckboxFieldConfig> = {
  labelPosition: 'after',
  inline: false,
};

@Component({
  selector: 'crispr-checkbox-field',
  templateUrl: './checkbox-field.component.html',
  styleUrls: ['./checkbox-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    InfoComponent,
    MatCheckboxModule,
    ReactiveFormsModule,
    FieldContainerComponent,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
  ],
  standalone: true,
})
export class CheckboxFieldComponent
  extends CrisprControlComponent<CheckboxFieldConfig>
  implements OnInit
{
  override defaultConfig = defaultConfig;
  override ngOnInit() {
    super.ngOnInit();
  }
}
