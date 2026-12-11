import { Validators } from '@angular/forms';
import { ControlType, FormConfig } from '@tft/crispr-forms/utils';

/**
 * An inline field with no placeholder, a visible label and a required validator: submit it empty to see the error.
 * Shared with the e2e specs, which run `testForm` on it.
 */
export const inlineRequiredImageConfig: FormConfig = {
  fields: [
    {
      controlType: ControlType.IMAGE_UPLOAD,
      controlName: 'inlineRequired',
      label: 'Photo ID',
      variant: 'inline',
      showLabel: true,
      aspectRatio: 2,
      hint: 'A photo of your ID card',
      acceptedTypes: 'image/*',
      validators: [Validators.required],
    },
    {
      controlType: ControlType.BUTTON,
      label: 'SUBMIT',
    },
  ],
};
