import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { RadioFieldConfig, ControlType } from '../../utils';
import { RadioFieldComponent } from './radio-field.component';
import { present } from '../../../test-helpers';

describe('RadioFieldComponent', () => {
  let component: RadioFieldComponent;
  let fixture: ComponentFixture<RadioFieldComponent>;
  let group: FormGroup;

  const config: RadioFieldConfig = {
    controlName: 'field',
    controlType: ControlType.RADIO,
    options: [
      { label: 'Red', value: 'red' },
      { label: 'Blue', value: 'blue' },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RadioFieldComponent],
    }).compileComponents();

    group = new FormGroup({ field: new FormControl('') });
    fixture = TestBed.createComponent(RadioFieldComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render a radio button for each option', () => {
    expect(
      fixture.nativeElement.querySelectorAll('mat-radio-button').length
    ).toBe(2);
  });

  describe('accessible name', () => {
    async function render(extra: Partial<RadioFieldConfig>, name = 'field') {
      const radioFixture = TestBed.createComponent(RadioFieldComponent);
      radioFixture.componentRef.setInput('config', {
        ...config,
        controlName: name,
        ...extra,
      });
      radioFixture.componentRef.setInput(
        'group',
        new FormGroup({ [name]: new FormControl('') })
      );
      await radioFixture.whenStable();
      return radioFixture;
    }

    const radioGroup = (f: ComponentFixture<RadioFieldComponent>) =>
      f.nativeElement.querySelector('mat-radio-group') as HTMLElement;
    const visibleLabel = (f: ComponentFixture<RadioFieldComponent>) =>
      f.nativeElement.querySelector('.radio-label') as HTMLElement | null;
    /** The visible label, for the tests that expect one */
    const requiredLabel = (f: ComponentFixture<RadioFieldComponent>) =>
      present(visibleLabel(f), 'a visible label');

    it('renders the label visibly and points the group at it with aria-labelledby', async () => {
      const labelled = await render({ label: 'Favourite colour' });

      const label = requiredLabel(labelled);
      expect(label.textContent?.trim()).toBe('Favourite colour');
      expect(label.id).toBeTruthy();
      expect(radioGroup(labelled).getAttribute('aria-labelledby')).toBe(
        label.id
      );
      expect(radioGroup(labelled).hasAttribute('aria-label')).toBe(false);
    });

    it('names the group with its heading label when there is no label', async () => {
      const headed = await render({ heading: { label: 'Pick a colour' } });

      expect(radioGroup(headed).getAttribute('aria-label')).toBe(
        'Pick a colour'
      );
      expect(radioGroup(headed).hasAttribute('aria-labelledby')).toBe(false);
      expect(visibleLabel(headed)).toBeNull();
    });

    it('prefers the label over the heading for the accessible name and still shows the heading', async () => {
      const both = await render({
        label: 'Favourite colour',
        heading: { label: 'Colours' },
      });

      expect(radioGroup(both).getAttribute('aria-labelledby')).toBe(
        requiredLabel(both).id
      );
      expect(radioGroup(both).hasAttribute('aria-label')).toBe(false);
      expect(both.nativeElement.querySelector('crispr-heading')).toBeTruthy();
    });

    it('sets no name attributes when there is neither a label nor a heading', async () => {
      const bare = await render({});

      expect(radioGroup(bare).hasAttribute('aria-label')).toBe(false);
      expect(radioGroup(bare).hasAttribute('aria-labelledby')).toBe(false);
      expect(visibleLabel(bare)).toBeNull();
    });

    it('gives the labels of two radios different ids', async () => {
      const first = await render({ label: 'First' }, 'first');
      const second = await render({ label: 'Second' }, 'second');

      expect(requiredLabel(first).id).not.toBe(requiredLabel(second).id);
      expect(radioGroup(first).getAttribute('aria-labelledby')).toBe(
        requiredLabel(first).id
      );
      expect(radioGroup(second).getAttribute('aria-labelledby')).toBe(
        requiredLabel(second).id
      );
    });
  });

  it('should keep the rendered options when new objects have the same values', async () => {
    const options = () => [
      { label: 'Red', value: 'red' },
      { label: 'Blue', value: 'blue' },
    ];
    const options$ = new BehaviorSubject(options());
    const streamed = TestBed.createComponent(RadioFieldComponent);
    streamed.componentRef.setInput('config', { ...config, options: options$ });
    streamed.componentRef.setInput('group', group);
    await streamed.whenStable();
    const rendered = () =>
      Array.from<Element>(
        streamed.nativeElement.querySelectorAll('mat-radio-button')
      );
    const before = rendered();

    options$.next(options());
    await streamed.whenStable();

    expect(before.length).toBe(2);
    rendered().forEach((option, i) => expect(option).toBe(before[i]));
  });
});
