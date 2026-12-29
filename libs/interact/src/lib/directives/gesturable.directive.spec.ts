import { Component, Type, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DropzoneDirective } from './dropzone.directive';
import { GesturableDirective } from './gesturable.directive';

@Component({
  imports: [GesturableDirective],
  template: `<div class="static" id="mine" tftGesturable></div>
    <div class="none" tftGesturable></div>
    <div class="given" tftGesturable [gesturableId]="id()"></div>`,
})
class GestureHostComponent {
  readonly id = signal('first');
}

@Component({
  imports: [DropzoneDirective, GesturableDirective],
  template: `<div tftDropzone tftGesturable dropzoneId="zone"></div>`,
})
class DropzoneFirstHostComponent {}

@Component({
  imports: [GesturableDirective, DropzoneDirective],
  template: `<div tftGesturable tftDropzone dropzoneId="zone"></div>`,
})
class GesturableFirstHostComponent {}

describe('GesturableDirective id', () => {
  async function create<T>(host: Type<T>) {
    const fixture = TestBed.createComponent(host);
    await fixture.whenStable();
    const query = (selector: string) =>
      fixture.nativeElement.querySelector(selector) as HTMLElement;
    return { fixture, query };
  }

  it('keeps the element id', async () => {
    const { query } = await create(GestureHostComponent);
    expect(query('.static').id).toBe('mine');
  });

  it('adds no id when none is given', async () => {
    const { query } = await create(GestureHostComponent);
    expect(query('.none').hasAttribute('id')).toBe(false);
  });

  it('writes a given gesturableId and its changes', async () => {
    const { fixture, query } = await create(GestureHostComponent);
    expect(query('.given').id).toBe('first');

    fixture.componentInstance.id.set('second');
    await fixture.whenStable();

    expect(query('.given').id).toBe('second');
  });

  it.each([
    ['dropzone', DropzoneFirstHostComponent],
    ['gesturable', GesturableFirstHostComponent],
  ])(
    'keeps the dropzone id with the %s imported first',
    async (_name, host) => {
      const { query } = await create(host as Type<unknown>);
      expect(query('[tftDropzone]').id).toBe('zone');
    }
  );
});
