import { NgStyle } from '@angular/common';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DragRootDirective } from './drag-root.directive';
import { DraggableDirective } from './draggable.directive';

@Component({
  imports: [DraggableDirective, DragRootDirective, NgStyle],
  template: `<div tftDragRoot>
    <div class="bound" tftDraggable [zIndex]="z()" [dragZIndex]="99"></div>
    <div class="unset" tftDraggable></div>
    <div class="attr" tftDraggable style="z-index: 5"></div>
    <div class="prop" tftDraggable [style.z-index]="6"></div>
    <div class="map" tftDraggable [style]="{ 'z-index': 7 }"></div>
    <div class="ng-style" tftDraggable [ngStyle]="{ 'z-index': 8 }"></div>
  </div>`,
})
class ZIndexHostComponent {
  readonly z = signal<number | undefined>(3);
}

describe('DraggableDirective zIndex', () => {
  async function setup() {
    const fixture = TestBed.createComponent(ZIndexHostComponent);
    await fixture.whenStable();
    const element = (name: string) =>
      fixture.nativeElement.querySelector(`.${name}`) as HTMLElement;
    return { fixture, element };
  }

  it('applies and updates zIndex on the element', async () => {
    const { fixture, element } = await setup();
    expect(element('bound').style.zIndex).toBe('3');

    fixture.componentInstance.z.set(0);
    await fixture.whenStable();
    expect(element('bound').style.zIndex).toBe('0');

    fixture.componentInstance.z.set(undefined);
    await fixture.whenStable();
    expect(element('bound').style.zIndex).toBe('');
  });

  it.each([
    ['unset', ''],
    ['attr', '5'],
    ['prop', '6'],
    ['map', '7'],
    ['ng-style', '8'],
  ])('leaves the z-index of the %s element alone', async (name, expected) => {
    const { element } = await setup();
    expect(element(name).style.zIndex).toBe(expected);
  });

  it('uses dragZIndex on the drag clone', async () => {
    const { fixture } = await setup();
    const directive = fixture.debugElement
      .query(By.css('.bound'))
      .injector.get(DraggableDirective);

    directive.interactable.fire({
      type: 'dragstart',
      target: directive.el.nativeElement,
      interaction: { pointerIsDown: true },
    } as never);

    expect(directive.previewRef.style.zIndex).toBe('99');
  });
});
