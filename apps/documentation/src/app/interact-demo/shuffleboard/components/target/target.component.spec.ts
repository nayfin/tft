import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TftDropEvent } from '@tft/interact';

import { TargetComponent } from './target.component';

describe('TargetComponent', () => {
  let component: TargetComponent;
  let fixture: ComponentFixture<TargetComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
    imports: [TargetComponent]
})
    .compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(TargetComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it.each([
    { dragDisabled: false, emitted: 1 },
    { dragDisabled: true, emitted: 0 },
  ])(
    'emits puckEnter $emitted time(s) when dragDisabled is $dragDisabled',
    ({ dragDisabled, emitted }) => {
      const puckEnter = jest.fn();
      component.puckEnter.subscribe(puckEnter);

      component.puckEnterTarget({
        dragRef: {
          disabled: signal(false),
          dragDisabled: signal(dragDisabled),
        },
      } as unknown as TftDropEvent);

      expect(puckEnter).toHaveBeenCalledTimes(emitted);
    }
  );
});
