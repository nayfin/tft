import {
  ErrorDictionary,
  getErrorMessage,
  lookupErrorMessage,
} from './form-errors';

describe('getErrorMessage', () => {
  it('returns null when errors is null', () => {
    expect(getErrorMessage(null)).toBeNull();
  });

  it('returns null when errors is undefined', () => {
    expect(getErrorMessage(undefined)).toBeNull();
  });

  it('returns null when the errors object is empty', () => {
    expect(getErrorMessage({})).toBeNull();
  });

  it('returns the default message for a known key', () => {
    expect(getErrorMessage({ required: true })).toBe('This field is required');
  });

  it('prefers the caller dictionary over the default message for the same key', () => {
    const dictionary: ErrorDictionary = {
      required: () => 'Please fill this in',
    };
    expect(getErrorMessage({ required: true }, dictionary)).toBe(
      'Please fill this in'
    );
  });

  it('keeps the default messages for keys the caller dictionary does not override', () => {
    const dictionary: ErrorDictionary = {
      required: () => 'Please fill this in',
    };
    expect(getErrorMessage({ email: true }, dictionary)).toBe(
      'Please enter a valid email address'
    );
  });

  it('supports a custom key added by the caller dictionary', () => {
    const dictionary: ErrorDictionary = {
      noSpaces: () => 'Spaces are not allowed',
    };
    expect(getErrorMessage({ noSpaces: true }, dictionary)).toBe(
      'Spaces are not allowed'
    );
  });

  it('uses only the first error when there are several', () => {
    expect(getErrorMessage({ email: true, required: true })).toBe(
      'Please enter a valid email address'
    );
  });

  it('falls back to the default entry when the key is unknown', () => {
    expect(getErrorMessage({ somethingUnknown: true })).toBe(
      'A default error occurred'
    );
  });

  it('falls back to the caller dictionary default entry when the key is unknown', () => {
    const dictionary: ErrorDictionary = { default: () => 'Something is wrong' };
    expect(getErrorMessage({ somethingUnknown: true }, dictionary)).toBe(
      'Something is wrong'
    );
  });

  it('has a default message for the datepicker parse error, which carries the typed text', () => {
    expect(
      getErrorMessage({ matDatepickerParse: { text: 'not a date' } })
    ).toBe('Enter a valid date');
  });

  it('prefers the caller dictionary over the default datepicker parse message', () => {
    const dictionary: ErrorDictionary = {
      matDatepickerParse: () => 'Use the format MM/DD/YYYY',
    };
    expect(
      getErrorMessage({ matDatepickerParse: { text: 'x' } }, dictionary)
    ).toBe('Use the format MM/DD/YYYY');
  });

  it('names the limit in the default datepicker min and max messages', () => {
    const min = new Date(2024, 0, 15);
    const max = new Date(2024, 11, 31);
    expect(
      getErrorMessage({
        matDatepickerMin: { min, actual: new Date(2023, 0, 1) },
      })
    ).toBe(`Enter a date on or after ${min.toLocaleDateString()}`);
    expect(
      getErrorMessage({
        matDatepickerMax: { max, actual: new Date(2025, 0, 1) },
      })
    ).toBe(`Enter a date on or before ${max.toLocaleDateString()}`);
  });

  it('still words the datepicker min and max messages when the limit is not a Date', () => {
    expect(
      getErrorMessage({ matDatepickerMin: { min: 'x', actual: 'y' } })
    ).toBe('Enter a date on or after the allowed date');
    expect(getErrorMessage({ matDatepickerMax: {} })).toBe(
      'Enter a date on or before the allowed date'
    );
  });

  it('has a default message for the datepicker filter error', () => {
    expect(getErrorMessage({ matDatepickerFilter: true })).toBe(
      "That date isn't available"
    );
  });

  it('lists the names in the allowedExtension and someControlIsValid messages', () => {
    expect(
      getErrorMessage({
        allowedExtension: {
          allowedFileExtensions: ['png', 'jpg'],
          actualExtension: 'gif',
        },
      })
    ).toBe(
      'The allowed file extensions are: png, jpg. Actual file extension is gif'
    );
    expect(
      getErrorMessage({ someControlIsValid: { controlNames: ['a', 'b'] } })
    ).toBe('At least one of the the following fields must be valid: a, b');
  });

  it('passes the error value to the message factory', () => {
    expect(
      getErrorMessage({ minlength: { requiredLength: 5, actualLength: 2 } })
    ).toBe('Minimum of 5 characters required, but you entered 2');
  });
});

describe('lookupErrorMessage', () => {
  it('does not merge in the default messages', () => {
    const dictionary: ErrorDictionary = { default: () => 'custom default' };
    expect(lookupErrorMessage({ required: true }, dictionary)).toBe(
      'custom default'
    );
  });

  it('returns null when there are no errors', () => {
    expect(lookupErrorMessage(null, { default: () => 'x' })).toBeNull();
  });
});
