import { Component, input, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  AbstractControl,
  AsyncValidatorFn,
  FormArray,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ControlErrorsFormDirective } from '@tft/form-validation-handler';
import { CrisprFormComponent } from '../form/form.component';
import {
  AnyFieldConfig,
  buildFormGroupFromConfig,
  ControlType,
  FormConfig,
  FormGroupListConfig,
  InputFieldConfig,
} from '../utils';
import { FIELD_COMPONENTS } from '../field-component-map.const';
import { getControl, present, query } from '../../test-helpers';
import { FormGroupListComponent } from './form-group-list.component';

@Component({
  selector: 'crispr-test-on-demand-display-item',
  template: `<span class="shown-name">{{ value()?.name }}</span>`,
})
class DisplayItemComponent {
  value = input<{ name?: string } | null>();
  index?: number;
}

const nameField: InputFieldConfig = {
  controlType: ControlType.INPUT,
  controlName: 'name',
  label: 'Name',
  validators: [Validators.required],
};

function listConfig(
  overrides: Partial<FormGroupListConfig> = {},
  field: Partial<InputFieldConfig> = {}
): FormGroupListConfig {
  return {
    controlType: ControlType.GROUP_LIST,
    controlName: 'items',
    minListLength: 0,
    itemEditing: 'onDemand',
    displayItemComponent: DisplayItemComponent,
    itemConfig: {
      controlType: ControlType.SUB_GROUP,
      controlName: 'item',
      fields: [{ ...nameField, ...field }],
    },
    ...overrides,
  };
}

describe('FormGroupListComponent with itemEditing onDemand', () => {
  let fixture: ComponentFixture<CrisprFormComponent>;
  const root = () => fixture.nativeElement as HTMLElement;
  const form = () => fixture.componentInstance.form();
  const items = () => getControl(form(), 'items') as FormArray<FormGroup>;

  /** The fields load lazily, so give them time to render */
  async function settle() {
    for (let i = 0; i < 4; i++) {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await fixture.whenStable();
  }

  async function create(
    fields: AnyFieldConfig[],
    value: Record<string, unknown> | null = null,
    config: Partial<FormConfig> = {},
    mount: () => void = () => undefined
  ) {
    fixture = TestBed.createComponent(CrisprFormComponent);
    fixture.componentRef.setInput('config', { ...config, fields });
    fixture.componentRef.setInput('form', new FormGroup({}));
    fixture.componentRef.setInput('value', value);
    mount();
    await settle();
  }

  const load = (...names: string[]) =>
    create([listConfig()], { items: names.map((name) => ({ name })) });

  async function setValue(...names: string[]) {
    fixture.componentRef.setInput('value', {
      items: names.map((name) => ({ name })),
    });
    await settle();
  }

  const button = (label: string) =>
    root().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const addButton = () => query<HTMLButtonElement>(root(), '.add');
  const isDisabled = (el: Element) =>
    el.getAttribute('aria-disabled') === 'true';

  async function press(label: string) {
    present(button(label), `the ${label} button`).click();
    await settle();
  }

  async function add() {
    addButton().click();
    await settle();
  }

  /** The labels of the items that are open for editing */
  const openItems = () =>
    Array.from(root().querySelectorAll('.item-header .mat-h2')).map((el) =>
      el.textContent?.trim()
    );
  const closedCount = () =>
    root().querySelectorAll('.display-field-container').length;

  const openInput = () =>
    present(
      Array.from(
        root().querySelectorAll<HTMLInputElement>('crispr-input-field input')
      ).find((el) => !el.closest('[style*="display: none"]')),
      'the input of the open item'
    );

  async function type(text: string) {
    openInput().value = text;
    openInput().dispatchEvent(new Event('input'));
    await settle();
  }

  it('starts with loaded items closed', async () => {
    await load('a', 'b');

    expect(openItems()).toEqual([]);
    expect(closedCount()).toBe(2);
    expect(button('Done Item 1')).toBeNull();
    expect(isDisabled(addButton())).toBe(false);
  });

  it('behaves as always without a displayItemComponent', async () => {
    await create([listConfig({ displayItemComponent: undefined })], {
      items: [{ name: 'a' }, { name: '' }],
    });

    expect(openItems()).toEqual(['Item 1', 'Item 2']);
    expect(root().querySelector('.done')).toBeNull();
    expect(isDisabled(addButton())).toBe(false);
  });

  it('keeps the edit in the control after Edit then Done', async () => {
    await load('a', 'b');

    await press('Edit Item 1');
    await type('edited');
    await press('Done Item 1');

    expect(openItems()).toEqual([]);
    expect(items().value).toEqual([{ name: 'edited' }, { name: 'b' }]);
    expect(root().querySelector('.shown-name')?.textContent).toBe('edited');
  });

  it('names Done with the doneButtonLabel and the item label', async () => {
    await create(
      [
        listConfig({
          doneButtonLabel: 'Save',
          itemLabelBuilder: (i) => `Note ${i + 1}`,
        }),
      ],
      { items: [{ name: 'a' }] }
    );

    await press('Edit Note 1');

    expect(button('Save Note 1')?.textContent?.trim()).toBe('Save');
  });

  it('closes the open item when another is edited', async () => {
    await load('a', 'b');

    await press('Edit Item 1');
    await press('Edit Item 2');

    expect(openItems()).toEqual(['Item 2']);
    expect(closedCount()).toBe(1);
  });

  it('opens an added item', async () => {
    await load('a');

    await add();

    expect(openItems()).toEqual(['Item 2']);
    expect(button('Done Item 2')).not.toBeNull();
  });

  it('disables Done, Add and the other Edits while the open item is invalid', async () => {
    await load('a', 'b');
    await press('Edit Item 1');

    await type('');

    const blocked = [
      present(button('Done Item 1'), 'Done'),
      addButton(),
      present(button('Edit Item 2'), 'Edit'),
    ];
    expect(blocked.map(isDisabled)).toEqual([true, true, true]);
    // they can still take focus
    expect(blocked.map((el) => el.disabled)).toEqual([false, false, false]);
    expect(isDisabled(present(button('Delete Item 2'), 'Delete'))).toBe(false);
    blocked.forEach((el) => el.click());
    await settle();
    expect(openItems()).toEqual(['Item 1']);
    expect(items()).toHaveLength(2);

    await type('fixed');

    expect(blocked.map(isDisabled)).toEqual([false, false, false]);
  });

  it('leaves no item open when the open one is deleted, even an invalid one', async () => {
    await load('a', 'b');
    await press('Edit Item 1');
    await type('');

    await press('Delete Item 1');

    expect(items().value).toEqual([{ name: 'b' }]);
    expect(openItems()).toEqual([]);
    expect(isDisabled(addButton())).toBe(false);
  });

  it('disables the buttons while the open item is pending', async () => {
    let finish: (errors: ValidationErrors | null) => void = () => undefined;
    const asyncValidator: AsyncValidatorFn = () =>
      new Promise((resolve) => (finish = resolve));
    await load('a');
    await press('Edit Item 1');
    const name: AbstractControl = getControl(items(), [0, 'name']);

    name.addAsyncValidators(asyncValidator);
    name.updateValueAndValidity();
    await settle();
    expect(isDisabled(addButton())).toBe(true);

    finish(null);
    await settle();
    expect(isDisabled(addButton())).toBe(false);
  });

  it('does not treat a disabled open item as invalid', async () => {
    await load('', 'b');
    await press('Edit Item 1');
    expect(isDisabled(addButton())).toBe(true);

    items().at(0).disable();
    await settle();

    expect(isDisabled(addButton())).toBe(false);
  });

  it('checks validity again on click, for a change that emitted no event', async () => {
    await load('a', 'b');
    await press('Edit Item 1');

    getControl(items(), [0, 'name']).setValue('', { emitEvent: false });
    await press('Done Item 1');
    await press('Edit Item 2');
    await add();

    expect(openItems()).toEqual(['Item 1']);
    expect(items()).toHaveLength(2);
  });

  it('keeps the open item open when an earlier one is deleted', async () => {
    await load('a', 'b', 'c');
    await press('Edit Item 2');

    await press('Delete Item 1');

    expect(openItems()).toEqual(['Item 1']);
    expect(openInput().value).toBe('b');
  });

  it('keeps the open item through a new value, until the value removes it', async () => {
    await load('a', 'b');
    await press('Edit Item 2');

    await setValue('x', 'y', 'z');
    expect(openItems()).toEqual(['Item 2']);

    await setValue('x');
    expect(openItems()).toEqual([]);
  });

  describe('with displayInitialItem', () => {
    const createBlank = () =>
      create([listConfig({ displayInitialItem: true })]);

    it('starts the blank item open', async () => {
      await createBlank();

      expect(openItems()).toEqual(['Item 1']);
    });

    it('closes the blank item when a later value fills it', async () => {
      await createBlank();
      const blank = items().at(0);

      await setValue('a');

      expect(items().at(0)).toBe(blank);
      expect(openItems()).toEqual([]);
    });

    it('keeps the item open when the user has typed in it', async () => {
      await createBlank();
      await type('typed');

      await setValue('a');

      expect(openItems()).toEqual(['Item 1']);
    });

    it('keeps the item open when the user opened it again', async () => {
      await create([
        listConfig({ displayInitialItem: true }, { validators: [] }),
      ]);
      await press('Done Item 1');
      await press('Edit Item 1');

      await setValue('a');

      expect(openItems()).toEqual(['Item 1']);
    });

    it('keeps an item the user added open when a value fills it', async () => {
      await load('a');
      await add();

      await setValue('a', 'b');

      expect(openItems()).toEqual(['Item 2']);
    });
  });

  describe('on an invalid submit', () => {
    async function submit() {
      fixture.componentInstance.triggerSubmit();
      await settle();
    }

    it('opens the first invalid item when none is open', async () => {
      await load('a', '', '');

      await submit();

      expect(openItems()).toEqual(['Item 2']);
    });

    it('opens the first invalid item when the open one is valid', async () => {
      await load('a', '');
      await press('Edit Item 1');

      await submit();

      expect(openItems()).toEqual(['Item 2']);
    });

    it('leaves an invalid open item open', async () => {
      await load('', '');
      await add();

      await submit();

      expect(openItems()).toEqual(['Item 3']);
    });

    it('works for a list inside a SUB_GROUP', async () => {
      await create(
        [
          {
            controlType: ControlType.SUB_GROUP,
            controlName: 'sub',
            fields: [listConfig()],
          },
        ],
        { sub: { items: [{ name: 'a' }, { name: '' }] } }
      );

      await submit();

      expect(openItems()).toEqual(['Item 2']);
    });

    it.each([
      ['valid, so the invalid one opens', '', 'typed', 'Item 2'],
      ['invalid, so it stays open', 'a', '', 'Item 1'],
    ])(
      'reads what is committed by the submit: the open item is %s',
      async (_, loaded, typed, opened) => {
        await create(
          [listConfig()],
          { items: [{ name: loaded }, { name: '' }] },
          { updateOn: 'blur' }
        );
        await press('Edit Item 1');
        openInput().focus();
        await type(typed);
        expect(getControl(items(), [0, 'name']).value).toBe(loaded);

        await submit();

        expect(openItems()).toEqual([opened]);
      }
    );
  });

  describe('focus', () => {
    const focused = () => document.activeElement;
    const itemInput = (index: number) =>
      present(
        root().querySelectorAll<HTMLInputElement>('crispr-input-field input')[
          index
        ],
        `the input of item ${index + 1}`
      );

    async function submit() {
      fixture.componentInstance.triggerSubmit();
      await settle();
    }

    it('leaves focus alone when loaded items render', async () => {
      await load('a', 'b');

      expect(focused()).toBe(document.body);
    });

    it('leaves focus alone for the blank initial item', async () => {
      await create([listConfig({ displayInitialItem: true })]);

      expect(focused()).toBe(document.body);
    });

    it('moves to the first field of the item opened by Edit', async () => {
      await load('a', 'b');

      await press('Edit Item 2');
      expect(focused()).toBe(itemInput(1));

      await press('Edit Item 1');
      expect(focused()).toBe(itemInput(0));
    });

    it('moves to the first field of an added item', async () => {
      await load('a');

      await add();

      expect(focused()).toBe(itemInput(1));
    });

    it('moves to the first field of the item opened by a submit', async () => {
      await load('a', '');

      await submit();

      expect(focused()).toBe(itemInput(1));
    });

    it("moves to the row's Edit on Done", async () => {
      await load('a', 'b', 'c');
      await press('Edit Item 2');

      await press('Done Item 2');

      expect(focused()).toBe(button('Edit Item 2'));
    });

    it.each([
      ['a closed item', 'Delete Item 2'],
      ['the open item', 'Delete Item 1'],
    ])('moves to Add after deleting %s', async (_, label) => {
      await load('a', 'b');
      await press('Edit Item 1');

      await press(label);

      expect(focused()).toBe(addButton());
    });

    it('moves to Add after a delete while Add is disabled', async () => {
      await load('', 'b');
      await press('Edit Item 1');

      await press('Delete Item 2');

      expect(isDisabled(addButton())).toBe(true);
      expect(focused()).toBe(addButton());
    });

    describe.each([
      ['the first field', 'subGroup'],
      ['a field nested in the first one', 'textarea'],
    ] as const)('when %s is still loading', (_, slow) => {
      afterEach(() => jest.restoreAllMocks());

      it('waits for it rather than taking a later field', async () => {
        let release: () => void = () => undefined;
        const gate = new Promise<void>((resolve) => (release = resolve));
        const load = FIELD_COMPONENTS[slow];
        jest.spyOn(FIELD_COMPONENTS, slow).mockImplementation((async () => {
          await gate;
          return load();
        }) as never);
        await create([
          listConfig({
            itemConfig: {
              controlType: ControlType.SUB_GROUP,
              controlName: 'item',
              fields: [
                {
                  controlType: ControlType.SUB_GROUP,
                  controlName: 'sub',
                  fields: [
                    {
                      controlType: ControlType.TEXTAREA,
                      controlName: 'note',
                      label: 'Note',
                    },
                  ],
                },
                nameField,
              ],
            },
          }),
        ]);

        await add();
        // the later field has rendered, but has not taken the focus
        expect(root().querySelector('crispr-input-field input')).not.toBeNull();
        expect(focused()).toBe(document.body);

        release();
        await settle();
        expect(focused()).toBe(query(root(), 'textarea'));
      });
    });

    describe("with itemEditing 'always'", () => {
      it('leaves focus alone on load, then follows Edit and Add', async () => {
        await create([listConfig({ itemEditing: 'always' })], {
          items: [{ name: 'a' }, { name: 'b' }],
        });
        expect(focused()).toBe(document.body);

        await press('Edit Item 1');
        expect(focused()).toBe(itemInput(0));

        await add();
        expect(focused()).toBe(itemInput(2));

        await press('Delete Item 3');
        expect(focused()).toBe(addButton());
      });

      it('follows Add and Delete without a displayItemComponent', async () => {
        await create(
          [
            listConfig({
              itemEditing: 'always',
              displayItemComponent: undefined,
            }),
          ],
          { items: [{ name: 'a' }] }
        );
        expect(focused()).toBe(document.body);

        await add();
        expect(focused()).toBe(itemInput(1));

        await press('Delete Item 1');
        expect(focused()).toBe(addButton());
      });
    });
  });

  describe('while the list is disabled', () => {
    const deleteButtons = () =>
      root().querySelectorAll('button[aria-label^="Delete"]');

    async function disable(control: AbstractControl) {
      control.disable();
      await settle();
    }

    it.each([
      ['the list', () => items()],
      ['the form', () => form()],
    ])(
      'hides Delete and disables Add while %s is disabled, until enabled',
      async (_, target) => {
        await load('a', 'b');
        await press('Edit Item 1');

        await disable(target());

        expect(deleteButtons()).toHaveLength(0);
        expect(isDisabled(addButton())).toBe(true);
        expect(addButton().disabled).toBe(false);
        expect(button('Done Item 1')).not.toBeNull();
        expect(button('Edit Item 2')).not.toBeNull();

        target().enable();
        await settle();

        expect(deleteButtons()).toHaveLength(2);
        expect(isDisabled(addButton())).toBe(false);
      }
    );

    it('starts that way for a list that is already disabled', async () => {
      await create([listConfig({ itemEditing: 'always' })], {
        items: [{ name: 'a' }, { name: 'b' }],
      });
      await disable(items());

      expect(deleteButtons()).toHaveLength(0);
      expect(isDisabled(addButton())).toBe(true);
    });

    it('disables an icon Add button too', async () => {
      await create([
        listConfig({ addButtonType: 'icon', addButtonIcon: 'add' }),
      ]);

      await disable(items());

      expect(isDisabled(addButton())).toBe(true);
    });

    it('adds nothing on a click on Add', async () => {
      await load('a');
      await disable(items());

      await add();

      expect(items()).toHaveLength(1);
      expect(items().disabled).toBe(true);
    });

    it('deletes nothing when disabled without an event', async () => {
      await load('a', 'b');
      items().disable({ emitEvent: false });

      await press('Delete Item 1');

      expect(items()).toHaveLength(2);
    });

    it('leaves a list with one disabled item as it was', async () => {
      await load('a', 'b');

      await disable(items().at(0));

      expect(deleteButtons()).toHaveLength(2);
      expect(isDisabled(addButton())).toBe(false);
    });
  });

  describe('several lists on one form', () => {
    const list = (controlName: string, type = ControlType.INPUT) =>
      listConfig({
        controlName,
        itemLabelBuilder: (i) => `${controlName} ${i + 1}`,
        itemConfig: {
          controlType: ControlType.SUB_GROUP,
          controlName: 'item',
          fields: [{ ...nameField, controlType: type } as AnyFieldConfig],
        },
      });
    const value = (first: string, second: string) => ({
      first: [{ name: first }],
      second: [{ name: second }],
    });
    const fieldOf = (index: number) =>
      root()
        .querySelectorAll('crispr-form-group-list')
        [index].querySelector('input, textarea');

    async function submit() {
      fixture.componentInstance.triggerSubmit();
      await settle();
    }

    afterEach(() => jest.restoreAllMocks());

    it('opens an item in each and focuses the first list', async () => {
      await create([list('first'), list('second')], value('', ''));

      await submit();

      expect(openItems()).toEqual(['first 1', 'second 1']);
      expect(document.activeElement).toBe(fieldOf(0));
    });

    it('focuses the first list when it renders last', async () => {
      let release: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => (release = resolve));
      const loadTextarea = FIELD_COMPONENTS.textarea;
      jest.spyOn(FIELD_COMPONENTS, 'textarea').mockImplementation((async () => {
        await gate;
        return loadTextarea();
      }) as never);
      await create(
        [list('first', ControlType.TEXTAREA), list('second')],
        value('', '')
      );

      await submit();
      expect(document.activeElement).toBe(document.body);

      release();
      await settle();
      expect(document.activeElement).toBe(fieldOf(0));
    });

    it('focuses the second list once the first has nothing to open', async () => {
      await create([list('first'), list('second')], value('', ''));
      await submit();
      getControl(form(), ['first', 0, 'name']).setValue('a');
      await press('Done first 1');
      const second = getControl(form(), ['second', 0, 'name']);
      second.setValue('a');
      await settle();
      await press('Done second 1');
      second.setValue('');
      await settle();

      await submit();

      expect(document.activeElement).toBe(fieldOf(1));
    });

    it('passes over a list that is in a closed item', async () => {
      const outer = listConfig({
        controlName: 'outer',
        itemLabelBuilder: (i) => `outer ${i + 1}`,
        itemConfig: {
          controlType: ControlType.SUB_GROUP,
          controlName: 'item',
          fields: [list('first')],
        },
      });
      await create([outer], {
        outer: [{ first: [{ name: '' }] }, { first: [{ name: '' }] }],
      });
      await press('Edit outer 2');

      await submit();

      const inner = root().querySelectorAll(
        'crispr-form-group-list crispr-form-group-list'
      );
      expect(document.activeElement).toBe(inner[1].querySelector('input'));
    });
  });

  describe('when focus moves while the fields load', () => {
    let release: () => void;
    let other: HTMLInputElement;

    beforeEach(() => {
      const gate = new Promise<void>((resolve) => (release = resolve));
      const loadTextarea = FIELD_COMPONENTS.textarea;
      jest.spyOn(FIELD_COMPONENTS, 'textarea').mockImplementation((async () => {
        await gate;
        return loadTextarea();
      }) as never);
      other = document.body.appendChild(document.createElement('input'));
    });

    afterEach(() => {
      other.remove();
      jest.restoreAllMocks();
    });

    const createList = (mount?: () => void) =>
      create(
        [
          listConfig({
            itemConfig: {
              controlType: ControlType.SUB_GROUP,
              controlName: 'item',
              fields: [
                {
                  controlType: ControlType.TEXTAREA,
                  controlName: 'note',
                  label: 'Note',
                },
              ],
            },
          }),
        ],
        null,
        {},
        mount
      );

    async function finishLoading() {
      release();
      await settle();
    }

    it('leaves it where the user put it', async () => {
      await createList();
      await add();
      other.focus();

      await finishLoading();

      expect(document.activeElement).toBe(other);
    });

    it('still moves it from the button that asked', async () => {
      await createList();
      addButton().focus();
      await add();

      await finishLoading();

      expect(document.activeElement).toBe(query(root(), 'textarea'));
    });

    describe('in a shadow root', () => {
      let shadowHost: HTMLElement;
      let shadow: ShadowRoot;

      async function createInShadow() {
        shadowHost = document.body.appendChild(document.createElement('div'));
        shadow = shadowHost.attachShadow({ mode: 'open' });
        await createList(() => shadow.appendChild(root()));
      }

      afterEach(() => shadowHost.remove());

      it('leaves it outside the shadow root', async () => {
        await createInShadow();
        await add();
        other.focus();

        await finishLoading();

        expect(document.activeElement).toBe(other);
      });

      it('leaves it on another element inside', async () => {
        await createInShadow();
        const inside = shadow.appendChild(document.createElement('input'));
        // focus is already inside, so the document doesn't hear of the move
        addButton().focus();
        await add();
        inside.focus();

        await finishLoading();

        expect(shadow.activeElement).toBe(inside);
      });

      it('still moves it from the button that asked', async () => {
        await createInShadow();
        addButton().focus();
        await add();

        await finishLoading();

        expect(shadow.activeElement).toBe(query(root(), 'textarea'));
      });
    });
  });
});

@Component({
  imports: [
    ReactiveFormsModule,
    ControlErrorsFormDirective,
    FormGroupListComponent,
  ],
  template: `<form [formGroup]="group">
    @if (shown()) {
    <crispr-form-group-list [config]="config" [group]="group" />
    }
    <button type="submit">Save</button>
  </form>`,
})
class LateListHostComponent {
  readonly config = listConfig();
  readonly group = buildFormGroupFromConfig(
    { fields: [this.config] },
    { items: [{ name: '' }] }
  );
  readonly shown = signal(false);
  readonly formErrors = viewChild.required(ControlErrorsFormDirective);
}

describe('FormGroupListComponent rendered after a submit', () => {
  it('does not open an item for the earlier submit', async () => {
    const fixture = TestBed.createComponent(LateListHostComponent);
    await fixture.whenStable();
    // the submit is replayed to later subscribers once there has been one
    fixture.componentInstance.formErrors().submit$.subscribe();
    query(fixture.nativeElement, 'button[type="submit"]').click();

    fixture.componentInstance.shown.set(true);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.display-field-container')).not.toBeNull();
    expect(root.querySelector('.item-header')).toBeNull();
  });
});
