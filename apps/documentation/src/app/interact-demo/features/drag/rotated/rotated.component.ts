import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  AccountForScaleDirective,
  ApplyScaleDirective,
  DraggableDirective,
  DragRootDirective,
  DropzoneDirective,
} from '@tft/interact';
import { Readout, readDrag } from '../../readout';

@Component({
  selector: 'tft-drag-rotated',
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
    <h1>Drag turned elements</h1>
    <p>
      The drag preview of an element turned with CSS, by its own
      <code>transform</code> or an ancestor's, starts on the element.
      <code>positionInDropTarget</code> is the element's own top left, as
      <code>left</code> and <code>top</code> mean it.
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
        <div class="zone" tftDropzone>
          <div
            class="item"
            tftDraggable
            [x]="40"
            [y]="40"
            [style.transform]="'rotate(' + rotation() + 'deg)'"
            data-testid="turned-item"
            (dragStart)="turned.set(readDrag('dragStart', $event, turned()))"
            (dragMove)="turned.set(readDrag('dragMove', $event, turned()))"
            (dragEnd)="turned.set(readDrag('dragEnd', $event, turned()))"
          >
            <span class="label">Turned</span>
          </div>
        </div>
        <!-- outside the dropzone: a position in the zone's frame does not fit inside a turned parent -->
        <div class="parent" [style.transform]="'rotate(' + rotation() + 'deg)'">
          <div class="item child" tftDraggable data-testid="child-item">
            <span class="label">In parent</span>
          </div>
        </div>
      </div>

      <dl class="readout">
        <dt>Last event</dt>
        <dd data-testid="turned-event">{{ turned().event }}</dd>
        <dt>Position (units)</dt>
        <dd>
          <span data-testid="turned-x">{{ turned().x }}</span
          >,
          <span data-testid="turned-y">{{ turned().y }}</span>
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
      left: 200em;
      top: 140em;
      width: 160em;
      height: 120em;
      outline: 1px dashed var(--mat-sys-outline);
    }
    .child {
      left: 20em;
      top: 20em;
    }
  `,
})
export class DragRotatedComponent {
  readonly rotations = [0, 45, 90];
  readonly scales = [1, 2];

  readonly rotation = signal(45);
  readonly scale = signal(1);
  readonly turned = signal<Readout>({ event: 'none', x: 40, y: 40 });

  protected readonly readDrag = readDrag;
}
