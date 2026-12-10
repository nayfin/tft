import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FormControl, FormGroup } from '@angular/forms';
import { CrisprFormComponent } from '../../form/form.component';
import { FormGroupListComponent } from '../../form-group-list/form-group-list.component';
import {
  AnyFieldConfig,
  AutocompleteChiplistFieldConfig,
  buildFormGroupFromConfig,
  ControlGroupValue,
  ControlType,
  SelectOption,
} from '../../utils';
import { getControl, present } from '../../../test-helpers';
import { AutocompleteChiplistFieldComponent } from './autocomplete-chiplist-field.component';

const tagsConfig: AutocompleteChiplistFieldConfig = {
  controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
  controlName: 'tags',
  label: 'Tags',
  options: () => [],
};
const nameConfig: AnyFieldConfig = {
  controlType: ControlType.INPUT,
  controlName: 'name',
  label: 'Name',
};

const strings: SelectOption[] = [
  { label: 'Apple', value: 'apple', imageUrl: 'apple.png' },
  { label: 'Banana', value: 'banana' },
];
// values that are themselves shaped like options, so a conversion that guesses from the shape gets them wrong
const objects: SelectOption[] = [
  { label: 'Kale', value: { id: 'kale', value: 1 } },
  { label: 'Basil', value: { id: 'basil', value: 2 } },
];
const other: SelectOption = { label: 'Cherry', value: 'cherry' };

const valuesOf = (options: SelectOption[]) => options.map((o) => o.value);

interface Placement {
  fields: AnyFieldConfig[];
  path: (string | number)[];
  wrap: (tags: unknown, name?: string) => ControlGroupValue;
}

const placements: [string, Placement][] = [
  [
    'at the top level',
    {
      fields: [nameConfig, tagsConfig],
      path: ['tags'],
      wrap: (tags, name = 'a') => ({ name, tags }),
    },
  ],
  [
    'in a sub group',
    {
      fields: [
        {
          controlType: ControlType.SUB_GROUP,
          controlName: 'sub',
          fields: [nameConfig, tagsConfig],
        },
      ],
      path: ['sub', 'tags'],
      wrap: (tags, name = 'a') => ({ sub: { name, tags } }),
    },
  ],
  [
    'in a group list',
    {
      fields: [
        {
          controlType: ControlType.GROUP_LIST,
          controlName: 'list',
          heading: { label: 'List' },
          itemConfig: {
            controlType: ControlType.SUB_GROUP,
            controlName: 'item',
            fields: [nameConfig, tagsConfig],
          },
        },
      ],
      path: ['list', 0, 'tags'],
      wrap: (tags, name = 'a') => ({ list: [{ name, tags }] }),
    },
  ],
];

function createForm(fields: AnyFieldConfig[], value: ControlGroupValue | null) {
  const fixture = TestBed.createComponent(CrisprFormComponent);
  fixture.componentRef.setInput('config', { fields });
  fixture.componentRef.setInput('form', new FormGroup({}));
  fixture.componentRef.setInput('value', value);
  return fixture;
}

const chipTexts = (fixture: ComponentFixture<unknown>): string[] =>
  Array.from<HTMLElement>(
    fixture.nativeElement.querySelectorAll('mat-chip-row')
  ).map((el) => (el.textContent ?? '').replace('cancel', '').trim());

const chiplist = (fixture: ComponentFixture<unknown>) =>
  present(
    fixture.debugElement.query(
      By.directive(AutocompleteChiplistFieldComponent)
    ),
    'a rendered chiplist field'
  ).componentInstance as AutocompleteChiplistFieldComponent;

/** The lazily loaded fields render a moment after the form. */
async function settle(fixture: ComponentFixture<unknown>) {
  for (
    let i = 0;
    i < 100 &&
    !fixture.nativeElement.querySelector('crispr-autocomplete-chiplist-field');
    i++
  ) {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  await fixture.whenStable();
  await fixture.whenStable();
  chiplist(fixture);
}

async function addChip(
  fixture: ComponentFixture<unknown>,
  chip: SelectOption = other
) {
  const field = chiplist(fixture);
  field.chips$.next([...field.chips$.value, chip]);
  await fixture.whenStable();
}

describe('chiplist control value before the field renders', () => {
  it.each([
    ['string', strings],
    ['object', objects],
  ])('is the option values (%s values)', (_, options) => {
    const group = buildFormGroupFromConfig(
      {
        fields: [
          tagsConfig,
          {
            controlType: ControlType.SUB_GROUP,
            controlName: 'sub',
            fields: [tagsConfig],
          },
        ],
      },
      { tags: options, sub: { tags: options } }
    );

    expect(group.value).toEqual({
      tags: valuesOf(options),
      sub: { tags: valuesOf(options) },
    });
  });

  it('is converted once when two fields share a controlName', () => {
    const fixture = createForm([tagsConfig, { ...tagsConfig }], {
      tags: strings,
    });

    fixture.detectChanges();

    expect(fixture.componentInstance.form().value).toEqual({
      tags: valuesOf(strings),
    });
  });

  it('is null without an initial value', () => {
    expect(buildFormGroupFromConfig({ fields: [tagsConfig] }).value).toEqual({
      tags: null,
    });
  });

  it('is the option values after the form patches [value]', () => {
    const fixture = createForm([tagsConfig], { tags: strings });
    const value = { tags: objects };

    fixture.detectChanges();
    expect(fixture.componentInstance.form().value).toEqual({
      tags: valuesOf(strings),
    });
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('crispr-autocomplete-chiplist-field')
    ).toBeNull();
    expect(fixture.componentInstance.form().value).toEqual({
      tags: valuesOf(objects),
    });
    // the value passed in is not modified: the field still needs the options
    expect(value).toEqual({ tags: objects });
  });
});

describe.each(placements)('chiplist %s', (_, { fields, path, wrap }) => {
  describe.each([
    ['string', strings],
    ['object', objects],
  ])('with %s values', (_type, options) => {
    it('holds the values and shows the labels once rendered', async () => {
      const fixture = createForm(fields, wrap(options));
      await settle(fixture);

      expect(getControl(fixture.componentInstance.form(), path).value).toEqual(
        valuesOf(options)
      );
      expect(chipTexts(fixture)).toEqual(options.map((o) => o.label));
    });

    it('holds the values when [value] changes but reuses the options array', async () => {
      const fixture = createForm(fields, wrap(options, 'a'));
      await settle(fixture);

      fixture.componentRef.setInput('value', wrap(options, 'b'));
      await settle(fixture);

      const form = fixture.componentInstance.form();
      expect(getControl(form, path).value).toEqual(valuesOf(options));
      expect(getControl(form, [...path.slice(0, -1), 'name']).value).toBe('b');
      expect(chipTexts(fixture)).toEqual(options.map((o) => o.label));
    });

    it('holds the new values when [value] changes to other options', async () => {
      const fixture = createForm(fields, wrap(options));
      await settle(fixture);

      fixture.componentRef.setInput('value', wrap([other]));
      await settle(fixture);

      expect(getControl(fixture.componentInstance.form(), path).value).toEqual([
        'cherry',
      ]);
      expect(chipTexts(fixture)).toEqual(['Cherry']);
    });
  });

  it.each<[string, (f: ComponentFixture<CrisprFormComponent>) => void]>([
    [
      'its value is set to null',
      (f) => f.componentRef.setInput('value', wrap(null)),
    ],
    ['the form is reset', (f) => f.componentInstance.form().reset()],
    [
      'its control is reset',
      (f) => getControl(f.componentInstance.form(), path).reset(),
    ],
  ])('is emptied when %s', async (_how, clear) => {
    const fixture = createForm(fields, wrap(strings));
    await settle(fixture);

    clear(fixture);
    await settle(fixture);

    // the lookup comes after the change: a group list rebuilds its items for a new value
    const control = () => getControl(fixture.componentInstance.form(), path);
    expect(chipTexts(fixture)).toEqual([]);
    expect(control().value).toEqual([]);

    await addChip(fixture);
    expect(chipTexts(fixture)).toEqual(['Cherry']);
    expect(control().value).toEqual(['cherry']);
  });

  it.each([
    ['a value without the field', { unrelated: 1 }],
    ['a null value', null],
  ])('keeps its chips when the form is given %s', async (_what, value) => {
    const fixture = createForm(fields, wrap(strings));
    await settle(fixture);

    fixture.componentRef.setInput('value', value);
    await settle(fixture);

    expect(chipTexts(fixture)).toEqual(['Apple', 'Banana']);
    expect(getControl(fixture.componentInstance.form(), path).value).toEqual([
      'apple',
      'banana',
    ]);
  });
});

describe('chiplist kept in step with its form', () => {
  it('holds the values in a group list when [value] changes but reuses the whole list', async () => {
    const [, { fields, wrap, path }] = placements[2];
    const value = wrap(strings);
    const fixture = createForm(fields, value);
    await settle(fixture);

    fixture.componentRef.setInput('value', { ...value });
    await settle(fixture);

    expect(getControl(fixture.componentInstance.form(), path).value).toEqual([
      'apple',
      'banana',
    ]);
    expect(chipTexts(fixture)).toEqual(['Apple', 'Banana']);
  });

  it('keeps its chips when its own entry is undefined', async () => {
    const fixture = createForm([tagsConfig], { tags: strings });
    await settle(fixture);

    fixture.componentRef.setInput('value', { tags: undefined });
    await settle(fixture);

    expect(chipTexts(fixture)).toEqual(['Apple', 'Banana']);
    expect(fixture.componentInstance.form().value).toEqual({
      tags: ['apple', 'banana'],
    });
  });

  it('clears chips the user added when the value is null again', async () => {
    const fixture = createForm([tagsConfig], { tags: null });
    await settle(fixture);
    await addChip(fixture);

    fixture.componentRef.setInput('value', { tags: null });
    await settle(fixture);

    expect(chipTexts(fixture)).toEqual([]);
    expect(fixture.componentInstance.form().value).toEqual({ tags: [] });
  });

  it('shows the loaded chips again when the same options are loaded after an edit or a reset', async () => {
    const fixture = createForm([tagsConfig], { tags: strings });
    await settle(fixture);
    const form = fixture.componentInstance.form();
    await addChip(fixture);

    fixture.componentRef.setInput('value', { tags: strings });
    await settle(fixture);
    expect(chipTexts(fixture)).toEqual(['Apple', 'Banana']);
    expect(form.value).toEqual({ tags: ['apple', 'banana'] });

    form.reset();
    fixture.componentRef.setInput('value', { tags: strings });
    await settle(fixture);
    expect(chipTexts(fixture)).toEqual(['Apple', 'Banana']);
    expect(form.value).toEqual({ tags: ['apple', 'banana'] });
  });

  it('reports a reset once, as an empty array, on a pristine form', async () => {
    const fixture = createForm([nameConfig, tagsConfig], { tags: strings });
    await settle(fixture);
    const form = fixture.componentInstance.form();
    const emitted: unknown[] = [];
    getControl(form, 'tags').valueChanges.subscribe((v) => emitted.push(v));

    form.markAsDirty();
    form.reset();

    expect(emitted).toEqual([[]]);
    expect(form.pristine).toBe(true);
    expect(form.value).toEqual({ name: null, tags: [] });
  });

  it('keeps the chips of the other group list items when one is added or deleted', async () => {
    const [, { fields, wrap }] = placements[2];
    const fixture = createForm(fields, {
      list: [strings, [other], objects].flatMap((o) => wrap(o)['list']),
    });
    await settle(fixture);
    const tags = (i: number) =>
      getControl(fixture.componentInstance.form(), ['list', i, 'tags']).value;

    fixture.nativeElement.querySelector('.add').click();
    await settle(fixture);
    expect(chipTexts(fixture)).toEqual([
      'Apple',
      'Banana',
      'Cherry',
      'Kale',
      'Basil',
    ]);

    // the first item has no delete button (minListLength is 1), so this deletes the second
    fixture.nativeElement.querySelector('.item-header mat-icon').click();
    await settle(fixture);
    expect(chipTexts(fixture)).toEqual(['Apple', 'Banana', 'Kale', 'Basil']);
    expect(tags(0)).toEqual(['apple', 'banana']);
    expect(tags(1)).toEqual(valuesOf(objects));
  });

  it('loads a new group list value after an item was added', async () => {
    const [, { fields, wrap, path }] = placements[2];
    const fixture = createForm(fields, wrap(strings));
    await settle(fixture);
    fixture.debugElement
      .query(By.directive(FormGroupListComponent))
      .componentInstance.clickAdd();
    await settle(fixture);

    fixture.componentRef.setInput('value', wrap(objects));
    await settle(fixture);
    // the new items' fields load on their own
    await new Promise((resolve) => setTimeout(resolve, 50));
    await fixture.whenStable();

    expect(chipTexts(fixture)).toEqual(['Kale', 'Basil']);
    expect(getControl(fixture.componentInstance.form(), path).value).toEqual(
      valuesOf(objects)
    );
  });
});

describe('chiplist field used without a form component', () => {
  it('clears on a null value, and leaves the chips alone on undefined', async () => {
    const group = new FormGroup({ tags: new FormControl() });
    const fixture = TestBed.createComponent(AutocompleteChiplistFieldComponent);
    fixture.componentRef.setInput('config', tagsConfig);
    fixture.componentRef.setInput('group', group);
    fixture.componentRef.setInput('value', strings);
    await fixture.whenStable();

    fixture.componentRef.setInput('value', undefined);
    await fixture.whenStable();
    expect(chipTexts(fixture)).toEqual(['Apple', 'Banana']);

    fixture.componentRef.setInput('value', null);
    await fixture.whenStable();
    expect(chipTexts(fixture)).toEqual([]);
    expect(group.value).toEqual({ tags: [] });

    fixture.componentInstance.chips$.next([other]);
    expect(group.value).toEqual({ tags: ['cherry'] });
  });

  it('follows its control when code selects some of the known options', async () => {
    const group = new FormGroup({ tags: new FormControl() });
    const fixture = TestBed.createComponent(AutocompleteChiplistFieldComponent);
    fixture.componentRef.setInput('config', tagsConfig);
    fixture.componentRef.setInput('group', group);
    fixture.componentRef.setInput('value', strings);
    await fixture.whenStable();
    fixture.componentInstance.chips$.next([...strings, other]);
    await fixture.whenStable();

    group.setValue({ tags: ['cherry', 'apple'] });
    await fixture.whenStable();
    expect(chipTexts(fixture)).toEqual(['Cherry', 'Apple']);

    group.setValue({ tags: ['banana'] });
    await fixture.whenStable();
    expect(chipTexts(fixture)).toEqual(['Banana']);

    // no option to show 'unknown' with, so the chips are left alone
    group.setValue({ tags: ['banana', 'unknown'] });
    await fixture.whenStable();
    expect(chipTexts(fixture)).toEqual(['Banana']);
  });

  it('ignores its control once it is destroyed', async () => {
    const group = new FormGroup({ tags: new FormControl() });
    const fixture = TestBed.createComponent(AutocompleteChiplistFieldComponent);
    fixture.componentRef.setInput('config', tagsConfig);
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
    fixture.destroy();

    group.reset();

    expect(group.value).toEqual({ tags: null });
  });
});
