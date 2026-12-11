import type { ValidationErrors } from '@angular/forms';

/**
 * Interface for the error dictionary
 */
interface ErrorDictionary<T = string> {
  [key: string]: ErrorFactory<T>;
}

/**
 * Interface for individual errors in error dictionary.
 * Optionally takes an object as an argument from the thrown validation error,
 * which it can use to build more informative error messages
 */
type ErrorFactory<T = string> = (errorObject: { [key: string]: T }) => string;

/** Formats a datepicker error's date for a message, and falls back to a generic phrase for any other value */
function formatDate(value: unknown): string {
  return value instanceof Date && !isNaN(value.getTime())
    ? value.toLocaleDateString()
    : 'the allowed date';
}

/** Lists the names in an error's array value. The default dictionary's values are typed `string | string[]`, so a plain string is shown as it is */
function formatList(value: string | string[]): string {
  return Array.isArray(value) ? value.join(', ') : value;
}

/**
 * Dictionary of the default errors used by the control-errors directive to map
 * validator key to error message
 */
export const defaultErrors: ErrorDictionary<string | string[]> = {
  default: () => `A default error occurred`,
  required: () => `This field is required`,
  // the 'requiredTrue' error won't called unless using a custom validator
  // the @angular/forms team rejected our proposal to rename key in error object
  requiredTrue: () => `The conditions must be accepted`,
  email: () => `Please enter a valid email address`,
  // set by the Material datepicker input when the typed text can't be parsed as a date
  matDatepickerParse: () => `Enter a valid date`,
  // the datepicker's min/max errors carry the limit and the typed date, as dates (or the adapter's date type)
  matDatepickerMin: ({ min }) => `Enter a date on or after ${formatDate(min)}`,
  matDatepickerMax: ({ max }) => `Enter a date on or before ${formatDate(max)}`,
  matDatepickerFilter: () => `That date isn't available`,
  minlength: ({ requiredLength, actualLength }) =>
    `Minimum of ${requiredLength} characters required, but you entered ${actualLength}`,
  maxlength: ({ requiredLength, actualLength }) =>
    `Maximum of ${requiredLength} characters allowed, but you entered ${actualLength}`,
  min: ({ min, actual }) =>
    `The minimum allowed value is ${min}, actual value is ${actual}`,
  max: ({ max, actual }) =>
    `The maximum allowed value is ${max}, actual value is ${actual}`,
  pattern: ({ requiredPattern, actualValue }) =>
    `${actualValue} fails to match pattern ${requiredPattern}`,
  maxFileSize: ({ actualFileSize, maxFileSize }) =>
    `The maximum allowed file size is ${maxFileSize} MB, actual file size is ${actualFileSize} MB`,
  allowedExtension: ({ allowedFileExtensions, actualExtension }) =>
    `The allowed file extensions are: ${formatList(
      allowedFileExtensions
    )}. Actual file extension is ${actualExtension}`,
  imageProcessing: () => `Please wait while the image is processed`,
  imageUploading: () => `Please wait while the image uploads`,
  imageProcessingFailed: ({ message }) =>
    `${
      message ||
      'The image could not be processed. Please try a different image.'
    }`,
  someControlIsValid: ({ controlNames }) =>
    `At least one of the the following fields must be valid: ${formatList(
      controlNames
    )}`,
  minArrayLength: ({ requiredMinArrayLength, actualArrayLength }) => {
    return `You need at least ${requiredMinArrayLength} item${
      +requiredMinArrayLength > 1 ? 's' : ''
    }, but you've only selected ${actualArrayLength}`;
  },
};

/**
 * Looks up the message for the first error in `controlErrors` in a COMPLETE dictionary (no defaults are merged in).
 * Falls back to the dictionary's `default` entry when the key is unknown.
 * @internal used by the control-errors directive, which lets consumers replace the whole dictionary
 */
export function lookupErrorMessage(
  controlErrors: ValidationErrors | null | undefined,
  dictionary: ErrorDictionary
): string | null {
  if (!controlErrors) {
    return null;
  }
  const firstKey = Object.keys(controlErrors)[0];
  if (firstKey === undefined) {
    return null;
  }
  const getError = dictionary[firstKey] || dictionary['default'];
  return getError(controlErrors[firstKey]);
}

/**
 * Builds the error message for a control's errors, the same way the control-errors directive does.
 * Uses the first error only. The caller's `dictionary` wins over the library's default messages.
 * @returns the message, or null when there are no errors
 */
export function getErrorMessage(
  controlErrors: ValidationErrors | null | undefined,
  dictionary?: ErrorDictionary
): string | null {
  return lookupErrorMessage(controlErrors, { ...defaultErrors, ...dictionary });
}

/**
 * We export the interfaces so end users can easily strongly type their own custom error dictionary
 */
export type { ErrorDictionary, ErrorFactory };
