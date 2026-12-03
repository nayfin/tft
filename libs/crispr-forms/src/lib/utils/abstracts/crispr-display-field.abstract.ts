import { Directive, input } from '@angular/core';
import type { ControlValue } from '../models';

/**
 * Optional base class for a form group list's `displayItemComponent`, which shows a list item that is not open
 * for editing. `CrisprDisplayFieldDirective` sets `value` and `index`. A component that declares the same two members
 * works without extending this class.
 */
@Directive()
// eslint-disable-next-line @angular-eslint/directive-class-suffix
export abstract class CrisprDisplayFieldComponent {
  /** The item's value (the item group's value) */
  value = input<ControlValue>(null);
  /** The item's position in the list. A plain property, which the directive assigns whenever the position changes. */
  index?: number;
}
