import { FormGroup } from '@angular/forms';
import { Observable } from 'rxjs';
import {
  CrisprControlConfig,
  ControlType,
  MatFieldProperties,
} from './crispr-field.config';
import { ButtonType } from './button.config';
/**
 * The processing state of an image upload field.
 * - `idle`: nothing is being processed
 * - `processing`: a selected image is being compressed/prepared; the control is invalid until it finishes
 * - `uploading`: the processed image is being uploaded (see `upload`); the control is invalid until it finishes
 * - `failed`: the selected image could not be processed or uploaded; the control is null and invalid
 */
export type ImageProcessingState =
  | 'idle'
  | 'processing'
  | 'uploading'
  | 'failed';

/** The progress of an upload, emitted by the Observable that `upload` returns */
export interface ImageUploadProgress {
  /** How far the upload is, from 0 to 100 */
  progress: number;
}

export type ImageUploadFieldConfig = CrisprControlConfig &
  MatFieldProperties & {
    controlType: ControlType.IMAGE_UPLOAD;
    label: string;
    /**
     * Called once a newly selected image has been processed (compressed if configured)
     * and set as the control value. Receives the final processed File.
     */
    filesChanged?: (parentGroup: FormGroup, file: File) => void;
    /**
     * Uploads a newly selected image as soon as it has been processed (rendered into `aspectRatio`, compressed if
     * configured), and sets the control to the URL it returns, instead of to the File. It receives the processed File
     * (the one `filesChanged` gets, which is called first), the form group, and an `AbortSignal` that is aborted when
     * the upload is superseded (another image is selected, the field is cleared or reset, the fit is toggled, or the
     * field is destroyed), so that a fetch can stop.
     * - A Promise resolves to the URL.
     * - An Observable may emit `ImageUploadProgress` objects (the field shows them as a determinate progress indicator)
     *   and the URL as a string. The last string emitted before it completes is the URL. An Observable that is
     *   unsubscribed from is cancelled.
     *
     * While it runs the field is `uploading` and the control is null and invalid (`imageUploading` error). A rejected
     * Promise, an Observable that errors, or one that completes without a URL, fails the field: `failed` state, the
     * `imageProcessingFailed` error (`Uploading "<name>" failed. Please try again.`), the control stays null. The
     * processed file is kept, and a Retry action (see `retryUploadText`) runs `upload` again with it, without
     * processing the image again. After a success the preview stays the local image, not the URL. A superseded
     * upload's result never reaches the control. `compressionTimeoutMs` does not cover the upload, and there is no
     * timeout for it: abort it yourself with a timeout on the Promise or Observable if you need one.
     * Without `upload` the control gets the File, as before.
     * @example
     * upload: async (file, _group, signal) => {
     *   const body = new FormData();
     *   body.append('file', file);
     *   const response = await fetch('/api/images', { method: 'POST', body, signal });
     *   if (!response.ok) throw new Error('Upload failed');
     *   return (await response.json()).url;
     * }
     */
    upload?: (
      file: File,
      parentGroup: FormGroup,
      signal: AbortSignal
    ) => Promise<string> | Observable<string | ImageUploadProgress>;
    /**
     * Called on every change of the field's processing state (`idle`, `processing`, `uploading`, `failed`).
     * The control's validity has already been updated when this is called, so
     * `parentGroup.status` reflects the new state. While `processing` the control
     * is invalid (`imageProcessing` error), while `uploading` it is invalid (`imageUploading` error) and after a
     * failure it is invalid (`imageProcessingFailed` error) until another image is selected or the field is cleared
     * (or, after a failed upload, until the upload is retried).
     * To follow all the image fields of a form at once, use the `processingState` signal and the
     * `processingStateChange` output of `<crispr-form>`.
     */
    processingStateChange?: (
      state: ImageProcessingState,
      parentGroup: FormGroup
    ) => void;
    /**
     * The file types to accept. The onus is on the consuming developer to limit these to file types compatible with usage.
     * See https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/accept
     */
    acceptedTypes: string;
    fileName?: string;

    /**
     * How the field is laid out.
     * - `'field'`: inside a form field (a label and an outline or fill frame), like the other fields.
     * - `'inline'`: no frame: the image box fills its container's width and the image covers it, so an image
     *   changes in place on a page (a cover image on a card, a profile banner) and is still bound to the control.
     *   The box's height comes from `aspectRatio`, or else `imagePreviewHeight`. The label is not shown unless
     *   `showLabel` is set, but still names the buttons. The hint and the errors go in a line under the box, which
     *   takes space only when the field has a hint or validators.
     *   While an image is processing, a scrim with a progress indicator covers the box, over the image that was
     *   there (or the placeholder or dropzone), and a failure shows as an error under it. CSS custom properties:
     *   `--crispr-image-upload-radius` sets the box's corner radius (default `--mat-sys-corner-medium`) and
     *   `--crispr-image-upload-actions-inset` the distance of the actions from the image's top-right corner
     *   (default `8px`).
     * @default 'field'
     */
    variant?: 'field' | 'inline';
    /**
     * The width to height ratio of the image box, for example `16 / 9`. The image a user sees in the box is the file
     * the control gets: with `aspectRatio` set, a selected image is rendered into this ratio (see `fit`) before it is
     * compressed, and that file is the control's value. Without it the file passes through unchanged.
     * - `'inline'`: the box fills its container's width and has this ratio (the CSS `aspect-ratio`). Without it the
     *   box's height is `imagePreviewHeight`.
     * - `'field'`: the box is `imagePreviewHeight` high and `imagePreviewHeight` x `aspectRatio` wide (it keeps the
     *   ratio when it has to shrink to the field's width), where without it the box hugs the image.
     */
    aspectRatio?: number;
    /**
     * How a selected image is rendered into `aspectRatio`; it has no effect without it. The image is never upscaled,
     * and an image that already has the ratio is passed through unchanged (the same file). The canvas is capped at 16777216
     * pixels (a browser over its limit gives a blank image), and drawn at `maxWidthOrHeight` when that is set, so the image
     * is scaled down as it is rendered.
     * - `'cover'`: the file is the largest rectangle of that ratio that fits in the image, cut from its center.
     * - `'contain'`: the file is the smallest rectangle of that ratio that holds the whole image, which is centered
     *   in it, and the rest is padding (transparent, or `fillColor` for a JPEG).
     * The file keeps its type when it is a PNG, JPEG or WebP; any other image (a GIF, an SVG) becomes a PNG and its
     * file name gets the extension `.png`. An initial value (a URL) is not rendered, it is only shown with this fit.
     * @default 'cover'
     */
    fit?: 'cover' | 'contain';
    /**
     * Lets the user switch the fit of the image they selected, with a toggle over the image (see `fitToggleText`).
     * Only with `aspectRatio`, and only for an image selected in this session: an initial value can not be
     * re-rendered. Selecting another image, clearing or resetting starts again from `fit`. It drops a crop (`allowCrop`).
     * @default false
     */
    allowFitChange?: boolean;
    /**
     * Lets the user crop the image they selected, with a crop action over the image (see `cropButtonText`) that opens a
     * crop mode in place of the box: the original image, moved and zoomed inside a frame of `aspectRatio`, which is what
     * the file will be. Drag to pan, pinch (two pointers) or scroll the wheel to zoom, or use the zoom slider; with the
     * keyboard, focus the frame (it has the focus when the mode opens), the arrow keys pan (Shift for larger steps), `+` and
     * `-` zoom (Page Up and Page Down in larger steps), Enter applies and Escape cancels. The zoom goes from 1, where the whole cover rectangle shows, to the point
     * where the shorter side of the cropped part would be 64 px, or 8, whichever comes first.
     * Apply renders the image again from the file as it was selected, with the crop baked in (a cover render, so the fit is
     * `'cover'` from then on), and sets the control to that file; the control does not change until then, and Cancel leaves
     * everything as it was. Toggling the fit afterwards (`allowFitChange`) drops the crop, as does selecting another image,
     * clearing or resetting. Opening the crop mode again starts from the last applied crop.
     * It needs `aspectRatio` (the crop frame's shape), and like the fit toggle it is offered only for an image selected in
     * this session: not for an initial value or a placeholder, which can not be rendered again.
     * @default false
     */
    allowCrop?: boolean;
    /**
     * The text of the crop action over the image and, together with the field's label, its accessible name.
     * @default 'Crop image'
     */
    cropButtonText?: string;
    /**
     * The text of the button that applies the crop.
     * @default 'Apply'
     */
    cropConfirmText?: string;
    /**
     * The text of the button that leaves the crop mode without cropping.
     * @default 'Cancel'
     */
    cropCancelText?: string;
    /**
     * The label of the zoom slider in the crop mode.
     * @default 'Zoom'
     */
    cropZoomLabel?: string;
    /**
     * What a screen reader reads as the description of the crop frame (its `aria-describedby`): the keys it responds to.
     * Set it for an app that is not in English, and when it changes the keys' behaviour in a way the default does not say.
     * @default 'The arrow keys move the visible part of the image, with Shift in larger steps. Plus and minus zoom, Page Up and Page Down in larger steps. Enter applies the crop and Escape cancels it.'
     */
    cropKeysDescription?: string;
    /**
     * The text of the Retry action that shows over the image after an upload failed (see `upload`) and, together with
     * the field's label, its accessible name.
     * @default 'Retry upload'
     */
    retryUploadText?: string;
    /**
     * The text of the fit toggle over the image and, together with the field's label, its accessible name. The
     * toggle is pressed while the whole image is shown (`fit` is `'contain'`), which its icon shows too.
     * @default 'Show whole image'
     */
    fitToggleText?: string;
    /**
     * The colour (any CSS colour) of the padding that `'contain'` adds around the image when the file is a JPEG, which
     * has no transparency. The padding of a PNG or a WebP is transparent.
     * @default '#ffffff'
     */
    fillColor?: string;
    /**
     * Shows the label above the image box, styled like the label of the button group field. Only for the
     * `'inline'` variant, which has no form field to carry its label.
     * @default false
     */
    showLabel?: boolean;
    /**
     * Whether an image that is set can be cleared: shows the Clear action over the image.
     * @default true
     */
    showClearFilesButton?: boolean;
    /**
     * Whether to show the Reset action over the image, which restores the field's initial value. It is shown
     * only while the field has an initial value (the `value` of the form) and the control's current value differs from it.
     * @default false
     */
    showResetButton?: boolean;
    /**
     * When the edit, clear and reset actions show over an image: `'hover'` reveals them while the pointer is over the
     * image or the keyboard focus is inside it (they are always visible on devices that can not hover), `'always'`
     * shows them permanently.
     * @default 'hover'
     */
    actionsVisibility?: 'hover' | 'always';
    /**
     * The url of an image shown while the field has no image, in place of the dropzone. It is shown in the image's place
     * and clicking it opens the file picker. It is only a placeholder: it is never the control's value.
     * Like the image it is cropped to the box (`'inline'`), so it should match the box's aspect ratio.
     */
    placeholderImageUrl?: string;
    /**
     * The text of the Edit action over the image and, together with the field's label, its accessible name.
     * @default 'Change image'
     */
    editButtonText?: string;
    /**
     * @deprecated Unused; will be removed in the next major version.
     */
    selectFilesButtonType?: ButtonType;
    selectButtonText?: string;
    clearFilesButtonText?: string;
    resetFilesButtonText?: string;
    dropZoneText?: string;
    /**
     * If the input value of the control is not a string of the src
     * url to the image, this function allows consumers to map their
     * input value into one. Return '', null or undefined for a value that has
     * no image: the field then shows the dropzone, or the placeholder. A
     * value that is a string is still shown as it is for null or undefined
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public config type; narrowing breaks consumers
    mapInputValueToUrl?: (inputValue: any) => string | null | undefined;
    /**
     * Should the field compress the image after loading it
     * @default false
     */
    compressImage?: boolean;
    /**
     * The target size of the compressed image
     */
    targetCompressedImageFileSizeMb?: number;
    /**
     * The minimum file size in MB required to trigger compression. Useful for preventing compression on files near the target compression size.
     * @default .7
     */
    minCompressionThresholdMb?: number;
    /**
     * The maximum height or width of the compressed image
     * @default undefined
     */
    maxWidthOrHeight?: number;
    /**
     * When true runs compression using a web worker, otherwise compression happens on the main thread.
     * @default true
     */
    useWebWorker?: boolean;
    /**
     * How long, in milliseconds, a selected image may take to process before the field gives up and fails. It does
     * not cover the upload (see `upload`), which has no timeout.
     * The compression is aborted and the field goes to the `failed` state (the `imageProcessingFailed` error)
     * with a message saying it took too long. 0 disables the timeout.
     * @default 30000
     */
    compressionTimeoutMs?: number;

    /**
     * The height of the image preview container
     */
    imagePreviewHeight?: string;
  };
