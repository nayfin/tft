import { FormGroup } from '@angular/forms';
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
 * - `failed`: the selected image could not be processed; the control is null and invalid
 */
export type ImageProcessingState = 'idle' | 'processing' | 'failed';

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
     * Called on every change of the field's processing state (`idle`, `processing`, `failed`).
     * The control's validity has already been updated when this is called, so
     * `parentGroup.status` reflects the new state. While `processing` the control
     * is invalid (`imageProcessing` error) and after a failure it is invalid
     * (`imageProcessingFailed` error) until another image is selected or the field is cleared.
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
     * The width to height ratio of the image box, for example `16 / 9`, applied with the CSS `aspect-ratio`.
     * Only the `'inline'` variant uses it for now, and it only sizes the box: it does not crop or change the
     * file. When it is not set the box's height is `imagePreviewHeight`.
     */
    aspectRatio?: number;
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
     * input value into one
     */
    mapInputValueToUrl?: (inputValue: unknown) => string;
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
     * How long, in milliseconds, a selected image may take to process before the field gives up and fails.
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
