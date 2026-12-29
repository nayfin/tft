import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { LassoDirective, LassoRect } from './lasso.directive';

@Component({
  imports: [LassoDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div (click)="outerClicks = outerClicks + 1">
      @if (show()) {
      <div class="host" tftLasso #lasso="tftLasso" [lassoDisabled]="disabled()">
        <span class="child"></span>
        <output>{{ lasso.lassoDisplayRect()?.w }}</output>
      </div>
      }
    </div>
    <button (click)="noop()">{{ countCheck() }}</button>`,
})
class LassoHostComponent {
  readonly disabled = signal(false);
  readonly show = signal(true);
  outerClicks = 0;
  checks = 0;
  countCheck() {
    this.checks++;
    return '';
  }
  noop() {
    return;
  }
}

describe('LassoDirective', () => {
  let fixture: ComponentFixture<LassoHostComponent>;
  let host: HTMLElement;
  let child: HTMLElement;
  let lasso: LassoDirective;
  let commits: LassoRect[];

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(LassoHostComponent);
    await fixture.whenStable();
    const debug = fixture.debugElement.query(By.directive(LassoDirective));
    host = debug.nativeElement;
    child = host.querySelector('.child') as HTMLElement;
    // jsdom has no pointer capture
    host.setPointerCapture = () => undefined;
    lasso = debug.injector.get(LassoDirective);
    commits = [];
    lasso.lassoCommit.subscribe((rect) => commits.push(rect));
  });

  // jsdom has no PointerEvent
  const pointer = (
    type: string,
    x: number,
    y: number,
    { target = host, pointerId = 1 } = {}
  ) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
    });
    Object.defineProperty(event, 'pointerId', { value: pointerId });
    target.dispatchEvent(event);
  };

  const drag = (end: 'pointerup' | 'pointercancel', distance = 40) => {
    pointer('pointerdown', 10, 10);
    pointer('pointermove', 10 + distance, 10 + distance);
    pointer(end, 10 + distance, 10 + distance);
  };

  /** Whether a click on the target gets past the host */
  const clickPasses = (target = host) => {
    const before = fixture.componentInstance.outerClicks;
    target.click();
    return fixture.componentInstance.outerClicks > before;
  };

  it('commits the dragged rectangle on release', () => {
    drag('pointerup');

    expect(commits).toEqual([{ left: 10, right: 50, top: 10, bottom: 50 }]);
    expect(lasso.isLassoing()).toBe(false);
    expect(lasso.lassoDisplayRect()).toBeNull();
  });

  it('suppresses only the click that follows a lasso', () => {
    drag('pointerup');

    expect(clickPasses()).toBe(false);
    expect(clickPasses()).toBe(true);
  });

  it('treats a drag under 5px as a click', () => {
    drag('pointerup', 4);

    expect(commits).toEqual([]);
    expect(clickPasses()).toBe(true);
  });

  it('clears a cancelled lasso without committing it', () => {
    drag('pointercancel');

    expect(commits).toEqual([]);
    expect(lasso.isLassoing()).toBe(false);
    expect(lasso.lassoDisplayRect()).toBeNull();
    expect(clickPasses()).toBe(true);
  });

  it('keeps the lasso when another pointer is cancelled', () => {
    pointer('pointerdown', 10, 10);
    pointer('pointercancel', 10, 10, { pointerId: 2 });

    expect(lasso.isLassoing()).toBe(true);
  });

  it('drops old suppression on a press on a child', () => {
    drag('pointerup');
    pointer('pointerdown', 10, 10, { target: child });

    expect(clickPasses(child)).toBe(true);
  });

  it('does not run change detection on an idle pointer move', async () => {
    const component = fixture.componentInstance;
    let checks = component.checks;

    pointer('pointermove', 20, 20);
    pointer('pointermove', 30, 30);
    await fixture.whenStable();
    expect(component.checks).toBe(checks);

    checks = component.checks;
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    expect(component.checks).toBeGreaterThan(checks);
  });

  it('renders the rectangle as the pointer moves', async () => {
    const output = host.querySelector('output') as HTMLElement;
    pointer('pointerdown', 10, 10);
    pointer('pointermove', 50, 50);
    await fixture.whenStable();
    expect(output.textContent).toBe('40');

    pointer('pointermove', 70, 70);
    await fixture.whenStable();
    expect(output.textContent).toBe('60');
  });

  it('measures the host once per press', () => {
    const measure = jest.spyOn(host, 'getBoundingClientRect');

    pointer('pointerdown', 10, 10);

    expect(measure).toHaveBeenCalledTimes(1);
  });

  it('does not let a move handler cancel the event', () => {
    pointer('pointerdown', 10, 10);
    const move = new MouseEvent('pointermove', { cancelable: true });
    host.dispatchEvent(move);

    expect(move.defaultPrevented).toBe(false);
  });

  it('handles each move once after a second press', () => {
    const move = jest.spyOn(lasso, 'onPointerMove');
    pointer('pointerdown', 10, 10);
    pointer('pointerdown', 10, 10, { pointerId: 2 });

    pointer('pointermove', 20, 20, { pointerId: 2 });

    expect(move).toHaveBeenCalledTimes(1);
  });

  it.each(['pointerup', 'pointercancel'] as const)(
    'ignores moves after %s',
    (end) => {
      drag(end);
      const move = jest.spyOn(lasso, 'onPointerMove');

      pointer('pointermove', 60, 60);

      expect(move).not.toHaveBeenCalled();
    }
  );

  it('ignores moves when destroyed mid-lasso', async () => {
    pointer('pointerdown', 10, 10);
    const move = jest.spyOn(lasso, 'onPointerMove');

    fixture.componentInstance.show.set(false);
    await fixture.whenStable();
    pointer('pointermove', 60, 60);

    expect(move).not.toHaveBeenCalled();
  });

  it('drops old suppression on a press while disabled', async () => {
    drag('pointerup');
    fixture.componentInstance.disabled.set(true);
    await fixture.whenStable();
    pointer('pointerdown', 10, 10);

    expect(clickPasses()).toBe(true);
  });
});
