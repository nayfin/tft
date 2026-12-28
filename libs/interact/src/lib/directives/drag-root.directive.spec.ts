import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DragRootDirective } from './drag-root.directive';

@Component({
  imports: [DragRootDirective],
  template: `<div tftDragRoot></div>`,
})
class TestHostComponent {}

describe('DragRootDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let directive: DragRootDirective;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    await fixture.whenStable();
    directive = fixture.debugElement
      .query(By.directive(DragRootDirective))
      .injector.get(DragRootDirective);
  });

  it('should create an instance on a host element', () => {
    expect(directive).toBeTruthy();
  });

  it('should swallow the next click on the element once a click is suppressed', () => {
    const element: HTMLElement = fixture.debugElement.query(
      By.directive(DragRootDirective)
    ).nativeElement;
    const listener = jest.fn();
    element.addEventListener('click', listener);

    directive.suppressNextClick();
    element.click();
    expect(listener).not.toHaveBeenCalled();

    element.click();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it.each(['pointerdown', 'keydown'])('should not swallow a click that follows a %s', (press) => {
    const element: HTMLElement = fixture.debugElement.query(
      By.directive(DragRootDirective)
    ).nativeElement;
    const listener = jest.fn();
    element.addEventListener('click', listener);

    // The drag produced no click of its own, so the next one is the user's
    directive.suppressNextClick();
    // A child that keeps the press to itself must not hide it from the root
    const child = element.appendChild(document.createElement('button'));
    child.addEventListener(press, (event) => event.stopPropagation());
    const pressEvent = new Event(press, { bubbles: true, cancelable: true });
    child.dispatchEvent(pressEvent);
    expect(pressEvent.defaultPrevented).toBe(false);

    child.click();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
