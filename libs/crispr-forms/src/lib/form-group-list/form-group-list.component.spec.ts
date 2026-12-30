import { ChangeDetectionStrategy, Component, input, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OverlayContainer } from '@angular/cdk/overlay';
import { FormArray, FormGroup, Validators } from '@angular/forms';
import { CrisprFormComponent } from '../form/form.component';
import {
  buildFormGroupFromConfig,
  ControlType,
  CrisprDisplayFieldComponent,
  FormGroupListConfig,
  MatButtonType,
} from '../utils';
import { present, query } from '../../test-helpers';
import { FormGroupListComponent } from './form-group-list.component';

describe('FormGroupListComponent', () => {
  let component: FormGroupListComponent;
  let fixture: ComponentFixture<FormGroupListComponent>;
  let group: FormGroup;

  const config: FormGroupListConfig = {
    controlName: 'items',
    controlType: ControlType.GROUP_LIST,
    displayInitialItem: true,
    itemConfig: {
      controlName: 'item',
      controlType: ControlType.SUB_GROUP,
      fields: [
        { controlName: 'name', controlType: ControlType.INPUT, label: 'Name' },
      ],
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormGroupListComponent],
    }).compileComponents();

    group = buildFormGroupFromConfig({ fields: [config] });
    fixture = TestBed.createComponent(FormGroupListComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('group', group);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should add an add button with the default label', () => {
    const add: HTMLButtonElement = fixture.nativeElement.querySelector('.add');
    expect(add.textContent).toContain('ADD ITEM');
  });

  it('should add an item to the list when the add button is clicked', async () => {
    const items = group.get('items') as FormArray;
    const before = items.length;

    fixture.nativeElement.querySelector('.add').click();
    await fixture.whenStable();

    expect(items.length).toBe(before + 1);
  });
});

@Component({
  selector: 'crispr-test-display-item',
  template: `{{ value()?.name }}`,
})
class TestDisplayItemComponent {
  value = input<{ name: string } | null>();
  index?: number;
}

describe('FormGroupListComponent with a displayItemComponent', () => {
  let component: FormGroupListComponent;
  let fixture: ComponentFixture<FormGroupListComponent>;

  const config: FormGroupListConfig = {
    controlName: 'items',
    controlType: ControlType.GROUP_LIST,
    minListLength: 0,
    displayItemComponent: TestDisplayItemComponent,
    itemConfig: {
      controlName: 'item',
      controlType: ControlType.SUB_GROUP,
      fields: [
        { controlName: 'name', controlType: ControlType.INPUT, label: 'Name' },
      ],
    },
  };

  /** The labels of the items that are open for editing, e.g. ['Item 3'] */
  function openItems(): string[] {
    return Array.from(
      fixture.nativeElement.querySelectorAll('.item-header .mat-h2')
    ).map((el) => (el as HTMLElement).textContent?.trim() ?? '');
  }

  function displayedItems(): number {
    return fixture.nativeElement.querySelectorAll('.display-field-container')
      .length;
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormGroupListComponent],
    }).compileComponents();

    const group = buildFormGroupFromConfig({ fields: [config] });
    fixture = TestBed.createComponent(FormGroupListComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('group', group);
    fixture.componentRef.setInput('value', [
      { name: 'a' },
      { name: 'b' },
      { name: 'c' },
    ]);
    await fixture.whenStable();
  });

  it('should open only the last item for editing when nothing is selected', () => {
    expect(component.selectedIndex()).toBeNull();
    expect(openItems()).toEqual(['Item 3']);
    expect(displayedItems()).toBe(2);
  });

  it('should open only the selected item, not the last one as well', async () => {
    component.clickEditItem(1);
    await fixture.whenStable();

    expect(openItems()).toEqual(['Item 2']);
    expect(displayedItems()).toBe(2);
  });

  it('should open the last item when it is the selected one', async () => {
    component.clickEditItem(2);
    await fixture.whenStable();

    expect(openItems()).toEqual(['Item 3']);
    expect(displayedItems()).toBe(2);
  });

  it('should open the new item and clear the selection when an item is added', async () => {
    component.clickEditItem(0);
    await fixture.whenStable();

    component.clickAdd();
    await fixture.whenStable();

    expect(component.selectedIndex()).toBeNull();
    expect(openItems()).toEqual(['Item 4']);
    expect(displayedItems()).toBe(3);
  });

  it('should clear the selection when the selected item is deleted', () => {
    component.clickEditItem(1);

    component.clickDelete(1);

    expect(component.selectedIndex()).toBeNull();
  });

  it('should move the selection down when an item before it is deleted', async () => {
    component.clickEditItem(2);

    component.clickDelete(0);
    await fixture.whenStable();

    expect(component.selectedIndex()).toBe(1);
    expect(openItems()).toEqual(['Item 2']);
  });

  it('should keep the selection when an item after it is deleted', () => {
    component.clickEditItem(0);

    component.clickDelete(2);

    expect(component.selectedIndex()).toBe(0);
  });

  it('should leave the selection alone when nothing is selected', () => {
    component.clickDelete(0);

    expect(component.selectedIndex()).toBeNull();
  });
});

describe('FormGroupListComponent item buttons', () => {
  let component: FormGroupListComponent;
  let fixture: ComponentFixture<FormGroupListComponent>;
  let group: FormGroup;

  async function createList(overrides: Partial<FormGroupListConfig> = {}) {
    const config: FormGroupListConfig = {
      controlName: 'items',
      controlType: ControlType.GROUP_LIST,
      minListLength: 0,
      displayItemComponent: TestDisplayItemComponent,
      itemConfig: {
        controlName: 'item',
        controlType: ControlType.SUB_GROUP,
        fields: [
          {
            controlName: 'name',
            controlType: ControlType.INPUT,
            label: 'Name',
          },
        ],
      },
      ...overrides,
    };
    group = buildFormGroupFromConfig({ fields: [config] });
    fixture = TestBed.createComponent(FormGroupListComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('config', config);
    fixture.componentRef.setInput('group', group);
    fixture.componentRef.setInput('value', [
      { name: 'a' },
      { name: 'b' },
      { name: 'c' },
    ]);
    await fixture.whenStable();
  }

  const buttons = (selector: string) =>
    Array.from(
      (
        fixture.nativeElement as HTMLElement
      ).querySelectorAll<HTMLButtonElement>(`${selector} button`)
    );
  const names = (selector: string) =>
    buttons(selector).map((button) => button.getAttribute('aria-label'));
  const values = () => (group.get('items') as FormArray).value;

  async function press(label: string) {
    present(
      buttons('').find((b) => b.getAttribute('aria-label') === label),
      `the ${label} button`
    ).click();
    await fixture.whenStable();
  }

  it('names Edit and Delete with the item label', async () => {
    await createList();

    expect(names('.display-field-container')).toEqual([
      'Edit Item 1',
      'Delete Item 1',
      'Edit Item 2',
      'Delete Item 2',
    ]);
    expect(names('.item-header')).toEqual(['Delete Item 3']);
  });

  it('uses the itemLabelBuilder for the names', async () => {
    await createList({ itemLabelBuilder: (i) => `Note ${i + 1}` });

    expect(names('.display-field-container')).toContain('Delete Note 2');
    expect(names('.item-header')).toEqual(['Delete Note 3']);
  });

  it('renders every item button as a plain button', async () => {
    await createList();

    expect(
      [...buttons('.display-field-container'), ...buttons('.item-header')].map(
        (button) => button.type
      )
    ).toEqual(Array(5).fill('button'));
  });

  // the browser turns Enter and Space into a click on the button itself, not on what is inside it
  it('deletes the open item when its Delete button is clicked', async () => {
    await createList();

    await press('Delete Item 3');

    expect(values()).toEqual([{ name: 'a' }, { name: 'b' }]);
  });

  it('deletes a closed item from its row and keeps the open one open', async () => {
    await createList();
    component.clickEditItem(1);
    await fixture.whenStable();

    await press('Delete Item 1');

    expect(values()).toEqual([{ name: 'b' }, { name: 'c' }]);
    expect(component.selectedIndex()).toBe(0);
    expect(names('.item-header')).toEqual(['Delete Item 1']);
  });

  it('gives a closed row Delete only beyond the minListLength', async () => {
    await createList({ minListLength: 1 });

    expect(names('.display-field-container')).toEqual([
      'Edit Item 1',
      'Edit Item 2',
      'Delete Item 2',
    ]);
  });

  describe('a value of another length, without a crispr-form', () => {
    async function setNames(...names: string[]) {
      fixture.componentRef.setInput(
        'value',
        names.map((name) => ({ name }))
      );
      await fixture.whenStable();
    }

    describe.each(['always', 'onDemand'] as const)(
      "with itemEditing '%s'",
      (itemEditing) => {
        it('keeps the picked index picked', async () => {
          await createList({ itemEditing });
          component.clickEditItem(1);
          await fixture.whenStable();

          await setNames('w', 'x', 'y', 'z');

          expect(component.selectedIndex()).toBe(1);
          expect(names('.item-header')).toEqual(['Delete Item 2']);
        });

        it('picks none when the index is gone', async () => {
          await createList({ itemEditing });
          component.clickEditItem(2);
          await fixture.whenStable();

          await setNames('x', 'y');

          expect(component.selectedIndex()).toBeNull();
        });
      }
    );

    it('closes the untouched blank item that the value replaces', async () => {
      await createList({ itemEditing: 'onDemand', displayInitialItem: true });
      await setNames();
      (group.get('items') as FormArray).clear();
      // an empty value adds the blank item
      fixture.componentRef.setInput('value', null);
      await fixture.whenStable();
      expect(component.selectedIndex()).toBe(0);

      await setNames('x', 'y');

      expect(component.selectedIndex()).toBeNull();
    });
  });

  describe('Add button', () => {
    const addButton = () =>
      query<HTMLButtonElement>(fixture.nativeElement, '.add');
    const icon = () =>
      addButton().querySelector('mat-icon')?.textContent?.trim();
    const footer = () =>
      query<HTMLElement>(fixture.nativeElement, '.group-footer');

    it('is a raised button at the end by default, without an icon', async () => {
      await createList();

      expect(addButton().classList).toContain('mat-mdc-raised-button');
      expect(icon()).toBeUndefined();
      expect(footer().classList).not.toContain('align-start');
    });

    it.each<[MatButtonType, string]>([
      ['raised', 'mat-mdc-raised-button'],
      ['flat', 'mat-mdc-unelevated-button'],
      ['stroked', 'mat-mdc-outlined-button'],
    ])('takes the %s addButtonType', async (addButtonType, klass) => {
      await createList({ addButtonType, addButtonColor: 'accent' });

      expect(addButton().classList).toContain(klass);
      expect(addButton().classList).toContain('mat-accent');
      expect(addButton().textContent?.trim()).toBe('ADD ITEM');
    });

    it('shows the addButtonIcon beside the label', async () => {
      await createList({ addButtonIcon: 'add' });

      expect(icon()).toBe('add');
      expect(addButton().textContent).toContain('ADD ITEM');
      expect(addButton().getAttribute('aria-label')).toBeNull();
    });

    it('shows only the icon, named by the label, as an icon button', async () => {
      await createList({
        addButtonType: 'icon',
        addButtonIcon: 'add',
        addButtonLabel: 'Add note',
        addButtonColor: 'accent',
      });

      expect(addButton().classList).toContain('mat-mdc-icon-button');
      expect(addButton().classList).toContain('mat-accent');
      expect(addButton().textContent?.trim()).toBe('add');
      expect(addButton().getAttribute('aria-label')).toBe('Add note');
      expect(addButton().type).toBe('button');
    });

    it('is a raised text button when an icon button has no icon', async () => {
      await createList({ addButtonType: 'icon' });

      expect(addButton().classList).toContain('mat-mdc-raised-button');
      expect(addButton().textContent?.trim()).toBe('ADD ITEM');
    });

    it('goes to the start with addButtonAlign', async () => {
      await createList({ addButtonAlign: 'start' });

      expect(footer().classList).toContain('align-start');
    });

    it.each<[MatButtonType, string | undefined]>([
      ['raised', undefined],
      ['flat', 'add'],
      ['stroked', undefined],
      ['icon', 'add'],
      ['icon', undefined],
    ])(
      'adds an item and takes focus after a delete (%s, icon %s)',
      async (addButtonType, addButtonIcon) => {
        await createList({ addButtonType, addButtonIcon });

        addButton().click();
        await fixture.whenStable();
        expect(values()).toHaveLength(4);

        await press('Delete Item 1');
        expect(document.activeElement).toBe(addButton());
      }
    );
  });

  it('opens the last item when the open one is removed by deleteGroup', async () => {
    await createList();
    component.clickEditItem(0);
    await fixture.whenStable();

    component.deleteGroup(0);
    await fixture.whenStable();

    expect(component.selectedIndex()).toBeNull();
    expect(names('.item-header')).toEqual(['Delete Item 2']);
  });
});

describe('FormGroupListComponent edit buttons inside a crispr-form', () => {
  const listConfig: FormGroupListConfig = {
    controlName: 'items',
    controlType: ControlType.GROUP_LIST,
    minListLength: 0,
    displayItemComponent: TestDisplayItemComponent,
    itemConfig: {
      controlName: 'item',
      controlType: ControlType.SUB_GROUP,
      fields: [
        {
          controlName: 'name',
          controlType: ControlType.INPUT,
          label: 'Name',
          validators: [Validators.required],
        },
      ],
    },
  };

  async function createForm() {
    const formFixture = TestBed.createComponent(CrisprFormComponent);
    formFixture.componentRef.setInput('config', {
      showInvalidErrors: true,
      fields: [listConfig],
    });
    // the second item is empty, so the form is invalid and a submit would show the snack bar
    formFixture.componentRef.setInput('value', {
      items: [{ name: 'a' }, { name: '' }],
    });
    // the lazily loaded group list renders a moment after the form
    for (
      let i = 0;
      i < 100 &&
      !formFixture.nativeElement.querySelector('.display-field-container');
      i++
    ) {
      await formFixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    await formFixture.whenStable();
    return formFixture;
  }

  const editButton = (f: ComponentFixture<CrisprFormComponent>) =>
    f.nativeElement.querySelector(
      '.display-field-container button'
    ) as HTMLButtonElement;

  afterEach(() => {
    TestBed.inject(OverlayContainer).ngOnDestroy();
  });

  it('opens the item for editing without submitting the form', async () => {
    const formFixture = await createForm();
    const submitted = jest.fn();
    const invalidSubmit = jest.fn();
    formFixture.componentInstance.submitted.subscribe(submitted);
    formFixture.componentInstance.invalidSubmit.subscribe(invalidSubmit);
    expect(
      formFixture.nativeElement.querySelectorAll('.item-header')
    ).toHaveLength(1);

    editButton(formFixture).click();
    await formFixture.whenStable();

    // the first item is now the one open for editing, the second is shown as text
    expect(
      formFixture.nativeElement
        .querySelector('.item-header .mat-h2')
        .textContent.trim()
    ).toBe('Item 1');
    expect(submitted).not.toHaveBeenCalled();
    expect(invalidSubmit).not.toHaveBeenCalled();
    expect(document.querySelector('mat-snack-bar-container')).toBeNull();
    expect(formFixture.componentInstance.form().touched).toBe(false);
  });

  it('renders the edit buttons as plain buttons, not submit buttons', async () => {
    const formFixture = await createForm();

    expect(editButton(formFixture).type).toBe('button');
  });
});

@Component({
  selector: 'crispr-test-subclass-display-item',
  template: `<span class="item">{{ index }}:{{ value()?.name }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SubclassDisplayItemComponent extends CrisprDisplayFieldComponent {}

@Component({
  selector: 'crispr-test-plain-display-item',
  template: `<span class="item">{{ index }}:{{ value()?.name }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class PlainDisplayItemComponent {
  value = input<{ name: string } | null>();
  index = 0;
}

@Component({
  selector: 'crispr-test-input-index-display-item',
  template: `<span class="item">{{ index() }}:{{ value()?.name }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class InputIndexDisplayItemComponent {
  value = input<{ name: string } | null>();
  index = input<number>();
}

describe.each<[string, Type<unknown>]>([
  ['extends CrisprDisplayFieldComponent', SubclassDisplayItemComponent],
  [
    'is a plain component with a value input and an index property',
    PlainDisplayItemComponent,
  ],
  [
    'is a plain component with value and index inputs',
    InputIndexDisplayItemComponent,
  ],
])(
  'FormGroupListComponent display items, when the displayItemComponent %s',
  (_, displayItemComponent) => {
    let component: FormGroupListComponent;
    let fixture: ComponentFixture<FormGroupListComponent>;

    /** The text of each displayed item, as `index:name`. The directive inserts the item component next to its container. */
    function displayedItems(): string[] {
      return Array.from(fixture.nativeElement.querySelectorAll('.item')).map(
        (el) => (el as HTMLElement).textContent?.trim() ?? ''
      );
    }

    beforeEach(async () => {
      const config: FormGroupListConfig = {
        controlName: 'items',
        controlType: ControlType.GROUP_LIST,
        minListLength: 0,
        displayItemComponent,
        itemConfig: {
          controlName: 'item',
          controlType: ControlType.SUB_GROUP,
          fields: [
            {
              controlName: 'name',
              controlType: ControlType.INPUT,
              label: 'Name',
            },
          ],
        },
      };
      await TestBed.configureTestingModule({
        imports: [FormGroupListComponent],
      }).compileComponents();

      fixture = TestBed.createComponent(FormGroupListComponent);
      component = fixture.componentInstance;
      fixture.componentRef.setInput('config', config);
      fixture.componentRef.setInput(
        'group',
        buildFormGroupFromConfig({ fields: [config] })
      );
      fixture.componentRef.setInput('value', [
        { name: 'a' },
        { name: 'b' },
        { name: 'c' },
      ]);
      await fixture.whenStable();
    });

    it('renders each displayed item with its value and index', () => {
      // the last item is open for editing, the others are displayed
      expect(displayedItems()).toEqual(['0:a', '1:b']);
    });

    it('updates the index of the items after a deleted one', async () => {
      component.clickDelete(0);
      await fixture.whenStable();

      // 'b' moved from index 1 to 0; 'c' is the last item, so it is open for editing
      expect(displayedItems()).toEqual(['0:b']);
    });
  }
);
