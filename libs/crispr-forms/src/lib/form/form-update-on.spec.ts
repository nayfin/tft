import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormArray, FormGroup, Validators } from '@angular/forms';
import { ControlType, FormConfig } from '../utils';
import { CrisprFormComponent } from './form.component';
import { getControl, query } from '../../test-helpers';

const input = (controlName: string, updateOn?: 'change' | 'blur') => ({
  controlType: ControlType.INPUT as const,
  controlName,
  label: controlName,
  updateOn,
});

describe('CrisprFormComponent updateOn', () => {
  let fixture: ComponentFixture<CrisprFormComponent>;
  let emitted: unknown[];
  let submitted: unknown[];

  async function settle() {
    await fixture.whenStable();
    // field components are created after their dynamic import resolves
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function createForm(config: FormConfig, value: unknown = null) {
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('value', value);
    document.body.appendChild(fixture.nativeElement);
    await settle();
    emitted = [];
    submitted = [];
    fixture.componentInstance.valueChanges.subscribe((v) => emitted.push(v));
    fixture.componentInstance.submitted.subscribe((form) =>
      submitted.push(form.getRawValue())
    );
  }

  const form = () => fixture.componentInstance.form();
  const field = <E extends HTMLElement = HTMLInputElement>(testId: string) =>
    query<E>(
      fixture.nativeElement,
      `[data-testid="${testId}"] input, [data-testid="${testId}"] textarea`
    );

  async function type(testId: string, text: string) {
    const element = field(testId);
    element.focus();
    element.value = text;
    element.dispatchEvent(new Event('input'));
    await settle();
  }

  async function leave(testId: string) {
    field(testId).blur();
    await settle();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CrisprFormComponent],
    }).compileComponents();
  });

  afterEach(() => fixture.nativeElement.remove());

  it('updates on each keystroke by default', async () => {
    await createForm({ fields: [input('name')] });

    await type('name', 'a');

    expect(form().value).toEqual({ name: 'a' });
    expect(emitted).toEqual([{ name: 'a' }]);
  });

  it('updates once, on blur, with the form set to blur', async () => {
    await createForm({
      updateOn: 'blur',
      fields: [
        input('name'),
        {
          controlType: ControlType.TEXTAREA,
          controlName: 'notes',
          label: 'Notes',
        },
      ],
    });

    await type('name', 'a');
    await type('name', 'ab');
    expect(getControl(form(), 'name').value).toBeNull();
    expect(emitted).toEqual([]);

    await leave('name');
    expect(emitted).toEqual([{ name: 'ab', notes: null }]);

    await type('notes', 'n');
    expect(getControl(form(), 'notes').value).toBeNull();
    await leave('notes');
    expect(getControl(form(), 'notes').value).toBe('n');
  });

  it('lets a field override the form', async () => {
    await createForm({
      updateOn: 'blur',
      fields: [input('live', 'change'), input('late')],
    });

    await type('live', 'a');
    await type('late', 'b');

    expect(form().value).toEqual({ live: 'a', late: null });
  });

  it('applies a field setting without a form setting', async () => {
    await createForm({ fields: [input('late', 'blur')] });

    await type('late', 'b');
    expect(form().value).toEqual({ late: null });

    await leave('late');
    expect(form().value).toEqual({ late: 'b' });
  });

  const nested: FormConfig = {
    updateOn: 'blur',
    fields: [
      {
        controlType: ControlType.SUB_GROUP,
        controlName: 'address',
        fields: [input('street'), input('live', 'change')],
      },
      {
        controlType: ControlType.GROUP_LIST,
        controlName: 'pets',
        addItemLabel: 'ADD',
        itemConfig: {
          controlType: ControlType.SUB_GROUP,
          controlName: 'pet',
          fields: [input('pet')],
        },
      },
    ],
  };

  it('applies to the fields of sub groups and group lists, including added items', async () => {
    await createForm(nested, { pets: [{ pet: null }] });

    await type('address.live', 'l');
    // the street keeps the focus, so it is not committed yet
    await type('address.street', 's');
    expect(getControl(form(), 'address').value).toEqual({
      street: null,
      live: 'l',
    });

    query(fixture.nativeElement, 'button.add').click();
    await settle();
    await type('pets[1].pet', 'p');
    expect(getControl(form(), 'pets.1.pet').value).toBeNull();
    await leave('pets[1].pet');
    expect(getControl(form(), 'pets.1.pet').value).toBe('p');
    expect((getControl(form(), 'pets') as FormArray).length).toBe(2);
  });

  it('applies the setting of a sub group to its fields', async () => {
    await createForm({
      fields: [
        {
          controlType: ControlType.SUB_GROUP,
          controlName: 'address',
          updateOn: 'blur',
          fields: [input('street')],
        },
      ],
    });

    await type('address.street', 's');

    expect(getControl(form(), 'address.street').value).toBeNull();
  });

  it('keeps the strategy of a form group passed in', async () => {
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput(
      'form',
      new FormGroup({}, { updateOn: 'blur' })
    );
    fixture.componentRef.setInput('config', { fields: [input('name')] });
    document.body.appendChild(fixture.nativeElement);
    await settle();

    await type('name', 'a');

    expect(form().value).toEqual({ name: null });
  });

  it.each([
    ['the trigger', () => fixture.componentInstance.triggerSubmit()],
    [
      'the Enter key',
      () =>
        query<HTMLFormElement>(fixture.nativeElement, 'form').requestSubmit(),
    ],
  ])(
    'commits the focused field before submitting through %s',
    async (_name, submit) => {
      await createForm({
        updateOn: 'blur',
        fields: [{ ...input('name'), validators: [Validators.required] }],
      });
      await type('name', 'Ada');

      submit();
      await settle();

      expect(submitted).toEqual([{ name: 'Ada' }]);
      expect(form().valid).toBe(true);
    }
  );

  describe('UNIT_CONVERSION with a unit select', () => {
    const config: FormConfig = {
      updateOn: 'blur',
      fields: [
        {
          controlType: ControlType.UNIT_CONVERSION,
          controlName: 'length',
          label: 'Length',
          showUnitSelect: true,
          initialDisplayUnit: 1,
          selectableUnits: () => [
            { label: 'one', value: 1 },
            { label: 'ten', value: 10 },
          ],
          initialDisplayValueConversion: (stored, unit) =>
            stored == null ? null : Number(stored) / Number(unit),
          storedValueConversion: (display, unit) =>
            display == null || display === ''
              ? null
              : Number(display) * Number(unit),
        },
      ],
    };
    const select = () =>
      query<HTMLElement>(fixture.nativeElement, 'mat-select');

    async function openAndBlur() {
      query(fixture.nativeElement, '.mat-mdc-select-trigger').click();
      await settle();
      // a browser moves the focus to the option that is clicked
      select().dispatchEvent(new FocusEvent('blur'));
    }

    async function chooseTen() {
      Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
        .find((option) => option.textContent?.trim() === 'ten')
        ?.click();
      await settle();
    }

    it('stores a chosen unit at once, once, without touching the control', async () => {
      await createForm(config, { length: 2 });

      await openAndBlur();
      await chooseTen();

      expect(form().value).toEqual({ length: 20 });
      expect(emitted).toEqual([{ length: 20 }]);
      expect(getControl(form(), 'length').dirty).toBe(true);
      expect(getControl(form(), 'length').touched).toBe(false);

      select().dispatchEvent(new FocusEvent('blur'));
      expect(getControl(form(), 'length').touched).toBe(true);
      expect(emitted).toEqual([{ length: 20 }]);
    });
  });

  describe('UNIT_CONVERSION', () => {
    const config: FormConfig = {
      updateOn: 'blur',
      fields: [
        {
          controlType: ControlType.UNIT_CONVERSION,
          controlName: 'length',
          label: 'Length',
          showUnitSelect: false,
          initialDisplayValueConversion: (stored) =>
            stored == null ? null : Number(stored) / 2,
          storedValueConversion: (display) =>
            display == null || display === '' ? null : Number(display) * 2,
          min: 10,
        },
      ],
    };

    it('stores and validates what was typed when the number input is left', async () => {
      await createForm(config, { length: 20 });

      await type('length', '1');
      expect(form().value).toEqual({ length: 20 });
      expect(emitted).toEqual([]);

      await leave('length');
      expect(emitted).toEqual([{ length: 2 }]);
      expect(getControl(form(), 'length').hasError('min')).toBe(true);
      expect(fixture.nativeElement.textContent).toContain(
        'The minimum allowed value is 5, actual value is 1'
      );
    });

    it('stores it before submitting', async () => {
      await createForm(config, { length: 20 });
      await type('length', '30');

      fixture.componentInstance.triggerSubmit();
      await settle();

      expect(submitted).toEqual([{ length: 60 }]);
    });

    it('shows a value set on the control over uncommitted text', async () => {
      await createForm(config, { length: 20 });
      await type('length', '30');

      getControl(form(), 'length').setValue(40);
      await leave('length');

      expect(field('length').value).toBe('20');
      expect(form().value).toEqual({ length: 40 });
    });
  });
});
