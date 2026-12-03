import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { AutocompleteFieldConfig, ControlType } from '../../utils';
import { AutocompleteFieldComponent } from './autocomplete-field.component';

describe('AutocompleteFieldComponent', () => {
  let component: AutocompleteFieldComponent;
  let fixture: ComponentFixture<AutocompleteFieldComponent>;
  let group: FormGroup;

  const config: AutocompleteFieldConfig = {
    controlName: 'field',
    controlType: ControlType.AUTOCOMPLETE,
    label: 'Fruit',
    options: () => [
      { label: 'Apple', value: 'apple' },
      { label: 'Banana', value: 'banana' },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AutocompleteFieldComponent],
    }).compileComponents();

    group = new FormGroup({ field: new FormControl('') });
    fixture = TestBed.createComponent(AutocompleteFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the label', () => {
    expect(fixture.nativeElement.textContent).toContain('Fruit');
  });

  it('unsubscribes from a live options observable when the field is destroyed', async () => {
    const options = new BehaviorSubject([{ label: 'Apple', value: 'apple' }]);
    const liveFixture = TestBed.createComponent(AutocompleteFieldComponent);
    liveFixture.componentRef.setInput('config', {
      ...config,
      options,
      typeDebounceTime: 0,
    });
    liveFixture.componentRef.setInput(
      'group',
      new FormGroup({ field: new FormControl('') })
    );
    await liveFixture.whenStable();
    // subscribe the way the template's async pipe does, whether or not the panel has rendered
    const subscription = liveFixture.componentInstance.options$.subscribe();
    // the search is debounced (here by 0 ms) before the options are subscribed
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(options.observed).toBe(true);

    liveFixture.destroy();

    expect(options.observed).toBe(false);
    subscription.unsubscribe();
  });
});
