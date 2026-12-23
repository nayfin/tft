import { Component } from '@angular/core';
import { FormConfig, CrisprFormComponent } from '@tft/crispr-forms';
import { MatCard } from '@angular/material/card';
import {
  colorPickerDenseFormConfig,
  colorPickerFormConfig,
} from './color-picker.config';

@Component({
  selector: 'doc-color-picker',
  templateUrl: './color-picker.component.html',
  imports: [MatCard, CrisprFormComponent],
})
export class ColorPickerComponent {
  formConfig: FormConfig = colorPickerFormConfig;
  denseFormConfig: FormConfig = colorPickerDenseFormConfig;
}
