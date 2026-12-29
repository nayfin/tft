import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  AccountForScaleDirective,
  ApplyScaleDirective,
  DragRootDirective,
  ResizableDirective,
  TftResizeEvent,
} from '@tft/interact';

interface BoxReadout {
  event: string;
  width: number;
  height: number;
  x: number;
  y: number;
}

@Component({
  selector: 'tft-resize-rotated-parent',
  imports: [
    ResizableDirective,
    DragRootDirective,
    AccountForScaleDirective,
    ApplyScaleDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../feature-page.scss',
  template: `
    <h1>Resize inside a rotated parent</h1>
    <p>
      When an ancestor of the <code>tftResizable</code> element is turned with
      CSS, pass its angle to <code>ancestorRotation</code> (degrees clockwise).
      A pull along a side of the element then grows it along that side, and
      <code>size</code> and <code>position</code> are in the parent's frame.
    </p>

    <section class="example">
      <div class="options">
        <span>Parent rotation</span>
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
          aria-label="Parent rotation in degrees"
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
      </div>

      <div
        class="stage"
        tftDragRoot
        tftAccountForScale
        tftApplyScale
        [scale]="scale()"
      >
        <div class="parent" [style.transform]="'rotate(' + rotation() + 'deg)'">
          <div
            class="box"
            tftResizable
            [width]="160"
            [height]="100"
            [ancestorRotation]="rotation()"
            [resizeConfig]="resizeConfig"
            (resizeStart)="read('resizeStart', $event)"
            (resizeMove)="read('resizeMove', $event)"
            (resizeEnd)="read('resizeEnd', $event)"
          >
            @for (handle of handles; track handle) {
            <div [class]="'handle ' + handle" [attr.data-testid]="handle"></div>
            }
          </div>
        </div>
      </div>

      <dl class="readout">
        <dt>Last event</dt>
        <dd data-testid="parent-event">{{ box().event }}</dd>
        <dt>Size (units)</dt>
        <dd>
          <span data-testid="parent-width">{{ box().width }}</span> x
          <span data-testid="parent-height">{{ box().height }}</span>
        </dd>
        <dt>Position (units)</dt>
        <dd>
          <span data-testid="parent-x">{{ box().x }}</span
          >,
          <span data-testid="parent-y">{{ box().y }}</span>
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
    .parent {
      position: absolute;
      left: 50em;
      top: 60em;
      width: 300em;
      height: 200em;
      outline: 1px dashed var(--mat-sys-outline);
    }
    .box {
      left: 70em;
      top: 50em;
      background: #43a047;
      user-select: none;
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
  `,
})
export class ResizeRotatedParentComponent {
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
  readonly box = signal<BoxReadout>({
    event: 'none',
    width: 160,
    height: 100,
    x: 70,
    y: 50,
  });

  // A turned element needs selectors (or elements) for its edges
  readonly resizeConfig = {
    edges: {
      left: '.handle-left',
      right: '.handle-right',
      top: '.handle-top',
      bottom: '.handle-bottom',
    },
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
