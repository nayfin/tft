# Changelog

## Unreleased

### Added
- A `COLOR_PICKER` field (`ControlType.COLOR_PICKER`, `ColorPickerFieldConfig`): a form field that opens a popover to choose a color. The value is a `#RRGGBB` string (uppercase); other formats and alpha are not supported. `mode` (`'both'` by default, `'list'` or `'wheel'`) picks the popover's panels: `'both'` shows "Color list" and "Color wheel" tabs, the others show one panel without tabs. `colors` (`OptionsType<ColorOption>`, an array, promise, observable or function of the form group) is the list, with any number of colors: it is four wide, gains a row for every four colors and scrolls past `listMaxHeight` (default `'320px'`); without it a palette of twelve Material colors (`DEFAULT_COLOR_PALETTE`) is used. The field shows a swatch, the label of the listed color the value matches (ignoring case) or "Custom", and the hex. Picking a list color sets the value and closes the popover; the wheel (pointer or arrow keys for hue and saturation, a brightness slider, a hex input) sets it on OK, and Cancel, Escape or a click outside discard. `appearance` follows the form field appearances, and the colors follow the Material theme (`--mat-sys-*` tokens). The field is a lazy chunk like the other fields.
- The `COLOR_PICKER` popover follows the form's `density`: it is in the overlay, outside `<crispr-form>`, so it reads the density from the form around the field and sets the Material density tokens of its form field, buttons and tabs itself. The tab height is Material's `--mat-tab-container-height` (48px at the default density).
- The color helpers `normalizeHex`, `isHexColor`, `hexToHsv`, `hsvToHex` and `contrastInk` (and the `Hsv` type) are exported from `@tft/crispr-forms`.
- `@tft/crispr-forms-testing`: `testColorPickerField` (picked up by `testForm` and `testField`) and the `getColorPicker`, `getColorPickerInput`, `openColorPicker`, `getColorPickerPanel` and `selectColorPickerSwatch` helpers.

### Fixed
- `UNIT_CONVERSION`: disabling the control (`disable()`, a disabled form, `disabledCallback`) disables the visible number input and unit select, and enabling it restores them. Before only the stored control was disabled.
- `UNIT_CONVERSION`: a value set on the control after the field has rendered (`setValue`, `patchValue`, with or without `emitEvent`, including a `[value]` patch) updates the number shown, converted to the selected unit, and is not converted back and stored again. A `[value]` change after a unit change used `initialDisplayUnit`; it now uses the selected unit. A value patched before the field rendered is shown and kept.
- **Check:** `UNIT_CONVERSION`'s `min` and `max` are now in the **stored** unit and validate the stored value, the same limit for every selectable unit. They used to be in display units and only set on the number input, so convert existing limits (for example `min: 1` for one foot stored in meters becomes `min: 0.3048`). A value outside them makes the control invalid with a `min` or `max` error, so it is in `invalidFields` and the snack bar; the error's `min` / `max` and `actual` are converted to the selected unit with `initialDisplayValueConversion`. The number input's `min` / `max` attributes get the converted limits.
- **Check:** `UNIT_CONVERSION` shows the errors of its control (`min`, `max` and the config's `validators`, which check the stored value) under the field once it has been left or the form submitted, with the input outlined in the error color. Before they had no message.
- **Check:** `UNIT_CONVERSION` is now marked dirty when the user types, and touched when the user leaves the number input or unit select, like other fields.

## 21.9.1

### Fixed
- An `IMAGE_UPLOAD` field whose `mapInputValueToUrl` returns `''`, `null` or `undefined` for a stored object (for example `{ downloadUrl: '' }` or `{}`) now has no image: it shows the dropzone, or the placeholder. The stored value itself was used as the image URL, and without `aspectRatio` the box was then 0px wide, so neither the dropzone nor the progress spinner could be seen. The control keeps the stored value, so `Validators.required` still passes for such an object. A stored string is still shown as it is when the mapper returns `null` or `undefined` for it, and a field without `mapInputValueToUrl` is unchanged. **Check** a `mapInputValueToUrl` that returns `''` for a value that is already a URL string (with `upload` the control holds one): that now shows no image. Also **check** one that returns `null` or `undefined` for a non-string value that is itself usable as an image source (a `URL`, or a `DomSanitizer` `SafeUrl`): return the value from the mapper to keep showing it.
- `mapInputValueToUrl` can type its parameter as what you store, for example `(value: { downloadUrl: string }) => value.downloadUrl`, and may return `null` or `undefined`. With `strict` (`strictFunctionTypes`) a typed parameter was a type error, because the parameter was `unknown`; it is now `any`.

## 21.9.0

### Added
- A new layout for the `IMAGE_UPLOAD` field: it looks like an image you change in place. Once an image is set, the preview box hugs it and clicking it opens the file picker. The edit, clear and reset actions are icon buttons in the image's top-right corner (named `<text> <label>`, with a tooltip), revealed on hover or keyboard focus, and always visible on devices that can't hover. The image itself is not a tab stop and is hidden from screen readers: the edit action is the keyboard and screen reader way in. A file dropped on the image, or on the placeholder, replaces it. The field fits the form field appearances (`outline` and `fill`) and Material 3 tokens.
- `placeholderImageUrl` on `IMAGE_UPLOAD`: an image shown while the field has none, instead of the dropzone. It is a button that opens the file picker, and it is never the control's value. Without it an empty field keeps the dropzone, now in the Material 3 style (a thin dashed outline-variant border, an add-photo icon and the text exactly as configured, where the heading used to be styled as an `<h2>`), with the Select button (a stroked button) inside it under the text, next to a Reset button when `showResetButton` applies and the field's initial image has been cleared.
- `editButtonText` (default `'Change image'`): the text of the edit action and, with the label, its accessible name.
- `showResetButton` (default `false`): shows the Reset action while the field has an initial value and the control's value differs from it.
- `actionsVisibility` (`'hover'`, the default, or `'always'`): when the actions show over the image.
- `variant: 'inline'` on `IMAGE_UPLOAD`: the field without a form field frame, for an image that changes in place on a page (a cover image on a card, a profile banner) and is still bound to the control. The box fills its container's width and the image covers it. The box's height comes from the new `aspectRatio` (for example `16 / 9`, the CSS `aspect-ratio`, see below) or else `imagePreviewHeight`. The label is hidden, but still names the buttons, unless `showLabel` shows it above the box in the style of the button group's label. The hint and the error (including a failed image's message) are in a line under the box, which takes space only when the field has a hint or validators (then 16px, so the content below doesn't jump when an error appears). While an image processes, a scrim with a progress indicator covers the box, over the image that was there, instead of replacing it. The box turns its border (dropzone) or gets a ring (image, placeholder) in the error colour when the control is invalid and touched. Set the CSS custom property `--crispr-image-upload-radius` for other corners (the default is `--mat-sys-corner-medium`) and `--crispr-image-upload-actions-inset` to move the actions (default `8px`). The default variant is `'field'`, as before.
- `aspectRatio` on `IMAGE_UPLOAD` (both variants): the image a user sees in the box is the file the control gets. A selected image is rendered into the ratio on a canvas, before it is compressed (so `compressImage` and its thresholds apply to the rendered file), and the control's value and `filesChanged` get that file. It is rendered in the source's type when that is a PNG, JPEG or WebP, and as a PNG (with the extension changed to `.png`) otherwise, for example for a GIF or an SVG; the rest of the name is kept, and `fileName` still wins. The image is never upscaled, and an image that already has the ratio is passed through as it is (the same file, so a JPEG is not recompressed). The canvas is capped at 16777216 pixels (the limit of Safari on iOS; a browser over its limit gives a blank image), scaling the image down when `'contain'` would pad a big photo beyond it, and with `maxWidthOrHeight` set the image is drawn at that size straight away. Without `aspectRatio` the file passes through unchanged, as before. The inline box has the ratio at its container's width; the field variant's box is `imagePreviewHeight` high and `imagePreviewHeight` x `aspectRatio` wide (it keeps the ratio when it shrinks to the field), where it used to hug the image. An initial value (a URL) is not rendered, it is only shown with the same fit.
- `fit` (`'cover'`, the default, or `'contain'`): how a selected image is rendered into `aspectRatio`. `'cover'` crops from the center to the largest rectangle of that ratio inside the image; `'contain'` keeps the whole image, centered, and pads it to the smallest rectangle of that ratio around it. The padding of a PNG or WebP is transparent.
- `fillColor` (default `'#ffffff'`): the colour of the padding for `'contain'` when the file is a JPEG, which has no transparency.
- `allowFitChange` (default `false`) and `fitToggleText` (default `'Show whole image'`): a toggle button over the image (an icon button named `<text> <label>`, pressed while the whole image is shown; its icon is `fit_screen`, and `crop_free` when pressed) that switches between `'cover'` and `'contain'` for the image the user selected, by rendering it again from the file as it was selected. It is not shown for an initial value, which can not be rendered again, and clearing or resetting the field forgets the selected file. A new selection starts from `fit` again. The keyboard focus returns to the toggle once the render is done.
- Rendering a selected image is part of its processing: it shows the same `processing` state (and the progress scrim of the inline variant), is cancelled by a new selection, a clear, a reset, the field being destroyed and `compressionTimeoutMs` like a compression is, and a render that fails is a failed image (`imageProcessingFailed`, "Unable to process"). The "took too long" message says `Processing` instead of `Compressing` when `compressImage` is off.
- `upload` on `IMAGE_UPLOAD`, and the `ImageUploadProgress` type (`{ progress: number }`, 0 to 100): uploads a selected image as soon as it is processed, and sets the control to the returned URL instead of the File, so the consumer no longer starts the upload in `filesChanged` and patches the URL back. `upload(file, parentGroup, signal)` returns a `Promise<string>` (the URL) or an `Observable<string | ImageUploadProgress>`: it may emit progress objects and then the URL as a string, and the last string emitted before it completes is the URL. The pipeline is render, compress, upload; `filesChanged` still fires with the processed File, before the upload starts, and without `upload` nothing changes (the control gets the File). The field shows the processed image (the local preview) under the progress scrim, with a determinate spinner when progress is reported and an indeterminate one otherwise, and a screen reader hears "Please wait while the image uploads", the control's error (see Fixed); after a success the preview stays the local image, it does not switch to the URL.
- The `'uploading'` state of `ImageProcessingState` and the `imageUploading` error: while an image uploads the control is null and invalid with `imageUploading` ("Please wait while the image uploads", listed before the config's validators like `imageProcessing`, so a required image shows it rather than "This field is required"), and `processingStateChange` reports `'uploading'`. The message is in `defaultErrors` and can be overridden through the `errorDictionary`. As for `imageProcessing`, the inline variant hides the message visually while the scrim is shown, and a screen reader still hears it.
- A failed upload (a rejected Promise, an errored Observable, or one that completes without a URL) puts the field in the `'failed'` state with the `imageProcessingFailed` key and the message `Uploading "<name>" failed. Please try again.`; the control stays null and the local preview stays in the box (not the placeholder). The processed file is kept, and a Retry action (an icon button, `refresh`) over the image runs only the upload again, without rendering or compressing the image again. `retryUploadText` (default `'Retry upload'`) is its tooltip and, with the label, its accessible name. It is shown only after an upload failure, not after a processing failure.
- A new selection, a clear, a reset, a fit toggle and the field being destroyed cancel the upload: the Observable is unsubscribed and the `AbortSignal` passed to `upload` is aborted, so a fetch based upload can stop. A superseded upload's result never reaches the control. `compressionTimeoutMs` does not cover the upload and there is no upload timeout. The fit toggle stays available after the upload (it renders the selected file again and uploads it again).
- `allowCrop` (default `false`) on `IMAGE_UPLOAD`, with `cropButtonText` (`'Crop image'`), `cropConfirmText` (`'Apply'`), `cropCancelText` (`'Cancel'`), `cropZoomLabel` (`'Zoom'`) and `cropKeysDescription` (the text that describes the frame's keys to a screen reader, in English by default): lets the user crop the image they selected, with a crop action (an icon button, `crop`, named `<text> <label>`) over the image that opens a crop mode in place of the box, in both variants. The mode shows the original image inside a frame of `aspectRatio`, which is what the file will be; drag (mouse, pen or touch) pans, two fingers pinch to zoom, the wheel zooms around the pointer, and a zoom slider, an Apply and a Cancel button sit under the frame. The frame is a focusable group named `Crop <label>` that takes the focus when the mode opens: the arrow keys pan (Shift for larger steps), `+` and `-` zoom (one step of a quarter, whether or not Shift types the character; Page Up and Page Down zoom in steps of 1), Enter applies and Escape cancels; the focus goes back to the crop action. Zoom 1 shows the cover rectangle, and the most it zooms is where the shorter side of the cropped part would be 64 px, or 8. Apply runs the pipeline again from the file as it was selected with the crop baked in (a cover render, so the fit becomes `'cover'`; the render, compression and upload apply to the cropped file, and a newer selection, clear, reset or fit toggle supersedes it); Cancel and the control are untouched until then. It needs `aspectRatio` and, like the fit toggle, is offered only for an image selected in this session, not for an initial value or a placeholder. Toggling the fit afterwards, a new selection, a clear or a reset drop the crop, and opening the mode again starts from the last applied crop.
- `@tft/crispr-forms-testing`: `testImageUploadField` (picked up by `testForm` and `testField`), which checks an `IMAGE_UPLOAD` config's label (and its action names), selecting an image, the remove action, the required error after a clear and the image box's `aspectRatio`, and the `getImageUpload`, `getImageUploadImage`, `selectImage`, `getImageUploadAction` (`'edit'`, `'remove'`, `'undo'`, `'fit'`, `'crop'` or `'retry'`, found by the accessible name `<text> <label>`) and `waitForImageIdle` helpers.

### Changed
- **Check:** while an image processes, the `IMAGE_UPLOAD` field's default (`'field'`) variant keeps the image (or the placeholder, or the dropzone) in its box under a progress scrim, as the inline variant does, where it used to swap the box for a progress bar (`<crispr-selected-file>`). The box keeps its size, so the layout no longer jumps. Tests that look for `crispr-selected-file` while processing should look for the scrim, which has the same `data-testid="image-processing"`. After a failure the old image still does not come back.
- **Check:** the image scrim (`data-testid="image-processing"`) no longer has `role="status"` or the visually hidden text `Compressing: <name>`, `Processing: <name>` or `Uploading: <name>`. It would have said the same thing as the field's error, which is now the one announcement, a second time. The scrim keeps its progress indicator (`role="progressbar"`, with its value when the upload reports progress). Tests that read the scrim's text or role should read the field's error (`p.tft-control-error`) instead.
- **Check:** `ImageProcessingState` has a new member, `'uploading'`, so a `switch` over it that covered every case no longer does (add the case, or a default), and the `processingState` of `<crispr-form>` can now be `'uploading'` (the order is `'processing'`, then `'uploading'`, then `'failed'`, then `'idle'`, so an uploading field outranks a failed one): `'idle'` checks such as `[disabled]="form.processingState() !== 'idle'"` keep working, while code that compared with `'processing'` only to hold a Save button back should include `'uploading'`. Only fields with `upload` are ever `'uploading'`.
- **Check:** the `IMAGE_UPLOAD` field's Reset action is hidden unless `showResetButton` is set. It used to show whenever the field had an initial value. Set `showResetButton: true` to keep it.
- **Check:** with an image set, Clear and Reset are icon buttons over the image, not text buttons in a row below it, and the Select button is gone (the image and the edit action open the file picker). Code and tests that find these buttons by their visible text, or by the `.button-container` class, no longer find them; use their accessible names (`Remove image <label>`, `Undo changes <label>`, `Change image <label>`). Clear is only offered when there is an image to clear, and the Select button only when the empty field has no placeholder. The dropzone text is a paragraph, no longer an `<h2>`.
- **Check:** the `IMAGE_UPLOAD` field's default texts are in sentence case, as Material 3 writes them: `dropZoneText` is `'Drop an image here'` (was `'DROP FILE HERE'`), `selectButtonText` `'Select image'` (was `'SELECT'`), `clearFilesButtonText` `'Remove image'` (was `'CLEAR'`) and `resetFilesButtonText` `'Undo changes'` (was `'RESET'`). Fields that set these keep their texts; tests that match the old defaults need the new ones.

### Fixed
- Field errors are announced to screen readers (through `@tft/form-validation-handler` 21.5.0, so `@tft/form-validation-handler` `^21.5.0` is now the peer dependency; before this the error text appeared without being announced). The error component is a polite live region that is in the page, empty, from when the field attaches, and its text is set later. This includes an image upload's processing, uploading and failure messages: a screen reader user hears "Please wait while the image is processed", "Please wait while the image uploads" and then the failure, where a processing or upload failure used to be silent. The success is not announced (the error is just emptied). The inline variant hides the "please wait" message visually while the scrim shows (with visually hidden styles, not `display: none`), so it is still announced. An empty `<tft-control-error>` element is now in the page next to every field from the start; it takes no room and `p.tft-control-error`, which only exists while there is a message, is as it was.
- An `IMAGE_UPLOAD` field whose image failed to process showed the failure message twice: in a paragraph with an error icon under the image and again as the field's error. It now shows once, as the field's error. The paragraph (`data-testid="image-processing-failed"`) is gone. **Check** tests that find it; use the field's error instead.
- The image upload field's `showClearFilesButton` and `selectButtonText` options now work. They were in the config and defaults but ignored: the Clear button always showed, and the Select button always read "SELECT". `showClearFilesButton: false` now hides the Clear button, and the Select button shows `selectButtonText`.
- The image upload field's buttons have accessible names that match what they show. The Reset button was announced as "Remove Selected File(s)", the Select button as the control name (for example "avatar") and the Clear button as "Remove Selected File(s)". Each is now its visible text followed by the field's label (for example "Select image Avatar", "Remove image Avatar", "Undo changes Avatar"), so a screen reader user can tell fields apart, and a speech control user can say what they see. **Check** tests that find these buttons by their old `aria-label`.
- `@tft/crispr-forms-testing` declares `@tft/crispr-forms` `^21.9.0` as its peer dependency (it was `^21.8.0`), since its image upload tests use the config options that 21.9.0 adds.

### Deprecated
- `ImageUploadFieldConfig.selectFilesButtonType`. The field never read it, so it has no effect. It will be removed in the next major version.

## 21.8.3

### Fixed
- Reopening a collapsed group list item (one with a `displayItemComponent`) keeps its edits. Its fields were recreated from the value first loaded, which overwrote edits and brought values back after a reset; after an item was added or deleted, chips came up empty instead. Every item's fields are now rendered once, with the item's own value, and stay rendered, hidden while the item is collapsed, so resets and values set by code reach them. All items' fields now load up front, as in a list without a `displayItemComponent`.
- An `AUTOCOMPLETE_CHIPLIST` field follows its control when code sets it to some of the options it knows (its chips and the options it was loaded with), for example `setValue(['apple'])` while Apple and Banana show. The chips used to stay as they were, and the next chip change brought the removed values back.
- A field's `data-testid` follows its group list item's index: after an item is deleted, the fields of the items after it are renamed to their new index (`list[1].name` becomes `list[0].name`).

### Removed
- `FormGroupListComponent.blockValue`. The list no longer uses it: each item keeps the value it was loaded with.

## 21.8.2

### Fixed
- An `AUTOCOMPLETE_CHIPLIST` control holds its options' values from creation and after every change of the form's `[value]`, also inside sub groups and group lists. It used to hold the options themselves (`SelectOption[]`) until the lazily loaded field rendered, and again after a `[value]` change that reused the same options array. The field is still loaded with options. **Check** code that read labels from the control in that window, such as a group list's `displayItemComponent`: an item not yet opened for editing now shows values, as an opened one already did.
- Chips can be cleared from outside: setting the field's value to `null`, or resetting the control or the form, removes the chips and leaves the control at `[]`. A value that is not given (`undefined`) leaves the chips alone.
- A group list given a new `[value]` after the user added or deleted an item now passes it to the items' fields, so their chips no longer come up empty.

## 21.8.0

### Added
- `BUTTON_GROUP` field: a row of buttons, built on Material's button toggles, for picking one option, or several with `multiple: true` (the value is then an array). `appearance` takes the form field names: `'fill'` (one tonal surface where the selected button fills and becomes a pill) or `'outline'` (separate outlined tiles), and when it is left out the group follows the app's `MAT_FORM_FIELD_DEFAULT_OPTIONS`, then `'fill'`, like the form fields; and `columns` lays the buttons out in a grid. Options can have an `icon`, a `badge` and `disabled`; its label and `hint` are styled like a form field's floated label and hint, and in multiple mode a check indicator on each button unless `hideSelectionIndicator` is set.
- `@tft/crispr-forms-testing`: `testButtonGroupField` (picked up by `testForm` and `testField`) and the `getButtonGroup`, `getButtonGroupOption`, `selectButtonGroupOption` and `getButtonGroupHint` helpers.

### Changed
- `OptionsType`, `OptionsCallback`, `AutocompleteOptionsCallback`, `observablifyOptions` and `callOptionsIfFunction` are generic over the option type. The type parameter defaults to `SelectOption`, so existing code compiles unchanged; a button group's options are `OptionsType<ButtonGroupOption>`.
- The form's `density` now also applies to button toggles inside the form. Material's button-toggle density stops at `-4`, so `-5` renders like `-4`.

### Fixed
- A field's initial value of `false`, `0` or `''` now reaches the field. The `value` input and the initial value passed to each field treated every falsy value as "no value", so, for example, a button group option with `value: false` could not be preselected. Only `null` and `undefined` mean no value now. A `UNIT_CONVERSION` field with a stored `0` now shows `0` instead of being blank.
- `@tft/crispr-forms-testing` declares `@tft/crispr-forms` `^21.8.0` as its peer dependency (it was `*`), since its button group tests import types that 21.8.0 adds.

## 21.7.1

### Fixed
- A long hint no longer runs under the next field. Material lays the hint over a one-line space reserved below the field, so a hint that wrapped spilled out of it. The field now grows when its hint wraps; fields with a one-line hint, or none, are unchanged. This applies to every field built on `mat-form-field` (input, select, textarea, datepicker, autocomplete, chiplist, file upload, unit conversion, map) with the default `subscriptSizing: 'fixed'`.
- The checkbox's error no longer overlaps its label. 16px is now reserved below every checkbox field, as for the radio field, so the error sits in that space and the content below doesn't jump when it appears.

## 21.7.0

### Added
- In dev mode, the `MAP` field logs a `console.warn` when `markers` emits markers without a `position`, naming them by `title` (or their index). It warns once per distinct set of such markers, not on every pan or zoom. Those markers are skipped, see below.

### Fixed
- A field's `disabledCallback` and `computeValue` subscriptions kept running after the field was destroyed (for example after its group list item was removed). They now end with the field.
- Deleting a group list item left the display components of the items after it with their old `index`. A `displayItemComponent` now gets its new `index` when its position changes. A display component may also declare `index` as an input (`index = input<number>()`); it is set through the input instead of overwriting it.
- A config that names a control the form group doesn't have, or a `controlType` with no component, now fails with an error naming the control or control type, instead of a `TypeError`. `testForm` from `@tft/crispr-forms-testing` does the same for a config without `fields`.
- The map field's location search failed entirely when one suggestion had no place prediction. Such suggestions are now left out, and the rest are shown.
- The `AUTOCOMPLETE` and `AUTOCOMPLETE_CHIPLIST` fields kept their search and a live `options` observable subscribed after the field was destroyed. They now unsubscribe with the field.

### Changed (may need code updates)
- `CrisprDisplayFieldComponent` (the optional base class for a group list's `displayItemComponent`) no longer extends `CrisprControlComponent`. It only has the `value` input and the plain `index` property. The `config`, `group` and `control` it inherited were never set, so a display component that read them got `undefined`; read `value` instead.
- `CrisprDisplayFieldDirective` no longer has a `group` input. It was never used.
- `config` and `group` are required inputs on the field components and on `CrisprFieldDirective`. Inside `<crispr-form>` nothing changes; a custom field or a direct use of `crisprField` must bind both.
- Map markers without a `position` are skipped. They were created but never shown on the map.
- The library is built with strict type checking, so a few members have more precise types (for example `| undefined` on values that are only set after initialisation). Code that used them without a check may need one.

## 21.6.1

### Fixed
- The edit buttons of a group list item (the pencil shown with a `displayItemComponent`) and the Select button in the map field's marker info window had no `type`, so inside the form they were submit buttons. Clicking an edit pencil fired `submitted` and `invalidSubmit`, opened the invalid fields snack bar when `showInvalidErrors` is on, showed the errors of every field, and in an app that feeds the submitted value back into the form it could drop text typed right afterwards. All buttons in the library now have an explicit `type`. If you (accidentally) relied on the pencil submitting the form, submit it explicitly instead.

## 21.6.0

### Added
- `compressionTimeoutMs` on the `IMAGE_UPLOAD` field: how long a selected image may take to process before the field gives up (default `30000` ms, `0` disables it). On timeout the compression is aborted and the field goes to `failed` with the message `Compressing "<name>" took too long. Please try again or choose a smaller image.`, under the same `imageProcessingFailed` error key as any other failure. A late result of the timed-out compression is ignored, and selecting another image works as usual.
- `processingState` signal on `<crispr-form>`: the aggregate processing state of all its image upload fields (sub-groups and group list items included), `'idle' | 'processing' | 'failed'`. A form without image fields is `'idle'`. Use it to disable a Save button outside the form, instead of wiring the `processingStateChange` callback into every image field's config (that callback still exists and is unchanged).
- `processingStateChange` output on `<crispr-form>`: emits the new `processingState` when it changes. It does not emit the initial `'idle'`, and changes within one change detection tick are coalesced. `submitted` is not blocked while an image is processing.
- `getProcessingState(control)` is exported, for forms built without `<crispr-form>`. It walks the control tree for the `imageProcessing` and `imageProcessingFailed` errors, skipping disabled controls.

### Fixed
- A required image upload showed "This field is required" while an image compressed or after it failed, because its processing error was added after the config's validators and the error display shows the first error. The processing error now comes first, so the field shows "Please wait while the image is processed", then the failure message. After the field is cleared `required` shows again.
- Selecting a file marks the image upload control as touched before it is cleared, so the processing error shows at once, also on a field the user had not touched.

### Changed (may need code updates)
- Image processing now times out after 30 seconds by default (`compressionTimeoutMs`). A compression that took longer used to finish, and now fails with the "took too long" message. Raise `compressionTimeoutMs`, or set it to `0`, to keep the old behaviour.

## 21.5.0

### Added
- `showInvalidErrors` on `FormConfig`, with the `InvalidErrorsConfig` type. It is off by default. With `true` (or an object), submitting an invalid form, from the submit button or `triggerSubmit()`, opens one Angular Material snack bar. It has a "Fix N field(s) to continue" heading, lists the invalid fields as `label: message`, shows "+N more" past `maxErrors` and has a Dismiss button. `InvalidErrorsConfig` sets `duration` (ms, default `8000`, `0` keeps it open until dismissed), `maxErrors` (default `5`) and `dismissLabel` (default `'Dismiss'`). Only one snack bar is open at a time, so a second invalid submit replaces the first. It does not move focus.
- `invalidFields` signal on `<crispr-form>`: what is wrong right now, one `InvalidField` per invalid field in config order, whether or not the fields have been touched. It keeps the same array while nothing observable has changed.
- `invalidSubmit` output on `<crispr-form>`: emits the same array when the form is submitted while invalid. `submitted` is unchanged and still fires for every submit.
- `getInvalidFields(config, group, errorDictionary?)` and the `InvalidField` type (`{ path, label, message, errorKey, control }`) are exported, for lists built outside `<crispr-form>`. Fields are named by `label`, else `heading.label`, else `controlName`, and fields inside sub-groups and group lists as `Street in Address` or `Photo in Photos 2` (`itemLabelBuilder` is used for list items when set). A group's own validator error is listed only when none of its fields are. Messages prefer the form's `errorDictionary` over the defaults.
- `@tft/crispr-forms-testing`: `testRadioField` (picked up by `testForm` and `testField`) and the `getRadioGroup`, `getRadioOption` and `selectRadioOption` helpers.
- Optional `label` on the `RADIO` field. It is shown above the radio group and is the group's accessible name (`aria-labelledby`). A radio with only a `heading` is named from the heading's text (`aria-label`), so existing radios get an accessible name without a config change. `heading` still captions the group as before.

### Fixed
- The `RADIO` field's validation error is shown under its radio group. It was rendered at the end of the form, outside the field (it could overlap the form's last button), and `getError(page, id, 'radio')` from `@tft/crispr-forms-testing` could not find it. The radio group now keeps 16px of space below its options, so the error sits clear of them instead of overlapping, and the content below does not jump when an error appears.

### Changed (may need code updates)
- `@tft/crispr-forms` now requires `@tft/form-validation-handler` `^21.2.0` (it was `^21.1.0`), which exports the `getErrorMessage` it uses. Update both packages together.

## 21.4.0

### Changed (may need code updates)
- The `UNIT_CONVERSION` field now passes the stored value to `initialDisplayValueConversion` unchanged. A stored `0` used to arrive as `null`, so the two could not be told apart. It now arrives as `0`, and only a missing value arrives as `null`. A conversion that treats a falsy `value` as "no measurement" (for example `value ? convert(value) : 0`) now gets `0` for a stored `0` and should check `value == null` instead.
- `storedValueConversion` and `initialDisplayValueConversion` on the `UNIT_CONVERSION` field may now return `null` as well as a number. Return `null` from both for an empty measurement and the field stays `null` on load, so a `required` field is invalid until the user enters a value. Existing configs that return a number keep compiling and behave as before.

## 21.3.0

### Added
- `clearable` and `clearButtonLabel` on the `DATEPICKER` field. With `clearable: true`, a small text button (no icon) appears next to the calendar toggle while the control has a value and is enabled. Clicking it sets the value to `null` and marks the control dirty and touched, so a required field shows its required error. `clearButtonLabel` sets the button's visible text (default `'Clear'`). Both are off by default, so existing forms are unchanged.
- `CrisprControlComponent` exposes `controlValue` and `controlEnabled` signals next to `controlValid` and `controlTouched`. They follow the control when the form changes it from outside the template.
- `@tft/crispr-forms-testing`: `testDatepickerField` covers clearable datepickers, with new `enterDatepickerDate` and `getDatepickerClearButton` helpers.
- `@tft/crispr-forms-testing`: `testDatepickerField` also checks the `cellClassFunction` and `dateClass` options by comparing every day of an open calendar with the classes the config returns, with new `openDatepickerCalendar`, `closeDatepickerCalendar` and `getCalendarDayClasses` helpers.

## 21.2.0

### Fixed
- The field components are lazily loaded again, restoring the chunking of 21.0.x. 21.1.0 to 21.1.3 shipped one bundle that statically imported `@angular/google-maps`, `browser-image-compression` and `@angular/material-date-fns-adapter`. They are no longer part of the entry bundle.

### Changed (may need code updates)
- The field components (`InputFieldComponent`, `SelectFieldComponent`, `MapFieldComponent`, `OptionComponent`, and so on) and `FormGroupListComponent` are exported from the entry point as types only. `SubGroupComponent` and `SubGroupModule` are not exported. They were exported as values in 21.1.0 to 21.1.3, and the exports were reverted because they defeated lazy loading. Type uses such as `ComponentRef<InputFieldComponent>` keep working. `CrisprFormComponent`, `FieldContainerComponent`, the file upload, file dropzone, selected file, heading and info components, the directives and the pipes are still exported as values.

## 21.1.1

### Fixed
- Form group list with a `displayItemComponent`: opening an item for editing no longer opens the last item as well. When nothing is selected the last item is the one open for editing. Adding an item now opens the new item for editing, and deleting an item keeps the selection on the same item (or clears it if that item was deleted).
- A field hidden through `hideDisabled` no longer keeps its place in a flex or grid form. The field component's own element, and any `classes` set on it, used to stay in the layout and leave an empty slot and gap.
- Hints on the input, select, textarea, file upload, autocomplete, chiplist, datepicker and unit conversion fields now follow the control's state when the form changes it from outside the template (`markAsTouched`, `setErrors`, `patchValue`, an async validator finishing). `CrisprControlComponent` exposes this as the `controlValid`, `controlTouched` and `hintVisible` signals.
- The map field no longer has an unused `onSelectLocation` handler. The map was already recentred on the chosen location.
- The `SLIDER` field's `displayWith` falls back to the raw value when it is unset.

## 21.1.0

Angular modernization: standalone, signals, zoneless-ready and `strictTemplates`-clean.

### Added
- `processingState` signal and `processingStateChange` callback on the `IMAGE_UPLOAD` field (`'idle' | 'processing' | 'failed'`). While an image compresses, and after compression fails, the control is invalid with the `imageProcessing` or `imageProcessingFailed` error, so a form can no longer be submitted mid-compression. Buttons with `disabledOnInvalidForm` are disabled in that window.

### Fixed
- `filesChanged` on `IMAGE_UPLOAD` and `FILE_UPLOAD` fires: with the final processed `File`, or the selected or dropped `FileList`, once it is set as the control value. It was declared but never called, so existing callbacks start running.
- An image compression failure no longer breaks the field for later selections. Selecting a new image, clearing, resetting or destroying the field cancels the compression in flight, and the preview no longer replays a stale image.
- Group list items receive their initial values. Nested fields that read only the `value` input (such as `AUTOCOMPLETE_CHIPLIST`) used to start empty and fire their required validators.
- An initial value of `0`, `false` or `''` is no longer turned into `null`. A checkbox seeded with `false` now reports `false`, and `Validators.required` treats it as filled; use `Validators.requiredTrue` for "must be ticked".
- `@tft/crispr-forms-testing` can be imported again. A previous build failed with `Cannot find module .../helpers/form.helpers`. Its README is rewritten for consumers and included in the published package.
- `FILE_UPLOAD`: the `uploadComponent` passed to `uploadFiles` keeps its `isUploaded` boolean, now signal-backed, so assigning it asynchronously re-renders the field without zone.js.

### Deprecated
- `CrisprFormsModule`, `CrisprPipesModule` and `SubGroupModule` are deprecated. They still work, but they will be removed in the next major version. Import the standalone pieces (`CrisprFormComponent`, `FieldContainerComponent`, `SubGroupComponent`, `InitialControlValuePipe`, …) directly.

### Changed (may need code updates)
- All inputs, outputs and view queries are signal-based (`input()`, `output()`, `viewChild()`). Template bindings work as before. Code that set a component input directly (`instance.foo = x`) must use `ComponentRef.setInput()` instead.
- Outputs are `OutputEmitterRef`s. `.subscribe()` still works, but they are no longer RxJS observables, so `.pipe()` is not available (e.g. `CrisprControlComponent.valueChanges`). Use `outputToObservable()` if you need operators.
- Template-read state that used to be plain fields is now signals: `FormGroupListComponent.blockValue` and `selectedIndex`, `SelectFieldComponent.allSelected` and `ImageUploadFieldComponent.progress`.
- Works in zoneless apps (`provideZonelessChangeDetection()`) as well as zone-based ones.
- `MapFieldComponent` passes the `GoogleMap` component to the `markers` callback on initialisation, matching its declared type and what `onMove` already receives.
- All standalone pieces, including the `ui/*` field components, are exported from the package entry point.
- Peer dependencies now match what the package is built with: Angular (`common`, `core`, `forms`, `material`, `cdk`) `^21.0.0`, up from the stale `^18.0.0`, and `@tft/form-validation-handler` `^21.1.0`, since it imports its standalone directives.
