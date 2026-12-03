/* eslint-disable @nx/enforce-module-boundaries */
import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  computed,
} from '@angular/core';
import { MatSliderModule } from '@angular/material/slider';

import { ReactiveFormsModule } from '@angular/forms';
// import { FormValidationHandlerModule } from '@tft/form-validation-handler';
import { FieldContainerComponent } from '../field-container';
import { InfoComponent } from '../info';
import { SliderFieldConfig } from '../../utils';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';

const defaultConfig: Partial<SliderFieldConfig> = {
  displayLimits: true,
  displayWith: (val) => val,
};

@Component({
  selector: 'crispr-slider-field',
  templateUrl: './slider-field.component.html',
  styleUrls: ['./slider-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    InfoComponent,
    FieldContainerComponent,
    ReactiveFormsModule,
    MatSliderModule,
  ],
})
export class SliderFieldComponent
  extends CrisprControlComponent<SliderFieldConfig>
  implements OnInit
{
  override defaultConfig = defaultConfig;

  /** `MatSlider` expects the label as a string, the config allows numbers too. */
  readonly displayWith = computed(() => {
    const displayWith = this.config().displayWith;
    return (value: number) => `${displayWith ? displayWith(value) : value}`;
  });

  constructor() {
    super();
  }

  override ngOnInit() {
    super.ngOnInit();
  }
}
