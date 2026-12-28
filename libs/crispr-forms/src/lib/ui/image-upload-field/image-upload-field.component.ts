/* eslint-disable @nx/enforce-module-boundaries */
import { CommonModule } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  ControlValueAccessor,
  NgControl,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer } from '@angular/platform-browser';
import imageCompression from 'browser-image-compression';
import {
  combineLatest,
  concat,
  defer,
  EMPTY,
  from,
  isObservable,
  merge,
  Observable,
  of,
  Subject,
  Subscription,
} from 'rxjs';
import {
  filter,
  map,
  shareReplay,
  startWith,
  switchMap,
  tap,
} from 'rxjs/operators';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import { FileDropzoneDirective } from '../file-dropzone';
import { FieldContainerComponent } from '../field-container';
import {
  convertBytesToMb,
  ImageProcessingState,
  ImageUploadFieldConfig,
} from '../../utils';
import { sameContent } from '../../utils/load-value';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { injectFormFieldAppearance } from '../form-field-appearance';
import { ImageCrop } from './compute-crop-geometry';
import { ImageFit } from './compute-fit-geometry';
import { ImageCropComponent } from './image-crop.component';
import { renderImageFit } from './render-image-fit';

/** The outcome of processing one selected file */
interface ProcessedImage {
  /** The processed file, null when there is no file or processing failed */
  file: File | null;
  /** The selected file that could not be processed */
  failed?: File;
  /** Set when processing was given up on because it took longer than `compressionTimeoutMs` */
  timedOut?: boolean;
}

/** What one run of the pipeline reports: the processed file, then (with `upload`) the progress and the outcome of the upload */
type PipelineEvent =
  | (ProcessedImage & { type: 'processed'; uploads: boolean })
  | { type: 'progress'; progress: number }
  | { type: 'uploaded'; url: string }
  | { type: 'uploadFailed'; file: File };

/** What the pipeline works on: a selected file, or (`retry`) a processed file whose upload failed */
interface PipelineJob {
  file: File | null;
  retry?: boolean;
}

@Component({
  selector: 'crispr-image-upload-field',
  templateUrl: './image-upload-field.component.html',
  styleUrls: ['./image-upload-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FieldContainerComponent,
    ReactiveFormsModule,
    MatIconModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    FileDropzoneDirective,
    ImageCropComponent,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
  ],
  standalone: true,
})
export class ImageUploadFieldComponent
  extends CrisprControlComponent<ImageUploadFieldConfig>
  implements OnInit, ControlValueAccessor
{
  ngControl = inject(NgControl, { optional: true, self: true });
  private domSanitizer = inject(DomSanitizer);

  onChange: (() => void) | undefined;

  /** The configured appearance, resolved the way MatFormField resolves an unset one */

  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );
  override defaultConfig: Partial<ImageUploadFieldConfig> = {
    // allowMultipleFiles: false,
    acceptedTypes: 'image/*',
    dropZoneText: 'Drop an image here',
    selectButtonText: 'Select image',
    showClearFilesButton: true,
    showResetButton: false,
    variant: 'field',
    showLabel: false,
    actionsVisibility: 'hover',
    editButtonText: 'Change image',
    retryUploadText: 'Retry upload',
    clearFilesButtonText: 'Remove image',
    resetFilesButtonText: 'Undo changes',
    imagePreviewHeight: '250px',
    fit: 'cover',
    allowFitChange: false,
    fitToggleText: 'Show whole image',
    allowCrop: false,
    cropButtonText: 'Crop image',
    cropConfirmText: 'Apply',
    cropCancelText: 'Cancel',
    cropZoomLabel: 'Zoom',
    cropKeysDescription:
      'The arrow keys move the visible part of the image, with Shift in larger steps. Plus and minus zoom, Page Up and Page Down in larger steps. Enter applies the crop and Escape cancels it.',
    fillColor: '#ffffff',
    compressImage: false,
    targetCompressedImageFileSizeMb: 0.4,
    minCompressionThresholdMb: 0.6,
    useWebWorker: true,
    compressionTimeoutMs: 30000,
  };

  private inputImageFileSubject = new Subject<File | null>();
  inputImageFile$ = this.inputImageFileSubject
    .asObservable()
    .pipe(shareReplay(1));

  /** Asks the pipeline to run the upload of a processed file again, see `retryUpload` */
  private retryUploadSubject = new Subject<File>();

  /**
   * The compression progress (0-100), undefined when nothing is compressing
   */
  progress = signal<number | undefined>(undefined);

  /**
   * Whether the field is idle, processing (rendering, compressing) a selected image, uploading it, or failed to
   * process or upload it. Unless `idle` the control is invalid.
   */
  processingState = signal<ImageProcessingState>('idle');

  /** The message describing why processing failed, null unless `processingState` is `failed` */
  failureMessage = signal<string | null>(null);

  /** The name of the file currently being processed (or uploaded), as it was selected */
  processingFileName = signal<string>('');

  /** The processed file whose upload failed, kept so that the Retry action can upload it again. Null otherwise. */
  readonly uploadRetryFile = signal<File | null>(null);

  /** Whether the Retry action is offered: the state is `failed` because of the upload, and the file is still there */
  readonly canRetryUpload = computed(
    () => this.processingState() === 'failed' && this.uploadRetryFile() !== null
  );

  /**
   * The url an upload gave the control, until the image is replaced, cleared or reset. It is not shown (the local
   * preview is, so the image does not flash to the url), and it keeps the fit toggle, which re-renders the selected
   * file, available after the upload.
   */
  private readonly uploadedUrl = signal<string | null>(null);

  /** Whether a scrim covers the box: the image is processing or uploading */
  readonly isBusy = computed(() => {
    const state = this.processingState();
    return state === 'processing' || state === 'uploading';
  });

  /**
   * The most recently selected file (null once cleared/reset). Used to ignore progress
   * reports from compressions that were superseded by a newer selection.
   */
  private latestFile: File | null = null;

  /** Set on destroy so that an in-flight compression can no longer touch the control or call back */
  private destroyed = false;

  /**
   * The file the user selected in this session, as selected: what the fit is rendered from again when it is toggled.
   * Null for an initial value (a URL can not be rendered again) and once cleared or reset. Not the control's value,
   * which is the rendered (and compressed) file.
   */
  readonly originalFile = signal<File | null>(null);

  /** The fit the user switched to, null while it is the configured one */
  private readonly fitOverride = signal<ImageFit | null>(null);

  /** How the image is fitted into `aspectRatio`: the user's choice, else `config().fit`. Only matters with an `aspectRatio`. */
  readonly currentFit = computed<ImageFit>(
    () => this.fitOverride() ?? this.config().fit ?? 'cover'
  );

  /** Whether the toggle gives the keyboard focus back to the fit toggle once its render is done, see `toggleFit` */
  private refocusFitToggle = false;

  /** The crop baked into the file, null for none: then the file is rendered the way `currentFit` says */
  readonly appliedCrop = signal<ImageCrop | null>(null);

  /**
   * The object url of the original image while the crop mode is on (the crop mode shows the file as it was selected,
   * not the baked one), null when it is off. Revoked when the mode ends.
   */
  readonly cropSourceUrl = signal<string | null>(null);

  /** Whether the keyboard focus goes back to the crop action when it is there again and the field is idle, see `endCrop` */
  private refocusCropButton = false;

  /**
   * Whether the keyboard focus goes back to the Retry action, or to the edit action when the retry succeeded, once the
   * retry is over, see `retryUpload`
   */
  private refocusRetry = false;

  /**
   * Makes the control invalid while an image is processing or after processing failed.
   * Implemented as a validator because Angular clears manually set errors whenever
   * the control's validity is recalculated.
   */
  private imageProcessingValidator: ValidatorFn = (): ValidationErrors | null =>
    // untracked: this runs inside effects (e.g. setControlValue) which must not depend on the state
    untracked(() => {
      switch (this.processingState()) {
        case 'processing':
          return { imageProcessing: true };
        case 'uploading':
          return { imageUploading: true };
        case 'failed':
          return {
            imageProcessingFailed: {
              message:
                this.failureMessage() ||
                'The image could not be processed. Please try a different image.',
            },
          };
        default:
          return null;
      }
    });

  /**
   * Compresses (when configured), wraps and, with `upload`, uploads each selected file. Failures are caught inside
   * the switchMap so that one bad file never errors out, and so kills, the stream. Emits the processed file (null
   * when there is none), once per selection.
   */
  compressedFile$: Observable<File | null> = merge(
    this.inputImageFile$.pipe(map((file): PipelineJob => ({ file }))),
    this.retryUploadSubject.pipe(
      map((file): PipelineJob => ({ file, retry: true }))
    )
  ).pipe(
    // Everything a selection starts (the render, the compression, the upload) is inside this switchMap, so a new
    // selection, a clear, a reset, a fit toggle or a destroy unsubscribes it all at once and the teardowns abort
    // what is running. Whatever a superseded run settles with afterwards is never seen here.
    switchMap((job) => this.run(job)),
    // unsubscribing from the switchMap on destroy aborts any in-flight compression or upload
    takeUntilDestroyed(),
    // switchMap has already discarded results of superseded selections, so state
    // transitions made here always belong to the latest selection
    tap((event) => this.handle(event)),
    filter(
      (event): event is PipelineEvent & { type: 'processed' } =>
        event.type === 'processed'
    ),
    map(({ file }) => file),
    shareReplay(1)
  );

  /** Runs the pipeline for a job: render, compress, and then (with `upload`) upload. A retry only uploads. */
  private run(job: PipelineJob): Observable<PipelineEvent> {
    const upload = this.config().upload;
    if (job.retry) {
      return job.file && upload ? this.upload(job.file, upload) : EMPTY;
    }
    return this.process(job.file).pipe(
      switchMap((result): Observable<PipelineEvent> => {
        const uploads = !!(result.file && upload);
        const processed: PipelineEvent = {
          type: 'processed',
          uploads,
          ...result,
        };
        // the processed event comes first: `filesChanged` has been called when the upload starts
        return result.file && upload
          ? concat(of(processed), this.upload(result.file, upload))
          : of(processed);
      })
    );
  }

  /**
   * Each selection gets its own AbortController. Unsubscribing (a new selection, a clear, a reset) runs the teardown
   * below which aborts the superseded compression, and an aborted compression never emits so it can not produce a
   * `failed` state.
   * A selected file also gets a timer (`compressionTimeoutMs`, read when the selection starts). When it fires first the
   * compression is aborted and the file is reported as failed, and whatever the compression settles with afterwards is
   * ignored. The timer ends with the processing, so it does not cover the upload.
   */
  private process(file: File | null): Observable<ProcessedImage> {
    return new Observable<ProcessedImage>((subscriber) => {
      const controller = new AbortController();
      let finished = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeoutMs = this.config().compressionTimeoutMs;
      // an unset timeout never compared greater than 0
      if (file && timeoutMs !== undefined && timeoutMs > 0) {
        timer = setTimeout(() => {
          if (finished) return;
          finished = true;
          controller.abort();
          subscriber.next({ file: null, failed: file, timedOut: true });
          subscriber.complete();
        }, timeoutMs);
      }
      this.processFile(file, controller.signal).then((result) => {
        if (finished || controller.signal.aborted) return;
        finished = true;
        subscriber.next(result);
        subscriber.complete();
      });
      // completing, a new selection, a clear or a destroy all end up here, so the timer never outlives the selection
      return () => {
        clearTimeout(timer);
        if (!finished) controller.abort();
      };
    });
  }

  /**
   * Calls the config's `upload` for a processed file and reports its progress and outcome. Failing (a throw, a
   * rejection, an error, no url) is reported as an event, never as an error, so it can not end the pipeline.
   * Unsubscribing unsubscribes an Observable upload and aborts the signal passed to it, and what it settles with
   * afterwards is ignored.
   */
  private upload(
    file: File,
    upload: NonNullable<ImageUploadFieldConfig['upload']>
  ): Observable<PipelineEvent> {
    return new Observable<PipelineEvent>((subscriber) => {
      const controller = new AbortController();
      let settled = false;
      let source: Subscription | undefined;
      const settle = (url: unknown) => {
        if (settled || subscriber.closed) return;
        settled = true;
        // a url is a non-empty string, anything else is no url
        subscriber.next(
          typeof url === 'string' && url
            ? { type: 'uploaded', url }
            : { type: 'uploadFailed', file }
        );
        subscriber.complete();
      };
      let result: ReturnType<typeof upload>;
      try {
        result = upload(file, this.group(), controller.signal);
      } catch {
        settle(undefined);
        return undefined;
      }
      if (isObservable(result)) {
        let url: string | undefined;
        source = result.subscribe({
          next: (value) => {
            if (typeof value === 'string') {
              url = value;
            } else {
              subscriber.next({ type: 'progress', progress: value.progress });
            }
          },
          error: () => settle(undefined),
          complete: () => settle(url),
        });
      } else {
        Promise.resolve(result).then(settle, () => settle(undefined));
      }
      return () => {
        source?.unsubscribe();
        if (!settled) controller.abort();
      };
    });
  }

  /** Moves the field's state along with what the pipeline reports. */
  private handle(event: PipelineEvent): void {
    if (this.destroyed) return;
    const control = this.control();
    switch (event.type) {
      case 'progress':
        this.progress.set(event.progress);
        return;
      case 'uploaded':
        this.progress.set(undefined);
        this.uploadedUrl.set(event.url);
        this.setProcessingState('idle', null, () =>
          control?.setValue(event.url)
        );
        return;
      case 'uploadFailed': {
        this.progress.set(undefined);
        this.refocusFitToggle = false;
        this.refocusCropButton = false;
        // the processed file stays, the Retry action uploads it again
        this.uploadRetryFile.set(event.file);
        this.setProcessingState(
          'failed',
          `Uploading "${this.processingFileName()}" failed. Please try again.`,
          () => control?.updateValueAndValidity()
        );
        control?.markAsTouched();
        return;
      }
      case 'processed': {
        const { file, failed, timedOut, uploads } = event;
        if (failed) {
          this.progress.set(undefined);
          this.refocusFitToggle = false;
          this.refocusCropButton = false;
          this.setProcessingState(
            'failed',
            timedOut
              ? `${
                  this.config().compressImage ? 'Compressing' : 'Processing'
                } "${
                  failed.name
                }" took too long. Please try again or choose a smaller image.`
              : `Unable to process "${failed.name}". Please try a different image.`,
            () => control?.updateValueAndValidity()
          );
        } else if (file && uploads) {
          // the control is set once it is uploaded
          this.progress.set(undefined);
          this.setProcessingState('uploading', null, () =>
            control?.updateValueAndValidity()
          );
          this.config().filesChanged?.(this.group(), file);
        } else if (file) {
          this.progress.set(undefined);
          // only set the value if there is a file because resetToInitialValue sets the control value
          // to initial value and clears the compressed image, so setting it to null here would undo that
          this.setProcessingState('idle', null, () => control?.setValue(file));
          this.config().filesChanged?.(this.group(), file);
        }
        if (file || this.value()) {
          control?.markAsTouched();
        }
        return;
      }
    }
  }

  compressedImageUrlString$: Observable<string | null> =
    this.compressedFile$.pipe(
      // null is emitted synchronously whenever a file starts (or no file is left) so that a
      // resubscribing template (shareReplay replays the latest value) can never see the url of a
      // previous file, or of one that has since been cleared or failed, while the new url is pending
      switchMap((file) =>
        file ? concat(of(null), from(this.toImageUrl(file))) : of(null)
      ),
      shareReplay(1)
    );

  /** Compresses (when configured) and wraps a file. Never rejects, failures are returned. */
  private async processFile(
    file: File | null,
    signal: AbortSignal
  ): Promise<ProcessedImage> {
    if (!file || !(file instanceof File)) return { file: null };
    // read before the first await: the fit, and the crop, the user chose for this selection
    const ratio = this.fitRatio();
    const fit = this.currentFit();
    const crop = this.appliedCrop() ?? undefined;
    try {
      const {
        compressImage,
        targetCompressedImageFileSizeMb,
        minCompressionThresholdMb,
        maxWidthOrHeight,
        useWebWorker,
        fillColor,
      } = this.config();
      // the image the user sees in the box is the file the control gets: with an aspectRatio it is rendered
      // into it first, and compressed (if configured) after, so the size rules apply to the rendered file
      const rendered =
        ratio === null
          ? file
          : await renderImageFit(file, {
              ratio,
              fit,
              crop,
              fillColor: fillColor ?? '#ffffff',
              // draw at the size compression would resize to, so it has no big canvas to resize
              maxSide: maxWidthOrHeight,
              signal,
            });
      const fileSizeMb = convertBytesToMb(rendered.size);
      // an unset size never compared less than the file's size
      const shouldCompress =
        compressImage &&
        targetCompressedImageFileSizeMb !== undefined &&
        targetCompressedImageFileSizeMb < fileSizeMb &&
        minCompressionThresholdMb !== undefined &&
        minCompressionThresholdMb < fileSizeMb;
      let processed: File = rendered;
      if (shouldCompress) {
        const options = {
          // Use maxWidthOrHeight if it was provided, else use target compressed size
          ...(maxWidthOrHeight
            ? { maxWidthOrHeight }
            : { maxSizeMB: targetCompressedImageFileSizeMb }),
          useWebWorker,
          maxIterations: 30,
          signal,
          onProgress: (progress: number) => {
            // ignore progress from a compression that a newer selection has superseded
            if (this.destroyed || this.latestFile !== file) return;
            this.progress.set(progress);
          },
        };
        processed = await imageCompression(rendered, options);
      }
      const { type, name, lastModified } = processed;
      return {
        file: new File([processed], this.config().fileName || name, {
          type,
          lastModified,
        }),
      };
    } catch {
      return { file: null, failed: file };
    }
  }

  private async toImageUrl(file: File): Promise<string | null> {
    try {
      const compressedStringImage = await imageCompression.getDataUrlFromFile(
        file
      );
      return this.domSanitizer.bypassSecurityTrustResourceUrl(
        compressedStringImage
      ) as string;
    } catch {
      return null;
    }
  }

  // This is what is displayed by the image preview
  imageSrcUrl$: Observable<string | null> = combineLatest([
    this.compressedImageUrlString$.pipe(startWith(null)),
    // defer: start with the control's value at subscribe time, the template resubscribes after
    // every processing phase and must not replay the value the control had at init
    defer(() => {
      const control = this.control();
      // ngOnInit has already thrown when the group has no control
      if (!control) return of(null);
      return control.valueChanges.pipe(
        startWith(control.value),
        map((controlValue): string | null => {
          if (!controlValue) return null;
          if (controlValue instanceof File) return null;
          // the preview of an uploaded image stays the local one, so it does not flash to the url
          if (controlValue === this.uploadedUrl()) return null;
          const config = this.config();
          if (!config.mapInputValueToUrl) return controlValue as string;
          const mappedUrl = config.mapInputValueToUrl(controlValue);
          if (mappedUrl) return mappedUrl;
          // '', or nothing for a stored object, says there is no image: the object is not a url to show. A string
          // the mapper returns nothing for is left as the url it is
          return mappedUrl !== '' && typeof controlValue === 'string'
            ? controlValue
            : null;
        })
      );
    }),
  ]).pipe(
    map(([compressedImageUrlString, controlUrl]) => {
      return compressedImageUrlString || controlUrl || null;
    })
  );

  readonly fileInputRef =
    viewChild.required<ElementRef<HTMLInputElement>>('fileInput');

  /** Whether the field is laid out without a form field, see `ImageUploadFieldConfig.variant` */
  readonly isInline = computed(() => this.config().variant === 'inline');

  /** The inline box's height: `imagePreviewHeight`, unless `aspectRatio` sizes it */
  readonly inlineBoxHeight = computed(() =>
    this.aspectRatioStyle() ? null : this.config().imagePreviewHeight ?? null
  );

  /** The usable `aspectRatio` (a number above 0), null without one: then no fit is rendered and the box is not fixed to a ratio */
  readonly fitRatio = computed(() => {
    const ratio = this.config().aspectRatio;
    return ratio !== undefined && Number.isFinite(ratio) && ratio > 0
      ? ratio
      : null;
  });

  /** The CSS `aspect-ratio` of the image box, null without a usable `aspectRatio` */
  readonly aspectRatioStyle = computed(() => {
    const ratio = this.fitRatio();
    return ratio === null ? null : String(ratio);
  });

  /** Whether the field variant's image box has the `aspectRatio`, rather than hugging the image */
  readonly isRatioBox = computed(
    () => !this.isInline() && this.fitRatio() !== null
  );

  /**
   * The width of the field variant's ratio box: `imagePreviewHeight` x `aspectRatio`. Its height follows from the CSS
   * `aspect-ratio`, so the ratio holds when `max-width` shrinks it to the field.
   */
  readonly ratioBoxWidth = computed(() =>
    this.isRatioBox()
      ? `calc(${this.config().imagePreviewHeight} * ${this.fitRatio()})`
      : null
  );

  /**
   * Whether the image is one the user selected in this session, that the control still holds (as the file, or the url
   * it was uploaded to), that is being processed or uploaded, or whose upload failed (the preview is still there, and
   * the control is null), and so can be rendered again from `originalFile`. An initial value, or one set later by code,
   * is a URL that can not be.
   */
  private readonly hasSessionImage = computed(
    () =>
      this.originalFile() !== null &&
      (this.controlValue() instanceof File ||
        this.isBusy() ||
        this.uploadRetryFile() !== null ||
        (this.uploadedUrl() !== null &&
          this.controlValue() === this.uploadedUrl()))
  );

  /**
   * Whether the fit toggle is offered (but for a placeholder, which is not an image): it is enabled, there is an
   * `aspectRatio`, and the image is one the user selected in this session, see `hasSessionImage`.
   */
  readonly canToggleFit = computed(
    () =>
      !!this.config().allowFitChange &&
      this.fitRatio() !== null &&
      this.hasSessionImage()
  );

  /** Whether the crop action is offered (but for a placeholder): the same as for the fit toggle, with `allowCrop` */
  readonly canCrop = computed(
    () =>
      !!this.config().allowCrop &&
      this.fitRatio() !== null &&
      this.hasSessionImage()
  );

  /** Whether the crop mode is on: it was started and the image can still be cropped */
  readonly cropping = computed(
    () => this.cropSourceUrl() !== null && this.canCrop()
  );

  private readonly retryButtonRef = viewChild<
    string,
    ElementRef<HTMLButtonElement>
  >('retryButton', { read: ElementRef });

  private readonly editButtonRef = viewChild<
    string,
    ElementRef<HTMLButtonElement>
  >('editButton', { read: ElementRef });

  private readonly cropButtonRef = viewChild<
    string,
    ElementRef<HTMLButtonElement>
  >('cropButton', { read: ElementRef });

  private readonly fitToggleRef = viewChild<
    string,
    ElementRef<HTMLButtonElement>
  >('fitToggle', { read: ElementRef });

  /**
   * The image the field shows, in both variants: what `imageSrcUrl$` emits, except that the image that was there is kept
   * while a new one processes, and while the processed file's url is still being made, instead of dropping to the
   * placeholder or the dropzone for a moment. It is for display only and is never the control's value. It is
   * cleared by a clear, a failure, or any other change that leaves the field without an image.
   */
  readonly displayedSrc = signal<string | null>(null);

  /** Whether the line under an inline box takes space: only when a hint or an error is expected there */
  readonly reserveMessages = computed(
    () => !!this.config().hint || (this.config().validators?.length ?? 0) > 0
  );

  /**
   * Whether the inline box shows the error state, as a form field's outline turns to the error colour: the
   * control is invalid and touched. Not while an image processes or uploads, when the control is invalid on purpose.
   */
  readonly showErrorState = computed(
    () => !this.controlValid() && this.controlTouched() && !this.isBusy()
  );

  /**
   * Whether the Reset action shows: it is enabled in the config, the field has an initial value and the
   * control's current value is no longer that value
   */
  readonly canReset = computed(() => {
    const initialValue = this.value();
    return (
      !!this.config().showResetButton &&
      !!initialValue &&
      !sameContent(this.controlValue(), initialValue)
    );
  });

  // set in ngOnInit
  disabled$: Observable<boolean> | undefined;

  constructor() {
    super();
    const ngControl = this.ngControl;

    if (ngControl != null) {
      // Setting the value accessor directly (instead of using
      // the providers) to avoid running into a circular import.
      ngControl.valueAccessor = this;
    }

    // Pressing the fit toggle re-renders the image, and while it does the toggle is inert under the scrim (and so loses the
    // focus). Once the render is done and the toggle is back, the focus goes back to it, so a keyboard user can
    // press it again. After the render: an effect before it would still find the toggle inert.
    afterRenderEffect(() => {
      // both are read first, so that the effect depends on them whether or not it has anything to do yet
      const toggle = this.fitToggleRef();
      const idle = this.processingState() === 'idle';
      if (!this.refocusFitToggle || !toggle || !idle) return;
      this.refocusFitToggle = false;
      toggle.nativeElement.focus();
    });

    // Leaving the crop mode removes the crop box and brings the actions back: the focus goes to the crop action, once it
    // is there and no render is under way (the box is inert under the scrim then).
    afterRenderEffect(() => {
      const button = this.cropButtonRef();
      const idle = this.processingState() === 'idle';
      const cropping = this.cropping();
      if (!this.refocusCropButton || !button || !idle || cropping) return;
      this.refocusCropButton = false;
      button.nativeElement.focus();
    });

    // Pressing Retry puts the box under the scrim, which is inert, so the focus drops to the page. When the retry is over
    // it goes back to the Retry action if the upload failed again, and to the edit action if it succeeded.
    afterRenderEffect(() => {
      const retry = this.retryButtonRef();
      const edit = this.editButtonRef();
      const state = this.processingState();
      const canRetry = this.canRetryUpload();
      if (
        !this.refocusRetry ||
        state === 'processing' ||
        state === 'uploading'
      ) {
        return;
      }
      const target = canRetry ? retry : edit;
      if (!target) return;
      this.refocusRetry = false;
      target.nativeElement.focus();
    });

    // Crop mode ends when the image can no longer be cropped (the control was set by code or reset): its object url is
    // released, and the mode does not come back by itself if the image can be cropped again. No focus goes anywhere,
    // the crop action is not necessarily there.
    effect(() => {
      if (this.cropSourceUrl() !== null && !this.canCrop()) {
        untracked(() => this.revokeCropSource());
      }
    });
  }

  override ngOnInit() {
    super.ngOnInit();
    const control = this.control();
    // the base ngOnInit has already thrown when the group has no control
    if (!control) return;
    // The processing validator goes before the config's validators. Angular merges the errors of
    // validators in order and the error display shows the first key, so an appended validator would
    // show "required" while an image compresses. The config's validators are removed and added back
    // after it, individually, so `hasValidator(Validators.required)` keeps working.
    const configValidators = (this.config().validators ?? []).filter(
      (validator) => control.hasValidator(validator)
    );
    control.removeValidators(configValidators);
    control.addValidators(this.imageProcessingValidator);
    control.addValidators(configValidators);
    this.imageSrcUrl$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((src) => {
        // no image while one processes or uploads, or while the processed file's url is made (or the control already
        // holds what it was uploaded to), keeps the one shown
        const keep =
          src === null &&
          (this.isBusy() ||
            control.value instanceof File ||
            (this.uploadedUrl() !== null &&
              control.value === this.uploadedUrl()));
        if (!keep) this.displayedSrc.set(src);
      });
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.revokeCropSource();
      this.inputImageFileSubject.complete();
      this.retryUploadSubject.complete();
      control.removeValidators(this.imageProcessingValidator);
      // a destroyed field must not leave the form invalid because of a processing/failed state
      control.updateValueAndValidity();
      if (this.processingState() !== 'idle') {
        this.processingState.set('idle');
        this.failureMessage.set(null);
        this.uploadRetryFile.set(null);
        this.config().processingStateChange?.('idle', this.group());
      }
    });
    const disabledCallback = this.config().disabledCallback;
    this.disabled$ = disabledCallback
      ? disabledCallback(this.group())
      : of(false);
  }

  filesChanged(files: FileList | null): void {
    if (files && files.length > 0) {
      const imageFile = files[0];
      // a new image starts from the configured fit, and from no crop, which also leaves the crop mode
      this.originalFile.set(imageFile);
      this.fitOverride.set(null);
      this.forgetCrop();
      this.refocusFitToggle = false;
      this.refocusRetry = false;
      this.processSelectedFile(imageFile);
    }
  }

  /**
   * Switches the fit of the image the user selected (`allowFitChange`): the pipeline runs again from the file as it
   * was selected, with the other fit. A no-op without such a file.
   */
  toggleFit(): void {
    const original = this.originalFile();
    if (!original) return;
    const toggle = this.fitToggleRef()?.nativeElement;
    // a toggle pressed again while its render still runs has no focus, but the first press asked for it back
    if (toggle && toggle.ownerDocument.activeElement === toggle) {
      this.refocusFitToggle = true;
    }
    this.fitOverride.set(this.currentFit() === 'cover' ? 'contain' : 'cover');
    // a crop is a cover render of its own: it does not go with the other fit
    this.appliedCrop.set(null);
    this.processSelectedFile(original);
  }

  /** Enters the crop mode, which shows the image as it was selected (`canCrop`). A no-op without such a file. */
  startCrop(): void {
    const original = this.originalFile();
    if (!original || !this.canCrop()) return;
    this.revokeCropSource();
    this.refocusCropButton = false;
    this.cropSourceUrl.set(URL.createObjectURL(original));
  }

  /**
   * Bakes `crop` into the image: the pipeline runs again from the file as it was selected, with the crop. A crop is a
   * cover render, so the fit is cover from here on (until the fit is toggled, which drops the crop). A no-op without such a file.
   */
  applyCrop(crop: ImageCrop): void {
    const original = this.originalFile();
    if (!original || !this.canCrop()) return;
    this.refocusFitToggle = false;
    this.appliedCrop.set(crop);
    this.fitOverride.set('cover');
    this.endCrop();
    this.processSelectedFile(original);
  }

  /** Leaves the crop mode as it is. The control does not change. */
  cancelCrop(): void {
    this.endCrop();
  }

  /** Ends the crop mode, and asks for the focus back on the crop action */
  private endCrop(): void {
    this.revokeCropSource();
    this.refocusCropButton = true;
  }

  /** Ends the crop mode, without the focus: the image it was cropping is gone */
  private forgetCrop(): void {
    this.revokeCropSource();
    this.appliedCrop.set(null);
    this.refocusCropButton = false;
  }

  private revokeCropSource(): void {
    const url = this.cropSourceUrl();
    if (url !== null) URL.revokeObjectURL(url);
    this.cropSourceUrl.set(null);
  }

  /** Starts processing (rendering the fit, compressing) `imageFile`, which supersedes the one being processed */
  private processSelectedFile(imageFile: File): void {
    this.latestFile = imageFile;
    this.forgetUpload();
    this.progress.set(undefined);
    this.processingFileName.set(imageFile.name);
    // We clear the control here and flag the field as processing so that the control is invalid
    // while compressing, the input pipeline will take care of setting the processed value
    // touched first: the error display only shows errors of a touched control, and patchValue is what
    // emits the status event that makes it show the processing error
    this.setProcessingState('processing', null, () => {
      this.control()?.markAsTouched();
      this.control()?.patchValue(null);
    });
    this.inputImageFileSubject.next(imageFile);
  }

  /**
   * Uploads the processed file again after its upload failed (the Retry action). Only the upload runs again: the
   * image is not rendered or compressed a second time, and `filesChanged` is not called again.
   */
  retryUpload(): void {
    const file = this.uploadRetryFile();
    if (!file || this.processingState() !== 'failed') return;
    // the Retry action has the focus when it is what was pressed: it goes back to it, or to the edit action, afterwards
    const retry = this.retryButtonRef()?.nativeElement;
    this.refocusRetry = !!retry && retry.ownerDocument.activeElement === retry;
    this.uploadRetryFile.set(null);
    this.progress.set(undefined);
    this.setProcessingState('uploading', null, () =>
      this.control()?.updateValueAndValidity()
    );
    this.retryUploadSubject.next(file);
  }

  /** Opens the browser's file picker */
  openFilePicker(): void {
    this.fileInputRef().nativeElement.click();
  }

  clearFileInput(): void {
    this.latestFile = null;
    this.dropOriginalFile();
    this.inputImageFileSubject.next(null);
    this.fileInputRef().nativeElement.value = '';
    this.progress.set(undefined);
    this.setProcessingState('idle', null, () => {
      this.control()?.patchValue(null);
      this.control()?.markAsTouched();
    });
  }

  resetToInitialValue(initialValue: string): void {
    this.latestFile = null;
    this.dropOriginalFile();
    this.inputImageFileSubject.next(null);
    this.progress.set(undefined);
    this.setProcessingState('idle', null, () =>
      this.control()?.patchValue(initialValue)
    );
  }

  /** Forgets the selected file and the fit the user chose: there is no image of this session left to fit */
  private dropOriginalFile(): void {
    this.forgetUpload();
    this.originalFile.set(null);
    this.fitOverride.set(null);
    this.forgetCrop();
    this.refocusFitToggle = false;
    this.refocusRetry = false;
  }

  /** Forgets the outcome of the last upload: the file kept for a retry and the url the control was given */
  private forgetUpload(): void {
    this.uploadRetryFile.set(null);
    this.uploadedUrl.set(null);
  }

  /**
   * Transitions the processing state. `applyValue` updates the control (which revalidates it),
   * so validity is current before `processingStateChange` is called. The callback only fires
   * when the state actually changes.
   */
  private setProcessingState(
    state: ImageProcessingState,
    message: string | null,
    applyValue: () => void
  ): void {
    const changed =
      this.processingState() !== state || this.failureMessage() !== message;
    this.processingState.set(state);
    this.failureMessage.set(message);
    applyValue();
    if (changed) {
      this.config().processingStateChange?.(state, this.group());
    }
  }

  writeValue() {
    // no-op: required by ControlValueAccessor; programmatic value writes are not reflected in the UI
  }

  registerOnChange(fn: () => void) {
    this.onChange = fn;
  }

  registerOnTouched() {
    // no-op: required by ControlValueAccessor; touched state is not propagated to the form control
  }
}
