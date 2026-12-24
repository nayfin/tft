/* eslint-disable @nx/enforce-module-boundaries */
import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';

import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { FieldContainerComponent } from '../field-container';
import { InfoComponent } from '../info';
import { TextareaFieldConfig } from '../../utils';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { injectFormFieldAppearance } from '../form-field-appearance';
import { DebouncedInputDirective } from '../../debounce/debounced-input.directive';

const defaultConfig: Partial<TextareaFieldConfig> = { rows: 5 };

@Component({
  selector: 'crispr-textarea-field',
  templateUrl: './textarea-field.component.html',
  styleUrls: ['./textarea-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    InfoComponent,
    ReactiveFormsModule,
    FieldContainerComponent,
    MatFormFieldModule,
    MatInputModule,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
    DebouncedInputDirective,
  ],
  standalone: true,
})
export class TextareaFieldComponent
  extends CrisprControlComponent<TextareaFieldConfig>
  implements OnInit
{
  override defaultConfig = defaultConfig;
  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );

  override ngOnInit() {
    super.ngOnInit();
  }
}
