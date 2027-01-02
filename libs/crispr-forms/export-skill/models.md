# CRISPR Forms Configuration Models

This document serves as a reference for the core configuration models used by the `@tft/crispr-forms` library. When defining a `FormConfig` or any `FieldConfig`, use these structures as your guide. Note: The `MapFieldConfig` is intentionally excluded per integration guidelines.

## Form Config Overview
```typescript
interface FormConfig {
  fields: AnyFieldConfig[]; // The array of controls in the form
  classes?: string[]; // CSS classes applied to the <form> element. Use one to lay the fields out (flex row, grid); field-level `classes` size the fields in it
  errorDictionary?: ErrorDictionary; // Global error messages by validator key
  validators?: ValidatorFn[]; // Cross-field validators
  updateOn?: 'change' | 'blur'; // updateOn of every field that sets none. Default 'change'
  debounceTime?: number; // ms; debounce of every INPUT, TEXTAREA and UNIT_CONVERSION field that sets none
  autoComplete?: string; // HTML autocomplete attribute
  density?: 0 | -1 | -2 | -3 | -4 | -5; // Angular Material density scale; 0 = default, -5 = most compact
  showInvalidErrors?: boolean | InvalidErrorsConfig; // Opt in to a snack bar listing the invalid fields on an invalid submit. true = defaults. Off by default
}
```

### `InvalidErrorsConfig` (options for `showInvalidErrors`)
```typescript
interface InvalidErrorsConfig {
  duration?: number; // How long the snack bar stays open, in ms. 0 = until dismissed. Default 8000
  maxErrors?: number; // How many fields to list, the rest show as "+N more". Default 5
  dismissLabel?: string; // Text of the button that closes it. Default 'Dismiss'
}
```

### `InvalidField` (an entry of `<crispr-form>`'s `invalidFields` signal, the `invalidSubmit` output and `getInvalidFields`)
```typescript
interface InvalidField {
  path: string; // Dot path of the control in the form, e.g. 'photos.1.caption'. Empty for the top-level form
  label: string; // Human name of the field, e.g. 'Caption in Photos 2'
  message: string; // The error message, from the form's errorDictionary or the library defaults
  errorKey: string; // The first error key on the control, e.g. 'required'
  control: AbstractControl;
}
```

## Abstract Field Configurations

### `CrisprFieldConfig` (Base of all fields)
```typescript
interface CrisprFieldConfig {
  controlType?: ControlType; // Required on specific implementations
  classes?: string[]; // Custom classes, added to the field's host element (a direct child of the <form>) and to its inner wrapper div. Style them from a global stylesheet or ::ng-deep, since they sit inside <crispr-form>
  testId?: string; // Explicit data-testid, overrides the controlName-derived id (parent prefix still applies)
}
```

### `CrisprControlConfig` (Base of all input controls)
```typescript
// Extends CrisprFieldConfig
interface CrisprControlConfig<M = null> extends CrisprFieldConfig {
  controlName: string; // The property name in the resulting FormGroup value
  controlType: ControlType;
  validators?: ValidatorFn[]; // Array of standard Angular validators
  updateOn?: 'change' | 'blur'; // 'blur': the control gets the value when the input is left or the form submitted. Wins over FormConfig.updateOn
  computeValue?: (group: FormGroup) => Observable<unknown>; // Reactively compute this field's value
  disabledCallback?: (group: FormGroup) => Observable<boolean>; // Reactively disable/enable this field
  hideDisabled?: boolean; // If true, the field is hidden while disabled: its content is removed and its host is display: none. The control stays in the form group, disabled
  heading?: HeadingConfig; // Display a heading above this specific control
  hint?: string; // Mat-form-field hint text
}
```

### `FieldDescriptors` & `MatFieldProperties` (Common properties)
```typescript
interface FieldDescriptors {
  label: string; 
  info?: { content: string, tooltipPosition?: TooltipPosition, iconName?: string }; // Tooltip info icon
  fieldSuffix?: string;
  placeholder?: string;
}

interface MatFieldProperties {
  appearance?: MatFormFieldAppearance; // 'fill' | 'outline' etc.
  color?: ThemePalette; // 'primary' | 'accent' | 'warn'
}
```

---

## Specific Field Configurations

### Input Field (`ControlType.INPUT`)
```typescript
interface InputFieldConfig extends CrisprControlConfig, FieldDescriptors, MatFieldProperties {
  controlType: ControlType.INPUT;
  inputType?: 'color'|'date'|'email'|'number'|'password'|'search'|'tel'|'text'|'time'|'url';
  /** Only with inputType 'number': control value is a number (empty input -> null) instead of a string. Default false. */
  valueAsNumber?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  step?: number;
  pattern?: string;
  debounceTime?: number; // ms; emit valueChanges once typing pauses. Validates on each keystroke. 0 = off
}
```

### Select Field (`ControlType.SELECT`)
```typescript
interface SelectFieldConfig extends CrisprControlConfig, FieldDescriptors, MatFieldProperties {
  controlType: ControlType.SELECT;
  emptyOptionsMessage?: string;
  multiple?: boolean;
  options: SelectOption[] | Observable<SelectOption[]> | OptionsCallback | Promise<SelectOption[]>;
}

interface SelectOption {
  label: string;
  value: any;
}
```

### Checkbox Field (`ControlType.CHECKBOX`)
```typescript
interface CheckboxFieldConfig extends CrisprControlConfig {
  controlType: ControlType.CHECKBOX;
  label: string; // The label next to the checkbox
  color?: ThemePalette;
  labelPosition?: 'before' | 'after';
}
```

### Button (`ControlType.BUTTON`)
```typescript
interface ButtonConfig extends CrisprFieldConfig, MatFieldProperties {
  label?: string;
  controlType: ControlType.BUTTON;
  type?: 'submit' | 'reset' | 'button'; // The HTML button type
  callback?: (group?: FormGroup, event?: MouseEvent) => unknown; // Custom click handler
  buttonType?: 'raised' | 'flat' | 'stroked' | 'icon'; // Material button variant
  icon?: string;
  disabledOnInvalidForm?: boolean; // Automatically toggles based on overall form status
}
```

### Sub Group (`ControlType.SUB_GROUP`)
```typescript
interface SubGroupConfig extends CrisprControlConfig {
  controlType: ControlType.SUB_GROUP;
  fields: AnyFieldConfig[]; // The nested controls
}
```

### Form Group List / Form Array (`ControlType.GROUP_LIST`)
```typescript
interface FormGroupListConfig extends CrisprControlConfig {
  controlType: ControlType.GROUP_LIST;
  itemConfig: SubGroupConfig; // The config representing a SINGLE item in the list
  itemLabelBuilder?: (index: number) => string;
  minListLength?: number;
  displayInitialItem?: boolean; // Start an empty list with one blank item
  displayItemComponent?: Type<unknown>; // Shows a closed item. Receives `value` (the item's value) and `index`
  itemEditing?: 'always' | 'onDemand'; // Default 'always'. 'onDemand' needs a displayItemComponent
  doneButtonLabel?: string; // 'onDemand' only. Default 'Done'
  addButtonLabel?: string; // Default 'ADD ITEM'
  addButtonColor?: ThemePalette;
  addButtonType?: 'raised' | 'flat' | 'stroked' | 'icon'; // Default 'raised'. 'icon' needs an addButtonIcon, else raised
  addButtonIcon?: string; // A Material icon name
  addButtonAlign?: 'start' | 'end'; // Default 'end'
}
```

### Autocomplete Field (`ControlType.AUTOCOMPLETE`)
```typescript
interface AutocompleteFieldConfig extends CrisprControlConfig, FieldDescriptors, MatFieldProperties {
  controlType: ControlType.AUTOCOMPLETE;
  typeToEmit?: boolean;
  typeDebounceTime?: number;
  emptyOptionsMessage?: string;
  options: AutocompleteOptionsCallback;
  autoActiveFirstOption?: boolean;
  imageUrlParam?: string;
  displayWith?: (options: SelectOption[]) => (value: unknown) => string;
}
```

### Autocomplete Chiplist Field (`ControlType.AUTOCOMPLETE_CHIPLIST`)
```typescript
interface AutocompleteChiplistFieldConfig extends AutocompleteFieldConfig {
  controlType: ControlType.AUTOCOMPLETE_CHIPLIST;
  chipsSelectable?: boolean;
  areChipsRemovable?: boolean;
  allowDuplicates?: boolean;
  duplicateCompareFunction?: (chip: SelectOption, availableOption: SelectOption) => boolean;
  separatorKeyCodes?: number[];
  tabToSelect?: boolean;
  /** Optional. When set, adds a "Create New" option at the bottom of the autocomplete dropdown
   *  that opens an inline CDK overlay sub-form for creating a new chip with a complex value. */
  createChip?: CreateChipConfig;
}

interface CreateChipConfig {
  /** Label for the "Create New" option in the autocomplete dropdown. Defaults to '+ Create New'. */
  createLabel?: string;
  /** Fields to render inside the create-chip overlay sub-form. */
  fields: AnyFieldConfig[];
  /** Called when the user submits the sub-form. Must return an Observable that emits the new SelectOption. */
  submitChip: (group: FormGroup) => Observable<SelectOption>;
  /** Label for the submit button inside the overlay. Defaults to 'Add'. */
  submitLabel?: string;
}
```

### Datepicker Field (`ControlType.DATEPICKER`)
```typescript
interface DatepickerFieldConfig extends CrisprControlConfig, MatFieldProperties {
  controlType: ControlType.DATEPICKER;
  label: string;
  min?: Date;
  max?: Date;
  startView?: 'month' | 'year' | 'multi-year';
  startAt?: Date | ((group: FormGroup) => Observable<Date>) | null;
  touchUi?: boolean;
  datepickerFilter?: (date: Date) => boolean;
  /** A standalone component rendered in the calendar's footer (`mat-datepicker-actions`). Its buttons only work if the component imports the Material directives they use: `MatDatepickerCancel` for `matDatepickerCancel` and `MatDatepickerApply` for `matDatepickerApply` (from `@angular/material/datepicker`). */
  datepickerActions?: ComponentType<any>;
  /** Show a small text clear button next to the toggle while the control has a value and is enabled. Clicking it empties the control and marks it dirty and touched, so a required field shows its required error. Defaults to false. */
  clearable?: boolean;
  /** The clear button's visible text. Only used when `clearable` is true. Defaults to 'Clear'. */
  clearButtonLabel?: string;
}
```

### Divider (`ControlType.DIVIDER`)
```typescript
// Subclass of FieldConfig, does not have label/controlName
interface DividerConfig extends CrisprFieldConfig {
  controlType?: ControlType.DIVIDER;
  vertical?: boolean;
}
```

### File Upload Field (`ControlType.FILE_UPLOAD`)
```typescript
interface FileUploadFieldConfig extends CrisprControlConfig, MatFieldProperties {
  controlType: ControlType.FILE_UPLOAD;
  label: string;
  /** Called with the selected (or dropped) files after they have been set as the control value */
  filesChanged?: (parentGroup: FormGroup, files: FileList) => void;
  allowMultipleFiles?: boolean;
  showClearFilesButton?: boolean;
  acceptedTypes?: string;
  dropZoneText?: string;
  // If Using Upload Button. `uploadComponent.isUploaded` may be assigned asynchronously (e.g. when the
  // upload finishes); it is signal-backed, so the field re-renders without zone.js
  uploadFiles?: (parentGroup: FormGroup, files: FileList, uploadComponent: AbstractUploadComponent) => Promise<unknown> | unknown;
  showUploadProgress?: boolean;
  disableOnUpload?: boolean;
}
```

### Heading (`ControlType.HEADING`)
```typescript
interface HeadingConfig extends CrisprFieldConfig {
  controlType?: ControlType.HEADING;
  typographyClass?: string;
  label: string;
}
```

### Image Upload Field (`ControlType.IMAGE_UPLOAD`)
```typescript
type ImageProcessingState = 'idle' | 'processing' | 'uploading' | 'failed';

/** What an upload Observable emits besides the url */
interface ImageUploadProgress {
  progress: number; // 0-100
}

interface ImageUploadFieldConfig extends CrisprControlConfig, MatFieldProperties {
  controlType: ControlType.IMAGE_UPLOAD;
  label: string;
  /** Called with the final processed (e.g. compressed) File once it has been set as the control value */
  filesChanged?: (parentGroup: FormGroup, file: File) => void;
  /**
   * Called on every processing state change. Control validity is already updated, so parentGroup.status is current.
   * While 'processing' the control is invalid (`imageProcessing` error), while 'uploading' too (`imageUploading` error);
   * after 'failed' it is invalid (`imageProcessingFailed` error with a `message`) until another image is selected,
   * the field is cleared, or (after a failed upload) the upload is retried.
   */
  processingStateChange?: (state: ImageProcessingState, parentGroup: FormGroup) => void;
  /**
   * Uploads a selected image as soon as it is processed and sets the control to the returned URL instead of the File.
   * Receives the processed File (what filesChanged got, called first), the group, and an AbortSignal that is aborted when
   * the upload is superseded (new selection, clear, reset, fit toggle, destroy). A Promise resolves to the URL; an Observable
   * may emit ImageUploadProgress objects and then the URL as a string (the last string before it completes is the URL).
   * While it runs the state is 'uploading', the control is null and invalid (`imageUploading`: "Please wait while the image
   * uploads", before the other validators). A rejection, an error, or completing without a URL gives state 'failed'
   * (`imageProcessingFailed`: `Uploading "<name>" failed. Please try again.`), the control stays null, the processed file is kept
   * and a Retry action (retryUploadText) runs the upload again without processing the image again. The preview stays the local
   * image. compressionTimeoutMs does not cover the upload; there is no upload timeout.
   */
  upload?: (file: File, parentGroup: FormGroup, signal: AbortSignal) => Promise<string> | Observable<string | ImageUploadProgress>;
  retryUploadText?: string; // Text and tooltip of the Retry action shown over the image after an upload failure; its accessible name is `<text> <label>`. Default 'Retry upload'
  acceptedTypes: string;
  fileName?: string;
  mapInputValueToUrl?: (inputValue: any) => string | null | undefined; // Maps a control value that is not an image URL (e.g. a stored object) to the URL to show. Return '', null or undefined for a value with no image: the field shows the dropzone, or the placeholder (a value that is a string is still shown as it is for null or undefined)
  /** @deprecated Unused; will be removed in the next major version. */
  selectFilesButtonType?: 'raised' | 'flat' | 'stroked' | 'icon';
  variant?: 'field' | 'inline'; // 'inline': no form field frame; the box fills its container's width, the image covers it, the label is hidden (still names the buttons) unless showLabel, hint and errors are in a line under the box (it takes space only with a hint or validators), processing shows a scrim over the box and the image that was there. CSS: --crispr-image-upload-radius (default --mat-sys-corner-medium), --crispr-image-upload-actions-inset (default 8px). Default 'field'
  aspectRatio?: number; // width / height of the box, e.g. 16 / 9. The image in the box is the file the control gets: a selected image is rendered into this ratio (see fit) before it is compressed, in its own type when that is PNG, JPEG or WebP, else as a PNG (extension .png); never upscaled; an image already at the ratio passes through as the same file; the canvas is capped at 16777216 px and drawn at maxWidthOrHeight when set. Inline: the box has the ratio at its container's width. Field: the box is imagePreviewHeight high and imagePreviewHeight x aspectRatio wide (keeps the ratio when it shrinks), instead of hugging the image. Without it the file passes through unchanged and the inline box height is imagePreviewHeight
  fit?: 'cover' | 'contain'; // How a selected image is rendered into aspectRatio. 'cover' crops from the center to the largest rectangle of that ratio inside the image; 'contain' keeps the whole image, centered, padded to the smallest rectangle of that ratio around it (transparent, or fillColor for a JPEG). An initial value (URL) is not rendered, only shown with this fit. Default 'cover'
  allowFitChange?: boolean; // Shows a toggle over the image to switch cover/contain for an image selected in this session (it renders again from the file as selected; not shown for an initial value; clear and reset forget it; a new selection starts from fit). Needs aspectRatio. Default false
  fitToggleText?: string; // Text of the fit toggle and its accessible name (with the label); the toggle has aria-pressed, true while the whole image is shown (contain), shown by its icon (fit_screen, crop_free when pressed). Default 'Show whole image'
  allowCrop?: boolean; // Lets the user crop an image selected in this session: a crop action over the image opens a crop mode in place of the box (the original image in a frame of aspectRatio; drag to pan, pinch or wheel or the Zoom slider to zoom; keyboard: arrows pan, Shift for larger steps, + and - zoom (Page Up and Page Down in larger steps), Enter applies, Escape cancels). Apply renders the file again from the selected file with the crop baked in (a cover render, so the fit becomes cover); Cancel changes nothing. Zoom 1 is the cover rectangle, up to where the shorter side would be 64 px, or 8. Toggling the fit afterwards, a new selection, clear or reset drop the crop; reopening starts from the last applied crop. Needs aspectRatio; not offered for an initial value or a placeholder. Default false
  cropButtonText?: string; // Text and tooltip of the crop action; its accessible name is `<text> <label>`. Default 'Crop image'
  cropConfirmText?: string; // Text of the Apply button of the crop mode. Default 'Apply'
  cropCancelText?: string; // Text of the Cancel button of the crop mode. Default 'Cancel'
  cropZoomLabel?: string; // Label of the zoom slider of the crop mode. Default 'Zoom'
  cropKeysDescription?: string; // The accessible description of the crop frame: what a screen reader reads about its keys. Default 'The arrow keys move the visible part of the image, with Shift in larger steps. Plus and minus zoom, Page Up and Page Down in larger steps. Enter applies the crop and Escape cancels it.'
  fillColor?: string; // Any CSS colour: the padding of 'contain' for a JPEG, which has no transparency (PNG and WebP padding is transparent). Default '#ffffff'
  showLabel?: boolean; // inline only: show the label above the box. Default false
  showClearFilesButton?: boolean; // Show the Clear action over a set image. Default true
  showResetButton?: boolean; // Show the Reset action while there is an initial value and the control's value differs from it. Default false
  actionsVisibility?: 'hover' | 'always'; // When the edit/clear/reset actions show over the image: on hover or keyboard focus (always visible without hover), or permanently. Default 'hover'
  placeholderImageUrl?: string; // Image shown while the field has none, instead of the dropzone. A button that opens the file picker; never the control's value
  editButtonText?: string; // Text of the edit action and its accessible name (with the label). Default 'Change image'
  selectButtonText?: string; // Text of the Select button of an empty field without a placeholder. Default 'Select image'
  clearFilesButtonText?: string; // Default 'Remove image'
  resetFilesButtonText?: string; // Default 'Undo changes'
  dropZoneText?: string;
  compressImage?: boolean;
  targetCompressedImageFileSizeMb?: number;
  minCompressionThresholdMb?: number;
  maxWidthOrHeight?: number;
  useWebWorker?: boolean;
  compressionTimeoutMs?: number; // How long a selected image may take to process before the field fails (imageProcessingFailed, 'took too long' message). 0 disables. Does not cover `upload`. Default 30000
  imagePreviewHeight?: string;
}
```

`<crispr-form>` also exposes the aggregate of all its image fields (sub-groups and group list items included) as `processingState: Signal<ImageProcessingState>` ('processing' if any field is processing, else 'uploading' if any is uploading, else 'failed' if any failed, else 'idle') and a `processingStateChange` output (changes only, not the initial 'idle'). `getProcessingState(control: AbstractControl): ImageProcessingState` is the pure function behind them.

### Radio Field (`ControlType.RADIO`)
```typescript
interface RadioFieldConfig extends CrisprControlConfig, MatFieldProperties {
  controlType: ControlType.RADIO;
  label?: string; // Visible label of the group and its accessible name. Without it, heading.label names the group
  options: OptionsType; // Same as SelectField OptionsType
}
```

### Button Group Field (`ControlType.BUTTON_GROUP`)
```typescript
interface ButtonGroupFieldConfig extends CrisprControlConfig {
  controlType: ControlType.BUTTON_GROUP;
  label?: string; // Visible label of the group and its accessible name. Without it, heading.label names the group
  info?: Info;
  options: OptionsType<ButtonGroupOption>; // OptionsType is generic over the option type, default SelectOption
  multiple?: boolean; // The value is an array of option values (in the order picked) when true. Default false
  appearance?: MatFormFieldAppearance; // 'fill' (tonal surface) or 'outline' (tiles). Unset: MAT_FORM_FIELD_DEFAULT_OPTIONS, then 'fill'; does not follow `multiple`
  columns?: number; // Grid with this many columns. Omitted: one row of equal-width buttons
  hideSelectionIndicator?: boolean; // Hide the check indicator shown in multiple mode. Default false
}

interface ButtonGroupOption extends SelectOption {
  icon?: string; // Material icon name shown before the label
  badge?: string; // Short text at the end of the button, e.g. "Primary"
  disabled?: boolean;
}
```

A single mode group can't be unselected by clicking the selected button again. To let users cancel a choice, add an option such as `{ label: 'None', value: null }`. It starts selected while the control's value is `null`, and `Validators.required` rejects it. If "None" is an answer to a required field, use a value such as `'none'`.

### Color Picker Field (`ControlType.COLOR_PICKER`)
```typescript
interface ColorPickerFieldConfig extends CrisprControlConfig {
  controlType: ControlType.COLOR_PICKER;
  label?: string; // Visible label of the field and its accessible name
  info?: Info;
  fieldSuffix?: string;
  placeholder?: string; // Shown while no color is chosen
  mode?: 'both' | 'list' | 'wheel'; // 'both' shows "Color list" and "Color wheel" tabs; the others show only that panel, without tabs. Default 'both'
  colors?: OptionsType<ColorOption>; // Any number of colors: array, promise, observable or function of the group. Omitted: DEFAULT_COLOR_PALETTE (12 Material colors)
  listMaxHeight?: string; // Any CSS length: the height the list grows to before it scrolls. Default '320px'
  appearance?: MatFormFieldAppearance; // Unset: MAT_FORM_FIELD_DEFAULT_OPTIONS, then 'fill'
  color?: ThemePalette;
}

interface ColorOption extends SelectOption {
  value: string; // '#RRGGBB' ('RRGGBB' and lowercase are accepted and stored as '#RRGGBB')
}
// The control's value is a '#RRGGBB' string (uppercase), or null. The field shows the label of the ColorOption whose
// value matches (ignoring case), else "Custom".
```

### Slider Field (`ControlType.SLIDER`)
```typescript
interface SliderFieldConfig extends CrisprControlConfig {
  controlType: ControlType.SLIDER;
  label: string;
  color?: ThemePalette;
  displayWith?: (value: number) => string | number;
  max?: number;
  min?: number;
  step?: number;
  discrete?: boolean;
  tickInterval?: number | 'auto';
  displayLimits?: boolean;
}
```

### Textarea Field (`ControlType.TEXTAREA`)
```typescript
interface TextareaFieldConfig extends CrisprControlConfig, FieldDescriptors, MatFieldProperties {
  controlType: ControlType.TEXTAREA;
  rows?: number;
  debounceTime?: number; // ms; like InputFieldConfig
}
```

### Map Field (`ControlType.MAP`)
```typescript
interface MapFieldConfig extends CrisprControlConfig, FieldDescriptors, MatFieldProperties {
  controlType: ControlType.MAP;
  label: string;
  center?: google.maps.LatLngLiteral;
  location?: string;
  options?: google.maps.MapOptions;
  /** Optional overrides for the Places Autocomplete request.
   *  `input` is always set from the search term and cannot be overridden here.
   *  Defaults: includedPrimaryTypes: ['postal_code', 'administrative_area_level_2', 'administrative_area_level_3'],
   *            language: 'en-US', region: 'us'. */
  searchAutocompleteRequest?: Omit<google.maps.places.AutocompleteRequest, 'input'>;
  debounceTime?: number;
  markers?: (map: GoogleMap, group: FormGroup) => Observable<TftMapMarker[]>; // each marker needs a `position`; markers without one are skipped (with a console warning in dev mode)
  infoWindowTemplateBuilder?: (props: TftMapMarker) => string;
  valueDisplayKey?: string;
  onMove?: (map: GoogleMap, group: FormGroup) => unknown;
}
```

### Unit Conversion Field (`ControlType.UNIT_CONVERSION`)
```typescript
interface UnitConversionFieldConfig<ST = unknown, UT = unknown> extends CrisprControlConfig, FieldDescriptors, MatFieldProperties {
  controlType: ControlType.UNIT_CONVERSION;
  initialDisplayValueConversion: (value?: ST, displayedUnit?: UT) => number | null; // value is passed as stored (0 stays 0, missing is null); return null to leave the display empty
  storedValueConversion: (value?: string, displayedUnit?: UT) => number | null; // runs on the user's changes, never on load; null for an empty display value when null and 0 differ
  min?: number; // In the STORED unit, validates the stored value; the message shows it in the selected unit
  max?: number; // Like min
  debounceTime?: number; // ms; like InputFieldConfig
  step?: number;
  showUnitSelect: boolean;
  selectableUnits?: (group: FormGroup) => OptionsType;
  initialDisplayUnit?: UT;
}
```
