import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  computed,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormGroup, FormResetEvent } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { CrisprFieldDirective } from '../field.directive';
import { InitialControlValuePipe } from '../pipes/initial-control-value.pipe';
import { ReactiveFormsModule } from '@angular/forms';

import { ControlErrorContainerDirective } from '@tft/form-validation-handler';
import {
  ControlValue,
  createControlForType,
  FormGroupListConfig,
} from '../utils';
import { FieldContainerComponent } from '../ui/field-container';
import { CrisprDisplayFieldDirective } from '../display-field.directive';
import { CrisprControlComponent } from '../utils/abstracts/crispr-control.abstract';

const defaultConfig: Partial<FormGroupListConfig> = {
  addButtonLabel: 'ADD ITEM',
  minListLength: 1,
};

@Component({
  selector: 'crispr-form-group-list',
  templateUrl: './form-group-list.component.html',
  styleUrls: ['./form-group-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatIconModule,
    FieldContainerComponent,
    ReactiveFormsModule,
    CrisprFieldDirective,
    CrisprDisplayFieldDirective,
    InitialControlValuePipe,
    ControlErrorContainerDirective,
  ],
  standalone: true,
})
export class FormGroupListComponent
  extends CrisprControlComponent<FormGroupListConfig>
  implements OnInit
{
  override defaultConfig = defaultConfig;
  /**
   * Whether an item was added or removed since the list's value was loaded.
   * @deprecated The list no longer uses this: each item keeps the value it was loaded with, see `itemValues`.
   */
  readonly blockValue = signal(false);

  readonly selectedIndex = signal<number | null>(null);

  /** The value each item's fields are loaded with. By item, as an item's index changes when one before it is deleted. */
  protected readonly itemValues = signal<ReadonlyMap<FormGroup, ControlValue>>(
    new Map()
  );

  /** Items that were open for editing and have been collapsed */
  protected readonly openedItems = new WeakSet<FormGroup>();

  /** The item groups of the list's form array, typed for the template bindings. */
  readonly itemGroups = computed(
    () => (this.control() as FormArray<FormGroup> | null)?.controls
  );

  override ngOnInit() {
    super.ngOnInit();
    // TODO: this is required to ngFor of controls in template, must be a better way
  }

  override setControlValue(values: ControlValue[]) {
    const formArray = this.control() as FormArray;
    if (formArray) {
      if (values?.length > 0) {
        this.blockValue.set(false);
        // clear any existing values so that new values don't concatenate onto the old
        const currentValues: [] = formArray.value;
        if (currentValues.length) {
          formArray.clear();
          this.itemValues.set(new Map());
        }
        values.forEach((value) => this.addGroup(value));
      } else if (this.config().displayInitialItem) {
        this.addGroup();
      }
    }
  }

  clickDelete(index: number) {
    this.blockValue.set(true);
    this.deleteGroup(index);
    // keep the selection on the same item, or clear it if that item was deleted
    const selected = this.selectedIndex();
    if (selected !== null) {
      if (index === selected) {
        this.selectedIndex.set(null);
      } else if (index < selected) {
        this.selectedIndex.set(selected - 1);
      }
    }
  }

  clickAdd() {
    this.keepOpenItem();
    this.blockValue.set(true);
    this.addGroup();
    // with no item selected the last item, the new one, is the one open for editing
    this.selectedIndex.set(null);
  }

  addGroup(value: ControlValue = null) {
    const formArray = this.control() as FormArray;
    const item = createControlForType(
      this.config().itemConfig,
      value
    ) as FormGroup;
    this.itemValues.update((values) => new Map(values).set(item, value));
    this.forgetValueOnReset(item);
    formArray.push(item);
  }

  deleteGroup(index: number) {
    const formArray = this.control() as FormArray;
    const item = formArray.at(index) as FormGroup;
    formArray.removeAt(index);
    this.itemValues.update((values) => {
      const remaining = new Map(values);
      remaining.delete(item);
      return remaining;
    });
  }

  clickEditItem(index: number) {
    this.keepOpenItem();
    this.selectedIndex.set(index);
  }

  /** Whether the item's fields are, or have been, rendered */
  private isRendered(item: FormGroup): boolean {
    return (
      !this.config().displayItemComponent ||
      this.openedItems.has(item) ||
      this.openItem() === item
    );
  }

  /** The item open for editing: the selected one, or the last one when none is selected */
  private openItem(): FormGroup | undefined {
    return (this.control() as FormArray<FormGroup> | null)?.controls.at(
      this.selectedIndex() ?? -1
    );
  }

  /** Keeps the fields of the open item when it is about to collapse */
  private keepOpenItem() {
    const item = this.openItem();
    if (item) this.openedItems.add(item);
  }

  /**
   * Without this, opening an item for the first time after it was reset would load its value again. An item whose
   * fields are rendered has loaded its value already, and its fields handle the reset themselves.
   */
  private forgetValueOnReset(item: FormGroup) {
    item.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (!(event instanceof FormResetEvent) || event.source !== item) return;
      untracked(() => {
        if (this.isRendered(item)) return;
        this.itemValues.update((values) => new Map(values).set(item, null));
      });
    });
  }
}
