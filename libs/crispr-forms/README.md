# crispr-forms

**Build complex forms dynamically from a configuration object.**

CRISPR Forms is an Angular library that allows you to build forms by providing a configuration object. This abstracts the template work, allowing you to focus on business logic. It is built on top of Angular Material.

[Interactive Docs](https://stackblitz.com/github/nayfin/tft-documentation)

## Architecture Overview

At its core, CRISPR Forms is a component that dynamically generates form fields based on a configuration you provide.

- **`<crispr-form>` component:** The main component you'll use. You pass it a `FormConfig` object, and it renders the form.
- **`FormConfig`:** A configuration object that defines the entire form, including its fields, validation, and behavior.
- **Field Components:** The library includes a variety of pre-built field components for different types of inputs (e.g., text input, select, datepicker). These are located in `libs/crispr-forms/src/lib/ui`.
- **Dynamic Field Generation:** A directive (`field.directive.ts`) and a component map (`field-component-map.const.ts`) work together to dynamically instantiate the correct field component based on the `controlType` specified in the field's configuration.

## Key Concepts

- **`FormConfig`:** The main configuration object for the entire form. It contains an array of `FieldConfig` objects.
- **`FieldConfig`:** A base interface for all field configurations. Each field type extends this with its own specific options. These configuration interfaces are located in `libs/crispr-forms/src/lib/utils/models`.
- **`ControlType`:** An enum that specifies the type of field to render (e.g., `ControlType.INPUT`, `ControlType.SELECT`).

## Installation

CRISPR Forms requires Angular Material.

Install the package and its peer dependency:

```bash
npm install @tft/crispr-forms @tft/form-validation-handler
```

Add Angular Material:

```bash
ng add @angular/material
```

The datepicker field requires `date-fns`:

```bash
npm i date-fns @angular/material-date-fns-adapter
```

You also need to provide `MAT_DATE_LOCALE` in your application providers:

```ts
import { bootstrapApplication } from '@angular/platform-browser';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { enUS } from 'date-fns/locale';

bootstrapApplication(AppComponent, {
  providers: [
    {
      provide: MAT_DATE_LOCALE,
      useValue: enUS,
    },
  ],
});
```

## Standalone imports

Everything in the library is standalone. Import the pieces you need directly into your component:

```ts
import { Component } from '@angular/core';
import { CrisprFormComponent } from '@tft/crispr-forms';

@Component({
  selector: 'app-my-form',
  imports: [CrisprFormComponent],
  templateUrl: './my-form.component.html',
})
export class MyFormComponent {}
```

> `CrisprFormsModule` and `CrisprPipesModule` are deprecated. They only re-export the standalone pieces and will be removed in the next major version.

> The field components (`InputFieldComponent`, `SelectFieldComponent`, and so on), `FormGroupListComponent` and `SubGroupComponent` are loaded lazily by `<crispr-form>` and are not importable from the package entry point (the field components and `FormGroupListComponent` are exported as types only). Use `CrisprFormComponent` and let it render them from your config.

## Usage

Provide a `FormConfig` object to the `<crispr-form>` component.

**In your component's template:**

```html
<crispr-form [config]="config" (submitted)="handleSubmit($event)"></crispr-form>
```

**In your component's class:**

```ts
import { Component } from '@angular/core';
import { FormConfig, ControlType } from '@tft/crispr-forms';
import { Validators } from '@angular/forms';

@Component({
  selector: 'app-my-form',
  templateUrl: './my-form.component.html',
})
export class MyFormComponent {
  config: FormConfig = {
    fields: [
      {
        controlType: ControlType.INPUT,
        controlName: 'name',
        label: 'Name',
        validators: [Validators.required],
      },
      {
        controlType: ControlType.SELECT,
        controlName: 'role',
        label: 'Role',
        options: [
          { label: 'Admin', value: 'admin' },
          { label: 'User', value: 'user' },
        ],
      },
    ],
  };

  handleSubmit(event: any) {
    console.log(event);
  }
}
```

## Supported Fields

The following field types are supported:

- Autocomplete
- Autocomplete Chiplist
- Button
- Button Group
- Checkbox
- Color Picker
- Datepicker
- Divider
- File Upload
- Form Group List
- Heading
- Image Upload
- Input
- Map
- Radio Buttons
- Select
- Slider
- Sub Group
- Textarea
- Unit Conversion

## Test IDs

Control fields render a `data-testid` attribute derived from their `controlName` (prefixed by parent sub groups / list items, e.g. `address.city`, `contacts[0].name`). Buttons have no `controlName`, so they only render one when you set the optional `testId` on any field config:

```ts
{ controlType: ControlType.BUTTON, label: 'SAVE', testId: 'save-button' }
```

`testId` overrides the `controlName`-derived id; a parent group prefix is still applied (`testId: 'save'` inside sub group `actions` renders `actions.save`).

## Image Upload Field

`ControlType.IMAGE_UPLOAD` is an image you change in place. An empty field shows a dropzone (or your `placeholderImageUrl`); once an image is set it fills the box, and clicking it opens the file picker. Its actions are icon buttons over the image's top-right corner, named `<text> <label>` for screen readers: change, remove, and, when configured, undo, fit, crop and retry. They show on hover or keyboard focus, and always on devices that can't hover. A file dropped on the image replaces it. The control's value is the processed `File`, or the URL `upload` returns.

```ts
{
  controlType: ControlType.IMAGE_UPLOAD,
  controlName: 'photo',
  label: 'Photo',
  acceptedTypes: 'image/*',
  compressImage: true,
  targetCompressedImageFileSizeMb: 0.4,
  // called on every processing state change, validity is already up to date
  processingStateChange: (state, group) => console.log(state, group.status),
  // called with the final processed File once it has been set as the control value
  filesChanged: (group, file) => console.log(file.name),
}
```

### Inline variant, fit and crop

`variant: 'inline'` drops the form field frame: the image fills its container's width and changes in place, as a card's cover image or a profile banner, and is still bound to the control. `aspectRatio` gives the box its shape and bakes it into the file: the image a user sees is the file the control gets. `fit` (`'cover'` or `'contain'`) picks how the image is rendered into the ratio, `allowFitChange` lets the user switch it, and `allowCrop` opens a pan and zoom crop mode. Both apply to an image selected in this session. `aspectRatio` works in the default variant too.

```ts
{
  controlType: ControlType.IMAGE_UPLOAD,
  controlName: 'cover',
  label: 'Cover image',
  variant: 'inline',
  aspectRatio: 16 / 9,
  allowFitChange: true,
  allowCrop: true,
  acceptedTypes: 'image/*',
  placeholderImageUrl: 'assets/cover-placeholder.svg',
  // uploads the processed image as soon as it is added; the control becomes the returned URL
  upload: async (file, _group, signal) => {
    const body = new FormData();
    body.append('file', file);
    const response = await fetch('/api/images', { method: 'POST', body, signal });
    if (!response.ok) throw new Error('Upload failed');
    return (await response.json()).url;
  },
}
```

`upload` may also return an Observable that emits `{ progress }` objects and the URL, for a determinate progress indicator. For every option (texts, `showResetButton`, `actionsVisibility`, `showLabel`, `fillColor` and more) see the JSDoc of `ImageUploadFieldConfig`, the 21.9.0 entry of the [CHANGELOG](./CHANGELOG.md) and [export-skill/SKILL.md](./export-skill/SKILL.md).

### Processing state

The component exposes a `processingState` signal (`ImageProcessingState`: `'idle' | 'processing' | 'uploading' | 'failed'`):

- `processing`: a selected image is being rendered into `aspectRatio` or compressed. A progress scrim covers the image box, over the image that was there (or the placeholder or the dropzone). The control is cleared and **the form is invalid** with the `imageProcessing` error until processing finishes.
- `uploading`: with `upload`, the processed image is being uploaded. The control is null and invalid with the `imageUploading` error until it finishes, and then holds the URL.
- `failed`: processing or the upload failed (e.g. a corrupt file, or a rejected upload). The control stays `null` and is invalid with the `imageProcessingFailed` error (`{ message }`), which the field shows once, as its error. After a failed upload a Retry action runs the upload again without processing the image again. Selecting another image, clearing or resetting the field recovers it.
- `idle`: nothing is being processed.

Selecting another image, clearing or resetting while an image is processing or uploading cancels the superseded work (it never reports `failed`). If the field is destroyed mid-processing, the in-flight work is cancelled, the processing error is removed from the control and `processingStateChange` reports `idle`.

`processingStateChange?: (state, parentGroup) => void` fires on every transition. The control's validity is updated before it is called, so `parentGroup.status` already reflects the new state. `filesChanged?: (parentGroup, file) => void` fires with the final processed `File`.

Default messages for the `imageProcessing` and `imageProcessingFailed` error keys live in `defaultErrors` and can be overridden through the form's `errorDictionary`. The processing error comes before the field's other validators, so a required image shows "Please wait while the image is processed" while it compresses, and the failure message after a failure, rather than "This field is required". After a clear, `required` shows again.

### Compression timeout

`compressionTimeoutMs` (default `30000`, `0` disables) is how long a selected image may take to process (render and compress). When it is exceeded the processing is aborted and the field goes to `failed` with `Compressing "<name>" took too long. Please try again or choose a smaller image.` (`Processing` instead of `Compressing` when `compressImage` is off), under the same `imageProcessingFailed` error key, which shows as the field's error. A late result of the aborted processing is ignored, and the user can select another image. The upload has no timeout.

### Following all image fields from the form

`<crispr-form>` exposes the aggregate of all its image fields (sub-groups and group list items included) as a `processingState` signal, `'idle' | 'processing' | 'uploading' | 'failed'` (`'processing'` if any field is processing, else `'uploading'` if any is uploading, else `'failed'` if any failed, else `'idle'`), and a `processingStateChange` output that emits when it changes (not for the initial `'idle'`). A form without image fields is `'idle'`. This replaces wiring a `processingStateChange` callback into every image field's config to, for example, disable a Save button outside the form:

```html
<crispr-form #form [config]="config" />
<button [disabled]="form.processingState() !== 'idle'" (click)="save()">Save</button>
```

`submitted` is not blocked while an image is processing, so check the state yourself if the submit button is inside the form. For forms built without `<crispr-form>`, `getProcessingState(group)` returns the same aggregate.

## Datepicker Field

Set `clearable: true` on a `DATEPICKER` field to let users remove a date they picked. A small text button (no icon) appears next to the calendar toggle while the control has a value and is enabled. Clicking it sets the value to `null` and marks the control dirty and touched, so a required field shows its required error straight away.

```ts
{
  controlType: ControlType.DATEPICKER,
  controlName: 'startDate',
  label: 'Start date',
  clearable: true,
  clearButtonLabel: 'Remove start date', // optional, the button's visible text. Defaults to 'Clear'
}
```

### Custom footer actions

`datepickerActions` takes a component that is rendered in the calendar's footer, for example Cancel and Select buttons. The component must be standalone and import the Material directives its buttons use. A `matDatepickerCancel` or `matDatepickerApply` attribute does nothing unless the component imports `MatDatepickerCancel` or `MatDatepickerApply` from `@angular/material/datepicker`.

```ts
@Component({
  selector: 'app-datepicker-footer',
  template: `
    <button mat-button matDatepickerCancel>Cancel</button>
    <button mat-raised-button matDatepickerApply>Select</button>
  `,
  imports: [MatButton, MatDatepickerCancel, MatDatepickerApply],
})
export class DatepickerFooterComponent {}

// in the field config
{ controlType: ControlType.DATEPICKER, controlName: 'startDate', datepickerActions: DatepickerFooterComponent }
```

## File Upload Field

`ControlType.FILE_UPLOAD`'s `filesChanged?: (parentGroup, files) => void` fires with the selected or dropped `FileList` after it is set as the control value. The `uploadComponent` passed to `uploadFiles` has an `isUploaded` boolean; assigning it asynchronously (e.g. when an upload completes) re-renders the field, also without zone.js.

## Button Group Field

`ControlType.BUTTON_GROUP` shows its options as buttons. One can be picked, or several with `multiple: true`; the value is then an array of option values, in the order they were picked.

```ts
{
  controlType: ControlType.BUTTON_GROUP,
  controlName: 'sunExposure',
  label: 'Sun exposure',
  columns: 2, // a 2-column grid; leave it out for one row of equal-width buttons
  options: [
    { label: 'Full Sun', value: 'fullSun', icon: 'sunny' },
    { label: 'Partial Sun', value: 'partialSun', icon: 'wb_cloudy' },
    { label: 'Dappled', value: 'dappled', icon: 'filter_drama' },
    { label: 'Full Shade', value: 'fullShade', icon: 'cloud' },
  ],
}
```

- `appearance` takes the form field appearance names: `'fill'` (one tonal surface, the selected button fills and becomes a pill) or `'outline'` (separate outlined tiles, content left-aligned). When it is left out the group follows the app's `MAT_FORM_FIELD_DEFAULT_OPTIONS`, then `'fill'`, so it matches the form fields next to it. It does not change with `multiple`.
- Each option can have an `icon` (a Material icon name, shown before the label), a `badge` (short text at the end of the button) and `disabled`.
- `label` is shown above the buttons and names the group; with only a `heading`, the heading's text names it. The label and `hint` are styled like a form field's floated label and hint. The hint stays when an error shows below it.
- In multiple mode each button shows a check indicator (an empty circle while unselected). `hideSelectionIndicator: true` hides it.
- A single-selection group behaves like a radio group: one tab stop, and the arrow keys move the selection. In multiple mode each button is a toggle button of its own.
- Its colours come from Material's system variables (`--mat-sys-primary` and others), which an M3 theme defines. On an M2 theme, add `@include mat.m2-theme($theme);` (for example on `html`) to define them from your palette; without it the field uses the M3 baseline colours.

**Badges that follow the selection.** `options` can be a function of the form group that returns an observable, so the options can change with the form's value. The docs demo maps the soil field's `valueChanges` (with `startWith` its current value) to options where the first soil picked has the badge "Primary" and later ones "Mix". The buttons are tracked by `value`, so rebuilding the options keeps the buttons and their selection.

## Showing what is wrong when a form is submitted

Each field shows its own error once it is touched. To list everything that is wrong in one place, use `showInvalidErrors`, the `invalidFields` signal and the `invalidSubmit` output.

**Snack bar (opt-in).** With `showInvalidErrors`, an invalid submit (from the submit button or `triggerSubmit()`) opens one Angular Material snack bar. It has a "Fix N field(s) to continue" heading, lists the invalid fields as `label: message` and ends with a Dismiss button. It is off by default and never moves focus.

```ts
config: FormConfig = {
  showInvalidErrors: true, // the defaults
  // or adjust them:
  // showInvalidErrors: { duration: 0, maxErrors: 3, dismissLabel: 'Got it' },
  errorDictionary: { required: () => 'Required' },
  fields: [ /* ... */ ],
};
```

| `InvalidErrorsConfig` | Default | |
| --- | --- | --- |
| `duration` | `8000` | How long it stays open, in ms. `0` keeps it open until it is dismissed. |
| `maxErrors` | `5` | How many fields to list. The rest show as "+N more". |
| `dismissLabel` | `'Dismiss'` | The text of the button that closes it. |

Only one snack bar is open at a time: a second invalid submit replaces the first.

**`invalidFields` signal.** `<crispr-form>` exposes `invalidFields`, what is wrong right now, in config order, whether or not the fields have been touched. It updates as the user edits, and it keeps the same array reference while nothing observable has changed.

**`invalidSubmit` output.** Emits the same array when the form is submitted while invalid. `submitted` still fires for every submit, exactly as before.

```html
<crispr-form #form [config]="config" (invalidSubmit)="handleInvalidSubmit($event)" />

<ul>
  @for (field of form.invalidFields(); track field.path) {
    <li><strong>{{ field.label }}</strong>: {{ field.message }}</li>
  }
</ul>
```

```ts
import { InvalidField } from '@tft/crispr-forms';

handleInvalidSubmit(fields: InvalidField[]) {
  console.log(fields.map((field) => field.label));
}
```

Each `InvalidField` is `{ path, label, message, errorKey, control }`: the dot path of the control (`photos.1.caption`, empty for the whole form), a readable name, the error message, the first error key, and the control itself.

**How fields are listed**

- One entry per invalid field, using only its first error. The message comes from the form's `errorDictionary`, then the library defaults.
- A field is named by its `label`, else its `heading.label`, else its `controlName`.
- Sub-groups and group lists are named by their `heading.label`, or their `controlName`. Their invalid fields are named inside-out: `Street in Address`.
- Group list items use `itemLabelBuilder(index)` when set (the index is 0-based), otherwise `<list name> <position>`, so `Photo in Photos 2` or, with a builder returning `'Photo 2'`, `Photo in Photo 2`.
- A group's, list's, item's or the form's own validator error (for example `minArrayLength` on a list) is listed only when none of its fields are, named after the group (`Form` for the whole form).
- Disabled controls and config entries without a control (headings, dividers, buttons) are skipped.

The same logic is available as a plain function, `getInvalidFields(config, group, errorDictionary?)`, for forms you build without `<crispr-form>`.

## Color Picker Field

`ControlType.COLOR_PICKER` is a form field that opens a popover to choose a color. The value is a `#RRGGBB` string (uppercase). There are no other formats and no alpha.

```ts
{
  controlType: ControlType.COLOR_PICKER,
  controlName: 'brandColor',
  label: 'Brand color',
  hint: 'Shown on the calendar',
  mode: 'both', // 'both' (default), 'list' or 'wheel'
  colors: [
    { label: 'Sky', value: '#87CEEB' },
    { label: 'Mint', value: '#98FF98' },
  ],
}
```

- `mode` chooses what the popover offers. `'both'` shows "Color list" and "Color wheel" tabs; `'list'` or `'wheel'` shows only that panel, without tabs.
- `colors` is the list, as many as you like: an array, promise, observable or a function of the form group, like select options (`ColorOption` is a `SelectOption` whose `value` is a hex string). The list is four colors wide, gains a row for every four colors and scrolls once it is taller than `listMaxHeight` (default `'320px'`). Leave `colors` out for a palette of twelve Material colors (`DEFAULT_COLOR_PALETTE`).
- The field shows the color's name, its hex and a swatch. A value that matches a listed color (ignoring case) shows that color's label; any other shows "Custom".
- Picking a list color sets the value and closes the popover. On the wheel, drag or use the arrow keys (Left and Right turn the hue, Up and Down change the saturation), set the brightness with the slider or type a hex, then choose OK; Cancel, Escape or a click outside discards the change.
- `appearance` takes the form field appearance names, and follows the app's `MAT_FORM_FIELD_DEFAULT_OPTIONS`, then `'fill'`. Colors follow the Material theme (`--mat-sys-*` tokens).

## Recent changes

The big new features of the last few releases. See [CHANGELOG.md](./CHANGELOG.md) for every change, including fixes and changes that may need code updates.

### New features

- **Group list items edited one at a time.** With `itemEditing: 'onDemand'` and a `displayItemComponent`, a `GROUP_LIST` shows its items closed and opens one at a time, with a Done button to close it. The default, `'always'`, keeps the previous behavior. Closed items now have a Delete button and focus moves in both modes, so see the **Check** items in the [CHANGELOG](./CHANGELOG.md).
- **`valueAsNumber` on `INPUT`.** With `inputType: 'number'`, set `valueAsNumber: true` to get a `number` control value (an empty input gives `null`) instead of a string. It is off by default and has no effect on other input types. In this mode `maxLength` and `pattern` are not applied, since browsers ignore them on number inputs.
- **`clearable` and `clearButtonLabel` on `DATEPICKER`.** Adds a small text clear button to the datepicker; `clearButtonLabel` sets its visible text. See [Datepicker Field](#datepicker-field).
- **`testId` on any field config**, including buttons. See [Test IDs](#test-ids).
- **`processingState` and `processingStateChange` on `IMAGE_UPLOAD`.** See [Image Upload Field](#image-upload-field).
- **`compressionTimeoutMs` on `IMAGE_UPLOAD`, and `processingState` / `processingStateChange` on `<crispr-form>`.** A stalled compression fails after a timeout (default 30 s), and the form reports the state of all its image fields. See [Compression timeout](#compression-timeout) and [Following all image fields from the form](#following-all-image-fields-from-the-form).
- **`BUTTON_GROUP` field (21.8.0).** One option or several, picked from a row or grid of buttons, with optional icons, badges and disabled options. See [Button Group Field](#button-group-field).
- **`COLOR_PICKER` field.** A color chosen from a list of any number of colors, a color wheel, or both (`mode`), held as a `#RRGGBB` string. See [Color Picker Field](#color-picker-field).
- **`IMAGE_UPLOAD` redesign (21.9.0).** An image you change in place, with actions over it, a `placeholderImageUrl`, an `inline` variant without the form field frame, `aspectRatio` with a baked `fit` (and `allowFitChange`), `allowCrop` and an `upload` that sets the control to the returned URL. Several defaults changed (see the **Check** items in the CHANGELOG). See [Image Upload Field](#image-upload-field).
- **`showInvalidErrors` on `FormConfig`, the `invalidFields` signal and the `invalidSubmit` output on `<crispr-form>`.** List what is wrong when a form is submitted, with an opt-in snack bar. `submitted` is unchanged. Requires `@tft/form-validation-handler` `^21.2.0`. See [Showing what is wrong when a form is submitted](#showing-what-is-wrong-when-a-form-is-submitted).

### Zoneless, standalone and signals (21.1.0)

- **Zoneless support.** The library works in zoneless apps (`provideZonelessChangeDetection()`) as well as zone-based ones. Components are `OnPush`-friendly and no longer rely on `ChangeDetectorRef` or zone.js.
- **Standalone everywhere.** All components, directives and pipes are standalone. The entry point exports `CrisprFormComponent`, `FieldContainerComponent`, the directives and pipes, and the file-upload, file-dropzone, selected-file, heading and info components. The other field components are loaded lazily and are exported as types only, so they cannot be imported as values. See [Standalone imports](#standalone-imports).
- **Deprecated modules.** `CrisprFormsModule` and `CrisprPipesModule` (and `FormValidationHandlerModule` in `@tft/form-validation-handler`) still work but will be removed in the next major version.
- **Signal-based inputs, outputs and queries.** Template bindings work as before. If you were using the library in unexpected ways you may have some breakages. You may want to ask yourself what posessed you to do these things in the first place:
  - Setting an input imperatively (`instance.foo = x`) must use `ComponentRef.setInput()`.
  - Outputs are `OutputEmitterRef`s: `.subscribe()` works, `.pipe()` does not. Use `outputToObservable()` if you need operators (for example `CrisprControlComponent.valueChanges`).
  - Some public fields are now signals: `FormGroupListComponent.selectedIndex`, `SelectFieldComponent.allSelected`, `ImageUploadFieldComponent.progress`, and `ControlErrorComponent.text()` / `hide()`.

## Creating a Custom Field

To create a new field type for CRISPR Forms, follow these steps:

1.  **Generate a new component:**

    ```bash
    npx nx g @nx/angular:component libs/crispr-forms/src/lib/ui/<your-field-name>/<your-field-name>
    ```

2.  **Define the configuration interface:**
    Create a new file `libs/crispr-forms/src/lib/utils/models/<your-field-name>.config.ts`. This file will define the configuration interface for your new field. It should extend the base `FieldConfig`.

    ```ts
    import { FieldConfig } from './crispr-field.config';

    export interface YourFieldConfig extends FieldConfig {
      // your custom properties here
    }
    ```

3.  **Update `crispr-field.config.ts`:**
    In `libs/crispr-forms/src/lib/utils/models/crispr-field.config.ts`:
    - Add your new config to the `AnyFieldConfig` type.
    - Add an entry to the `ControlType` enum.

4.  **Create the component:**
    Your new component should extend `CrisprControlComponent` and implement the necessary logic.

5.  **Map the component:**
    In `libs/crispr-forms/src/lib/field-component-map.const.ts`:
    - Add your new component class to the `FIELD_COMPONENTS` array and the `CrisprControlComponent` type.

## Advanced Features

- **Computed Values:** Field values can be calculated based on the values of other fields.
- **Dynamically Disabled Fields:** Fields can be disabled reactively based on the values of other fields.
- **Custom Components:** You can pass your own custom components to be rendered as fields.
- **Colour:** A field's `color` (`'primary'`, `'accent'` or `'warn'`) is passed to Material's `color` input, which only M2 themes use. On an M3 theme (`mat.theme`) Material ignores it unless the app includes `@include mat.color-variants-backwards-compatibility($theme);`, which maps accent to tertiary and warn to error. Alternatively, give the field `classes` and style that class with Material's `*-overrides` mixins (for example `mat.form-field-overrides`).