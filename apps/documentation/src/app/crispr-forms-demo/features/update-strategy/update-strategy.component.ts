import { Component, signal } from '@angular/core';
import { MatCard } from '@angular/material/card';
import {
  ControlGroupValue,
  ControlType,
  CrisprFormComponent,
  FormConfig,
} from '@tft/crispr-forms';

@Component({
  selector: 'doc-update-strategy',
  template: `
    <mat-card>
      <h2 class="mat-h2">Update strategy</h2>
      <p class="mat-p">
        Choose when <code>valueChanges</code> fires: after a typing pause with
        <code>debounceTime</code>, or when a field is left with
        <code>updateOn: 'blur'</code>.
      </p>
      <crispr-form [config]="formConfig" (valueChanges)="record($event)" />
      <p class="mat-p">
        Changes emitted: <span data-testid="change-count">{{ count() }}</span>
      </p>
      <p class="mat-p" data-testid="last-change">{{ last() }}</p>
    </mat-card>
  `,
  imports: [MatCard, CrisprFormComponent],
})
export class UpdateStrategyComponent {
  readonly count = signal(0);
  readonly last = signal('');

  readonly formConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.INPUT,
        controlName: 'name',
        label: 'Name (debounced 400ms)',
        debounceTime: 400,
      },
      {
        controlType: ControlType.TEXTAREA,
        controlName: 'notes',
        label: 'Notes (updates on blur)',
        updateOn: 'blur',
      },
    ],
  };

  record(value: ControlGroupValue) {
    this.count.update((count) => count + 1);
    this.last.set(JSON.stringify(value));
  }
}
