/* eslint-disable @nx/enforce-module-boundaries */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ColorPickerFieldConfig } from '../../utils';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';

/** Placeholder: the trigger and popover come in the next commits. */
@Component({
  selector: 'crispr-color-picker-field',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
})
export class ColorPickerFieldComponent extends CrisprControlComponent<ColorPickerFieldConfig> {
  override defaultConfig = {};
}
