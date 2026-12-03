import {
  ChangeDetectionStrategy,
  Component,
  input,
  OnInit,
} from '@angular/core';
import { ReactiveFormsModule, FormGroup } from '@angular/forms';
import { Observable } from 'rxjs';
import { map, startWith } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ControlErrorContainerDirective } from '@tft/form-validation-handler';
// eslint-disable-next-line @nx/enforce-module-boundaries
import { CrisprFieldComponent, ButtonConfig } from '../../utils';

@Component({
  selector: 'crispr-button',
  templateUrl: './button.component.html',
  styleUrls: ['./button.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    ReactiveFormsModule,
    ControlErrorContainerDirective,
  ],
  standalone: true,
})
export class ButtonComponent
  extends CrisprFieldComponent<ButtonConfig>
  implements OnInit
{
  override defaultConfig: Partial<ButtonConfig> = {
    buttonType: 'raised',
    type: 'submit',
  };
  // set in ngOnInit
  formValid$: Observable<boolean> | undefined;

  group = input.required<FormGroup>();

  get matButtonClass() {
    return this.config().buttonType
      ? `mat-${this.config().buttonType}-button`
      : '';
  }

  ngOnInit() {
    this.formValid$ = this.group().statusChanges.pipe(
      map((status) => status === 'VALID'),
      startWith(this.group().valid)
    );
  }

  handleClick(group: FormGroup, event: MouseEvent) {
    const callback = this.config().callback;
    if (callback) {
      callback(group, event);
    }
  }
}
