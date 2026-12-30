import { Validators } from '@angular/forms';
import { ControlType, FormConfig } from '@tft/crispr-forms/utils';
import { GroupListItemComponent } from './group-list-item.component';

export const groupListFormConfig: FormConfig = {
  fields: [
    {
      controlType: ControlType.GROUP_LIST,
      controlName: 'list',
      addButtonLabel: 'ADD ITEM',
      itemConfig: {
        controlType: ControlType.SUB_GROUP,
        controlName: 'item',
        fields: [
          {
            controlType: ControlType.INPUT,
            controlName: 'description',
            label: 'Description',
          },
          {
            controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
            controlName: 'species',
            label: 'Species',
            options: (_group, searchTerm) =>
              [
                { label: 'Kale', value: { id: 'kale' } },
                { label: 'Basil', value: { id: 'basil' } },
                { label: 'Tomato', value: { id: 'tomato' } },
              ].filter((o) =>
                o.label.toLowerCase().includes((searchTerm ?? '').toLowerCase())
              ),
            validators: [Validators.required],
          },
        ],
      },
    },
    {
      controlType: ControlType.BUTTON,
      label: 'Submit',
      buttonType: 'flat',
    },
  ],
};

export const groupListInitialValue = {
  list: [
    {
      description: 'x',
      species: [{ label: 'Kale', value: { id: 'kale' } }],
    },
  ],
};

const plantOptions = (names: string[], searchTerm?: string) =>
  names
    .map((name) => ({ label: name, value: name }))
    .filter((option) =>
      option.label.toLowerCase().includes((searchTerm ?? '').toLowerCase())
    );

export const onDemandGroupListFormConfig: FormConfig = {
  fields: [
    {
      controlType: ControlType.GROUP_LIST,
      controlName: 'notes',
      heading: { label: 'Notes' },
      itemEditing: 'onDemand',
      displayItemComponent: GroupListItemComponent,
      itemLabelBuilder: (index) => `Note ${index + 1}`,
      minListLength: 0,
      addButtonLabel: 'Add note',
      addButtonType: 'stroked',
      addButtonIcon: 'add',
      addButtonAlign: 'start',
      itemConfig: {
        controlType: ControlType.SUB_GROUP,
        controlName: 'note',
        fields: [
          {
            controlType: ControlType.INPUT,
            controlName: 'title',
            label: 'Title',
            updateOn: 'blur',
            validators: [Validators.required],
          },
          {
            controlType: ControlType.TEXTAREA,
            controlName: 'body',
            label: 'Body',
          },
        ],
      },
    },
    {
      controlType: ControlType.GROUP_LIST,
      controlName: 'plants',
      heading: { label: 'Plants' },
      itemEditing: 'onDemand',
      displayItemComponent: GroupListItemComponent,
      itemLabelBuilder: (index) => `Plant ${index + 1}`,
      minListLength: 0,
      addButtonLabel: 'Add plant',
      itemConfig: {
        controlType: ControlType.SUB_GROUP,
        controlName: 'plant',
        fields: [
          {
            controlType: ControlType.AUTOCOMPLETE,
            controlName: 'name',
            label: 'Name',
            options: (_group, searchTerm) =>
              plantOptions(['Kale', 'Basil', 'Tomato'], searchTerm),
          },
          {
            controlType: ControlType.INPUT,
            controlName: 'bed',
            label: 'Bed',
          },
        ],
      },
    },
    {
      controlType: ControlType.GROUP_LIST,
      controlName: 'tags',
      heading: { label: 'Tags' },
      itemEditing: 'onDemand',
      displayItemComponent: GroupListItemComponent,
      itemLabelBuilder: (index) => `Tag set ${index + 1}`,
      minListLength: 0,
      addButtonLabel: 'Add tag set',
      addButtonType: 'icon',
      addButtonIcon: 'add',
      itemConfig: {
        controlType: ControlType.SUB_GROUP,
        controlName: 'tagSet',
        fields: [
          {
            controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
            controlName: 'tags',
            label: 'Tags',
            options: (_group, searchTerm) =>
              plantOptions(['Annual', 'Perennial', 'Herb'], searchTerm),
          },
        ],
      },
    },
    {
      controlType: ControlType.BUTTON,
      label: 'Submit',
      buttonType: 'flat',
    },
  ],
};

export const onDemandGroupListInitialValue = {
  notes: [
    { title: 'Water the kale', body: 'Twice a week' },
    { title: 'Order seeds', body: '' },
  ],
  plants: [{ name: { label: 'Kale', value: 'Kale' }, bed: 'North' }],
  tags: [{ tags: [{ label: 'Herb', value: 'Herb' }] }],
};
