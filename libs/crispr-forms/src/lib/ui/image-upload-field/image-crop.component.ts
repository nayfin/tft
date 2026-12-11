import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSliderModule } from '@angular/material/slider';
import {
  clampCrop,
  COVER_CROP,
  cropRect,
  ImageCrop,
  maxCropZoom,
} from './compute-crop-geometry';

/** A point of the crop area, as a fraction (0 to 1) of its width and height */
interface Anchor {
  u: number;
  v: number;
}

/** What a pan or a pinch starts from: the crop, and where the pointers were, when the gesture began */
interface Gesture {
  crop: ImageCrop;
  /** The pointers' midpoint, in client pixels */
  x: number;
  y: number;
  /** The distance between two pointers, 0 with one */
  distance: number;
}

/** How far an arrow key pans, as a fraction of the visible part of the image, and with Shift */
const PAN_STEP = 0.05;
const PAN_STEP_LARGE = 0.25;
/** How much `+` and `-` zoom, and Page Up and Page Down. Shift is no modifier here: on many keyboards `+` is Shift and `=`. */
const ZOOM_STEP = 0.25;
const ZOOM_STEP_LARGE = 1;
/** How fast the wheel zooms: the zoom is multiplied by `e ** (-deltaY * WHEEL_SPEED)` */
const WHEEL_SPEED = 0.002;
/** The line height a wheel that scrolls in lines is taken to have, in pixels */
const WHEEL_LINE_PIXELS = 16;

let nextId = 0;

/**
 * The crop mode of an image upload field: shows the original image, moved and zoomed to a crop inside a frame of
 * the output's ratio, and lets the user change the crop. It does not touch the field: it emits the crop on Apply and
 * nothing else on Cancel.
 * - Drag (a mouse, a pen or a finger) pans, two pointers pinch to zoom, the wheel zooms around the pointer, and the slider zooms.
 * - The frame is a focusable group: the arrow keys pan (Shift for larger steps), `+` and `-` zoom, Enter applies, and
 *   Escape (anywhere in the component) cancels. It takes the focus when it is shown.
 */
@Component({
  selector: 'crispr-image-crop',
  templateUrl: './image-crop.component.html',
  styleUrls: ['./image-crop.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatSliderModule],
  host: { '(keydown.escape)': 'onEscape($event)' },
})
export class ImageCropComponent {
  /** The url of the original image (an object url of the file the user selected) */
  readonly src = input.required<string>();
  /** The width to height ratio of the frame, and of the file that comes out */
  readonly ratio = input.required<number>();
  /** The crop to start from, the cover crop (no zoom, centered) without one */
  readonly initialCrop = input<ImageCrop | null>(null);
  /** The field's label: the frame's accessible name is `Crop <label>` */
  readonly label = input('');
  readonly zoomLabel = input('Zoom');
  readonly applyText = input('Apply');
  readonly cancelText = input('Cancel');
  /** What a screen reader reads about the frame's keys: its accessible description */
  readonly keysDescription = input(
    'The arrow keys move the visible part of the image, with Shift in larger steps. Plus and minus zoom, Page Up and Page Down in larger steps. Enter applies the crop and Escape cancels it.'
  );

  /** The user applied this crop */
  readonly applied = output<ImageCrop>();
  /** The user gave up */
  readonly cancelled = output<void>();

  /** The image's own size, known once it has loaded: nothing can be cropped before */
  private readonly sourceSize = signal<{
    width: number;
    height: number;
  } | null>(null);

  /** The crop as it was last set. `crop` is what it comes to once clamped to the image. */
  private readonly requested = linkedSignal<ImageCrop>(
    () => this.initialCrop() ?? COVER_CROP
  );

  readonly ready = computed(() => this.sourceSize() !== null);

  /** The greatest zoom of this image, 1 until it has loaded */
  readonly maxZoom = computed(() => {
    const size = this.sourceSize();
    return size ? maxCropZoom(size.width, size.height, this.ratio()) : 1;
  });

  readonly crop = computed<ImageCrop>(() => {
    const size = this.sourceSize();
    return size
      ? clampCrop(size.width, size.height, this.ratio(), this.requested())
      : this.requested();
  });

  /** Where the image goes in the frame, as percentages of the frame, so the frame's size does not matter */
  readonly imageStyle = computed(() => {
    const size = this.sourceSize();
    if (!size) return null;
    const rect = cropRect(size.width, size.height, this.ratio(), this.crop());
    return {
      width: `${(size.width / rect.width) * 100}%`,
      left: `${(-rect.x / rect.width) * 100}%`,
      top: `${(-rect.y / rect.height) * 100}%`,
    };
  });

  protected readonly id = `crispr-image-crop-${nextId++}`;

  private readonly area = viewChild.required<ElementRef<HTMLElement>>('area');

  private readonly pointers = new Map<number, { x: number; y: number }>();
  private gesture: Gesture | null = null;

  constructor() {
    // the focus is on the frame as the mode is entered, so the keyboard works at once
    afterNextRender(() => this.area().nativeElement.focus());
  }

  protected onLoad(image: HTMLImageElement): void {
    if (image.naturalWidth > 0 && image.naturalHeight > 0) {
      this.sourceSize.set({
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
    }
  }

  protected applyCrop(): void {
    if (this.ready()) this.applied.emit(this.crop());
  }

  protected onEscape(event: Event): void {
    // handled here: it must not also close a dialog or a menu around the field
    event.stopPropagation();
    this.cancelled.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = event.shiftKey ? PAN_STEP_LARGE : PAN_STEP;
    switch (event.key) {
      case 'ArrowLeft':
        this.pan(-step, 0);
        break;
      case 'ArrowRight':
        this.pan(step, 0);
        break;
      case 'ArrowUp':
        this.pan(0, -step);
        break;
      case 'ArrowDown':
        this.pan(0, step);
        break;
      // by the character the key types: `+` (and the numpad's) and `=` zoom in, `-` (and the numpad's) and `_` out, whether
      // or not Shift types them, so one press of each is back where it started
      case '+':
      case '=':
        this.zoomBy(ZOOM_STEP);
        break;
      case '-':
      case '_':
        this.zoomBy(-ZOOM_STEP);
        break;
      case 'PageUp':
        this.zoomBy(ZOOM_STEP_LARGE);
        break;
      case 'PageDown':
        this.zoomBy(-ZOOM_STEP_LARGE);
        break;
      case 'Enter':
        this.applyCrop();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  /** Zooms to `zoom`, keeping the center, for the slider */
  protected setZoom(zoom: number): void {
    this.zoomTo(zoom, { u: 0.5, v: 0.5 });
  }

  protected onWheel(event: WheelEvent): void {
    if (!this.ready()) return;
    event.preventDefault();
    const pixels =
      event.deltaMode === 1 ? event.deltaY * WHEEL_LINE_PIXELS : event.deltaY;
    const anchor = this.anchorAt(event.clientX, event.clientY);
    this.zoomTo(this.crop().zoom * Math.exp(-pixels * WHEEL_SPEED), anchor);
  }

  protected onPointerDown(event: PointerEvent): void {
    if (
      !this.ready() ||
      (event.pointerType === 'mouse' && event.button !== 0)
    ) {
      return;
    }
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    // the drag goes on when the pointer leaves the frame
    this.area().nativeElement.setPointerCapture?.(event.pointerId);
    this.beginGesture();
  }

  protected onPointerMove(event: PointerEvent): void {
    if (!this.gesture || !this.pointers.has(event.pointerId)) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const size = this.sourceSize();
    const bounds = this.area().nativeElement.getBoundingClientRect();
    if (!size || !bounds.width || !bounds.height) return;
    const { x, y, distance } = this.pointerState();
    const start = this.gesture;
    const zoom =
      distance > 0 && start.distance > 0
        ? start.crop.zoom * (distance / start.distance)
        : start.crop.zoom;
    // the point of the image that was under the pointers stays under them
    this.requested.set(
      this.zoomed(
        start.crop,
        zoom,
        this.anchorAt(start.x, start.y),
        this.anchorAt(x, y)
      )
    );
  }

  protected onPointerUp(event: PointerEvent): void {
    if (!this.pointers.delete(event.pointerId)) return;
    const area = this.area().nativeElement;
    if (area.hasPointerCapture?.(event.pointerId)) {
      area.releasePointerCapture(event.pointerId);
    }
    this.beginGesture();
  }

  /** Starts a gesture from the crop and the pointers as they are now: none when no pointer is down */
  private beginGesture(): void {
    if (this.pointers.size === 0) {
      this.gesture = null;
      return;
    }
    this.gesture = { crop: this.crop(), ...this.pointerState() };
  }

  /** The midpoint of the pointers that are down, and the distance between the first two */
  private pointerState(): { x: number; y: number; distance: number } {
    const points = Array.from(this.pointers.values());
    const x = points.reduce((sum, point) => sum + point.x, 0) / points.length;
    const y = points.reduce((sum, point) => sum + point.y, 0) / points.length;
    const [first, second] = points;
    return {
      x,
      y,
      distance: second ? Math.hypot(second.x - first.x, second.y - first.y) : 0,
    };
  }

  /** Where a client point is in the frame, as a fraction of it (the middle when the frame has no size) */
  private anchorAt(clientX: number, clientY: number): Anchor {
    const bounds = this.area().nativeElement.getBoundingClientRect();
    return bounds.width && bounds.height
      ? {
          u: (clientX - bounds.left) / bounds.width,
          v: (clientY - bounds.top) / bounds.height,
        }
      : { u: 0.5, v: 0.5 };
  }

  /** Moves the visible part of the image by fractions of itself */
  private pan(fractionX: number, fractionY: number): void {
    const size = this.sourceSize();
    if (!size) return;
    const crop = this.crop();
    const rect = cropRect(size.width, size.height, this.ratio(), crop);
    this.requested.set({
      ...crop,
      centerX: crop.centerX + (fractionX * rect.width) / size.width,
      centerY: crop.centerY + (fractionY * rect.height) / size.height,
    });
  }

  private zoomBy(amount: number): void {
    this.zoomTo(this.crop().zoom + amount, { u: 0.5, v: 0.5 });
  }

  private zoomTo(zoom: number, anchor: Anchor): void {
    if (!this.ready()) return;
    this.requested.set(this.zoomed(this.crop(), zoom, anchor, anchor));
  }

  /**
   * `crop` at `zoom`, moved so that the point of the image that was at `from` in the frame is at `to`. With the same
   * point (the middle, for the keys and the slider) it zooms around it; with the same zoom it pans.
   */
  private zoomed(
    crop: ImageCrop,
    zoom: number,
    from: Anchor,
    to: Anchor
  ): ImageCrop {
    const size = this.sourceSize();
    if (!size) return crop;
    const before = cropRect(size.width, size.height, this.ratio(), crop);
    const next = cropRect(size.width, size.height, this.ratio(), {
      ...crop,
      zoom,
    });
    const x = before.x + from.u * before.width - to.u * next.width;
    const y = before.y + from.v * before.height - to.v * next.height;
    return {
      centerX: (x + next.width / 2) / size.width,
      centerY: (y + next.height / 2) / size.height,
      zoom: Math.min(Math.max(zoom, 1), this.maxZoom()),
    };
  }
}
