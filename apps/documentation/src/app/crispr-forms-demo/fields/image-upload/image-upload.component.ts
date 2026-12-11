import { Component, signal, WritableSignal } from '@angular/core';
import { FormGroup, Validators } from '@angular/forms';
import {
  allowedFileExtValidator,
  ControlType,
  FormConfig,
  ImageProcessingState,
  ImageUploadProgress,
  maxFileSizeValidator,
  CrisprFormComponent,
} from '@tft/crispr-forms';
import { delay, Observable, of, startWith } from 'rxjs';
import { MatCard } from '@angular/material/card';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { AsyncPipe } from '@angular/common';

@Component({
  selector: 'tft-image-upload',
  templateUrl: './image-upload.component.html',
  styleUrls: ['./image-upload.component.scss'],
  imports: [MatCard, CrisprFormComponent, MatButton, MatCheckbox, AsyncPipe],
})
export class ImageUploadComponent {
  value = of({
    fileUploadExample: {
      downloadUrl:
        'https://static.vecteezy.com/packs/media/components/global/search-explore-nav/img/vectors/term-bg-1-666de2d941529c25aa511dc18d727160.jpg',
    },
    image: {
      location: {
        downloadUrl:
          'https://static.vecteezy.com/packs/media/components/global/search-explore-nav/img/vectors/term-bg-1-666de2d941529c25aa511dc18d727160.jpg',
      },
    },
  }).pipe(
    delay(2000),
    startWith({
      fileUploadExample: {
        downloadUrl: '',
      },
      image: {
        location: {
          downloadUrl: '',
        },
      },
    })
  );
  config: FormConfig = {
    autoComplete: 'off',
    errorDictionary: {
      waitForDownload: () => {
        return 'Files must be downloaded';
      },
    },
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'fileUploadExample',
        label: 'A Really good label',
        mapInputValueToUrl: (inputValue: { downloadUrl: string }) => {
          console.log({ inputValue });
          return inputValue.downloadUrl;
        },
        heading: {
          label: 'Upload Files',
        },
        appearance: 'outline',
        color: 'accent',
        compressImage: true,
        acceptedTypes: 'image/*',
        targetCompressedImageFileSizeMb: 0.1,
        // maxWidthOrHeight: 1050,
        minCompressionThresholdMb: 0.4,
        validators: [
          maxFileSizeValidator(0.4),
          allowedFileExtValidator(['svg', 'jpeg', 'jpg', 'png'], false),
          Validators.required,
        ],
      },
      {
        controlType: ControlType.SUB_GROUP,
        controlName: 'image',
        fields: [
          {
            controlType: ControlType.IMAGE_UPLOAD,
            controlName: 'location',
            label: 'Image of feature',
            acceptedTypes: 'image/jpeg, image/bmp, image/png, image/gif',
            mapInputValueToUrl: (value: {
              downloadUrl: string;
              path: string;
            }) => {
              console.log({ value });
              return value.downloadUrl;
            },
            validators: [
              maxFileSizeValidator(8),
              allowedFileExtValidator(['svg', 'jpeg', 'jpg', 'png'], false),
            ],
          },
        ],
      },
      {
        controlType: ControlType.BUTTON,
        label: 'SUBMIT',
      },
    ],
  };

  /** Records every processing state change along with the form status at the time of the callback */
  processingLog = signal<{ state: ImageProcessingState; formStatus: string }[]>(
    []
  );

  /**
   * Records every state the form's `processingStateChange` output emits. Compression can block the page,
   * so a test that only watches the live state text can miss a short 'processing'; the log keeps every change.
   */
  formProcessingLog = signal<ImageProcessingState[]>([]);

  logFormProcessing(state: ImageProcessingState) {
    this.formProcessingLog.update((log) => [...log, state]);
  }

  /** Records every `filesChanged` call as `<file name>:<file size>` */
  filesChangedLog = signal<string[]>([]);

  /** Whether the processing form is rendered, removing it while an image is compressing exercises field destruction */
  showProcessingForm = signal(true);

  /** A tiny 1x1 png, used as the initial value so that no network request is needed */
  private initialImageUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

  initialImageValue = { initialImage: this.initialImageUrl };

  initialImageConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'initialImage',
        label: 'Image with an initial value',
        acceptedTypes: 'image/*',
        compressImage: true,
        targetCompressedImageFileSizeMb: 0.05,
        minCompressionThresholdMb: 0.05,
        useWebWorker: false,
      },
    ],
  };

  /** An image that is set, and a placeholder for fields without one. Both are files in the app's assets */
  private sampleImageUrl = 'assets/image-upload-sample.svg';
  private placeholderImageUrl = 'assets/image-upload-placeholder.svg';

  layoutValue = {
    filledOutline: this.sampleImageUrl,
    filledFill: this.sampleImageUrl,
    resetNoPlaceholder: this.sampleImageUrl,
  };

  /** One field per state of the layout, in both appearances */
  layoutConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'emptyOutline',
        label: 'Empty, no placeholder (outline)',
        appearance: 'outline',
        acceptedTypes: 'image/*',
      },
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'placeholderOutline',
        label: 'Empty, with a placeholder (outline)',
        appearance: 'outline',
        acceptedTypes: 'image/*',
        placeholderImageUrl: this.placeholderImageUrl,
      },
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'placeholderFill',
        label: 'Empty, with a placeholder (fill)',
        appearance: 'fill',
        acceptedTypes: 'image/*',
        placeholderImageUrl: this.placeholderImageUrl,
      },
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'filledOutline',
        label: 'Filled, with Reset (outline)',
        appearance: 'outline',
        acceptedTypes: 'image/*',
        showResetButton: true,
        placeholderImageUrl: this.placeholderImageUrl,
      },
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'resetNoPlaceholder',
        label: 'Filled, with Reset, no placeholder (outline)',
        appearance: 'outline',
        acceptedTypes: 'image/*',
        showResetButton: true,
      },
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'filledFill',
        label: 'Filled (fill)',
        appearance: 'fill',
        acceptedTypes: 'image/*',
        placeholderImageUrl: this.placeholderImageUrl,
      },
    ],
  };

  /**
   * Every file a fit field gives the control, as `<name>:<width>x<height>:<type>`: the file's real size and type, as the
   * canvas made them. A fit field's `filesChanged` logs here, so a test can read what the form would save.
   */
  fitLog = signal<string[]>([]);
  coverFitLog = signal<string[]>([]);

  /** An object url of the latest file of the fit field, to show the pixels of what the form would save */
  fitResultUrl = signal<string | null>(null);

  private async logFitFile(log: WritableSignal<string[]>, file: File) {
    const bitmap = await createImageBitmap(file);
    const entry = `${file.name}:${bitmap.width}x${bitmap.height}:${file.type}`;
    bitmap.close();
    log.update((entries) => [...entries, entry]);
  }

  /** A square image field: a selected image is baked into a 1:1 file, and the user can switch cover and contain, or crop it */
  fitConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'fitSquare',
        label: 'Square image',
        aspectRatio: 1,
        allowFitChange: true,
        allowCrop: true,
        imagePreviewHeight: '200px',
        acceptedTypes: 'image/*',
        filesChanged: (_group, file) => {
          const previous = this.fitResultUrl();
          if (previous) URL.revokeObjectURL(previous);
          this.fitResultUrl.set(URL.createObjectURL(file));
          this.logFitFile(this.fitLog, file);
        },
      },
    ],
  };

  /** A cover image at the top of a card, with an initial image and a placeholder for when it is cleared */
  coverValue = { coverImage: this.sampleImageUrl };
  coverConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'coverImage',
        label: 'Cover image',
        variant: 'inline',
        aspectRatio: 16 / 9,
        allowFitChange: true,
        allowCrop: true,
        acceptedTypes: 'image/*',
        placeholderImageUrl: this.placeholderImageUrl,
        filesChanged: (_group, file) => {
          this.logFitFile(this.coverFitLog, file);
        },
      },
    ],
  };

  /** A cover image that compresses what is selected: the image stays under the processing scrim meanwhile */
  compressedCoverValue = { compressedCover: this.sampleImageUrl };
  compressedCoverConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'compressedCover',
        label: 'Cover image that compresses',
        variant: 'inline',
        aspectRatio: 16 / 9,
        acceptedTypes: 'image/*',
        placeholderImageUrl: this.placeholderImageUrl,
        compressImage: true,
        // thresholds are kept low so that a modest image gets compressed
        targetCompressedImageFileSizeMb: 0.05,
        minCompressionThresholdMb: 0.05,
        // avoids the web worker script which is loaded from a CDN
        useWebWorker: false,
      },
    ],
  };

  /** A profile banner, 3:1, empty, with a placeholder */
  bannerConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'bannerImage',
        label: 'Profile banner',
        variant: 'inline',
        aspectRatio: 3,
        acceptedTypes: 'image/*',
        // cropped to the box like an image is, so it is drawn at the box's 3:1
        placeholderImageUrl: 'assets/image-upload-banner-placeholder.svg',
      },
    ],
  };

  /** An inline field with no placeholder, a visible label and a required validator: submit it empty to see the error */
  inlineRequiredConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'inlineRequired',
        label: 'Photo ID',
        variant: 'inline',
        showLabel: true,
        aspectRatio: 2,
        hint: 'A photo of your ID card',
        acceptedTypes: 'image/*',
        validators: [Validators.required],
      },
      {
        controlType: ControlType.BUTTON,
        label: 'SUBMIT',
      },
    ],
  };

  processingConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'processedImage',
        label: 'Image with processing state',
        acceptedTypes: 'image/*',
        compressImage: true,
        // thresholds are kept low so that a modest image gets compressed
        targetCompressedImageFileSizeMb: 0.05,
        minCompressionThresholdMb: 0.05,
        // avoids the web worker script which is loaded from a CDN
        useWebWorker: false,
        filesChanged: (_group, file) => {
          this.filesChangedLog.update((log) => [
            ...log,
            `${file.name}:${file.size}`,
          ]);
        },
        processingStateChange: (state, group) => {
          this.processingLog.update((log) => [
            ...log,
            { state, formStatus: group.status },
          ]);
        },
      },
    ],
  };

  /** Records every processing state change of the timeout field along with the form status at the time of the callback */
  timeoutLog = signal<{ state: ImageProcessingState; formStatus: string }[]>(
    []
  );

  /** compressionTimeoutMs is 1 ms, so compressing any image that needs it times out almost immediately */
  timeoutConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'timeoutImage',
        label: 'Image with a 1 ms compression timeout',
        acceptedTypes: 'image/*',
        compressImage: true,
        targetCompressedImageFileSizeMb: 0.05,
        minCompressionThresholdMb: 0.05,
        useWebWorker: false,
        compressionTimeoutMs: 1,
        processingStateChange: (state, group) => {
          this.timeoutLog.update((log) => [
            ...log,
            { state, formStatus: group.status },
          ]);
        },
      },
    ],
  };

  /** Makes the next fake upload fail, once, so the Retry action can be tried */
  failNextUpload = signal(false);

  /** Records every state change of the upload field along with the form status at the time of the callback */
  uploadLog = signal<string[]>([]);

  /** What the upload field's control holds: `null`, `File` or the url of an upload */
  uploadValue = signal('null');

  /** The names of the files `upload` was called with, and of those whose signal was aborted */
  uploadCalls = signal<string[]>([]);
  uploadAborted = signal<string[]>([]);

  /** Every url the control was given, in order: one for each upload that landed */
  uploadUrls = signal<string[]>([]);

  logUploadValue(value: { uploadImage?: unknown }) {
    const image = value.uploadImage;
    this.uploadValue.set(
      typeof image === 'string' ? image : image == null ? 'null' : 'File'
    );
    if (typeof image === 'string' && this.uploadUrls().at(-1) !== image) {
      this.uploadUrls.update((urls) => [...urls, image]);
    }
  }

  /**
   * A fake upload: reports its progress over 1.5 s, then gives the url (an asset, with the file's name as the fragment so
   * that each upload has its own). It fails after 0.3 s when `failNextUpload` is checked. Unsubscribing cancels it, and the
   * signal is aborted too, as it would be for a fetch.
   */
  private fakeUpload = (
    file: File,
    _group: FormGroup,
    signal: AbortSignal
  ): Observable<string | ImageUploadProgress> =>
    new Observable((subscriber) => {
      this.uploadCalls.update((calls) => [...calls, file.name]);
      signal.addEventListener('abort', () =>
        this.uploadAborted.update((aborted) => [...aborted, file.name])
      );
      if (this.failNextUpload()) {
        this.failNextUpload.set(false);
        const timer = setTimeout(
          () => subscriber.error(new Error('The fake upload failed')),
          300
        );
        return () => clearTimeout(timer);
      }
      let progress = 0;
      const timer = setInterval(() => {
        progress += 10;
        if (progress < 100) {
          subscriber.next({ progress });
        } else {
          subscriber.next(`${this.sampleImageUrl}#${file.name}`);
          subscriber.complete();
        }
      }, 150);
      return () => clearInterval(timer);
    });

  /** Uploads the image as soon as it is selected: the form is invalid until it is uploaded, and the control holds the url */
  uploadConfig: FormConfig = {
    fields: [
      {
        controlType: ControlType.IMAGE_UPLOAD,
        controlName: 'uploadImage',
        label: 'Image that uploads',
        acceptedTypes: 'image/*',
        imagePreviewHeight: '200px',
        validators: [Validators.required],
        upload: this.fakeUpload,
        processingStateChange: (state, group) => {
          this.uploadLog.update((log) => [...log, `${state}:${group.status}`]);
        },
      },
    ],
  };

  handleSubmit(form: FormGroup) {
    console.log({ fieldValue: form.value.fileUploadExample });
  }
}
