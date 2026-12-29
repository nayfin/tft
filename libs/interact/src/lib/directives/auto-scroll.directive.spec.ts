import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AutoScrollDirective } from './auto-scroll.directive';

@Component({
  imports: [AutoScrollDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="scroller" tftAutoScroll></div>
    <button (click)="noop()">{{ countCheck() }}</button>`,
})
class ScrollHostComponent {
  checks = 0;
  countCheck() {
    this.checks++;
    return '';
  }
  noop() {
    return;
  }
}

describe('AutoScrollDirective', () => {
  async function setup() {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(ScrollHostComponent);
    await fixture.whenStable();
    const debug = fixture.debugElement.query(By.directive(AutoScrollDirective));
    const element = debug.nativeElement as HTMLElement;
    const directive = debug.injector.get(AutoScrollDirective);

    // jsdom does not scroll
    const scrollTo = (scrollTop: number, scrollLeft: number) => {
      Object.defineProperties(element, {
        scrollTop: { value: scrollTop, configurable: true },
        scrollLeft: { value: scrollLeft, configurable: true },
      });
      element.dispatchEvent(new Event('scroll'));
    };

    return { fixture, element, directive, scrollTo };
  }

  it('emits positions, and deltas from where the element started', async () => {
    const { directive, scrollTo } = await setup();
    const positions: unknown[] = [];
    const deltas: unknown[] = [];
    directive.scrollDeltaObserver.subscribe((delta) => deltas.push(delta));
    directive.scrollObserver.subscribe((position) => positions.push(position));
    expect(positions).toEqual([{ scrollTop: 0, scrollLeft: 0 }]);
    expect(deltas).toEqual([]);

    scrollTo(10, 5);
    scrollTo(30, 2);

    expect(positions).toEqual([
      { scrollTop: 0, scrollLeft: 0 },
      { scrollTop: 10, scrollLeft: 5 },
      { scrollTop: 30, scrollLeft: 2 },
    ]);
    expect(deltas).toEqual([
      { scrollTop: 10, scrollLeft: 5 },
      { scrollTop: 20, scrollLeft: -3 },
    ]);
  });

  it('gives a late subscriber the latest position', async () => {
    const { directive, scrollTo } = await setup();
    scrollTo(10, 5);
    scrollTo(30, 2);

    const positions: unknown[] = [];
    directive.scrollObserver.subscribe((position) => positions.push(position));

    expect(positions).toEqual([{ scrollTop: 30, scrollLeft: 2 }]);
  });

  it('stops listening when destroyed', async () => {
    const { fixture, directive, scrollTo } = await setup();
    const deltas: unknown[] = [];
    directive.scrollDeltaObserver.subscribe((delta) => deltas.push(delta));

    fixture.destroy();
    scrollTo(10, 5);

    expect(deltas).toEqual([]);
  });

  it('does not run change detection on scroll', async () => {
    const { fixture, scrollTo } = await setup();
    const host = fixture.componentInstance;
    let checks = host.checks;

    scrollTo(10, 5);
    scrollTo(30, 2);
    await fixture.whenStable();
    expect(host.checks).toBe(checks);

    checks = host.checks;
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    expect(host.checks).toBeGreaterThan(checks);
  });
});
