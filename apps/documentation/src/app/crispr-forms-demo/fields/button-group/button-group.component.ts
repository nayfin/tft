import { Component } from '@angular/core';
import { FormConfig, CrisprFormComponent } from '@tft/crispr-forms';
import { MatCard } from '@angular/material/card';
import { buttonGroupFormConfig } from './button-group.config';

@Component({
  selector: 'doc-button-group',
  templateUrl: './button-group.component.html',
  imports: [MatCard, CrisprFormComponent],
})
export class ButtonGroupComponent {
  formConfig: FormConfig = buttonGroupFormConfig;
}
