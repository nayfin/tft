/* eslint-disable @nx/enforce-module-boundaries */
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  ConnectedPosition,
} from '@angular/cdk/overlay';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSliderModule } from '@angular/material/slider';
import {
  ControlErrorContainerDirective,
  ControlErrorsDirective,
} from '@tft/form-validation-handler';
import {
  ColorOption,
  ColorPickerFieldConfig,
  ColorPickerMode,
  DEFAULT_COLOR_LIST_MAX_HEIGHT,
  DEFAULT_COLOR_PALETTE,
  Hsv,
  contrastInk,
  hexToHsv,
  hsvToHex,
  normalizeHex,
  observablifyOptions,
} from '../../utils';
import { CrisprControlComponent } from '../../utils/abstracts/crispr-control.abstract';
import { FieldContainerComponent } from '../field-container';
import { InfoComponent } from '../info';
import { injectFormFieldAppearance } from '../form-field-appearance';
import { ColorTriggerAccessorDirective } from './color-trigger.directive';

/** Gives each color picker's popover unique ids, for `aria-controls`. */
let nextId = 0;

/** The columns of the color list, which the arrow keys move through */
const LIST_COLUMNS = 4;

/** The degrees of hue and the share of saturation one arrow key press on the wheel moves */
const HUE_STEP = 5;
const SATURATION_STEP = 0.05;

type ColorPickerTab = 'list' | 'wheel';

/** A color of the list, ready to render */
interface Swatch {
  label: string;
  /** `#RRGGBB`, uppercase */
  hex: string;
  /** Black or white, for the check mark on the color */
  ink: string;
}

@Component({
  selector: 'crispr-color-picker-field',
  templateUrl: './color-picker-field.component.html',
  styleUrls: ['./color-picker-field.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    FieldContainerComponent,
    InfoComponent,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSliderModule,
    CdkConnectedOverlay,
    CdkOverlayOrigin,
    CdkTrapFocus,
    // before ControlErrorsDirective, so the input is touched before the error directive reads it on blur
    ColorTriggerAccessorDirective,
    ControlErrorContainerDirective,
    ControlErrorsDirective,
  ],
  standalone: true,
})
export class ColorPickerFieldComponent
  extends CrisprControlComponent<ColorPickerFieldConfig>
  implements OnInit
{
  override defaultConfig = {};

  private readonly idSuffix = nextId++;
  readonly panelId = `crispr-color-picker-panel-${this.idSuffix}`;

  /** The configured appearance, resolved the way MatFormField resolves an unset one */
  readonly appearance = injectFormFieldAppearance(
    () => this.config().appearance
  );
  readonly mode = computed<ColorPickerMode>(() => this.config().mode ?? 'both');
  readonly listMaxHeight = computed(
    () => this.config().listMaxHeight ?? DEFAULT_COLOR_LIST_MAX_HEIGHT
  );

  readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /**
   * The density of the form the field is in (its `data-density`), for the popover. The form sets Material's
   * density tokens on its own element, and the popover is in the overlay under <body>, outside it, so it
   * takes the density itself and its styles set the tokens under it. Read when the popover opens.
   */
  readonly density = signal<string | null>(null);
  /** The tab shown while `mode` is 'both'. The other modes show their one panel. */
  private readonly selectedTab = signal<ColorPickerTab>('list');
  /** The panel the popover shows */
  readonly panelShown = computed<ColorPickerTab>(() =>
    this.mode() === 'both'
      ? this.selectedTab()
      : (this.mode() as ColorPickerTab)
  );
  /** The color being edited on the wheel; it only becomes the value on OK */
  readonly draft = signal<Hsv>({ h: 0, s: 0, v: 1 });
  /** What the user typed in the hex input, until it is replaced by the draft (null: it shows the draft) */
  private readonly typedHex = signal<string | null>(null);
  readonly draftHex = computed(() => hsvToHex(this.draft()));
  readonly hexInputValue = computed(() => this.typedHex() ?? this.draftHex());
  /** Whether the hex input holds a color; the draft stays the last valid one while it does not */
  readonly hexValid = computed(() => {
    const typed = this.typedHex();
    return typed === null || normalizeHex(typed) !== null;
  });
  readonly brightness = computed(() => Math.round(this.draft().v * 100));
  /** The thumb's position over the disc, in percent of the disc's size */
  readonly thumb = computed(() => {
    const { h, s } = this.draft();
    const angle = (h * Math.PI) / 180;
    return {
      left: 50 + Math.sin(angle) * s * 50,
      top: 50 - Math.cos(angle) * s * 50,
    };
  });
  readonly wheelLabel = computed(() => {
    const { h, s } = this.draft();
    return `Hue ${Math.round(h)} degrees, saturation ${Math.round(
      s * 100
    )} percent. Use the arrow keys to adjust.`;
  });
  readonly tabIds = {
    list: `crispr-color-picker-tab-list-${this.idSuffix}`,
    wheel: `crispr-color-picker-tab-wheel-${this.idSuffix}`,
  };
  readonly panelIds = {
    list: `crispr-color-picker-list-${this.idSuffix}`,
    wheel: `crispr-color-picker-wheel-${this.idSuffix}`,
  };
  private readonly colors = signal<ColorOption[]>([]);
  private readonly origin = viewChild(CdkOverlayOrigin);
  private readonly overlay = viewChild(CdkConnectedOverlay);

  /** The control's value as `#RRGGBB`, or null while it holds no color */
  readonly currentHex = computed(() => normalizeHex(this.controlValue()));
  /** The colors of the list. One whose value is not a hex color can't be drawn, so it is left out. */
  readonly swatches = computed<Swatch[]>(() =>
    this.colors().flatMap((color) => {
      const hex = normalizeHex(color.value);
      return hex ? [{ label: color.label, hex, ink: contrastInk(hex) }] : [];
    })
  );
  /** The label of the list color the value matches, "Custom" for any other color, empty for none */
  readonly displayName = computed(() => {
    const hex = this.currentHex();
    if (!hex) return '';
    return (
      this.swatches().find((swatch) => swatch.hex === hex)?.label ?? 'Custom'
    );
  });
  /** The swatch that takes focus when the popover opens: the chosen one, else the first */
  readonly initialFocusHex = computed(() => {
    const swatches = this.swatches();
    const hex = this.currentHex();
    return (
      swatches.find((swatch) => swatch.hex === hex)?.hex ?? swatches[0]?.hex
    );
  });
  /** The accessible name of the popover */
  readonly panelLabel = computed(() =>
    this.config().label ? `Choose ${this.config().label}` : 'Choose color'
  );

  readonly positions: ConnectedPosition[] = [
    {
      originX: 'start',
      originY: 'bottom',
      overlayX: 'start',
      overlayY: 'top',
      offsetY: 4,
    },
    {
      originX: 'start',
      originY: 'top',
      overlayX: 'start',
      overlayY: 'bottom',
      offsetY: -4,
    },
  ];

  override ngOnInit() {
    super.ngOnInit();
    // colors can be passed as an array, promise that resolves array, or observable that resolves array, or a function
    // returning any of them; observablifyOptions turns all of them into an observable
    observablifyOptions(
      this.config().colors ?? [...DEFAULT_COLOR_PALETTE],
      this.group()
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((colors) => this.colors.set(colors));
  }

  toggle() {
    if (this.open()) {
      this.close();
    } else {
      this.openPopover();
    }
  }

  openPopover() {
    if (!this.controlEnabled()) return;
    this.resetDraft();
    this.selectedTab.set('list');
    this.density.set(
      this.host.nativeElement
        .closest('[data-density]')
        ?.getAttribute('data-density') ?? null
    );
    this.open.set(true);
  }

  /** Closes the popover. The focus trap that held focus in it gives focus back to the trigger. */
  close() {
    this.open.set(false);
  }

  /** Starts the wheel from the current color (white when there is none), dropping an earlier unsaved draft */
  private resetDraft() {
    const hex = this.currentHex();
    this.draft.set(hex ? hexToHsv(hex) : { h: 0, s: 0, v: 1 });
    this.typedHex.set(null);
  }

  selectTab(tab: ColorPickerTab) {
    this.selectedTab.set(tab);
    this.repositionPopover();
  }

  /** The panels differ in height, and the overlay only places itself when it opens, so it may need to move to fit */
  private repositionPopover() {
    afterNextRender(() => this.overlay()?.overlayRef?.updatePosition(), {
      injector: this.injector,
    });
  }

  /** Left and Right (and Home and End) move between the tabs, which select as they get focus */
  onTabKeydown(event: KeyboardEvent) {
    const tabs: ColorPickerTab[] = ['list', 'wheel'];
    const current = tabs.indexOf(this.selectedTab());
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        next = (current + 1) % tabs.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = tabs.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.selectedTab.set(tabs[next]);
    this.repositionPopover();
    const target = event.currentTarget;
    if (target instanceof HTMLElement) {
      target.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
    }
  }

  /** Sets the control to a color the user chose, and closes the popover */
  commit(hex: string) {
    const control = this.control();
    if (!control) return;
    control.markAsDirty();
    control.setValue(hex);
    this.close();
  }

  onTriggerKeydown(event: KeyboardEvent) {
    if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
      // Enter would otherwise submit the form, Space scroll the page
      event.preventDefault();
      this.openPopover();
    }
  }

  /** The popover's Escape closes only the popover, not a dialog around the form */
  onOverlayKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  }

  /** A click on the field itself is handled by `toggle`, so it must not also close the popover here */
  onOutsideClick(event: MouseEvent) {
    const field = this.origin()?.elementRef.nativeElement;
    if (field && event.target instanceof Node && field.contains(event.target)) {
      return;
    }
    this.close();
  }

  /** Arrow keys, Home and End move focus through the colors, like a grid */
  onListKeydown(event: KeyboardEvent) {
    const list = event.currentTarget;
    if (!(list instanceof HTMLElement)) return;
    const buttons = Array.from(list.querySelectorAll<HTMLElement>('button'));
    const index = buttons.findIndex((button) => button === event.target);
    if (index < 0) return;
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -LIST_COLUMNS,
      ArrowDown: LIST_COLUMNS,
    };
    let next: number | undefined;
    if (event.key in step) {
      next = index + step[event.key];
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = buttons.length - 1;
    }
    if (next === undefined) return;
    event.preventDefault();
    buttons[Math.min(buttons.length - 1, Math.max(0, next))].focus();
  }

  /** The wheel's hue is the angle from the top, its saturation the distance from the center */
  private pickFromPointer(event: PointerEvent) {
    const wheel = event.currentTarget;
    if (!(wheel instanceof HTMLElement)) return;
    const rect = wheel.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    this.setDraft({
      h: ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360,
      s: Math.min(1, Math.hypot(x, y)),
    });
  }

  onWheelPointerDown(event: PointerEvent) {
    // capturing keeps the drag going when the pointer leaves the disc
    if (event.currentTarget instanceof HTMLElement) {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    this.pickFromPointer(event);
  }

  onWheelPointerMove(event: PointerEvent) {
    if (event.buttons) this.pickFromPointer(event);
  }

  /** Left and Right turn the hue, Up and Down change the saturation */
  onWheelKeydown(event: KeyboardEvent) {
    const { h, s } = this.draft();
    switch (event.key) {
      case 'ArrowLeft':
        this.setDraft({ h: (h + 360 - HUE_STEP) % 360 });
        break;
      case 'ArrowRight':
        this.setDraft({ h: (h + HUE_STEP) % 360 });
        break;
      case 'ArrowUp':
        this.setDraft({ s: Math.min(1, s + SATURATION_STEP) });
        break;
      case 'ArrowDown':
        this.setDraft({ s: Math.max(0, s - SATURATION_STEP) });
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  setBrightness(percent: number) {
    this.setDraft({ v: percent / 100 });
  }

  /** Changes part of the draft; the hex input goes back to showing it */
  private setDraft(change: Partial<Hsv>) {
    this.draft.update((draft) => ({ ...draft, ...change }));
    this.typedHex.set(null);
  }

  onHexInput(text: string) {
    this.typedHex.set(text);
    const hex = normalizeHex(text);
    // a color the draft already is keeps its hue, which grey and black have lost in the hex
    if (hex && hex !== this.draftHex()) this.draft.set(hexToHsv(hex));
  }

  /** Leaving the input with a color shows it as the draft's `#RRGGBB`; something else stays, flagged, to be fixed */
  onHexBlur() {
    if (this.hexValid()) this.typedHex.set(null);
  }

  /** Makes the draft the field's value */
  confirm() {
    if (!this.hexValid()) return;
    this.commit(this.draftHex());
  }
}
