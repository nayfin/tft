import { ChangeDetectionStrategy, Component, OnInit, input, signal, viewChild } from '@angular/core';
import { FormConfig, ControlType, SelectOption, CrisprFormComponent, InvalidField } from '@tft/crispr-forms';
import { Validators, FormGroup } from '@angular/forms';
import { BehaviorSubject, of } from 'rxjs';
import { map, delay } from 'rxjs/operators';
import { CommonModule, AsyncPipe } from '@angular/common';
import { MatCard, MatCardHeader, MatCardTitle, MatCardContent, MatCardActions } from '@angular/material/card';
import { MatButtonToggleGroup, MatButtonToggle } from '@angular/material/button-toggle';
import { MatButton } from '@angular/material/button';

interface GroupListItem {
  autocompleteChiplistObservable?: string[];
  subField?: string;
  secondSubField?: string;
}


@Component({
    selector: 'doc-display-item',
    template: `<div>
      Step {{index + 1}}
      @if (value()?.autocompleteChiplistObservable?.length) {
        <div>
          autocompleteChiplistObservable: {{value().autocompleteChiplistObservable | json}}
        </div>
      }
      @if (value()?.subField) {
        <div>
          subField: {{value().subField}}
        </div>
      }
      @if (value()?.secondSubField) {
        <div>
          secondSubField: {{value().secondSubField}}
        </div>
      }
    </div>`,
    styleUrls: ['./overview.component.scss'],
    imports: [CommonModule],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class DisplayItemComponent {
  value = input<GroupListItem>();
  index: number;
}

@Component({
    selector: 'doc-overview',
    templateUrl: './overview.component.html',
    styleUrls: ['./overview.component.scss'],
    imports: [MatCard, MatCardHeader, MatCardTitle, MatCardContent, MatButtonToggleGroup, MatButtonToggle, CrisprFormComponent, MatCardActions, MatButton, AsyncPipe]
})
export class OverviewComponent implements OnInit{

  valueSubject = new BehaviorSubject({
    inputField: 'Hello',
    subGroup: {
      subField: 'Initial Value in sub group',
    },
    groupList: [
      {
        autocompleteChiplistObservable: ['a', 'b' ],
        subField: 'david',
      },
      {
        autocompleteChiplistObservable: [ 'o' ],
        secondSubField: 'bowie'
      },
    ],
    textInput: 'I am an initial value for this field',
    disabler: true,
    disabledText: 'Some initial value on disabled field',
    selectField: 'b',
    selectFieldPromise: 'blue',
    autocompleteObservable: 'b',
    autocompleteChiplistObservable: ['a', 'b', 'o' ],
    datepickerField : new Date('4/18/2019'),
    slider: 66
  });

  value$ = this.valueSubject.pipe(
    map(unmappedValue => {
      // Since we are feeding the submitted values back into the form value we need to map the labels back onto the autocomplete fields
      return {
        ...unmappedValue,
        autocompleteObservable: { value: unmappedValue.autocompleteObservable, label: unmappedValue.autocompleteObservable},
        autocompleteChiplistObservable: unmappedValue.autocompleteChiplistObservable.map(el => ({label: el, value: el })),
        groupList:unmappedValue.groupList.map(el => ({...el, autocompleteChiplistObservable: el.autocompleteChiplistObservable.map(chip => ({label: chip, value: chip }))}))
      }
    }),
    delay(101)
  );

  readonly densityOptions = [0, -1, -2, -3, -4, -5] as const;
  density: 0 | -1 | -2 | -3 | -4 | -5 = 0;

  setDensity(density: 0 | -1 | -2 | -3 | -4 | -5) {
    this.density = density;
    this.config = { ...this.config, density };
  }

  config: FormConfig = {
    autoComplete: 'off',
    showInvalidErrors: true,
    errorDictionary: {
      required: () => {
        return `I am a custom error message on a required field`
      },
    },
    validators: [Validators.required],
    fields: [
      {
        controlType: ControlType.MAP,
        controlName: 'map',
        label: 'Google Map',
        center: {
          lat: 38.8809704,
          lng: -90.73427339999999
        }
      },
      {
        controlType: ControlType.INPUT,
        inputType: 'text',
        controlName: 'inputField',
        label: 'First Name',
        placeholder: 'Bill Murray',
        validators: [Validators.required],
        appearance: 'outline',
        hint: 'Type in here this is a really really really really really really really really really really really long hint'
      },
      {
        controlType: ControlType.RADIO,
        controlName: 'radioField',
        label: 'Radio Field',
        validators: [Validators.required],
        options: () => {
          return [
            {
              label: 'Option A',
              value: 'a'
            },
            {
              label: 'Option B',
              value: 'b'
            }
          ]
        }
      },
      {
        controlType: ControlType.GROUP_LIST,
        heading: {
          label: 'Group List'
        },
        displayItemComponent: DisplayItemComponent,
        controlName: 'groupList',
        minListLength: 0,
        itemLabelBuilder: ( index: number ) => `Step ${index + 1}`,
        itemConfig: {
          heading: { label: 'Sub Group'},
          controlType: ControlType.SUB_GROUP,
          controlName: 'subGroup',
          fields: [
            {
              controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
              label: 'This autocomplete chiplist field uses an observable to resolve options',
              controlName: 'autocompleteChiplistObservable',
              placeholder: 'I am a placeholder in a autocomplete field',
              info: {
                content: 'I am an info tooltip on an autocomplete field',
                tooltipPosition: 'left',
                iconName: 'delete'
              },
              fieldSuffix: '$',
              typeDebounceTime: 0,
              validators: [Validators.required],
              options: (_group, searchTerm) => {
                // console.log({searchTerm, _group})
                return of([
                  {label: 'good', value: 'good'},
                  {label: 'evil', value: 'evil'},
                ]).pipe(map(options => options.filter(option => option.label.toLowerCase().includes(searchTerm) )))
              },
              hint: 'Autocomplete Chiplist hint'
            },
            {
              // a basic input field in the form with the following configuration
              controlType: ControlType.INPUT,
              appearance: 'fill',
              inputType: 'text',
              controlName: 'subField',
              label: 'First Name',
              placeholder: 'BB',
              validators: [Validators.required],

            },
            {
              controlType: ControlType.INPUT,
              controlName: 'secondSubField',
              appearance: 'fill',
              label: 'Last Name',
              placeholder: 'King',
              validators: [Validators.required],
            },
          ]
        }
      },
      {
        heading: {
          label: 'Heading for text input',
          info: { content: 'some info'}
        },
        controlName: 'textInput',
        controlType: ControlType.INPUT,
        label: 'I am a label on a text input',
        placeholder: 'I am a placeholder in a text input',
        info: {
          content: 'Type in this field to enable the field below',
          tooltipPosition: 'left',
          iconName: 'delete'
        },
        // you can pass custom validators in here too.
        validators: [Validators.required, Validators.minLength(5)],
      },
      {
        controlType: ControlType.SUB_GROUP,
        controlName: 'subGroup',
        heading: {
          label: 'SubGroup Label'
        },
        fields: [
          // configuration will create an input field in the form with the following configuration
          {
            controlType: ControlType.INPUT,
            inputType: 'text',
            controlName: 'subField',
            label: 'First Name',
            placeholder: 'Wyatt',
            validators: [Validators.required]
          },
          {
            controlType: ControlType.INPUT,
            controlName: 'secondSubField',
            label: 'Last Name',
            placeholder: 'Earp'
          },
        ]
      },
      {
        controlType: ControlType.CHECKBOX,
        controlName: 'disabler',
        label: 'Check to disable the below input',
        color: 'primary',
        labelPosition: 'after',
        inline: true,
        info: {
          content: 'I am a tooltip on a checkbox'
        }
      },
      {
        controlType: ControlType.INPUT,
        label: 'I am dynamically disabled text input',
        controlName: 'disabledText',
        inputType: 'text',
        validators: [Validators.required, Validators.min(5)],
        info: {
          content: 'Type something into above input to enable',
          tooltipPosition: 'left'
        },
        appearance: 'outline',
        hideDisabled: true,
        disabledCallback: (form) => {
          // have access to the form here so we can hook into the valueChanges on the text input above
          // to dynamically enable/disable this field
          return form.get('disabler').valueChanges
        }
      },
      {
        controlType: ControlType.TEXTAREA,
        label: 'I am a label to a textarea input',
        controlName: 'textareaInput',
        placeholder: 'I am a placeholder in a textarea input',
        rows: 3,
        classes: [],
        info: {
          content: 'I am an info tooltip on a textarea field',
          tooltipPosition: 'left'
        },
        appearance: 'outline',
        color: 'accent',
        validators: [Validators.required],
        hint: 'Textarea hint'
      },
      {
        controlType: ControlType.SELECT,
        label: 'I am a label to a select field with an array of options',
        controlName: 'selectField',
        classes: [],
        options: [
          {label: 'option a', value: 'a', info: {content: 'Some info about the option'}, imageUrl: 'https://firebasestorage.googleapis.com/v0/b/abigharvest-dev.appspot.com/o/icons%2Fapp%2Fa-big-harvest.svg?alt=media&token=3d1956e4-0447-4dc1-84d1-15163749ed89'},
          {label: 'option b', value: 'b'},
          {label: 'option c', value: 'c'},
        ],
        info: {
          content: 'I am an info tooltip on a select field',
          tooltipPosition: 'above',
          iconName: 'delete'
        },
        hint: 'Select hint'

      },
      {
        controlType: ControlType.SELECT,
        label: 'This select field uses an observable to resolve options',
        controlName: 'selectFieldObservable',
        classes: [],
        options: of([
          {label: 'good', value: 'a', info: {content: 'some info about the option'}},
          {label: 'evil', value: 'b'},
        ])
      },
      {
        controlType: ControlType.SELECT,
        label: 'This select field uses a promise to resolve options',
        controlName: 'selectFieldPromise',
        classes: [],
        options: (): Promise<SelectOption[]> => {
          return new Promise( (resolve, reject) => {
            // make an http request here
            setTimeout( () => {
              resolve([
                {label: 'BLUE',     value: 'blue' } ,
                {label: 'DR. DOG',  value: 'dr. dog'  },
                {label: 'GOLD',     value: 'gold' }
              ]);
            }, 5000);
          });
        },
        info: {
          content: 'This select field gets its options from a function that returns a promise of select options',
        },
        appearance: 'outline',
        color: 'accent',
        hint: 'Select Field hint'
      },
      {
        controlType: ControlType.BUTTON_GROUP,
        controlName: 'sunExposure',
        label: 'Sun exposure',
        columns: 2,
        hint: 'Pick the sun exposure your roof receives',
        appearance: 'fill',
        options: [
          { label: 'Full Sun', value: 'fullSun', icon: 'sunny' },
          {
            label: 'Partial Sun',
            value: 'partialSun',
            icon: 'partly_cloudy_day',
          },
          { label: 'Dappled', value: 'dappled', icon: 'filter_drama' },
          { label: 'Full Shade', value: 'fullShade', icon: 'cloud' },
        ],
      },
      {
        controlType: ControlType.BUTTON_GROUP,
        controlName: 'soilTypes',
        label: 'Soil types',
        hint: 'Pick one or more. The first one you pick is the primary soil.',
        multiple: true,
        appearance: 'fill',
        columns: 2,
        options:  [
            { label: 'Loamy', value: 'loamy', icon: 'cloud' },
            { label: 'Sandy', value: 'sandy' },
            { label: 'Clay', value: 'clay' },
            { label: 'Silty', value: 'silty' },
          ]
      },
      {
        controlType: ControlType.AUTOCOMPLETE,
        label: 'This autocomplete field uses an observable to resolve options',
        controlName: 'autocompleteObservable',
        placeholder: 'I am a placeholder in a autocomplete field',
        info: {
          content: 'I am an info tooltip on an autocomplete field',
          tooltipPosition: 'left',
          iconName: 'delete'
        },
        fieldSuffix: 'meters',
        options: () => of([
          {label: 'good', value: 'a'},
          {label: 'evil', value: 'b'},
        ]),
        validators: [Validators.required],
        hint: 'Autocomplete hint'
      },
      {
        controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
        label: 'This autocomplete chiplist field uses an observable to resolve options',
        controlName: 'autocompleteChiplistObservable',
        placeholder: 'I am a placeholder in a autocomplete field',
        info: {
          content: 'I am an info tooltip on an autocomplete field',
          tooltipPosition: 'left',
          iconName: 'delete'
        },
        fieldSuffix: '$',
        // validators: [Validators.required],
        typeDebounceTime: 0,
        validators: [Validators.required],
        options: (_group, searchTerm) => {
          // console.log({searchTerm, _group})
          return of([
            {label: 'good', value: 'good'},
            {label: 'evil', value: 'evil'},
          ]).pipe(map(options => options.filter(option => option.label.toLowerCase().includes(searchTerm) )))
        },
        hint: 'Autocomplete Chiplist hint'
      },
      {
        controlType: ControlType.HEADING,
        label: 'I am a heading',
        info: {
          content: 'I am an info tooltip on a heading',
          tooltipPosition: 'right'
        },
        classes: ['mat-h2']
      },
      {
        controlType: ControlType.DATEPICKER,
        controlName: 'datepickerField',
        touchUi: true,
        startView: 'month',
        startAt: new Date('Apr 12, 2019'),
        datepickerFilter: (date: Date) => {
          if (date) {
            const day = date.getDay(); // date.day();
            return [2,4,6].includes(day);
          }
        },
        min: new Date('Apr 5 2019'),
        max: new Date('Apr 23 2019'),
        label: 'I am a label for a datepicker field',
        hint: 'A datepicker hint'
      },
      {
        controlType: ControlType.DIVIDER
      },
      {
        controlType: ControlType.SLIDER,
        controlName: 'slider',
        label: 'I am a label on a slider',
        color: 'primary',
        info: {
          content: 'I am a tooltip on a slider'
        },
        discrete: true,
        min: 2,
        max: 88
      },
      {
        controlType: ControlType.BUTTON,
        disabledOnInvalidForm: false,
        buttonType: 'flat',
        label: 'I AM A SUBMIT BUTTON',
        color: 'primary',
        icon: 'info',
        classes: []
      }
    ]
  }

  readonly crisprForm = viewChild<CrisprFormComponent>('crisprForm');

  /** The fields the form reported with its last invalid submit, null until there has been one. */
  readonly lastInvalidSubmit = signal<InvalidField[] | null>(null);

  ngOnInit(): void {
    const currentFormValue = this.valueSubject.getValue()
    // this.valueSubject.next(currentFormValue);
  }

  handleSubmit(form: FormGroup) {
    const rawValue = form.getRawValue();
    console.log({rawValue})
    this.valueSubject.next(rawValue);
  }

  handleInvalidSubmit(invalidFields: InvalidField[]) {
    this.lastInvalidSubmit.set(invalidFields);
  }

  handleValueChanges(value: any) {
    // console.log({valueChanges: value})
  }
  handleStatusChanges(status: any) {
    // console.log({statusChanges: status})
  }

  triggerSubmitFromOutsideForm() {
    this.crisprForm().triggerSubmit();
  }
}
