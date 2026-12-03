import { AbstractControl, ValidatorFn } from '@angular/forms';

export function someControlIsValid(controlNames: string[]): ValidatorFn {
  return (formGroup: AbstractControl) => {
    const controls = controlNames.map((controlName) => {
      const control = formGroup.get(controlName);
      // a missing control has always made this validator throw; say which one is missing
      if (!control) {
        throw new Error(
          `someControlIsValid: the form group has no control named "${controlName}"`
        );
      }
      return control;
    });
    const someControlIsValid = controls.some((control) => control.valid);
    if (someControlIsValid) {
      controls.forEach((control) => {
        // mark all controls as valid
        control.setErrors(null);
      });
      return null;
    }
    controls.forEach((control) =>
      control.setErrors({ someControlIsValid: { controlNames } })
    );
    return { controlNames };
  };
}
