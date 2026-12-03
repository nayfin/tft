import { Directive, ElementRef, inject, input } from '@angular/core';
import { fromEvent } from 'rxjs';
import { shareReplay, map } from 'rxjs/operators';
import { ErrorDictionary } from '../form-errors';

@Directive({
  // eslint-disable-next-line @angular-eslint/directive-selector -- attaches to every `<form>` automatically; the selector is public API
  selector: 'form',
})
// TODO: rename this directive as it does more than just capture button submits
export class ControlErrorsFormDirective {
  private host = inject<ElementRef<HTMLFormElement>>(ElementRef);

  readonly errorDictionary = input<ErrorDictionary | undefined>(undefined);

  submit$ = fromEvent(this.element, 'submit').pipe(
    shareReplay(1),
    // we need to label the submit event for the control errors directive
    // it uses this to determine if errors should be thrown in an untouched form
    map(() => 'submitted')
  );

  get element() {
    return this.host.nativeElement;
  }
}
