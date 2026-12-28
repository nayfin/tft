import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { enUS } from 'date-fns/locale';
import { map } from 'rxjs/operators';
import {
  AnyFieldConfig,
  ControlType,
  ControlValue,
  FormConfig,
  SelectOption,
  UpdateOn,
  buildFormGroupFromConfig,
} from '../utils';
import { CrisprFieldDirective } from '../field.directive';
import { CrisprControlComponent } from '../utils/abstracts/crispr-control.abstract';
import { AutocompleteFieldComponent } from '../ui/autocomplete-field/autocomplete-field.component';
import { AutocompleteChiplistFieldComponent } from '../ui/autocomplete-chiplist-field/autocomplete-chiplist-field.component';
import { ImageUploadFieldComponent } from '../ui/image-upload-field/image-upload-field.component';
import { FormGroupListComponent } from '../form-group-list/form-group-list.component';
import { CrisprDisplayFieldComponent } from '../utils/abstracts/crispr-display-field.abstract';
import { CrisprFormComponent } from './form.component';
import { getControl, query } from '../../test-helpers';

const input = (controlName: string, updateOn?: UpdateOn): AnyFieldConfig => ({
  controlType: ControlType.INPUT,
  controlName,
  label: controlName,
  inputType: 'number' as const,
  valueAsNumber: true,
  updateOn,
});

const unit = (controlName: string, updateOn?: UpdateOn): AnyFieldConfig => ({
  controlType: ControlType.UNIT_CONVERSION,
  controlName,
  label: controlName,
  showUnitSelect: false,
  updateOn,
  initialDisplayValueConversion: (stored: unknown) =>
    stored == null ? null : Number(stored) / 2,
  storedValueConversion: (display: unknown) =>
    display == null || display === '' ? null : Number(display) * 2,
});

const options = [
  { label: 'Clay', value: 'CLAY' },
  { label: 'Sandy', value: 'SANDY' },
];

@Component({ selector: 'crispr-plain-custom', template: '' })
class PlainCustomComponent extends CrisprControlComponent<never> {}

@Component({ selector: 'crispr-plain-display', template: '' })
class PlainDisplayComponent extends CrisprDisplayFieldComponent {}

@Component({ selector: 'crispr-transforming-custom', template: '' })
class TransformingCustomComponent extends CrisprControlComponent<never> {
  readonly given: ControlValue[] = [];

  override setControlValue(value: ControlValue) {
    this.given.push(value);
    super.setControlValue((value as string | null)?.toUpperCase());
  }
}

@Component({ selector: 'crispr-transforming-autocomplete', template: '' })
class TransformingAutocompleteComponent extends AutocompleteFieldComponent {
  override setControlValue(value: SelectOption) {
    super.setControlValue(
      value && { ...value, value: `own ${String(value.value)}` }
    );
  }
}

@Component({
  imports: [CrisprFieldDirective],
  template: `<ng-container
    crisprField
    [config]="config"
    [group]="group"
    [value]="value()"
  />`,
})
class FieldWithoutFormComponent {
  config!: AnyFieldConfig;
  group = new FormGroup({ f: new FormControl<unknown>(null) });
  readonly value = signal<unknown>(undefined);
}

describe('CrisprFormComponent [value] changes', () => {
  // the first import of a field component, such as the datepicker, can take longer than the default
  jest.setTimeout(30000);
  let fixture: ComponentFixture<CrisprFormComponent>;
  let emitted: unknown[];

  async function settle() {
    await fixture.whenStable();
    // field components are created after their dynamic import resolves
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function createForm(config: FormConfig, value: unknown) {
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('value', value);
    document.body.appendChild(fixture.nativeElement);
    await settle();
    await settle();
    emitted = [];
    fixture.componentInstance.valueChanges.subscribe((v) => emitted.push(v));
  }

  async function setValue(value: unknown) {
    fixture.componentRef.setInput('value', value);
    await settle();
  }

  const form = () => fixture.componentInstance.form();
  const control = (path: string) => getControl(form(), path);
  const field = (testId: string) =>
    query<HTMLInputElement>(
      fixture.nativeElement,
      `[data-testid="${testId}"] input`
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

  /** Spies on both ways a control is written */
  function writes(path: string) {
    const target = control(path);
    return [
      jest.spyOn(target, 'setValue'),
      jest.spyOn(target, 'patchValue'),
    ] as const;
  }

  function expectNoWrites(spies: readonly jest.SpyInstance[]) {
    spies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CrisprFormComponent],
      providers: [{ provide: MAT_DATE_LOCALE, useValue: enUS }],
    }).compileComponents();
  });

  afterEach(() => fixture.nativeElement.remove());

  describe.each([
    ['INPUT', input, (stored: number) => String(stored)],
    ['UNIT_CONVERSION', unit, (stored: number) => String(stored / 2)],
  ])('%s', (_type, make, shown) => {
    const blur: FormConfig = {
      fields: [make('width', 'blur'), make('length', 'blur')],
    };

    it('keeps uncommitted text in a field whose entry did not change', async () => {
      await createForm(blur, { width: 6, length: 8 });
      await type('length', '2');

      await setValue({ width: 4, length: 8 });

      expect(field('width').value).toBe(shown(4));
      expect(field('length').value).toBe('2');
      expect(control('length').value).toBe(8);
      await leave('length');
      expect(control('length').value).toBe(_type === 'INPUT' ? 2 : 4);
    });

    it('keeps a pending debounce', async () => {
      await createForm(
        { debounceTime: 10000, fields: [make('width'), make('length')] },
        { width: 6, length: 8 }
      );
      await type('length', '2');

      await setValue({ width: 4, length: 8 });

      expect(field('length').value).toBe('2');
      expect(emitted).toEqual([
        { width: 4, length: _type === 'INPUT' ? 2 : 4 },
      ]);
      emitted = [];
      await leave('length');
      expect(emitted).toEqual([
        { width: 4, length: _type === 'INPUT' ? 2 : 4 },
      ]);
    });

    it('overwrites a changed field, even one being typed in, and emits', async () => {
      await createForm(blur, { width: 6, length: 8 });
      await type('length', '2');

      await setValue({ width: 6, length: 10 });

      expect(field('length').value).toBe(shown(10));
      expect(control('length').value).toBe(10);
      expect(emitted).toEqual([{ width: 6, length: 10 }]);
    });

    it('keeps what is typed when the saved value comes back', async () => {
      await createForm(blur, { width: 6, length: 8 });
      await type('width', '5');
      await leave('width');
      const saved = control('width').value as number;
      await type('width', '57');
      emitted = [];
      const spies = writes('width');

      await setValue({ width: saved, length: 8 });

      expect(field('width').value).toBe('57');
      expectNoWrites(spies);
      expect(emitted).toEqual([]);
    });

    it('keeps its value through a null [value]', async () => {
      await createForm(blur, { width: 6, length: 8 });

      await setValue(null);
      await setValue({ width: 6, length: 8 });

      expect(form().value).toEqual({ width: 6, length: 8 });
      expect(emitted).toEqual([]);
    });
  });

  it('writes a field that was changed back after its echo', async () => {
    await createForm({ fields: [input('width')] }, { width: 3 });
    await type('width', '5');
    await setValue({ width: 5 });

    await setValue({ width: 3 });

    expect(control('width').value).toBe(3);
    expect(field('width').value).toBe('3');
  });

  it('patches a control that has no field', async () => {
    const config: FormConfig = { fields: [input('width')] };
    await createForm(config, { width: 3 });
    form().addControl('id', new FormControl(null));

    await setValue({ width: 3, id: 'a' });

    expect(control('id').value).toBe('a');
  });

  it('leaves new but equal arrays and Dates alone', async () => {
    const fields: AnyFieldConfig[] = [
      {
        controlType: ControlType.BUTTON_GROUP,
        controlName: 'soil',
        multiple: true,
        options,
      },
      {
        controlType: ControlType.DATEPICKER,
        controlName: 'planted',
        label: 'Planted',
      },
      input('width'),
    ];
    const value = () => ({
      soil: ['CLAY'],
      planted: new Date(2026, 0, 2),
      width: 1,
    });
    await createForm({ fields }, value());
    const spies = [...writes('soil'), ...writes('planted')];

    await setValue({ ...value(), width: 2 });

    expect(control('width').value).toBe(2);
    expectNoWrites(spies);
    expect(emitted).toHaveLength(1);
  });

  it('writes a changed array and Date', async () => {
    const fields: AnyFieldConfig[] = [
      {
        controlType: ControlType.BUTTON_GROUP,
        controlName: 'soil',
        multiple: true,
        options,
      },
      {
        controlType: ControlType.DATEPICKER,
        controlName: 'planted',
        label: 'Planted',
      },
    ];
    await createForm(
      { fields },
      { soil: ['CLAY'], planted: new Date(2026, 0, 2) }
    );

    await setValue({ soil: ['SANDY'], planted: new Date(2026, 0, 3) });

    expect(form().value).toEqual({
      soil: ['SANDY'],
      planted: new Date(2026, 0, 3),
    });
    expect(emitted).toHaveLength(2);
  });

  it('sees a change made by mutating a nested object and passing a copy', async () => {
    const config: FormConfig = {
      fields: [
        {
          controlType: ControlType.SUB_GROUP,
          controlName: 'size',
          fields: [input('width')],
        },
      ],
    };
    const value = { size: { width: 3 } };
    await createForm(config, value);

    value.size.width = 4;
    await setValue({ ...value });

    expect(control('size.width').value).toBe(4);
  });

  it('leaves a sibling in a sub group alone while it is typed in', async () => {
    const config: FormConfig = {
      fields: [
        {
          controlType: ControlType.SUB_GROUP,
          controlName: 'size',
          updateOn: 'blur',
          fields: [input('width'), unit('length')],
        },
      ],
    };
    await createForm(config, { size: { width: 6, length: 8 } });
    await type('size.length', '2');
    const spies = writes('size.length');

    await setValue({ size: { width: 4, length: 8 } });

    expect(field('size.width').value).toBe('4');
    expect(field('size.length').value).toBe('2');
    expectNoWrites(spies);
  });

  it('does not rewrite a chiplist loaded with equal options', async () => {
    const config: FormConfig = {
      fields: [
        {
          controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
          controlName: 'soil',
          label: 'Soil',
          options: () => options,
        },
        input('width'),
      ],
    };
    const value = (width: number) => ({
      soil: options.map((option) => ({ ...option })),
      width,
    });
    await createForm(config, value(1));
    const spies = writes('soil');

    await setValue(value(2));

    expectNoWrites(spies);
    expect(control('soil').value).toEqual(['CLAY', 'SANDY']);
  });

  it('does not rewrite an autocomplete whose saved option comes back', async () => {
    const config: FormConfig = {
      fields: [
        {
          controlType: ControlType.AUTOCOMPLETE,
          controlName: 'soil',
          label: 'Soil',
          options: () => options,
        },
      ],
    };
    await createForm(config, { soil: options[0] });
    control('soil').setValue('SANDY');
    const spies = writes('soil');

    await setValue({ soil: { ...options[1] } });

    expectNoWrites(spies);
    expect(control('soil').value).toBe('SANDY');
  });

  it('emits only complete values when several entries change', async () => {
    await createForm(
      { fields: [input('width'), unit('length')] },
      { width: 6, length: 8 }
    );

    await setValue({ width: 4, length: 10 });

    expect(emitted).toEqual([
      { width: 4, length: 10 },
      { width: 4, length: 10 },
    ]);
  });

  it('keeps a value patched before the field rendered', async () => {
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput('config', { fields: [input('width')] });
    fixture.componentRef.setInput('value', { width: 3 });
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    form().patchValue({ width: 9 });

    await settle();

    expect(form().value).toEqual({ width: 9 });
    expect(field('width').value).toBe('9');
  });

  it('keeps a computed value that follows from the new [value]', async () => {
    const config: FormConfig = {
      fields: [
        input('width'),
        {
          ...input('double'),
          computeValue: (group: FormGroup) =>
            getControl(group, 'width').valueChanges.pipe(
              map((width: number) => width * 2)
            ),
        } as AnyFieldConfig,
      ],
    };
    await createForm(config, { width: 1, double: 2 });

    // a saved record whose derived entry is out of date
    await setValue({ width: 5, double: 3 });

    expect(form().value).toEqual({ width: 5, double: 10 });
  });

  it('keeps an edit when the next record has the same loaded value', async () => {
    await createForm(
      { fields: [input('width'), input('length')] },
      { width: 3, length: 4 }
    );
    control('width').setValue(5);

    await setValue({ width: 3, length: 9 });

    // documented: recreate the form to show another record
    expect(form().value).toEqual({ width: 5, length: 9 });
  });

  it('compares class instances with their isEqual method', async () => {
    class Timestamp {
      constructor(readonly seconds: number) {}
      isEqual(other: Timestamp) {
        return other.seconds === this.seconds;
      }
    }
    await createForm({ fields: [input('at')] }, { at: new Timestamp(1) });
    const saved = new Timestamp(2);
    control('at').setValue(saved);
    emitted = [];

    // each snapshot has new instances; emitting for them would save again, without end
    await setValue({ at: new Timestamp(2) });
    await setValue({ at: new Timestamp(2) });

    expect(control('at').value).toBe(saved);
    expect(emitted).toEqual([]);
  });

  it('loads a value that refers to itself', async () => {
    const make = () => {
      const category: Record<string, unknown> = { id: 1 };
      category['children'] = [{ parent: category }];
      return category;
    };
    const category = make();
    await createForm({ fields: [input('category')] }, { category });
    expect(control('category').value).toBe(category);

    await setValue({ category: make() });

    expect(control('category').value).toBe(category);
  });

  it('holds null for an undefined entry, without emitting before the fields render', async () => {
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput('config', { fields: [input('width')] });
    fixture.componentRef.setInput('value', { width: undefined });
    const values: unknown[] = [];
    form().valueChanges.subscribe((v) => values.push(v));
    document.body.appendChild(fixture.nativeElement);
    await settle();

    // the first is the control being added, the second the field that rendered
    expect(values).toEqual([{ width: null }, { width: null }]);
  });

  describe('options', () => {
    const config: FormConfig = {
      fields: [
        {
          controlType: ControlType.AUTOCOMPLETE,
          controlName: 'soil',
          label: 'Soil',
          options: () => options,
        },
        {
          controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
          controlName: 'soils',
          label: 'Soils',
          options: () => options,
        },
        input('width'),
      ],
    };
    const loaded = { soil: options[0], soils: [options[0]], width: 1 };
    const text = () =>
      query<HTMLInputElement>(
        fixture.nativeElement,
        '[data-testid="soil"] input[matinput]'
      ).value;
    const chips = () =>
      query(fixture.nativeElement, '[data-testid="soils"]').textContent;

    async function pickSandy() {
      const soil = fixture.debugElement.query(
        By.directive(AutocompleteFieldComponent)
      ).componentInstance as AutocompleteFieldComponent;
      soil.handleSelect({
        option: { value: 'SANDY' },
      } as MatAutocompleteSelectedEvent);
      soil.autocompleteInputControl.setValue('Sandy');
      const list = fixture.debugElement.query(
        By.directive(AutocompleteChiplistFieldComponent)
      ).componentInstance as AutocompleteChiplistFieldComponent;
      list.chips$.next([options[1]]);
      await settle();
      expect(form().value).toEqual({
        soil: 'SANDY',
        soils: ['SANDY'],
        width: 1,
      });
      emitted = [];
    }

    it('keep what the user picked when the loaded option gets a new label', async () => {
      await createForm(config, loaded);
      await pickSandy();
      const renamed = { label: 'Heavy clay', value: 'CLAY' };

      await setValue({ soil: renamed, soils: [renamed], width: 1 });

      expect(form().value).toEqual({
        soil: 'SANDY',
        soils: ['SANDY'],
        width: 1,
      });
      expect(text()).toBe('Sandy');
      expect(chips()).toContain('Sandy');
      expect(emitted).toEqual([]);
    });

    it('keep what the user picked when their entries are left out for a while', async () => {
      await createForm(config, loaded);
      await pickSandy();

      await setValue({ width: 2 });
      await setValue({ ...loaded, soils: [{ ...options[0] }], width: 2 });

      expect(form().value).toEqual({
        soil: 'SANDY',
        soils: ['SANDY'],
        width: 2,
      });
      expect(text()).toBe('Sandy');
      expect(chips()).toContain('Sandy');
    });

    it('are cleared by null and shown again by the same options', async () => {
      await createForm(config, loaded);

      await setValue({ soil: null, soils: null, width: 1 });

      expect(form().value).toEqual({ soil: null, soils: [], width: 1 });
      expect(text()).toBe('');
      expect(chips()).not.toContain('Clay');
      // one for each cleared control
      expect(emitted).toHaveLength(2);

      await setValue(loaded);

      expect(form().value).toEqual({ soil: 'CLAY', soils: ['CLAY'], width: 1 });
      expect(text()).toBe('Clay');
      expect(chips()).toContain('Clay');
    });

    it('can have a falsy value', async () => {
      await createForm(config, { soil: { label: 'None', value: 0 } });

      expect(control('soil').value).toBe(0);
      expect(text()).toBe('None');
    });
  });

  it('leaves omitted entries alone and clears null ones', async () => {
    const config: FormConfig = {
      fields: [input('width'), unit('length'), unit('depth')],
    };
    await createForm(config, { width: 6, length: 8, depth: 4 });

    await setValue({ depth: null });

    expect(form().value).toEqual({ width: 6, length: 8, depth: null });
    expect(emitted).toEqual([{ width: 6, length: 8, depth: null }]);
  });

  it('holds the items of a group list and the value of an autocomplete once built', () => {
    const group = buildFormGroupFromConfig(
      {
        fields: [
          {
            controlType: ControlType.GROUP_LIST,
            controlName: 'pets',
            itemConfig: {
              controlType: ControlType.SUB_GROUP,
              controlName: 'pet',
              fields: [input('age')],
            },
          },
          {
            controlType: ControlType.AUTOCOMPLETE,
            controlName: 'soil',
            label: 'Soil',
            options: () => options,
          },
        ],
      },
      { pets: [{ age: 1 }, { age: 2 }], soil: options[0] }
    );

    expect(group.value).toEqual({
      pets: [{ age: 1 }, { age: 2 }],
      soil: 'CLAY',
    });
  });

  it('does not rebuild a group list given equal items', async () => {
    const config: FormConfig = {
      fields: [
        {
          controlType: ControlType.GROUP_LIST,
          controlName: 'pets',
          addItemLabel: 'ADD',
          itemConfig: {
            controlType: ControlType.SUB_GROUP,
            controlName: 'pet',
            fields: [input('age')],
          },
        },
      ],
    };
    await createForm(config, { pets: [{ age: 1 }] });
    const item = control('pets.0');

    await setValue({ pets: [{ age: 1 }] });

    expect(control('pets.0')).toBe(item);
    expect(emitted).toEqual([]);
  });

  describe('group lists', () => {
    const list = (
      controlName: string,
      fields: AnyFieldConfig[]
    ): AnyFieldConfig => ({
      controlType: ControlType.GROUP_LIST,
      controlName,
      minListLength: 0,
      itemConfig: {
        controlType: ControlType.SUB_GROUP,
        controlName: 'item',
        fields,
      },
    });
    const sizes: FormConfig = {
      fields: [list('pets', [input('width', 'blur'), unit('length', 'blur')])],
    };
    const pets = (...widths: number[]) => ({
      pets: widths.map((width) => ({ width, length: 8 })),
    });

    async function createList(config: FormConfig, value: unknown) {
      await createForm(config, value);
      await settle();
      emitted = [];
    }

    async function setList(value: unknown) {
      await setValue(value);
      await settle();
    }

    async function click(selector: string) {
      query<HTMLElement>(fixture.nativeElement, selector).click();
      await settle();
      await settle();
    }

    it('keeps typed text in an item when siblings in it and in another item change', async () => {
      await createList(sizes, pets(6, 2));
      const items = [control('pets.0'), control('pets.1')];
      const element = field('pets[1].length');
      await type('pets[1].length', '2');
      const spies = writes('pets.1.length');
      const next = {
        pets: [
          { width: 4, length: 8 },
          { width: 10, length: 8 },
        ],
      };

      await setList(next);

      expect(control('pets.0')).toBe(items[0]);
      expect(control('pets.1')).toBe(items[1]);
      expect(field('pets[1].length')).toBe(element);
      expect(element.value).toBe('2');
      expectNoWrites(spies);
      expect(field('pets[0].width').value).toBe('4');
      expect(field('pets[1].width').value).toBe('10');
      // one for each changed field, and none with a list in between
      expect(emitted).toEqual([next, next]);
      await leave('pets[1].length');
      expect(control('pets.1.length').value).toBe(4);
    });

    it('overwrites a changed item field being typed in, and emits', async () => {
      await createList(sizes, pets(6));
      await type('pets[0].width', '2');

      await setList(pets(4));

      expect(field('pets[0].width').value).toBe('4');
      expect(emitted).toEqual([pets(4)]);
    });

    it('writes nothing for an equal array after the user edited, deleted and added items', async () => {
      await createList(sizes, pets(6, 2));
      await click('.item-header mat-icon');
      await click('.add');
      control('pets.0.width').setValue(5);
      const items = [control('pets.0'), control('pets.1')];
      emitted = [];

      await setList(pets(6, 2));

      expect(control('pets.0')).toBe(items[0]);
      expect(control('pets.1')).toBe(items[1]);
      expect(control('pets.0.width').value).toBe(5);
      expect(control('pets.1.width').value).toBeNull();
      expect(emitted).toEqual([]);
    });

    it('keeps the items when a saved value of the same length comes back', async () => {
      await createList(sizes, pets(6));
      await click('.add');
      control('pets.1').setValue({ width: 2, length: 8 });
      const item = control('pets.1');
      await type('pets[1].width', '57');
      emitted = [];

      await setList(pets(6, 2));

      expect(control('pets.1')).toBe(item);
      expect(field('pets[1].width').value).toBe('57');
      expect(emitted).toEqual([]);
    });

    it('writes a field changed back after its echo', async () => {
      await createList(sizes, pets(3));
      await type('pets[0].width', '5');
      await leave('pets[0].width');
      await setList(pets(5));
      emitted = [];

      await setList(pets(3));

      expect(field('pets[0].width').value).toBe('3');
      expect(emitted).toEqual([pets(3)]);
    });

    it('compares an item with what it was loaded with after one above it was deleted', async () => {
      await createList(sizes, pets(1, 2, 3));
      await click('.item-header mat-icon');
      expect(form().value).toEqual(pets(2, 3));
      await type('pets[0].length', '7');
      const spies = writes('pets.0.length');
      emitted = [];

      // the deletion comes back, with a change made elsewhere
      await setList(pets(2, 30));

      expect(field('pets[0].length').value).toBe('7');
      expectNoWrites(spies);
      expect(emitted).toEqual([pets(2, 30)]);
    });

    it('emits a write to an item that moved and was edited', async () => {
      await createList(sizes, pets(1, 2, 3));
      await click('.item-header mat-icon');
      control('pets.0.width').setValue(20);
      await setList(pets(20, 3));
      emitted = [];

      await setList(pets(2, 3));

      expect(form().value).toEqual(pets(2, 3));
      expect(field('pets[0].width').value).toBe('2');
      expect(emitted).toEqual([pets(2, 3)]);
    });

    it('keeps the items the user has when the list is left out for a while', async () => {
      await createList(sizes, pets(1, 2));
      await click('.item-header mat-icon');
      await click('.add');
      control('pets.1.width').setValue(9);
      const value = form().value;

      await setList({});
      await setList(pets(1, 2));

      expect(form().value).toEqual(value);
      expect(field('pets[1].width').value).toBe('9');
    });

    it('clears the list for an empty array, with one emission', async () => {
      await createList(sizes, pets(1, 2));

      await setList({ pets: [] });

      expect(form().value).toEqual({ pets: [] });
      expect(emitted).toEqual([{ pets: [] }]);
    });

    it('does not add an initial item to a list that has items', async () => {
      const config = {
        fields: [
          { ...list('pets', [input('width')]), displayInitialItem: true },
        ],
      } as FormConfig;
      await createList(config, { pets: [{ width: 1 }] });

      await setList(null);
      await setList({ pets: null });

      expect(form().value).toEqual({ pets: [{ width: 1 }] });
    });

    it('goes back to a value with form.reset', async () => {
      await createList(
        { fields: [...(sizes.fields ?? []), input('age')] },
        { ...pets(1, 2), age: 3 }
      );
      control('pets.0.width').setValue(9);
      control('age').setValue(9);

      form().reset({ ...pets(1, 2), age: 3 });
      await settle();

      expect(form().value).toEqual({ ...pets(1, 2), age: 3 });
      expect(field('pets[0].width').value).toBe('1');
    });

    it('keeps an added item that is not in [value] yet when another item changes', async () => {
      await createList(sizes, pets(6));
      await click('.add');
      const added = control('pets.1');
      control('pets.1.length').setValue(4);
      await type('pets[1].width', '5');
      const element = field('pets[1].width');
      emitted = [];

      await setList(pets(7));

      expect(control('pets.1')).toBe(added);
      expect(field('pets[1].width')).toBe(element);
      expect(element.value).toBe('5');
      expect(field('pets[0].width').value).toBe('7');
      expect(emitted).toEqual([
        {
          pets: [
            { width: 7, length: 8 },
            { width: null, length: 4 },
          ],
        },
      ]);
    });

    it('keeps the second added item when the save of the first comes back', async () => {
      await createList(sizes, pets(6));
      await click('.add');
      control('pets.1').setValue({ width: 2, length: 8 });
      await click('.add');
      control('pets.2').setValue({ width: 3, length: 8 });
      emitted = [];

      await setList(pets(6, 2));

      expect(form().value).toEqual(pets(6, 2, 3));
      expect(emitted).toEqual([]);

      // the first is now an item of [value], so it is removed with it
      await setList(pets(6));

      expect(form().value).toEqual(pets(6, 3));
    });

    it('adds an item at the end, and keeps typed text in the others', async () => {
      await createList(sizes, pets(6));
      const item = control('pets.0');
      await type('pets[0].length', '2');

      await setList(pets(6, 2));

      expect(form().value).toEqual(pets(6, 2));
      expect(control('pets.0')).toBe(item);
      expect(field('pets[0].length').value).toBe('2');
      expect(field('pets[1].width').value).toBe('2');
      expect(field('pets[1].length').value).toBe('4');
      expect(emitted[0]).toEqual(pets(6, 2));
    });

    it('keeps typed text with its item when one before it is added or removed', async () => {
      await createList(sizes, pets(1, 2));
      const item = control('pets.1');
      await type('pets[1].length', '7');

      await setList(pets(2));

      expect(form().value).toEqual(pets(2));
      expect(control('pets.0')).toBe(item);
      expect(field('pets[0].length').value).toBe('7');
      expect(emitted).toEqual([pets(2)]);

      await setList(pets(9, 2));

      expect(form().value).toEqual(pets(9, 2));
      expect(control('pets.1')).toBe(item);
      expect(field('pets[0].width').value).toBe('9');
      expect(field('pets[1].length').value).toBe('7');
    });

    it('removes one of several equal items', async () => {
      await createList(sizes, pets(1, 1, 1));

      await setList(pets(1, 1));

      expect(form().value).toEqual(pets(1, 1));
    });

    it('emits only complete lists when one item changes and another is removed', async () => {
      await createList(sizes, pets(1, 2, 3));

      await setList(pets(10, 3));

      expect(form().value).toEqual(pets(10, 3));
      expect(field('pets[0].width').value).toBe('10');
      expect(emitted).toEqual([pets(10, 3)]);
    });

    it('keeps an added item through an empty array', async () => {
      await createList(sizes, pets(1, 2));
      await click('.add');
      control('pets.2').setValue({ width: 3, length: 8 });

      await setList({ pets: [] });

      expect(form().value).toEqual(pets(3));
    });

    it('keeps the same item open for editing when one before it is removed', async () => {
      const config = {
        fields: [
          {
            ...list('pets', [input('width', 'blur')]),
            displayItemComponent: PlainDisplayComponent,
          },
        ],
      } as FormConfig;
      const value = (...widths: number[]) => ({
        pets: widths.map((width) => ({ width })),
      });
      await createList(config, value(1, 2, 3));
      const component = fixture.debugElement.query(
        By.directive(FormGroupListComponent)
      ).componentInstance as FormGroupListComponent;
      component.clickEditItem(1);

      await setList(value(2, 3));
      expect(component.selectedIndex()).toBe(0);

      await setList(value(3));
      expect(component.selectedIndex()).toBeNull();
    });

    it('shows the options of kept, added and moved items', async () => {
      const config: FormConfig = {
        fields: [
          list('pets', [
            {
              controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
              controlName: 'soils',
              label: 'Soils',
              options: () => options,
            },
          ]),
        ],
      };
      const value = (...picked: number[]) => ({
        pets: picked.map((i) => ({ soils: [{ ...options[i] }] })),
      });
      const chips = () =>
        Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll(
            'mat-chip-row'
          )
        ).map((chip) => (chip.textContent?.includes('Clay') ? 0 : 1));
      await createList(config, value(0, 1));
      expect(chips()).toEqual([0, 1]);

      await setList(value(1));
      expect(chips()).toEqual([1]);

      await setList(value(1, 0));
      expect(chips()).toEqual([1, 0]);
      expect(form().value).toEqual({
        pets: [{ soils: ['SANDY'] }, { soils: ['CLAY'] }],
      });
    });

    it('updates a sub group and a nested list inside an item in place', async () => {
      const config: FormConfig = {
        fields: [
          list('pets', [
            {
              controlType: ControlType.SUB_GROUP,
              controlName: 'size',
              fields: [input('width', 'blur'), input('length', 'blur')],
            },
            list('toys', [input('count', 'blur'), input('age', 'blur')]),
          ]),
        ],
      };
      const value = (width: number, count: number) => ({
        pets: [{ size: { width, length: 8 }, toys: [{ count, age: 1 }] }],
      });
      await createList(config, value(6, 2));
      const toy = control('pets.0.toys.0');
      // one field at a time: focusing another leaves, and so commits, the first
      await type('pets[0].size.length', '3');

      await setList(value(4, 2));

      expect(field('pets[0].size.width').value).toBe('4');
      expect(field('pets[0].size.length').value).toBe('3');
      expect(emitted).toEqual([value(4, 2)]);

      await type('pets[0].toys[0].age', '9');
      emitted = [];

      await setList(value(4, 5));

      expect(control('pets.0.toys.0')).toBe(toy);
      expect(field('pets[0].toys[0].count').value).toBe('5');
      expect(field('pets[0].toys[0].age').value).toBe('9');
      expect(emitted).toHaveLength(1);
    });

    it('updates a chiplist, unit conversion and autocomplete inside an item', async () => {
      const config: FormConfig = {
        fields: [
          list('pets', [
            {
              controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
              controlName: 'soils',
              label: 'Soils',
              options: () => options,
            },
            {
              controlType: ControlType.AUTOCOMPLETE,
              controlName: 'soil',
              label: 'Soil',
              options: () => options,
            },
            unit('length'),
            input('width', 'blur'),
          ]),
        ],
      };
      const value = (i: number, length: number) => ({
        pets: [
          {
            soils: [{ ...options[i] }],
            soil: { ...options[i] },
            length,
            width: 1,
          },
        ],
      });
      const held = (i: number, length: number) => ({
        pets: [
          {
            soils: [options[i].value],
            soil: options[i].value,
            length,
            width: 1,
          },
        ],
      });
      await createList(config, value(0, 8));
      const item = control('pets.0');
      await type('pets[0].width', '7');

      await setList(value(1, 10));

      expect(control('pets.0')).toBe(item);
      expect(form().value).toEqual(held(1, 10));
      expect(
        query(fixture.nativeElement, 'mat-chip-row').textContent
      ).toContain('Sandy');
      expect(
        query<HTMLInputElement>(
          fixture.nativeElement,
          '[data-testid="pets[0].soil"] input[matinput]'
        ).value
      ).toBe('Sandy');
      expect(field('pets[0].length').value).toBe('5');
      expect(field('pets[0].width').value).toBe('7');
      expect(emitted.length).toBeGreaterThan(0);
    });
  });

  it('does not replace what is searched for when the saved option comes back', async () => {
    const config: FormConfig = {
      fields: [
        {
          controlType: ControlType.AUTOCOMPLETE,
          controlName: 'soil',
          label: 'Soil',
          options: () => options,
        },
      ],
    };
    await createForm(config, { soil: options[0] });
    const search = () =>
      query<HTMLInputElement>(
        fixture.nativeElement,
        '[data-testid="soil"] input[matinput]'
      );
    const soil = fixture.debugElement.query(
      By.directive(AutocompleteFieldComponent)
    ).componentInstance as AutocompleteFieldComponent;
    soil.handleSelect({
      option: { value: 'SANDY' },
    } as MatAutocompleteSelectedEvent);
    await settle();
    expect(control('soil').value).toBe('SANDY');
    search().value = 'Cl';
    search().dispatchEvent(new Event('input'));
    await settle();

    await setValue({ soil: { ...options[1] } });

    expect(search().value).toBe('Cl');
  });

  it('shows the new label of a value that stays', async () => {
    const config: FormConfig = {
      fields: [
        {
          controlType: ControlType.AUTOCOMPLETE,
          controlName: 'soil',
          label: 'Soil',
          options: () => options,
        },
        {
          controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
          controlName: 'soils',
          label: 'Soils',
          options: () => options,
        },
      ],
    };
    await createForm(config, { soil: options[0], soils: [options[0]] });
    const renamed = { label: 'Heavy clay', value: 'CLAY' };

    await setValue({ soil: renamed, soils: [renamed] });

    expect(
      query<HTMLInputElement>(
        fixture.nativeElement,
        '[data-testid="soil"] input[matinput]'
      ).value
    ).toBe('Heavy clay');
    expect(query(fixture.nativeElement, 'mat-chip-row').textContent).toContain(
      'Heavy clay'
    );
    expect(emitted).toEqual([]);
  });

  it('keeps the image Reset action off for an equal copy of the initial value', async () => {
    const photo = {
      controlType: ControlType.IMAGE_UPLOAD,
      controlName: 'photo',
      label: 'Photo',
      showResetButton: true,
      mapInputValueToUrl: (value: { url: string }) => value.url,
    };
    // the image upload config is not one of AnyFieldConfig's
    const config = { fields: [photo] } as unknown as FormConfig;
    await createForm(config, { photo: { url: 'a.png' } });
    const upload = fixture.debugElement.query(
      By.directive(ImageUploadFieldComponent)
    ).componentInstance as ImageUploadFieldComponent;

    await setValue({ photo: { url: 'a.png' } });

    expect(upload.canReset()).toBe(false);
  });

  describe('custom fields', () => {
    const custom = (component: unknown, extra: object = {}): FormConfig => ({
      fields: [
        {
          controlType: ControlType.CUSTOM,
          controlName: 'f',
          component,
          ...extra,
        } as AnyFieldConfig,
      ],
    });

    it('without an override gets its value from the form, written once', async () => {
      await createForm(custom(PlainCustomComponent), { f: 'a' });
      const spies = writes('f');

      await setValue({ f: 'b' });

      expect(control('f').value).toBe('b');
      // setValue: patchValue goes through it
      expect(spies[0]).toHaveBeenCalledTimes(1);
      expect(emitted).toEqual([{ f: 'b' }]);
    });

    it('with an override is given each value, and writes what it passes on', async () => {
      await createForm(custom(TransformingCustomComponent), { f: 'a' });
      expect(control('f').value).toBe('A');
      const instance = fixture.debugElement.query(
        By.directive(TransformingCustomComponent)
      ).componentInstance as TransformingCustomComponent;

      await setValue({ f: 'b' });

      expect(instance.given).toEqual(['a', 'b']);
      expect(control('f').value).toBe('B');
      // the form's write, then the field's own
      expect(emitted).toEqual([{ f: 'b' }, { f: 'B' }]);
    });

    it('extending a library field still writes what it passes to it', async () => {
      const config = custom(TransformingAutocompleteComponent, {
        controlType: ControlType.AUTOCOMPLETE,
        options: () => options,
      });
      await createForm(config, { f: options[0] });
      expect(control('f').value).toBe('own CLAY');

      await setValue({ f: options[1] });

      expect(control('f').value).toBe('own SANDY');
    });
  });

  it.each([
    ['INPUT', input('f'), 'a', 'b'],
    [
      'AUTOCOMPLETE',
      {
        controlType: ControlType.AUTOCOMPLETE,
        controlName: 'f',
        options: () => options,
      } as AnyFieldConfig,
      options[0],
      options[1],
    ],
    [
      'AUTOCOMPLETE_CHIPLIST',
      {
        controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
        controlName: 'f',
        options: () => options,
      } as AnyFieldConfig,
      [options[0]],
      [options[1]],
    ],
  ])(
    'writes the control of a %s field that is not in a form',
    async (_type, config, first, next) => {
      const host = TestBed.createComponent(FieldWithoutFormComponent);
      fixture = host as unknown as ComponentFixture<CrisprFormComponent>;
      const held = (value: unknown): unknown =>
        Array.isArray(value)
          ? value.map(held)
          : (value as SelectOption).value ?? value;
      host.componentInstance.config = config;
      host.componentInstance.value.set(first);
      document.body.appendChild(host.nativeElement);
      host.detectChanges();
      await settle();
      expect(host.componentInstance.group.controls.f.value).toEqual(
        held(first)
      );

      host.componentInstance.value.set(next);
      host.detectChanges();
      await settle();

      expect(host.componentInstance.group.controls.f.value).toEqual(held(next));
    }
  );
});
