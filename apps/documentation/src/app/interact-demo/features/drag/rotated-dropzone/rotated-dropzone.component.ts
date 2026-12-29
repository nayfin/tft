import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  AccountForScaleDirective,
  ApplyScaleDirective,
  DraggableDirective,
  DragRootDirective,
  DropzoneDirective,
  TftDropEvent,
} from '@tft/interact';

type ZoneId = 'tray' | 'turned';

@Component({
  selector: 'tft-drag-rotated-dropzone',
  imports: [
    DraggableDirective,
    DropzoneDirective,
    DragRootDirective,
    AccountForScaleDirective,
    ApplyScaleDirective,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../feature-page.scss',
  template: `
    <h1>Rotated dropzones</h1>
    <p>
      Tell a <code>tftDropzone</code> its angle on screen with
      <code>zoneRotation</code> (degrees clockwise). It then takes a drag only
      inside its turned shape, and <code>positionInDropTarget</code> is in the
      zone's own unturned frame. Drag the item from the tray into the turned
      zone.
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
        <div class="tray" tftDropzone position="absolute">
          @if (item().zone === 'tray') {
          <div
            class="item"
            tftDraggable
            [x]="item().x"
            [y]="item().y"
            data-testid="rz-item"
          >
            <span class="label">Item</span>
          </div>
          }
        </div>
        <div
          class="turned-zone"
          tftDropzone
          position="absolute"
          [zoneRotation]="rotation()"
          [style.transform]="'rotate(' + rotation() + 'deg)'"
          data-testid="rz-zone"
          (dragEnter)="record('dragEnter')"
          (dragLeave)="record('dragLeave')"
          (dragDrop)="onDrop($event)"
        >
          @if (item().zone === 'turned') {
          <div
            class="item"
            tftDraggable
            [x]="item().x"
            [y]="item().y"
            data-testid="rz-item"
          >
            <span class="label">Item</span>
          </div>
          }
        </div>
      </div>

      <dl class="readout">
        <dt>Turned zone events</dt>
        <dd data-testid="rz-events">{{ events().join(' ') || 'none' }}</dd>
        <dt>Item is in</dt>
        <dd data-testid="rz-item-zone">{{ item().zone }}</dd>
        <dt>Dropped at</dt>
        <dd>
          @if (dropPosition(); as drop) {
          <span data-testid="rz-drop-x">{{ drop.x }}</span
          >,
          <span data-testid="rz-drop-y">{{ drop.y }}</span>
          } @else { none }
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
      width: 380em;
      height: 260em;
    }
    .tray {
      width: 100em;
      height: 100em;
      outline: 1px solid var(--mat-sys-outline);
    }
    .turned-zone {
      left: 160em;
      top: 80em;
      width: 200em;
      height: 100em;
      background: var(--mat-sys-secondary-container);
    }
    .item {
      width: 60em;
      height: 40em;
    }
  `,
})
export class DragRotatedDropzoneComponent {
  readonly rotations = [0, 45, 90];
  readonly scales = [1, 2];

  readonly rotation = signal(45);
  readonly scale = signal(1);
  readonly item = signal<{ zone: ZoneId; x: number; y: number }>({
    zone: 'tray',
    x: 20,
    y: 30,
  });
  readonly events = signal<string[]>([]);
  readonly dropPosition = signal<{ x: number; y: number } | null>(null);

  record(event: string) {
    this.events.update((events) => [...events, event]);
  }

  onDrop(event: TftDropEvent) {
    this.record('dragDrop');
    const { x, y } = event.positionInDropTarget;
    this.dropPosition.set({ x: Math.round(x), y: Math.round(y) });
    this.item.set({ zone: 'turned', x, y });
  }
}
