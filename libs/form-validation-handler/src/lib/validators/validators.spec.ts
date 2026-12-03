import { FormControl, FormGroup, Validators } from '@angular/forms';
import { minArrayLength } from './min-array-length';
import { someControlIsValid } from './some-control-is-valid';

describe('someControlIsValid', () => {
  function group(a: string, b: string) {
    return new FormGroup({
      a: new FormControl(a, Validators.required),
      b: new FormControl(b, Validators.required),
    });
  }

  it('passes and clears the controls errors when one control is valid', () => {
    const form = group('x', '');

    expect(someControlIsValid(['a', 'b'])(form)).toBeNull();
    expect(form.get('b')?.errors).toBeNull();
  });

  it('marks every named control when none is valid', () => {
    const form = group('', '');

    expect(someControlIsValid(['a', 'b'])(form)).toEqual({
      controlNames: ['a', 'b'],
    });
    expect(form.get('a')?.errors).toEqual({
      someControlIsValid: { controlNames: ['a', 'b'] },
    });
  });

  it('throws, naming the control, when the group has no control with a given name', () => {
    expect(() => someControlIsValid(['a', 'missing'])(group('x', ''))).toThrow(
      'no control named "missing"'
    );
  });
});

describe('minArrayLength', () => {
  it('passes when the array is long enough', () => {
    expect(minArrayLength(2)(new FormControl(['a', 'b']))).toBeNull();
  });

  it('treats a value that is not an array as empty', () => {
    expect(minArrayLength(1)(new FormControl('a'))).toEqual({
      minArrayLength: { requiredMinArrayLength: 1, actualArrayLength: 0 },
    });
  });
});
