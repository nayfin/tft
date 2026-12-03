import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { of, Subject } from 'rxjs';
import { ControlType, CrisprControlConfig } from '../../utils';
import { FieldContainerComponent } from './field-container.component';
import { getControl } from '../../../test-helpers';

describe('FieldContainerComponent', () => {
  let component: FieldContainerComponent;
  let fixture: ComponentFixture<FieldContainerComponent>;
  let group: FormGroup;

  const config: CrisprControlConfig = {
    controlName: 'field',
    controlType: ControlType.INPUT,
  };

  async function init(fieldConfig: CrisprControlConfig) {
    fixture = TestBed.createComponent(FieldContainerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', fieldConfig);
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FieldContainerComponent],
    }).compileComponents();

    group = new FormGroup({ field: new FormControl('') });
  });

  it('should create', async () => {
    await init(config);

    expect(component).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('.field-container')
    ).toBeTruthy();
  });

  it('should disable the control when disabledCallback emits true', async () => {
    await init({ ...config, disabledCallback: () => of(true) });

    expect(getControl(group, 'field').disabled).toBe(true);
  });

  it('should hide the field when it is disabled and hideDisabled is set', async () => {
    await init({
      ...config,
      hideDisabled: true,
      disabledCallback: () => of(true),
    });

    expect(fixture.nativeElement.style.display).toBe('none');
    expect(fixture.nativeElement.querySelector('.field-container')).toBeNull();
  });

  it('should stop enabling and disabling the control once it is destroyed', async () => {
    const disabled = new Subject<boolean>();
    await init({ ...config, disabledCallback: () => disabled });
    disabled.next(true);
    expect(group.get('field')?.disabled).toBe(true);

    fixture.destroy();
    disabled.next(false);

    expect(group.get('field')?.disabled).toBe(true);
    expect(disabled.observed).toBe(false);
  });

  it('should stop setting the computed value once it is destroyed', async () => {
    const computed = new Subject<string>();
    await init({ ...config, computeValue: () => computed });
    computed.next('first');
    expect(group.get('field')?.value).toBe('first');

    fixture.destroy();
    computed.next('second');

    expect(group.get('field')?.value).toBe('first');
  });

  it('should set the control to the computed value', async () => {
    await init({ ...config, computeValue: () => of('computed') });

    expect(getControl(group, 'field').value).toBe('computed');
  });
});
