# Changelog

## 21.5.0

### Fixed
- Control errors are announced by screen readers. `ControlErrorComponent`'s host is now a polite live region (`aria-live="polite"` and `aria-atomic="true"`, not `role="alert"`, so a routine validation error does not interrupt), and `ControlErrorsDirective` puts it in the page, empty, when the control attaches instead of when the first error appears. A live region that is inserted together with its text is often not announced; this one is already in the page when its text is set, and when it is replaced or cleared.

### Changed (may need code updates)
- `ControlErrorsDirective` creates its `ControlErrorComponent` when it attaches (in `ngOnInit`) and removes it when the directive is destroyed, so a `<tft-control-error>` host element, empty until there is an error, is in the page for the whole life of every control. The `<p class="tft-control-error">` inside it still only exists while there is a message, and an empty host is taken out of the layout without leaving the accessibility tree: it has the class `tft-control-error-empty`, which makes it absolutely positioned (so it is not a flex or grid item and adds no gap, also in a `display: flex; gap` row of controls) and visually hidden (1px, clipped), and not `display: none`, `visibility: hidden` or `display: contents`, which would stop it being a live region. Layouts and selectors for the paragraph (`p.tft-control-error`) are unchanged. Code that counted or looked for `tft-control-error` elements to tell whether a control has an error should look for the paragraph or its text instead. `setError` no longer creates the component: it only sets the text, and does nothing before the directive's `ngOnInit`.

## 21.4.0

### Fixed
- `someControlIsValid` throws an error naming the missing control when the form group has no control with one of the given names, instead of a `TypeError`.
- The `allowedExtension` and `someControlIsValid` messages show a plain string value as it is, instead of throwing when the value isn't an array.
- `ControlErrorsDirective` fails with a named error, instead of a `TypeError`, if its form control directive has no control.

### Changed (may need code updates)
- `someControlIsValid` and `minArrayLength` are typed to take an `AbstractControl`, matching Angular's `ValidatorFn`, instead of a `FormGroup` or `FormControl`. Calling them directly with any control now type-checks.
- The `errorDictionary` input of `ControlErrorsFormDirective` is typed `ErrorDictionary | undefined`.
- The library is built with strict type checking, so a few members have more precise types (for example `ref` on `ControlErrorsDirective` is `| undefined`).

## 21.3.0

### Added
- Default messages for the Material datepicker's errors. They used to show "A default error occurred" unless the form's `errorDictionary` overrode them. An override still wins.
  - `matDatepickerParse` (the typed text can't be parsed as a date): "Enter a valid date".
  - `matDatepickerMin`: "Enter a date on or after {min}", and `matDatepickerMax`: "Enter a date on or before {max}". The limit is formatted with `toLocaleDateString()`. If the limit isn't a `Date` (a custom date adapter), the message says "the allowed date".
  - `matDatepickerFilter` (a date the datepicker's date filter rejects): "That date isn't available".

## 21.2.0

### Added
- `getErrorMessage(controlErrors, dictionary?)` builds the message for a control's errors the way `ControlErrorsDirective` does. It uses the first error only, looks its key up in the library defaults with your `dictionary` taking precedence, falls back to the `default` entry for an unknown key, and returns `null` when there are no errors. `ControlErrorsDirective` uses the same lookup, so its behaviour is unchanged.

## 21.1.1

### Fixed
- `ControlErrorsDirective` reads the form's `errorDictionary` each time it builds a message instead of once when it is created, so a dictionary that is bound late or changes later is used. `errors` is now a getter and setter backed by a signal, and keeps working as before for code that read or assigned it.
- `ControlErrorsDirective` no longer throws when it is used outside a form.
- `ErrorDictionary` and `ErrorFactory` are exported as types, so the package compiles under `isolatedModules`.

## 21.1.0

Angular modernization: standalone, signals, zoneless-ready and `strictTemplates`-clean.

### Deprecated
- `FormValidationHandlerModule` is deprecated. It still works, but it will be removed in the next major version. Import the standalone `ControlErrorsDirective`, `ControlErrorsFormDirective`, `ControlErrorContainerDirective` and `ControlErrorComponent` directly.

### Changed (may need code updates)
- Inputs are signal-based (`input()`). Template bindings work as before. Code that set an input directly (`instance.foo = x`) must use `ComponentRef.setInput()` instead.
- `ControlErrorComponent` exposes `text()` and `hide()` signals in place of the old `_text` and `_hide` fields.
- No longer uses `ChangeDetectorRef`. Works in zoneless apps (`provideZonelessChangeDetection()`) as well as zone-based ones.
