import type { AbstractControl, FormArray, FormGroup } from '@angular/forms';
import type { ImageProcessingState } from '../models';

/** How much a state matters to the aggregate: the highest one wins */
const RANK: Record<ImageProcessingState, number> = {
  idle: 0,
  failed: 1,
  uploading: 2,
  processing: 3,
};

/**
 * The aggregate processing state of the image upload fields in a form.
 *
 * A busy field outranks a failed one, since the form is not settled while something still runs:
 * - `processing` when any image field is processing (compressing) an image
 * - otherwise `uploading` when any image field is uploading an image
 * - otherwise `failed` when any image field failed to process or upload its image
 * - otherwise `idle`, which is also the answer for a form without image fields
 *
 * The control tree is walked (sub-groups and group list items included), looking for the `imageProcessing`,
 * `imageUploading` and `imageProcessingFailed` errors that an image field puts on its control. They are found
 * anywhere in a control's errors, not only as the first key. Disabled controls and groups are skipped.
 *
 * Pure: it only reads the controls.
 * @param control the form group (or any control) to look in
 */
export function getProcessingState(
  control: AbstractControl
): ImageProcessingState {
  if (control.disabled) {
    return 'idle';
  }
  let state: ImageProcessingState = 'idle';
  const errors = control.errors;
  if (errors) {
    if ('imageProcessing' in errors) {
      return 'processing';
    }
    if ('imageUploading' in errors) {
      state = 'uploading';
    } else if ('imageProcessingFailed' in errors) {
      state = 'failed';
    }
  }
  for (const child of children(control)) {
    const childState = getProcessingState(child);
    if (RANK[childState] > RANK[state]) {
      state = childState;
    }
    if (state === 'processing') {
      return state;
    }
  }
  return state;
}

function children(control: AbstractControl): AbstractControl[] {
  if ('controls' in control) {
    const { controls } = control as FormGroup | FormArray;
    return Array.isArray(controls) ? controls : Object.values(controls);
  }
  return [];
}
