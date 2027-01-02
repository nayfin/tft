import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSelect } from '@angular/material/select';
import { By } from '@angular/platform-browser';
import { FormControl, FormGroup } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { SelectFieldConfig, ControlType } from '../../utils';
import { SelectFieldComponent } from './select-field.component';
import { getControl } from '../../../test-helpers';

describe('SelectFieldComponent', () => {
  let component: SelectFieldComponent;
  let fixture: ComponentFixture<SelectFieldComponent>;
  let group: FormGroup;

  const config: SelectFieldConfig = {
    controlName: 'field',
    controlType: ControlType.SELECT,
    label: 'Colour',
    options: [
      { label: 'Red', value: 'red' },
      { label: 'Blue', value: 'blue' },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectFieldComponent],
    }).compileComponents();

    group = new FormGroup({ field: new FormControl('') });
    fixture = TestBed.createComponent(SelectFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the label', () => {
    expect(fixture.nativeElement.textContent).toContain('Colour');
  });

  describe('hint', () => {
    function hint(): HTMLElement | null {
      return fixture.nativeElement.querySelector('mat-hint');
    }

    beforeEach(async () => {
      fixture.componentRef.setInput('config', { ...config, hint: 'A hint' });
      await fixture.whenStable();
    });

    it('should show the hint while the control is valid', () => {
      expect(hint()?.textContent).toContain('A hint');
    });

    it('should hide the hint when the form touches the control and sets an error on it', async () => {
      const control = getControl(group, 'field');
      control.markAsTouched();
      control.setErrors({ required: true });
      await fixture.whenStable();

      expect(hint()).toBeNull();
    });

    it('should show the hint again when the form clears the error', async () => {
      const control = getControl(group, 'field');
      control.markAsTouched();
      control.setErrors({ required: true });
      await fixture.whenStable();

      control.setErrors(null);
      await fixture.whenStable();

      expect(hint()?.textContent).toContain('A hint');
    });
  });

  it('should keep the rendered options when new objects have the same values', async () => {
    const options = () => [
      { label: 'Red', value: 'red' },
      { label: 'Blue', value: 'blue' },
    ];
    const options$ = new BehaviorSubject(options());
    const streamed = TestBed.createComponent(SelectFieldComponent);
    streamed.componentRef.setInput('config', { ...config, options: options$ });
    streamed.componentRef.setInput('group', group);
    await streamed.whenStable();
    const rendered = () =>
      (
        streamed.debugElement.query(By.directive(MatSelect))
          .componentInstance as MatSelect
      ).options.toArray();
    const before = rendered();

    options$.next(options());
    await streamed.whenStable();

    expect(before.length).toBe(2);
    rendered().forEach((option, i) => expect(option).toBe(before[i]));
  });
});
