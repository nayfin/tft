/* eslint-disable @nx/enforce-module-boundaries */
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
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
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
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
  contrastInk,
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
    MatFormFieldModule,
    MatInputModule,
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
  private readonly colors = signal<ColorOption[]>([]);
  private readonly origin = viewChild(CdkOverlayOrigin);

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
    this.open.set(true);
  }

  /** Closes the popover. The focus trap that held focus in it gives focus back to the trigger. */
  close() {
    this.open.set(false);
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
}
