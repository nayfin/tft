import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup, Validators } from '@angular/forms';
import { ControlType, FormConfig, InputFieldConfig } from '../utils';
import { CrisprFormComponent } from './form.component';
import { getControl, query } from '../../test-helpers';

const input = (
  controlName: string,
  overrides: Partial<InputFieldConfig> = {}
): InputFieldConfig => ({
  controlType: ControlType.INPUT,
  controlName,
  label: controlName,
  ...overrides,
});

const fields: Record<string, FormConfig['fields']> = {
  INPUT: [input('name', { validators: [Validators.minLength(3)] })],
  'number INPUT': [
    input('name', {
      inputType: 'number',
      valueAsNumber: true,
      validators: [Validators.min(100)],
    }),
  ],
  'INPUT with a pattern': [input('name', { pattern: '[0-9]{3}' })],
  TEXTAREA: [
    {
      controlType: ControlType.TEXTAREA,
      controlName: 'name',
      label: 'name',
      validators: [Validators.minLength(3)],
    },
  ],
  UNIT_CONVERSION: [
    {
      controlType: ControlType.UNIT_CONVERSION,
      controlName: 'name',
      label: 'name',
      showUnitSelect: true,
      initialDisplayUnit: 'one',
      selectableUnits: () => [
        { label: 'one', value: 'one' },
        { label: 'ten', value: 'ten' },
      ],
      initialDisplayValueConversion: (stored, unit) =>
        stored == null ? null : Number(stored) / (unit === 'ten' ? 10 : 1),
      storedValueConversion: (display, unit) =>
        display == null || display === ''
          ? null
          : Number(display) * (unit === 'ten' ? 10 : 1),
      min: 100,
    },
  ],
};

@Component({
  imports: [CrisprFormComponent],
  template: `@if (shown()) {
    <crispr-form [config]="config" (valueChanges)="emitted.push($event)" />
  }`,
})
class HostComponent {
  readonly config: FormConfig = { debounceTime: 400, fields: fields['INPUT'] };
  readonly shown = signal(true);
  readonly emitted: unknown[] = [];
}

describe('CrisprFormComponent debounceTime', () => {
  let fixture: ComponentFixture<CrisprFormComponent>;
  let emitted: unknown[];
  let atSubmit: unknown[][];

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
    atSubmit = [];
    fixture.componentInstance.valueChanges.subscribe((v) =>
      emitted.push(v['name'])
    );
    fixture.componentInstance.submitted.subscribe(() =>
      atSubmit.push([...emitted])
    );
    jest.useFakeTimers();
  }

  const debounced = (kind = 'INPUT', value: unknown = null) =>
    createForm({ debounceTime: 400, fields: fields[kind] }, value);

  const control = () => getControl(fixture.componentInstance.form(), 'name');
  const element = () =>
    query<HTMLInputElement>(
      fixture.nativeElement,
      '[data-testid="name"] input, [data-testid="name"] textarea'
    );
  const messages = () =>
    Array.from(
      fixture.nativeElement.querySelectorAll('p.tft-control-error')
    ).map((p) => (p as HTMLElement).textContent?.trim());

  function type(text: string) {
    element().focus();
    element().value = text;
    element().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function wait(ms: number) {
    jest.advanceTimersByTime(ms);
    fixture.detectChanges();
  }

  function leave() {
    element().blur();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CrisprFormComponent],
    }).compileComponents();
  });

  afterEach(() => {
    jest.useRealTimers();
    fixture.nativeElement.remove();
  });

  describe.each([
    ['INPUT', '12', '123'],
    ['number INPUT', 12, 123],
    ['INPUT with a pattern', '12', '123'],
    ['TEXTAREA', '12', '123'],
    ['UNIT_CONVERSION', 12, 123],
  ])('%s', (kind, shortValue, longValue) => {
    // the typed text, and the value it stands for
    const [short, long] = ['12', '123'];

    it('sets and validates the value on each keystroke, and emits it once after a pause', async () => {
      await debounced(kind);

      type(short);
      expect(control().value).toBe(shortValue);
      expect(control().invalid).toBe(true);
      expect(control().dirty).toBe(true);
      wait(399);
      type(long);
      // the timer restarted
      wait(399);
      expect(control().value).toBe(longValue);
      expect(control().valid).toBe(true);
      expect(emitted).toEqual([]);

      wait(1);
      expect(emitted).toEqual([longValue]);
      wait(1000);
      leave();
      expect(emitted).toEqual([longValue]);
    });

    it('emits once when left before the pause', async () => {
      await debounced(kind);

      type(long);
      leave();

      expect(emitted).toEqual([longValue]);
      expect(control().touched).toBe(true);
      wait(1000);
      expect(emitted).toEqual([longValue]);
    });

    it('updates its error message while typing, once it has been left', async () => {
      await debounced(kind);
      type(short);
      wait(100);
      expect(messages()).toEqual([]);
      leave();
      expect(messages()).toHaveLength(1);

      type(long);
      expect(messages()).toEqual([]);
      type(short);
      expect(messages()).toHaveLength(1);
    });
  });

  it.each([
    ['the trigger', () => fixture.componentInstance.triggerSubmit()],
    [
      'the Enter key',
      () =>
        query<HTMLFormElement>(fixture.nativeElement, 'form').requestSubmit(),
    ],
  ])('emits before submitted through %s', async (_name, submit) => {
    await debounced();
    type('abc');

    submit();

    expect(atSubmit).toEqual([['abc']]);
  });

  it('emits a value that waits in a field without the focus before submitted', async () => {
    await debounced();
    element().value = 'abc';
    element().dispatchEvent(new Event('input'));

    fixture.componentInstance.handleSubmit();

    expect(atSubmit).toEqual([['abc']]);
  });

  it.each(['INPUT', 'UNIT_CONVERSION'])(
    'emits a waiting value of %s when the form is destroyed',
    async (kind) => {
      await debounced(kind);
      const stored = control();
      const values: unknown[] = [];
      stored.valueChanges.subscribe((value) => values.push(value));
      type('123');

      fixture.destroy();

      expect(values).toHaveLength(1);
      expect(emitted).toHaveLength(1);
    }
  );

  it('reaches a (valueChanges) listener when the form is removed with a value waiting', async () => {
    const host = TestBed.createComponent(HostComponent);
    fixture = host as unknown as ComponentFixture<CrisprFormComponent>;
    document.body.appendChild(host.nativeElement);
    await settle();
    jest.useFakeTimers();
    const warn = jest.spyOn(console, 'warn');
    type('123');
    // the emission of the first render
    host.componentInstance.emitted.length = 0;

    host.componentInstance.shown.set(false);
    host.detectChanges();

    expect(host.componentInstance.emitted).toEqual([{ name: '123' }]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it.each(['INPUT', 'UNIT_CONVERSION'])(
    'drops the waiting emit of %s for a value set by code, which shows instead of the typed text',
    async (kind) => {
      await debounced(kind);
      type('12');

      control().setValue(kind === 'INPUT' ? '999' : 999);
      wait(1000);

      expect(emitted).toEqual([kind === 'INPUT' ? '999' : 999]);
      expect(element().value).toBe('999');
    }
  );

  it.each(['INPUT', 'UNIT_CONVERSION'])(
    'drops the waiting emit of %s for a value patched without events',
    async (kind) => {
      await debounced(kind);
      type('12');

      fixture.componentInstance
        .form()
        .patchValue(
          { name: kind === 'INPUT' ? '999' : 999 },
          { emitEvent: false }
        );
      wait(1000);

      expect(emitted).toEqual([]);
      expect(element().value).toBe('999');
    }
  );

  it('stores a chosen unit at once, with one emission', async () => {
    await debounced('UNIT_CONVERSION');
    type('12');

    query(fixture.nativeElement, '.mat-mdc-select-trigger').click();
    fixture.detectChanges();
    Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
      .find((option) => option.textContent?.trim() === 'ten')
      ?.click();
    wait(1000);

    expect(control().value).toBe(120);
    // once when the input lost the focus to the select, once for the unit
    expect(emitted).toEqual([12, 120]);
  });

  it('lets a field set its own time, and 0 turn it off', async () => {
    await createForm({
      debounceTime: 400,
      fields: [input('name', { debounceTime: 0 })],
    });
    type('a');
    expect(emitted).toEqual(['a']);
    jest.useRealTimers();
    fixture.nativeElement.remove();

    await createForm({ fields: [input('name', { debounceTime: 50 })] });
    type('a');
    expect(emitted).toEqual([]);
    wait(50);
    expect(emitted).toEqual(['a']);
  });

  it.each(['INPUT', 'UNIT_CONVERSION'])(
    'gives way to updateOn submit of a form group passed in, for %s',
    async (kind) => {
      fixture = TestBed.createComponent(CrisprFormComponent);
      fixture.componentRef.setInput(
        'form',
        new FormGroup({}, { updateOn: 'submit' })
      );
      fixture.componentRef.setInput('config', {
        debounceTime: 400,
        fields: fields[kind],
      });
      document.body.appendChild(fixture.nativeElement);
      await settle();
      jest.useFakeTimers();
      const stored = control().value;

      type('123');
      leave();
      wait(1000);
      expect(control().value).toBe(stored);

      fixture.componentInstance.triggerSubmit();
      expect(control().value).toBe(kind === 'INPUT' ? '123' : 123);
    }
  );

  it('gives way to updateOn blur', async () => {
    await createForm({
      debounceTime: 400,
      updateOn: 'blur',
      fields: fields['INPUT'],
    });

    type('abc');
    wait(1000);
    expect(control().value).toBeNull();

    leave();
    expect(emitted).toEqual(['abc']);
  });

  it('applies in sub groups and group list items, and drops a deleted item', async () => {
    await createForm(
      {
        debounceTime: 400,
        fields: [
          {
            controlType: ControlType.GROUP_LIST,
            controlName: 'name',
            addItemLabel: 'ADD',
            minListLength: 0,
            itemConfig: {
              controlType: ControlType.SUB_GROUP,
              controlName: 'item',
              fields: [input('pet')],
            },
          },
        ],
      },
      { name: [{ pet: null }] }
    );
    const pet = query<HTMLInputElement>(
      fixture.nativeElement,
      '[data-testid="name[0].pet"] input'
    );
    pet.value = 'Rex';
    pet.dispatchEvent(new Event('input'));
    expect(emitted).toEqual([]);

    query(fixture.nativeElement, '.item-header mat-icon').click();
    fixture.detectChanges();
    wait(1000);

    // the deletion only
    expect(emitted).toEqual([[]]);
  });
});
