import {
  Component,
  ChangeDetectionStrategy,
  computed,
  input,
} from '@angular/core';
@Component({
  selector: 'tft-control-error',
  templateUrl: './control-error.component.html',
  styleUrls: ['./control-error.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // The host is a polite live region. It has to be in the page before its text arrives (a live region inserted
  // together with its content is often not announced), so `ControlErrorsDirective` creates it when it attaches,
  // empty, and sets the text later. Polite, not `role="alert"`: a routine validation error must not interrupt.
  host: {
    'aria-live': 'polite',
    'aria-atomic': 'true',
    // while empty the host is out of the layout, see the styles
    '[class.tft-control-error-empty]': 'hide()',
  },
})
export class ControlErrorComponent {
  /** The error message to display. A falsy value hides the error. */
  readonly text = input<string | null | undefined>();

  /** Hidden until there is a message to show. */
  readonly hide = computed(() => !this.text());
}
