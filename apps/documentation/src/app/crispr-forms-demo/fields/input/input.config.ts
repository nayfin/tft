import { ControlType, FormConfig } from '@tft/crispr-forms/utils';
import { Validators } from '@angular/forms';

export const inputFormConfig: FormConfig = {
  autoComplete: 'off',
  // A long required message, to show that an error that wraps pushes the next field down
  errorDictionary: {
    required: () =>
      'This field is required. A long error message wraps onto more lines on a narrow screen, ' +
      'and the field grows to fit it, so it never runs under the field below.',
  },
  density: -2,
  fields: [
    {
      controlType: ControlType.INPUT,
      label: 'Text Input Field',
      inputType: 'text',
      controlName: 'textInput',
    },
    {
      controlType: ControlType.INPUT,
      label: 'Number Input Field',
      inputType: 'number',
      controlName: 'numberInput',
      valueAsNumber: true,
      info: {
        content: 'Some info',
      },
      fieldSuffix: 'days',
      min: 0,
      max: 4,
      validators: [Validators.min(0), Validators.max(4)],
    },
    {
      controlType: ControlType.INPUT,
      label: 'Telephone Input Field',
      inputType: 'tel',
      controlName: 'telephoneInput',
    },
    {
      controlType: ControlType.INPUT,
      label: 'Email Input Field',
      inputType: 'email',
      controlName: 'emailInput',
    },
    {
      controlType: ControlType.INPUT,
      label: 'Password Input Field',
      inputType: 'password',
      controlName: 'passwordInput',
    },
    {
      controlType: ControlType.INPUT,
      label: 'Input With Hint',
      inputType: 'text',
      controlName: 'shortHintInput',
      hint: 'A one-line hint',
    },
    {
      controlType: ControlType.INPUT,
      label: 'Input With Long Hint',
      inputType: 'text',
      controlName: 'longHintInput',
      hint:
        'A long hint wraps onto more lines on a narrow screen. The field grows to fit it, ' +
        'so the hint never runs under the field below. Fields with a one-line hint keep their usual height.',
    },
    {
      controlType: ControlType.INPUT,
      label: 'Required Input Field',
      inputType: 'text',
      controlName: 'requiredInput',
      validators: [Validators.required],
    },
    {
      controlType: ControlType.INPUT,
      label: 'Date Input Field',
      inputType: 'date',
      controlName: 'dateInput',
    },
    {
      controlType: ControlType.BUTTON,
      buttonType: 'raised',
      label: 'BUTTON',
    },
  ],
};
