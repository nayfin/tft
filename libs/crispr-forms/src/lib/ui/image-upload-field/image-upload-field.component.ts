/* eslint-disable @nx/enforce-module-boundaries */
import { CommonModule } from '@angular/common';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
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
  from,
  Observable,
  of,
  Subject,
} from 'rxjs';
import { map, shareReplay, startWith, switchMap, tap } from 'rxjs/operators';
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
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { injectFormFieldAppearance } from '../form-field-appearance';
import { ImageFit } from './compute-fit-geometry';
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
    clearFilesButtonText: 'Remove image',
    resetFilesButtonText: 'Undo changes',
    imagePreviewHeight: '250px',
    fit: 'cover',
    allowFitChange: false,
    fitToggleText: 'Show whole image',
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

  /**
   * The compression progress (0-100), undefined when nothing is compressing
   */
  progress = signal<number | undefined>(undefined);

  /**
   * Whether the field is idle, processing (compressing) a selected image, or failed to process it.
   * While `processing` or `failed` the control is invalid.
   */
  processingState = signal<ImageProcessingState>('idle');

  /** The message describing why processing failed, null unless `processingState` is `failed` */
  failureMessage = signal<string | null>(null);

  /** The name of the file currently being processed */
  processingFileName = signal<string>('');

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
   * Compresses (when configured) and wraps each selected file. Failures are caught inside the
   * switchMap so that one bad file never errors out, and so kills, the stream.
   */
  compressedFile$: Observable<File | null> = this.inputImageFile$.pipe(
    // Each selection gets its own AbortController. switchMap unsubscribing (new selection, clear,
    // reset) runs the teardown below which aborts the superseded compression, and an aborted
    // compression never emits so it can not produce a `failed` state.
    // A selected file also gets a timer (`compressionTimeoutMs`, read when the selection starts). When it
    // fires first the compression is aborted and the file is reported as failed, and whatever the
    // compression settles with afterwards is ignored.
    switchMap(
      (file) =>
        new Observable<ProcessedImage>((subscriber) => {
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
        })
    ),
    // unsubscribing from the switchMap on destroy aborts any in-flight compression
    takeUntilDestroyed(),
    // switchMap has already discarded results of superseded selections, so state
    // transitions made here always belong to the latest selection
    tap(({ file, failed, timedOut }) => {
      if (this.destroyed) return;
      const control = this.control();
      if (failed) {
        this.progress.set(undefined);
        this.refocusFitToggle = false;
        this.setProcessingState(
          'failed',
          timedOut
            ? `${this.config().compressImage ? 'Compressing' : 'Processing'} "${
                failed.name
              }" took too long. Please try again or choose a smaller image.`
            : `Unable to process "${failed.name}". Please try a different image.`,
          () => control?.updateValueAndValidity()
        );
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
    }),
    map(({ file }) => file),
    shareReplay(1)
  );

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
    // read before the first await: the fit the user chose for this selection
    const ratio = this.fitRatio();
    const fit = this.currentFit();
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
          return (
            this.config().mapInputValueToUrl?.(controlValue) ||
            (controlValue as string)
          );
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
   * Whether the fit toggle is offered (but for a placeholder, which is not an image): it is enabled, there is an
   * `aspectRatio`, and the image is one the user selected in this session, that the control still holds (or is
   * being processed). An initial value, or one set later by code, is a URL that can not be rendered again.
   */
  readonly canToggleFit = computed(
    () =>
      !!this.config().allowFitChange &&
      this.fitRatio() !== null &&
      this.originalFile() !== null &&
      (this.controlValue() instanceof File ||
        this.processingState() === 'processing')
  );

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
   * control is invalid and touched. Not while an image processes, when the control is invalid on purpose.
   */
  readonly showErrorState = computed(
    () =>
      !this.controlValid() &&
      this.controlTouched() &&
      this.processingState() !== 'processing'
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
      this.controlValue() !== initialValue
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
        // no image while one processes, or while the processed file's url is made, keeps the one shown
        const keep =
          src === null &&
          (this.processingState() === 'processing' ||
            control.value instanceof File);
        if (!keep) this.displayedSrc.set(src);
      });
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.inputImageFileSubject.complete();
      control.removeValidators(this.imageProcessingValidator);
      // a destroyed field must not leave the form invalid because of a processing/failed state
      control.updateValueAndValidity();
      if (this.processingState() !== 'idle') {
        this.processingState.set('idle');
        this.failureMessage.set(null);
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
      // a new image starts from the configured fit
      this.originalFile.set(imageFile);
      this.fitOverride.set(null);
      this.refocusFitToggle = false;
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
    this.processSelectedFile(original);
  }

  /** Starts processing (rendering the fit, compressing) `imageFile`, which supersedes the one being processed */
  private processSelectedFile(imageFile: File): void {
    this.latestFile = imageFile;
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
    this.originalFile.set(null);
    this.fitOverride.set(null);
    this.refocusFitToggle = false;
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
