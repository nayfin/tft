import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  AccountForScaleDirective,
  ApplyScaleDirective,
  DragRootDirective,
  ResizableDirective,
  ResizeBox,
  TftResizeEvent,
} from '@tft/interact';

interface RotatedReadout {
  event: string;
  width: number;
  height: number;
  x: number;
  y: number;
}

// The stage's size in units, the same as in the styles below
const STAGE = { width: 400, height: 320 };

@Component({
  selector: 'tft-resize-rotated',
  imports: [
    ResizableDirective,
    DragRootDirective,
    AccountForScaleDirective,
    ApplyScaleDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../feature-page.scss',
  template: `
    <h1>Resize a rotated box</h1>
    <p>
      Rotate a wrapper <em>inside</em> the <code>tftResizable</code> element,
      put the resize handles in the wrapper, and pass the same angle to
      <code>rotation</code> (degrees clockwise). The dragged edge then follows
      the pointer along the box's own axes and the opposite edge stays where it
      is. The dashed upright outline is the unrotated host.
    </p>
    <p>
      <code>resizeStep</code> snaps the size to multiples of a number, and
      <code>canResizeTo</code> limits it: here it keeps the turned shape inside
      the stage.
    </p>

    <section class="example">
      <div class="options">
        <span>Rotation</span>
        @for (option of rotations; track option) {
        <button
          type="button"
          class="toggle"
          [attr.data-testid]="'rotation-' + option"
          [attr.aria-pressed]="rotation() === option"
          (click)="rotation.set(option)"
        >
          {{ option }}
        </button>
        }
        <input
          type="range"
          min="0"
          max="355"
          step="5"
          aria-label="Rotation in degrees"
          [value]="rotation()"
          (input)="setRotation($event)"
        />
        <output data-testid="rotation-value">{{ rotation() }}</output>
      </div>
      <div class="options">
        <span>Scale</span>
        @for (option of scales; track option) {
        <button
          type="button"
          class="toggle"
          [attr.data-testid]="'scale-' + option"
          [attr.aria-pressed]="scale() === option"
          (click)="scale.set(option)"
        >
          {{ option }}
        </button>
        }
        <button
          type="button"
          class="toggle"
          data-testid="toggle-ellipse"
          [attr.aria-pressed]="ellipse()"
          (click)="ellipse.set(!ellipse())"
        >
          Ellipse
        </button>
        <button
          type="button"
          class="toggle"
          data-testid="toggle-step"
          [attr.aria-pressed]="step()"
          (click)="step.set(!step())"
        >
          Step of 25
        </button>
        <button
          type="button"
          class="toggle"
          data-testid="toggle-inside"
          [attr.aria-pressed]="keepInside()"
          (click)="keepInside.set(!keepInside())"
        >
          Keep inside stage
        </button>
      </div>

      <div
        class="stage"
        tftDragRoot
        tftAccountForScale
        tftApplyScale
        [scale]="scale()"
        data-testid="rotated-stage"
      >
        <div
          class="host"
          tftResizable
          [width]="160"
          [height]="100"
          [rotation]="rotation()"
          [resizeStep]="step() ? 25 : undefined"
          [canResizeTo]="keepInside() ? insideStage : undefined"
          [resizeConfig]="resizeConfig"
          data-testid="rotated-box"
          (resizeStart)="read('resizeStart', $event)"
          (resizeMove)="read('resizeMove', $event)"
          (resizeEnd)="read('resizeEnd', $event)"
        >
          <div
            class="turned"
            [style.transform]="'rotate(' + rotation() + 'deg)'"
          >
            <div
              class="shape"
              [class.ellipse]="ellipse()"
              data-testid="rotated-shape"
            ></div>
            @for (handle of handles; track handle) {
            <div [class]="'handle ' + handle" [attr.data-testid]="handle"></div>
            }
            <div
              class="handle corner handle-bottom handle-right"
              data-testid="handle-bottom-right"
            ></div>
          </div>
        </div>
      </div>

      <dl class="readout">
        <dt>Last event</dt>
        <dd data-testid="rotated-event">{{ box().event }}</dd>
        <dt>Size (units)</dt>
        <dd>
          <span data-testid="rotated-width">{{ box().width }}</span> x
          <span data-testid="rotated-height">{{ box().height }}</span>
        </dd>
        <dt>Position (units)</dt>
        <dd>
          <span data-testid="rotated-x">{{ box().x }}</span
          >,
          <span data-testid="rotated-y">{{ box().y }}</span>
        </dd>
      </dl>
    </section>
  `,
  styles: `
    .options {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
      font-size: 14px;
    }
    .options .toggle {
      margin: 0;
    }
    .options .toggle[aria-pressed='true'] {
      background: #1976d2;
      color: #fff;
    }
    .stage {
      width: 400em;
      height: 320em;
    }
    .host {
      left: 120em;
      top: 110em;
      outline: 1px dashed var(--mat-sys-outline);
      user-select: none;
    }
    .turned {
      position: absolute;
      inset: 0;
    }
    .shape {
      width: 100%;
      height: 100%;
      background: #43a047;
    }
    .shape.ellipse {
      border-radius: 50%;
    }
    .handle {
      position: absolute;
      width: 14px;
      height: 14px;
      translate: -50% -50%;
      box-sizing: border-box;
      background: #fff;
      border: 2px solid #1b5e20;
      cursor: pointer;
    }
    .handle-left {
      left: 0;
      top: 50%;
    }
    .handle-right {
      left: 100%;
      top: 50%;
    }
    .handle-top {
      left: 50%;
      top: 0;
    }
    .handle-bottom {
      left: 50%;
      top: 100%;
    }
    /* The corner has both edge classes, so it resizes both */
    .handle.corner {
      left: 100%;
      top: 100%;
      border-radius: 50%;
    }
  `,
})
export class ResizeRotatedComponent {
  readonly rotations = [0, 45, 90, 180];
  readonly scales = [1, 2];
  readonly handles = [
    'handle-left',
    'handle-right',
    'handle-top',
    'handle-bottom',
  ];

  readonly rotation = signal(45);
  readonly scale = signal(1);
  readonly ellipse = signal(false);
  readonly step = signal(false);
  readonly keepInside = signal(false);
  readonly box = signal<RotatedReadout>({
    event: 'none',
    width: 160,
    height: 100,
    x: 120,
    y: 110,
  });

  // A rotated box needs selectors (or elements) for its edges
  readonly resizeConfig = {
    edges: {
      left: '.handle-left',
      right: '.handle-right',
      top: '.handle-top',
      bottom: '.handle-bottom',
    },
  };

  /** Whether the turned rectangle, or the ellipse in it, stays in the stage */
  readonly insideStage = ({ x, y, width, height, rotation }: ResizeBox) => {
    const radians = (rotation * Math.PI) / 180;
    const cos = Math.abs(Math.cos(radians));
    const sin = Math.abs(Math.sin(radians));
    // How far the shape reaches from its center along a screen axis, given what
    // half its width and half its height contribute to that axis
    const reach = this.ellipse() ? Math.hypot : (a: number, b: number) => a + b;
    const reachX = reach((width / 2) * cos, (height / 2) * sin);
    const reachY = reach((width / 2) * sin, (height / 2) * cos);
    const centerX = x + width / 2;
    const centerY = y + height / 2;

    // Rounding room, so that a box flush with an edge counts as inside
    const slack = 1e-6;

    return (
      centerX - reachX >= -slack &&
      centerX + reachX <= STAGE.width + slack &&
      centerY - reachY >= -slack &&
      centerY + reachY <= STAGE.height + slack
    );
  };

  setRotation(event: Event) {
    this.rotation.set((event.target as HTMLInputElement).valueAsNumber);
  }

  read(event: string, { size, position }: TftResizeEvent) {
    const round = (value: number) => Math.round(value * 100) / 100;
    this.box.set({
      event,
      width: round(size.width),
      height: round(size.height),
      x: round(position.x),
      y: round(position.y),
    });
  }
}
