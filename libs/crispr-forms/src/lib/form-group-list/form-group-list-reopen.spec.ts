import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';
import { CrisprFormComponent } from '../form/form.component';
import { AnyFieldConfig, ControlType, FormGroupListConfig } from '../utils';
import { getControl, present, query } from '../../test-helpers';

@Component({ selector: 'crispr-test-reopen-display-item', template: '' })
class DisplayItemComponent {
  value = input<unknown>();
  index?: number;
}

const fields: AnyFieldConfig[] = [
  { controlType: ControlType.INPUT, controlName: 'name', label: 'Name' },
  {
    controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
    controlName: 'tags',
    label: 'Tags',
    options: () => [],
  },
  {
    controlType: ControlType.SUB_GROUP,
    controlName: 'sub',
    fields: [
      { controlType: ControlType.INPUT, controlName: 'city', label: 'City' },
    ],
  },
];
const listConfig: FormGroupListConfig = {
  controlType: ControlType.GROUP_LIST,
  controlName: 'list',
  heading: { label: 'List' },
  minListLength: 0,
  displayItemComponent: DisplayItemComponent,
  itemConfig: {
    controlType: ControlType.SUB_GROUP,
    controlName: 'item',
    fields,
  },
};
const option = (value: string) => ({ label: value.toUpperCase(), value });
const item = (id: string) => ({
  name: id,
  tags: [option(`${id}1`), option(`${id}2`)],
  sub: { city: `${id} city` },
});
/** What the control of a loaded, unedited item holds */
const held = (id: string) => ({
  name: id,
  tags: [`${id}1`, `${id}2`],
  sub: { city: `${id} city` },
});

describe('FormGroupListComponent reopening a collapsed item', () => {
  let fixture: ComponentFixture<CrisprFormComponent>;
  const root = () => fixture.nativeElement as HTMLElement;
  const itemValue = (i: number) =>
    getControl(fixture.componentInstance.form(), ['list', i]).value;

  /** The fields load lazily, so give them time to render */
  async function settle() {
    for (let i = 0; i < 4; i++) {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await fixture.whenStable();
  }

  async function load(...ids: string[]) {
    fixture.componentRef.setInput('value', { list: ids.map(item) });
    await settle();
  }

  const isShown = (el: Element) => !el.closest('[style*="display: none"]');
  const shown = (selector: string) =>
    Array.from(root().querySelectorAll<HTMLElement>(selector)).filter(isShown);
  const chips = () =>
    shown('mat-chip-row').map((el) =>
      (el.textContent ?? '').replace('cancel', '').trim()
    );
  const nameInput = () =>
    present(
      shown('crispr-input-field input')[0],
      'a shown name input'
    ) as HTMLInputElement;

  /** Clicks the pencil of the nth collapsed item */
  async function edit(n: number) {
    present(
      root().querySelectorAll<HTMLElement>(
        '.display-field-container button[aria-label^="Edit"]'
      )[n],
      `collapsed item ${n}`
    ).click();
    await settle();
  }

  async function add() {
    query(root(), '.add').click();
    await settle();
  }

  async function removeFirstChip() {
    present(shown('mat-icon[matChipRemove]')[0], 'a chip to remove').click();
    await settle();
  }

  async function typeName(name: string) {
    nameInput().value = name;
    nameInput().dispatchEvent(new Event('input'));
    await settle();
  }

  beforeEach(async () => {
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput('config', { fields: [listConfig] });
    fixture.componentRef.setInput('form', new FormGroup({}));
    await load('a', 'b');
    // b, the last item, is open
    expect(chips()).toEqual(['B1', 'B2']);
  });

  it('shows one item for editing at a time', async () => {
    await edit(0);

    expect(shown('.item-header')).toHaveLength(1);
    expect(shown('.display-field-container')).toHaveLength(1);
    expect(nameInput().value).toBe('a');
    expect(chips()).toEqual(['A1', 'A2']);
  });

  it('keeps the edits', async () => {
    await typeName('edited');
    await removeFirstChip();
    await edit(0);
    await edit(0);

    expect(nameInput().value).toBe('edited');
    expect(chips()).toEqual(['B2']);
    expect(itemValue(1)).toEqual({
      ...held('b'),
      name: 'edited',
      tags: ['b2'],
    });
    expect(itemValue(0)).toEqual(held('a'));
  });

  it('keeps the edits of the open item when an item is added', async () => {
    await removeFirstChip();
    await add();
    await edit(1);

    expect(chips()).toEqual(['B2']);
    expect(itemValue(1)).toEqual({ ...held('b'), tags: ['b2'] });
  });

  it('keeps the chips of an item first opened after an item was added', async () => {
    await add();
    await edit(0);

    expect(chips()).toEqual(['A1', 'A2']);
    expect(itemValue(0)).toEqual(held('a'));
  });

  it('opens an item with its own value after an item before it was deleted', async () => {
    await load('a', 'b', 'c');
    await edit(0);
    present(shown('.item-header mat-icon')[0], 'a delete icon').click();
    await settle();
    await edit(0);

    expect(nameInput().value).toBe('b');
    expect(chips()).toEqual(['B1', 'B2']);
    expect(itemValue(0)).toEqual(held('b'));
    expect(itemValue(1)).toEqual(held('c'));
  });

  it('gives the fields of a later item its new index after an item before it was deleted', async () => {
    await load('a', 'b', 'c');
    await edit(0);
    present(shown('.item-header mat-icon')[0], 'a delete icon').click();
    await settle();

    const nameTestIds = Array.from(
      root().querySelectorAll('crispr-input-field mat-form-field')
    )
      .map((el) => el.getAttribute('data-testid'))
      .filter((id) => id?.endsWith('.name'));
    expect(nameTestIds).toEqual(['list[0].name', 'list[1].name']);
  });

  it.each([
    ['an item that was opened before', true],
    ['an item that was never opened', false],
  ])('stays empty after a reset, for %s', async (_, openedBefore) => {
    if (openedBefore) {
      await edit(0);
      await edit(0);
    }

    fixture.componentInstance.form().reset();
    await settle();
    await edit(0);

    expect(nameInput().value).toBe('');
    expect(chips()).toEqual([]);
    expect(itemValue(0)).toEqual({ name: null, tags: [], sub: { city: null } });
  });

  it.each([
    ['with events', {}],
    ['silently', { emitEvent: false }],
  ])(
    'keeps a value code set %s on an item that was never opened',
    async (_, options) => {
      getControl(fixture.componentInstance.form(), ['list', 0]).patchValue(
        { name: 'z', tags: ['a2'] },
        options
      );
      await add();
      await edit(0);

      expect(nameInput().value).toBe('z');
      expect(chips()).toEqual(['A2']);
      expect(itemValue(0)).toEqual({ ...held('a'), name: 'z', tags: ['a2'] });
    }
  );

  it('opens items with the new value when one is loaded', async () => {
    await removeFirstChip();
    await add();
    fixture.componentInstance.form().reset();
    await load('x', 'y');
    await edit(0);

    expect(nameInput().value).toBe('x');
    expect(chips()).toEqual(['X1', 'X2']);
    expect(itemValue(0)).toEqual(held('x'));
    expect(itemValue(1)).toEqual(held('y'));
  });
});
