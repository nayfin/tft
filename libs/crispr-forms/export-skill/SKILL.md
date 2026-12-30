---
name: crispr-forms
description: Instructions and guidelines for installing and using the @tft/crispr-forms library to generate complex Angular forms dynamically from a configuration object.
---

# CRISPR Forms Integration Skill

This skill provides the knowledge needed to work with `@tft/crispr-forms`, a library for dynamically building Angular forms from a configuration object. 

## 1. Installation and Setup

**Install the packages:**
```bash
npm install @tft/crispr-forms @tft/form-validation-handler
```

**Peer Dependencies:**
CRISPR Forms requires Angular Material and its dependencies. If not already installed, add them:
```bash
ng add @angular/material
```
(If using the datepicker field, you'll also need `date-fns` and `@angular/material-date-fns-adapter`, plus provide `MAT_DATE_LOCALE` in your application providers).

## 2. Core Concepts

Instead of writing repetitive HTML templates with reactive forms, you pass a single `FormConfig` object to the `<crispr-form>` component.

- **`<crispr-form>`**: The main component. Provide it the `config` input and optionally listen to `(submitted)`. Load it with `[value]` (see "Loading and Updating Values").
- **`FormConfig`**: An object containing configuration properties (like global form settings) and a `fields` array.
- **`FieldConfig`**: A configuration specific to an individual field, identified by its `controlType`.
- **`ControlType`**: An enum defining the type of field (e.g., `ControlType.INPUT`, `ControlType.SELECT`).

## 3. Basic Usage Example

**Template:**
```html
<crispr-form [config]="config" (submitted)="handleSubmit($event)"></crispr-form>
```

**Component:**
```typescript
import { Component } from '@angular/core';
import { Validators } from '@angular/forms';
import { FormConfig, ControlType } from '@tft/crispr-forms';

@Component({
  selector: 'app-dynamic-form',
  template: `<crispr-form [config]="config" (submitted)="handleSubmit($event)"></crispr-form>`,
})
export class DynamicFormComponent {
  config: FormConfig = {
    fields: [
      {
        controlType: ControlType.INPUT,
        controlName: 'firstName',
        label: 'First Name',
        validators: [Validators.required],
      },
      {
        controlType: ControlType.SELECT,
        controlName: 'role',
        label: 'User Role',
        options: [
          { label: 'Admin', value: 'admin' },
          { label: 'Standard User', value: 'user' },
        ],
      },
      {
        controlType: ControlType.BUTTON,
        label: 'Submit',
        buttonType: 'submit',
      }
    ],
  };

  handleSubmit(formValue: any) {
    console.log('Form Submitted!', formValue);
  }
}
```

### Loading and Updating Values

Pass the record to edit as `[value]`, keyed by `controlName`. It can change while the form is open, for example when a save comes back or someone else edits the record:

```html
<crispr-form [config]="config" [value]="record()" (valueChanges)="save($event)" />
```

- **Only what changed is written.** A control is written when its entry has changed since it was last loaded and differs from what the control holds. Other fields keep what the user is typing. Entries are compared by content, also in sub groups and group lists; class instances are compared with their `isEqual` method (Firestore's types have one) or else by reference. If you save on `valueChanges`, make sure a saved value that is a class instance has one, as each new instance is otherwise written and emitted again.
- **Group list items are updated in place.** Items no longer in `[value]` are removed and new ones added. An item the user added stays while `[value]` has no item for it yet. Items have no id: if someone else adds an item while the user has an unsaved one, the incoming item takes its place, so save an added item early when several people edit the same list.
- **A changed entry wins**, even over a field that is being typed in.
- **An entry that is left out, or a `[value]` of `null`, changes nothing.** Pass `null` for an entry to clear that field, and `[]` to clear a group list (items the user added that were never in `[value]` stay).
- **`valueChanges` emits** as the fields render, and then once for each control a new `[value]` changed, with the complete new value. A save that comes back unchanged emits nothing.
- **Passing the same content again does not reset the form.** To show another record, recreate the form. Otherwise an unsaved edit stays in any field whose loaded value is the same in both records:

```html
@for (record of [selected()]; track record.id) {
  <crispr-form [config]="config" [value]="record" />
}
```

`form.reset(value)` on your own form group also goes back to a value, but it takes what the controls hold (option values, not options) and does not update the text of an `AUTOCOMPLETE`.

## 4. Supported Field Types (`ControlType`)

> **IMPORTANT**: See the attached `models.md` file in this skill folder for the exact TypeScript interfaces of `FormConfig` and the various `FieldConfig` properties.

Include the following types depending on what UI elements you need:
- `INPUT`: Standard text input. With `inputType: 'number'`, set `valueAsNumber: true` to get a number (or `null` when empty) as the control value instead of a string. It has no effect on other input types.
- `TEXTAREA`: Multi-line text area.
- `SELECT`: Dropdown list.
- `CHECKBOX`: Single boolean checkbox.
- `RADIO`: Radio button group. An optional `label` is shown above the group and names it for assistive technology; with only a `heading`, the heading's text names it.
- `BUTTON_GROUP`: A row (or, with `columns`, a grid) of buttons for picking one option, or several with `multiple: true` (the value is an array of option values in the order picked). `appearance` is a `MatFormFieldAppearance`: `'fill'` (tonal surface) or `'outline'` (separate tiles); unset, it follows `MAT_FORM_FIELD_DEFAULT_OPTIONS`, then `'fill'`, like the form fields, and it does not follow `multiple`. Options can have `icon`, `badge` and `disabled`. `label` names the group (falls back to `heading.label`), `hint` shows under the buttons, and multiple mode shows a check indicator unless `hideSelectionIndicator`. For options that change with the value (badges that follow the selection), pass a function of the group returning an observable.
- `COLOR_PICKER`: A color field. The value is a `#RRGGBB` string (uppercase; `RRGGBB` and lowercase are accepted and normalized). There are no other formats and no alpha. Clicking the field opens a popover. `mode` is `'both'` (default: "Color list" and "Color wheel" tabs), `'list'` or `'wheel'` (only that panel, no tabs). `colors` is the list: an array, promise, observable or function of the group (an `OptionsType<ColorOption>`, where `ColorOption` is a `SelectOption` whose `value` is a hex string); it can hold any number of colors, gains a row for every four and scrolls past `listMaxHeight` (default `'320px'`). Omitted, a palette of twelve Material colors is used. The field shows the label of the listed color its value matches (ignoring case), else "Custom", with the hex and a swatch. Picking a list color sets the value and closes; the wheel (drag, arrow keys, brightness slider, hex input) sets it on OK, and Cancel, Escape or a click outside discard. `appearance` is a `MatFormFieldAppearance` like the other form fields. Example: `{ controlType: ControlType.COLOR_PICKER, controlName: 'brand', label: 'Brand color', mode: 'list', colors: [{ label: 'Sky', value: '#87CEEB' }] }`.
- `SLIDER`: Numeric slider.
- `DATEPICKER`: Date selection. Set `clearable: true` to show a small text clear button next to the calendar toggle (see "Clearable Datepicker" below).
- `FILE_UPLOAD` / `IMAGE_UPLOAD`: Upload fields. `IMAGE_UPLOAD` makes the form invalid while an image is being compressed (`imageProcessing` error), while it uploads (`imageUploading`, with `upload`, see "Uploading an Image" below) or if compression or the upload fails (`imageProcessingFailed`); use `processingStateChange` to react to `'idle' | 'processing' | 'uploading' | 'failed'` transitions and `filesChanged` to receive the final processed `File`. Selecting, clearing or resetting mid-compression cancels the superseded compression, and destroying the field mid-processing reports `'idle'` and restores validity. The processing error comes before the field's other validators, so a required image shows the processing message rather than "This field is required". `compressionTimeoutMs` (default `30000`, `0` disables) fails a stalled compression with a "took too long" message under the same `imageProcessingFailed` key. For its layout and options see "Image Upload Field" below; to follow all image fields from the form, "Image Processing State of a Form". `FILE_UPLOAD` calls `filesChanged` with the selected/dropped `FileList` once it is set as the control value.
- `AUTOCOMPLETE` / `AUTOCOMPLETE_CHIPLIST`: Type-ahead and tag inputs. A chiplist is loaded with `SelectOption[]` (through the form's `[value]`) and its control holds the `option.value[]`. Load `null`, or reset the control or form, to clear its chips. An autocomplete is loaded with one `SelectOption` and its control holds the `option.value`.
- `HEADING` / `DIVIDER`: Structural and visual layout fields (not form controls).
- `SUB_GROUP` / `GROUP_LIST`: For nested `FormGroup`s and `FormArray`s.
- `BUTTON`: Submit or regular buttons.
- `MAP`: Map selection. Markers from `markers` need a `position`; markers without one are skipped, with a console warning in dev mode.
- `UNIT_CONVERSION`: Measurements. The user types in a display unit and the control holds the converted stored value. `storedValueConversion` and `initialDisplayValueConversion` may return `null`, and `initialDisplayValueConversion` receives the stored value unchanged (a stored `0` arrives as `0`, a missing value as `null`). Return `null` from both for an empty field where `null` and `0` mean different things. Loading never writes the control: it keeps exactly the loaded value (or `null`, so a `required` field starts invalid) until the user edits the number or picks a unit. The visible inputs follow the control: disabling it (including `disabledCallback`) disables them, and `setValue` / `patchValue` updates the number shown in the selected unit without storing it again. `validators`, `min` and `max` check the stored value (`min` / `max` are in the stored unit, e.g. `min: 0.3048` for one foot stored in meters) and show their message under the field, with the limit converted to the selected unit.

## 5. Creating New Chips via Inline Sub-Form (`createChip`)

`AUTOCOMPLETE_CHIPLIST` supports an optional `createChip` config that adds a **"+ Create New"** option at the bottom of the autocomplete dropdown. When selected, a CDK overlay sub-form opens below the field, allowing the user to fill in a custom form and submit a new chip with a complex value.

**Key properties (`CreateChipConfig`):**
- `createLabel` — label for the option in the dropdown (default: `'+ Create New'`)
- `fields` — `AnyFieldConfig[]` rendered inside the overlay sub-form
- `submitChip` — `(group: FormGroup) => Observable<SelectOption>` — called on submit; must return an Observable that emits the new chip
- `submitLabel` — label for the submit button inside the overlay (default: `'Add'`)

**Example:**
```typescript
{
  controlType: ControlType.AUTOCOMPLETE_CHIPLIST,
  label: 'Tags',
  controlName: 'tags',
  hint: 'Search existing tags or create a custom one',
  options: (_group, searchTerm) =>
    existingTags.filter(o => o.label.toLowerCase().includes(searchTerm.toLowerCase())),
  createChip: {
    createLabel: '+ Create custom tag',
    submitLabel: 'Add Tag',
    fields: [
      {
        controlType: ControlType.INPUT,
        controlName: 'label',
        label: 'Tag Name',
        placeholder: 'e.g. NgRx',
      },
      {
        controlType: ControlType.SELECT,
        controlName: 'category',
        label: 'Category',
        options: [
          { label: 'Framework', value: 'framework' },
          { label: 'Library', value: 'library' },
        ],
      },
    ],
    submitChip: (group: FormGroup) => {
      const label = group.get('label')?.value ?? '';
      const category = group.get('category')?.value ?? '';
      const newChip: SelectOption = {
        label,
        value: `${category}:${label.toLowerCase().replace(/\s+/g, '-')}`,
      };
      return of(newChip).pipe(delay(300)); // simulate async POST
    },
  },
}
```

## 6. Advanced Configuration Notes
- **Computed Values**: You can use `computeFieldConfig` or `computeValue` to create reactive fields that change their state (e.g., disabled, different options) based on other field values.
- **Validation**: Pass standard Angular `Validators` arrays into the `validators` property of any field. Error messages will be automatically handled if `@tft/form-validation-handler` is set up properly.
- **Custom Components**: You are not limited to the pre-built components. You can define custom field types and register them within the library's `field-component-map.const.ts` pattern. A field component receives `config` and `group` as required inputs.
- **Update strategy**: set `updateOn: 'blur'` on `FormConfig` or on a field (the field wins) so the control gets what the user enters when the input is left, or the form submitted, instead of on every keystroke (`'change'`, the default). Useful when `valueChanges` saves to a backend. Values a field sets itself (autocomplete and chiplist selections, color picker, uploads, map, `computeValue`) are not held back.
  ```typescript
  config: FormConfig = { updateOn: 'blur', fields: [{ controlType: ControlType.INPUT, controlName: 'name', label: 'Name' }] };
  ```
- **Debounce**: set `debounceTime` (ms) on `FormConfig`, or on an `INPUT`, `TEXTAREA` or `UNIT_CONVERSION` field (the field wins, `0` turns it off), to get one `valueChanges` per edit instead of one per keystroke. The control has the value and is validated while the user types; it emits after the pause, on blur or on submit. `updateOn: 'blur'` takes precedence.
  ```typescript
  config: FormConfig = { debounceTime: 400, fields: [{ controlType: ControlType.INPUT, controlName: 'name', label: 'Name' }] };
  ```
- **Density**: Set `density` on `FormConfig` to apply Angular Material's density scale to all fields at once. Valid values are `0` (default) through `-5` (most compact). Changing `density` at runtime re-renders the form at the new density — useful for user-controlled compact/spacious toggles:
  ```typescript
  config: FormConfig = { density: -2, fields: [...] };
  // To change at runtime (default CD):
  this.config = { ...this.config, density: -3 };
  ```
- **Clearable Datepicker**: Set `clearable: true` on a `DATEPICKER` field to show a small text button (no icon) before the calendar toggle while the control has a value and is enabled. Clicking it sets the value to `null` and marks the control dirty and touched, so a required field shows its required error right away. The button's visible text defaults to `'Clear'`; set `clearButtonLabel` to change it (e.g. for another language). It is off by default.
  ```typescript
  {
    controlType: ControlType.DATEPICKER,
    controlName: 'startDate',
    label: 'Start date',
    clearable: true,
    clearButtonLabel: 'Remove start date', // optional, defaults to 'Clear'
  }
  ```
- **Datepicker footer actions**: `datepickerActions` takes a standalone component rendered in the calendar's footer. Its buttons only work if the component imports the Material directives they use: `MatDatepickerCancel` for `matDatepickerCancel` and `MatDatepickerApply` for `matDatepickerApply` (both from `@angular/material/datepicker`). Without the imports the attributes are inert and the buttons do nothing.
- **Showing, hiding and disabling fields**: `disabledCallback` takes the form group and returns an `Observable<boolean>`: `true` disables the control, `false` enables it. By default a disabled field stays on screen, greyed out. Add `hideDisabled: true` to hide it while it is disabled, so one callback decides both. A hidden field's control stays in the form group, disabled, so its validators don't block the form. Hiding removes the field's content and sets `display: none` on its host, so it leaves no gap in a flex or grid layout.
  ```typescript
  { controlType: ControlType.SELECT, controlName: 'plan', label: 'Plan',
    options: [{ label: 'Free', value: 'free' }, { label: 'Paid', value: 'paid' }] },
  { controlType: ControlType.INPUT, controlName: 'cardNumber', label: 'Card number',
    hideDisabled: true, // omit to grey the field out instead of hiding it
    disabledCallback: (group) =>
      group.get('plan')!.valueChanges.pipe(map((plan) => plan !== 'paid')) },
  ```
  The control is only enabled or disabled when the observable emits, and `valueChanges` doesn't emit the control's initial value. If the trigger can already hold a value when the form renders, start the stream with it: `startWith(group.get('plan')!.value)`. To react to several fields, combine them: `combineLatest([a.valueChanges, b.valueChanges]).pipe(map(([x, y]) => ...))`.
- **Laying fields out with `classes`**: `classes` exists on `FormConfig` and on every field, and they land on different elements. Form-level `classes` go on the `<form>` element. Field-level `classes` go on the field's own host element, which is a direct child of the `<form>`, and also on the field's inner wrapper `div`. So a form class can make the form a flex row or a grid, and field classes size each field in it. Both sets of classes are inside `<crispr-form>`, so the host component's styles don't reach them: put the rules in a global stylesheet, or use `::ng-deep` under a class on `<crispr-form>`.
  ```typescript
  config: FormConfig = {
    classes: ['flex-row'],
    fields: [
      { controlType: ControlType.INPUT, controlName: 'first', label: 'First', classes: ['grow'] },
      { controlType: ControlType.INPUT, controlName: 'last', label: 'Last', classes: ['grow'] },
    ],
  };
  ```
  ```html
  <crispr-form class="row-form" [config]="config" />
  ```
  ```scss
  .row-form ::ng-deep {
    .flex-row { display: flex; gap: 16px; }
    .grow { flex: 1 1 0; min-width: 0; }
  }
  ```
  A field hidden with `hideDisabled` drops out of this row and the others share its space.

## 7. Listing Invalid Fields
Fields show their own errors once touched. To list everything that is wrong in one place:
- **`showInvalidErrors`** (on `FormConfig`, off by default): on an invalid submit (submit button or `triggerSubmit()`), opens one `MatSnackBar` with the heading "Fix N field(s) to continue" and a `label: message` list. `true` uses the defaults; an object (`InvalidErrorsConfig`) sets `duration` (ms, default `8000`, `0` = until dismissed), `maxErrors` (default `5`, the rest show as "+N more") and `dismissLabel` (default `'Dismiss'`). A second invalid submit replaces the open snack bar, and it never moves focus.
- **`invalidFields`**: a signal on `<crispr-form>` with what is wrong right now (`InvalidField[]`), in config order, whether or not fields were touched.
- **`invalidSubmit`**: an output that emits the same array when the form is submitted while invalid. `submitted` still fires for every submit.
  ```typescript
  config: FormConfig = {
    showInvalidErrors: { maxErrors: 3 }, // or true
    errorDictionary: { required: () => 'Required' },
    fields: [...],
  };
  handleInvalidSubmit(fields: InvalidField[]) { /* { path, label, message, errorKey, control } */ }
  ```
  ```html
  <crispr-form #form [config]="config" (invalidSubmit)="handleInvalidSubmit($event)" />
  @for (field of form.invalidFields(); track field.path) {
    <p><strong>{{ field.label }}</strong>: {{ field.message }}</p>
  }
  ```
- **Naming rules** (also used by the standalone `getInvalidFields(config, group, errorDictionary?)`):
  - One entry per invalid field, from its first error only. Messages prefer the form's `errorDictionary` over the defaults.
  - A field is named by `label`, falling back to `heading.label`, then `controlName`.
  - Sub-groups and group lists are named by `heading.label`, falling back to `controlName`. Their fields are named inside-out: `Street in Address`.
  - Group list items use `itemLabelBuilder(index)` (0-based) when set, otherwise `<list name> <position>`: `Photo in Photos 2`.
  - A group's, list's, item's or the form's own validator error is listed only when none of its fields are (the form's entry is labelled `Form`).
  - Disabled controls and config entries without a control are skipped.

## 8. Image Upload Field
`IMAGE_UPLOAD` shows the image itself as the thing to change. Once an image is set, clicking it opens the file picker, and icon actions over it edit (open the picker), remove it (`showClearFilesButton`, default `true`) and undo back to the initial value (`showResetButton`, default `false`; shown only once the value differs from it). They appear on hover or keyboard focus, always on touch devices, or always with `actionsVisibility: 'always'`. An empty field shows `placeholderImageUrl` (it opens the picker and is never the value) or else a dropzone with a Select button. A file dropped on the field replaces its image. The actions are named `<text> <label>` (`editButtonText`, `clearFilesButtonText`, `resetFilesButtonText`, `selectButtonText`; defaults 'Change image', 'Remove image', 'Undo changes', 'Select image').
```ts
{
  controlType: ControlType.IMAGE_UPLOAD,
  controlName: 'photo',
  label: 'Photo',
  acceptedTypes: 'image/*',
  placeholderImageUrl: 'assets/photo-placeholder.svg',
  showResetButton: true,
  compressImage: true,
  validators: [Validators.required],
}
```
The control holds the processed `File` (or, with `upload`, the uploaded URL; an initial value is a URL, or any value `mapInputValueToUrl` maps to one, or to `''`, `null` or `undefined` for no image). For a card cover or a profile banner without the form field frame, see "Inline Image Upload"; to render the image into a ratio or let the user crop it, "Image Fit"; to upload it as soon as it is added, "Uploading an Image".

## 9. Image Processing State of a Form
`<crispr-form>` exposes the aggregate of all its `IMAGE_UPLOAD` fields (sub-groups and group list items included):
- **`processingState`**: a signal, `'idle' | 'processing' | 'uploading' | 'failed'`. `'processing'` wins (a busy field outranks a failed one), then `'uploading'`, then `'failed'`; a form without image fields is `'idle'`.
- **`processingStateChange`**: an output that emits the new state when it changes, not the initial `'idle'`.
- It replaces wiring the per-field `processingStateChange` config callback (still available) into every image field. `submitted` is not blocked while an image is processing.
  ```html
  <crispr-form #form [config]="config" />
  <button [disabled]="form.processingState() !== 'idle'" (click)="save()">Save</button>
  ```
- `getProcessingState(group)` is the same aggregate as a pure function, for forms built without `<crispr-form>`.

## 10. Inline Image Upload
For an image that changes in place on a page (a card's cover image, a profile banner) and is still bound to a form control, use `variant: 'inline'` on `IMAGE_UPLOAD`. There is no form field frame: the box fills its container's width and the image covers it. Its height comes from `aspectRatio` (a number such as `16 / 9`, see "Image Fit" below) or else `imagePreviewHeight`.
- The label is hidden but still names the buttons (`<text> <label>`); `showLabel: true` shows it above the box.
- The hint and the errors, including the message of an image that failed to process, are in a line under the box, which takes space only when the field has a hint or validators. While an image processes, a scrim with a progress indicator covers the box, over the image that was there. The box turns its border to the error colour when the control is invalid and touched.
- `--crispr-image-upload-radius` sets the corners (default `--mat-sys-corner-medium`; use `0` inside a card that clips its own) and `--crispr-image-upload-actions-inset` the actions' offset from the corner (default `8px`).
  ```typescript
  {
    controlType: ControlType.IMAGE_UPLOAD,
    controlName: 'cover',
    label: 'Cover image',
    variant: 'inline',
    aspectRatio: 16 / 9,
    acceptedTypes: 'image/*',
    placeholderImageUrl: 'assets/cover-placeholder.svg',
    validators: [Validators.required],
  }
  ```

## 11. Image Fit
With `aspectRatio` set (either variant), the image a user sees in the box is the file the control gets: a selected image is rendered into the ratio on a canvas, before it is compressed, and that file is the control value and what `filesChanged` receives. Without `aspectRatio` the file passes through unchanged.
- `fit: 'cover'` (default) crops from the center to the largest rectangle of that ratio inside the image. `fit: 'contain'` keeps the whole image, centered, and pads it to the smallest rectangle of that ratio around it. The image is never upscaled, and an image that already has the ratio is passed through as the same file (a JPEG is not recompressed). The canvas is capped at 16777216 pixels and drawn at `maxWidthOrHeight` when that is set, scaling the image down.
- The file keeps its type when it is a PNG, JPEG or WebP, and is a PNG otherwise (a GIF, an SVG), with the extension changed to `.png`. Padding is transparent, except for a JPEG, which gets `fillColor` (default `'#ffffff'`). `fileName` still wins over the name.
- `allowFitChange: true` adds a toggle over the image (`fitToggleText`, default `'Show whole image'`, named `<text> <label>`, `aria-pressed` while the whole image is shown) that switches the fit by rendering the selected file again. It is not shown for an initial value (a URL can not be rendered again); a new selection, clear or reset starts from `fit` again.
- While an image processes (rendering, compression), the field keeps the image (or placeholder, or dropzone) under a progress scrim in both variants, so the box keeps its size.
- Rendering counts as processing: the `processing` state and `imageProcessing` error, cancelled by a new selection, clear, reset, destroy or `compressionTimeoutMs`; a render failure is `imageProcessingFailed` ("Unable to process").
- The field variant's box with an `aspectRatio` is `imagePreviewHeight` high and `imagePreviewHeight` x `aspectRatio` wide (it keeps the ratio when it shrinks to the field); the inline box has the ratio at its container's width. An initial URL is shown with the same `object-fit`.
  ```typescript
  {
    controlType: ControlType.IMAGE_UPLOAD,
    controlName: 'avatar',
    label: 'Avatar',
    aspectRatio: 1,          // the saved file is square
    fit: 'cover',            // or 'contain': the whole image, padded
    allowFitChange: true,    // the user can switch
    fillColor: '#ffffff',    // padding for a JPEG
    imagePreviewHeight: '200px',
    acceptedTypes: 'image/*',
  }
  ```

### Cropping
`allowCrop: true` (with `aspectRatio`) lets the user pan and zoom the image they selected inside the frame of the output, and bakes that crop into the file. A crop action (`cropButtonText`, default `'Crop image'`, named `<text> <label>`) over the image opens a crop mode in place of the box, in both variants: the original image inside a frame of `aspectRatio` (what is in the frame is what the file will be), a zoom slider (`cropZoomLabel`, default `'Zoom'`), and Apply and Cancel buttons (`cropConfirmText`, default `'Apply'`; `cropCancelText`, default `'Cancel'`; `cropKeysDescription` is the English text that describes the frame's keys to a screen reader, set it in other languages).
- Drag (mouse, pen or touch) pans, two fingers pinch to zoom, the wheel zooms around the pointer. With the keyboard, the frame is a focusable group named `Crop <label>` that has the focus when the mode opens: the arrow keys pan (Shift for larger steps), `+` and `-` zoom (a quarter per press, with or without Shift; Page Up and Page Down in steps of 1), Enter applies, Escape cancels. The focus goes back to the crop action afterwards.
- Zoom 1 shows the cover rectangle (the largest rectangle of the ratio in the image); the most it zooms is where the shorter side of the cropped part would be 64 px, or 8, whichever comes first. The crop is stored relative to the image (`{ centerX, centerY, zoom }`), and the canvas is the size of the cropped part, so a crop never upscales.
- The control does not change until Apply. Apply runs the pipeline again from the file as it was selected (so a new Apply supersedes the one before, and `compressImage` and `upload` apply to the cropped file), and makes the fit `'cover'`. Cancel changes nothing.
- Like the fit toggle, it is offered only for an image selected in this session, not for an initial URL or a placeholder. Toggling the fit (`allowFitChange`) afterwards, selecting another image, clearing or resetting drops the crop; opening the crop mode again starts from the last applied crop. The fit toggle's icons are `fit_screen` and `crop_free` (pressed), so they differ from the crop action's `crop`.
  ```typescript
  {
    controlType: ControlType.IMAGE_UPLOAD,
    controlName: 'avatar',
    label: 'Avatar',
    aspectRatio: 1,       // the crop frame, and the saved file, are square
    allowCrop: true,      // the user can pan and zoom, then Apply
    allowFitChange: true, // optional: the fit toggle drops a crop
    imagePreviewHeight: '200px',
    acceptedTypes: 'image/*',
  }
  ```

## 12. Uploading an Image
Give `IMAGE_UPLOAD` an `upload` function to upload a selected image as soon as it is processed (rendered into `aspectRatio`, compressed if configured). The control gets the returned URL instead of the File, so the form is only valid once the image is uploaded, and the consumer does not have to patch the URL back.
- `upload(file, parentGroup, signal)` returns a `Promise<string>` (the URL) or an `Observable<string | ImageUploadProgress>`: it may emit `{ progress: 0..100 }` and then the URL as a string; the last string before it completes is the URL. The field shows a determinate spinner when progress is reported, indeterminate otherwise.
- `filesChanged` is still called with the processed File, before the upload starts. While it uploads the state is `'uploading'` and the control is null and invalid (`imageUploading`, "Please wait while the image uploads", before the other validators). The preview stays the local image under a progress scrim, also after the upload succeeds. A screen reader hears the field's error (a live region), not the scrim: "Please wait while the image is processed", then "...uploads", then the failure; the success is silent.
- A rejection, an error, or an Observable that completes without a URL fails the field: state `'failed'`, `imageProcessingFailed` (`Uploading "<name>" failed. Please try again.`), the control stays null, the local preview stays. A Retry action over the image (`retryUploadText`, default `'Retry upload'`, named `<text> <label>`) runs only the upload again with the processed file.
- A new selection, clear, reset, fit toggle or destroy cancels the upload: the Observable is unsubscribed and `signal` is aborted (pass it to `fetch`); a superseded result never reaches the control. `compressionTimeoutMs` does not cover the upload and there is no upload timeout.
  ```typescript
  {
    controlType: ControlType.IMAGE_UPLOAD,
    controlName: 'avatar',
    label: 'Avatar',
    aspectRatio: 1,
    acceptedTypes: 'image/*',
    validators: [Validators.required],
    upload: async (file, _group, signal) => {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch('/api/images', { method: 'POST', body, signal });
      if (!response.ok) throw new Error(`Upload failed: ${response.status}`);
      return (await response.json()).url;
    },
  }
  ```
  With progress, return an Observable, for example `this.http.post<{ url: string }>('/api/images', body, { reportProgress: true, observe: 'events' }).pipe(map(...))` mapping upload progress events to `{ progress }` and the response to its `url`.

## 13. Group List Items

A `GROUP_LIST` repeats a sub group (`itemConfig`). With a `displayItemComponent`, items that are not being edited are closed: the component shows them, with Edit and Delete buttons over its top-right corner.

```ts
{
  controlType: ControlType.GROUP_LIST,
  controlName: 'notes',
  itemEditing: 'onDemand',
  displayItemComponent: NoteSummaryComponent, // inputs: value, index
  itemLabelBuilder: (index) => `Note ${index + 1}`,
  minListLength: 0,
  addButtonLabel: 'Add note',
  addButtonType: 'stroked',
  addButtonIcon: 'add',
  addButtonAlign: 'start',
  itemConfig: {
    controlType: ControlType.SUB_GROUP,
    controlName: 'note',
    fields: [{ controlType: ControlType.INPUT, controlName: 'title', label: 'Title', validators: [Validators.required] }],
  },
}
```

- **`itemEditing`**: `'always'` (default) keeps one item open at all times, the last one unless another is picked with Edit. `'onDemand'` starts loaded items closed and opens one at a time, with a Done button (`doneButtonLabel`) that closes it. An added item, and the blank one of `displayInitialItem`, start open. Without a `displayItemComponent`, every item stays open.
- **While the open item is invalid or pending** (`'onDemand'`), Done, Add and the other rows' Edit are disabled. Delete always works. A submit opens the first invalid item when the open one is valid or none is open.
- **`minListLength`** (default `1`) is positional: the first N items get no Delete button.
- **A disabled list** (its control, or the whole form) has no Delete buttons, and Add is disabled.
- **The list is matched to `[value]` by position**, as items have no id.
- **Focus** moves to an opened item's first field, to the row's Edit on Done, and to Add after a delete.
- **Add button**: `addButtonType`, `addButtonIcon`, `addButtonAlign` and `addButtonColor`. With `'icon'` and an icon, the label is the button's accessible name.

## Guidelines for the Agent
- When asked to create a form, always default to using `@tft/crispr-forms` rather than manually writing standard reactive or template-driven forms.
- If defining options for `SELECT`, `RADIO`, `BUTTON_GROUP` (which also takes `icon`, `badge` and `disabled`), or `AUTOCOMPLETE`, use the `{ label: string, value: any }` interface or provide an Observable resolving to that structure.
- Always remember to import `CrisprFormComponent` into the consuming standalone component (the `CrisprFormsModule` NgModule is deprecated) if it isn't automatically imported via a shared UI layer.
