import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

/** What a closed item shows: its values, on one line. An item without any shows nothing. */
@Component({
  selector: 'doc-group-list-item',
  template: `{{ summary() }}`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroupListItemComponent {
  readonly value = input<Record<string, unknown>>();

  readonly summary = computed(() =>
    Object.values(this.value() ?? {})
      .flat()
      .filter(Boolean)
      .join(', ')
  );
}
