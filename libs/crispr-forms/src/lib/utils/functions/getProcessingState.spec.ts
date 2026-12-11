import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { getProcessingState } from './getProcessingState';
import { getControl } from '../../../test-helpers';

const processing = { imageProcessing: true };
const uploading = { imageUploading: true };
const failed = { imageProcessingFailed: { message: 'x' } };

/** A control that holds the given errors, whatever its validators say */
const controlWith = (errors: Record<string, unknown> | null) => {
  const control = new FormControl(null);
  control.setErrors(errors);
  return control;
};

describe('getProcessingState', () => {
  it('is idle when nothing has an error', () => {
    const group = new FormGroup({ a: controlWith(null) });

    expect(getProcessingState(group)).toBe('idle');
  });

  it('is idle for a group without controls', () => {
    expect(getProcessingState(new FormGroup({}))).toBe('idle');
  });

  it('is processing when a field is processing', () => {
    const group = new FormGroup({
      a: controlWith(null),
      b: controlWith(processing),
    });

    expect(getProcessingState(group)).toBe('processing');
  });

  it('is failed when a field failed', () => {
    const group = new FormGroup({ a: controlWith(failed) });

    expect(getProcessingState(group)).toBe('failed');
  });

  it('is uploading when a field is uploading', () => {
    const group = new FormGroup({
      a: controlWith(null),
      b: controlWith(uploading),
    });

    expect(getProcessingState(group)).toBe('uploading');
  });

  it('is processing when one field is processing and another failed', () => {
    const group = new FormGroup({
      a: controlWith(failed),
      b: controlWith(processing),
    });

    expect(getProcessingState(group)).toBe('processing');
  });

  describe('precedence: processing, then uploading, then failed, then idle', () => {
    it('is processing when one field is processing, whatever the others do', () => {
      const group = new FormGroup({
        a: controlWith(failed),
        b: controlWith(uploading),
        c: controlWith(processing),
        d: controlWith(null),
      });

      expect(getProcessingState(group)).toBe('processing');
    });

    it('is processing when the processing field is in a nested group and another failed', () => {
      const group = new FormGroup({
        a: controlWith(failed),
        nested: new FormGroup({ b: controlWith(processing) }),
      });

      expect(getProcessingState(group)).toBe('processing');
    });

    it('is uploading when one field is uploading and another failed', () => {
      const group = new FormGroup({
        a: controlWith(failed),
        b: controlWith(uploading),
      });

      expect(getProcessingState(group)).toBe('uploading');
      expect(
        getProcessingState(
          new FormGroup({
            a: controlWith(uploading),
            b: controlWith(failed),
          })
        )
      ).toBe('uploading');
    });

    it('is processing when one field is processing and another is uploading', () => {
      const group = new FormGroup({
        a: controlWith(uploading),
        b: controlWith(processing),
      });

      expect(getProcessingState(group)).toBe('processing');
    });

    it('is failed when a field failed and the rest are idle', () => {
      const group = new FormGroup({
        a: controlWith(null),
        b: controlWith(failed),
        c: controlWith({ required: true }),
      });

      expect(getProcessingState(group)).toBe('failed');
    });

    it('is uploading when fields upload and the rest are idle', () => {
      const group = new FormGroup({
        a: controlWith(uploading),
        b: controlWith(uploading),
        c: controlWith({ required: true }),
      });

      expect(getProcessingState(group)).toBe('uploading');
    });
  });

  it('finds the uploading error when it is not the first key', () => {
    const group = new FormGroup({
      a: controlWith({ required: true, imageUploading: true }),
    });

    expect(getProcessingState(group)).toBe('uploading');
  });

  it('finds an uploading field in a nested sub-group and in a group list item', () => {
    const group = new FormGroup({
      address: new FormGroup({ photo: controlWith(uploading) }),
      photos: new FormArray([new FormGroup({ image: controlWith(uploading) })]),
    });

    expect(getProcessingState(group)).toBe('uploading');
    expect(getProcessingState(getControl(group, 'photos'))).toBe('uploading');
  });

  it('skips a disabled control that is uploading', () => {
    const disabled = controlWith(null);
    disabled.disable();
    disabled.setErrors(uploading);

    expect(getProcessingState(new FormGroup({ a: disabled }))).toBe('idle');
  });

  it('finds the processing error when it is not the first key', () => {
    const group = new FormGroup({
      a: controlWith({ required: true, imageProcessing: true }),
    });

    expect(getProcessingState(group)).toBe('processing');
  });

  it('finds the failed error when it is not the first key', () => {
    const group = new FormGroup({
      a: controlWith({
        required: true,
        imageProcessingFailed: { message: 'x' },
      }),
    });

    expect(getProcessingState(group)).toBe('failed');
  });

  it('ignores unrelated errors', () => {
    const group = new FormGroup({
      a: controlWith({ required: true }),
      b: controlWith({ custom: true }),
    });

    expect(getProcessingState(group)).toBe('idle');
  });

  it('finds a field in a nested sub-group', () => {
    const group = new FormGroup({
      address: new FormGroup({
        photo: new FormGroup({ image: controlWith(processing) }),
      }),
    });

    expect(getProcessingState(group)).toBe('processing');
  });

  it('finds a field in a group list item', () => {
    const group = new FormGroup({
      photos: new FormArray([
        new FormGroup({ image: controlWith(null) }),
        new FormGroup({ image: controlWith(failed) }),
      ]),
    });

    expect(getProcessingState(group)).toBe('failed');
  });

  it('reads a single control too', () => {
    expect(getProcessingState(controlWith(processing))).toBe('processing');
  });

  it('skips a disabled control', () => {
    const disabled = controlWith(null);
    disabled.disable();
    // errors can still be set by hand on a disabled control
    disabled.setErrors(processing);
    const group = new FormGroup({ a: disabled, b: controlWith(null) });

    expect(getProcessingState(group)).toBe('idle');
  });

  it('skips a disabled group', () => {
    const group = new FormGroup({
      other: controlWith(null),
      address: new FormGroup({ image: controlWith(null) }),
    });
    getControl(group, 'address').disable();
    getControl(group, 'address.image').setErrors(failed);

    expect(getProcessingState(group)).toBe('idle');
  });
});
