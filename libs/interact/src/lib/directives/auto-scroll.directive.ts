import { DestroyRef, Directive, ElementRef, inject, input, Renderer2 } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import { scan, shareReplay } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

interface ScrollObject { scrollTop: number, scrollLeft: number }

@Directive({
  selector: '[tftAutoScroll]',
  standalone: true,
})
export class AutoScrollDirective {
  el = inject<ElementRef<HTMLElement>>(ElementRef);

  autoScrollConfig = input({
    margin: 50,
    distance: 3,
    interval: 50,
    speed: 300,
    enabled: true,
  });

  private scrollSubject: BehaviorSubject<ScrollObject>;
  readonly scrollObserver: Observable<ScrollObject>;
  readonly scrollDeltaObserver = new Subject<ScrollObject>();

  scroll(scrollEvent: Event) {
    const target = (scrollEvent.target as HTMLElement);
    const { scrollTop, scrollLeft } = target;
    this.scrollSubject.next({ scrollTop, scrollLeft });
  }

  constructor() {
    const el = this.el;
    const { scrollTop, scrollLeft } = el.nativeElement;
    this.scrollSubject = new BehaviorSubject({ scrollTop, scrollLeft });
    this.scrollObserver = this.scrollSubject.pipe(
      scan((previous, current) => {
        const scrollTop = current.scrollTop - previous.scrollTop;
        const scrollLeft = current.scrollLeft - previous.scrollLeft;
        this.scrollDeltaObserver.next({ scrollTop, scrollLeft });
        return current;
      }),
      shareReplay(1),
    );
    this.scrollObserver.pipe(takeUntilDestroyed()).subscribe();

    // not a host listener: that would run change detection on every scroll
    const unlisten = inject(Renderer2).listen(
      el.nativeElement,
      'scroll',
      // Keep the braces: Renderer2 prevents the default action when a handler returns false
      (event: Event) => { this.scroll(event); },
      { passive: true }
    );
    inject(DestroyRef).onDestroy(unlisten);
  }
}
