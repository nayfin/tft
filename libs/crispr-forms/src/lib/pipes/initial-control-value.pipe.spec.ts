import {
  AutocompleteChiplistFieldConfig,
  ControlType,
  InputFieldConfig,
  HeadingConfig,
} from '../utils';
import { InitialControlValuePipe } from './initial-control-value.pipe';

describe('InitialControlValuePipe', () => {
  const pipe = new InitialControlValuePipe();
  const inputConfig: InputFieldConfig = {
    controlName: 'name',
    controlType: ControlType.INPUT,
    label: 'Name',
  };

  it('create an instance', () => {
    expect(pipe).toBeTruthy();
  });

  it('should return the initial value for the control', () => {
    expect(pipe.transform({ name: 'Ada' }, inputConfig)).toBe('Ada');
  });

  it.each([0, false, ''])(
    'should keep a falsy initial value (%p) instead of replacing it with null',
    (value) => {
      expect(pipe.transform({ name: value }, inputConfig)).toBe(value);
    }
  );

  it('should return null when the initial value has no entry for the control', () => {
    expect(pipe.transform({ other: 'x' }, inputConfig)).toBeNull();
  });

  it('should return null when there is no initial value', () => {
    expect(pipe.transform(null, inputConfig)).toBeNull();
  });

  it('should tell a missing chiplist value (undefined) from a null one', () => {
    const chiplist: AutocompleteChiplistFieldConfig = {
      controlName: 'tags',
      controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
      label: 'Tags',
      options: () => [],
    };
    expect(pipe.transform({ tags: null }, chiplist)).toBeNull();
    expect(pipe.transform({ other: 'x' }, chiplist)).toBeUndefined();
    expect(pipe.transform(null, chiplist)).toBeUndefined();
  });

  it('should return null for a field that is not a control', () => {
    const heading: HeadingConfig = { label: 'A heading' };
    expect(pipe.transform({ name: 'Ada' }, heading)).toBeNull();
  });
});
