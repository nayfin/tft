import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { LassoDirective, LassoRect } from './lasso.directive';

@Component({
  imports: [LassoDirective],
  template: `<div (click)="outerClicks = outerClicks + 1">
    <div class="host" tftLasso [lassoDisabled]="disabled()">
      <span class="child"></span>
    </div>
  </div>`,
})
class LassoHostComponent {
  readonly disabled = signal(false);
  outerClicks = 0;
}

describe('LassoDirective', () => {
  let fixture: ComponentFixture<LassoHostComponent>;
  let host: HTMLElement;
  let child: HTMLElement;
  let lasso: LassoDirective;
  let commits: LassoRect[];

  beforeEach(async () => {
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

  it('drops old suppression on a press while disabled', async () => {
    drag('pointerup');
    fixture.componentInstance.disabled.set(true);
    await fixture.whenStable();
    pointer('pointerdown', 10, 10);

    expect(clickPasses()).toBe(true);
  });
});
