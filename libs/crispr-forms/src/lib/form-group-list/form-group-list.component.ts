import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  computed,
  signal,
  untracked,
} from '@angular/core';
import { FormArray, FormGroup } from '@angular/forms';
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
import { getLoadedEntry, isLoadedWith } from '../utils/load-value';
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

  readonly selectedIndex = signal<number | null>(null);

  /** The value each item's fields are loaded with. By item, as an item's index changes when one before it is deleted. */
  protected readonly itemValues = signal<ReadonlyMap<FormGroup, ControlValue>>(
    new Map()
  );

  /** The item groups of the list's form array, typed for the template bindings. */
  readonly itemGroups = computed(
    () => (this.control() as FormArray<FormGroup> | null)?.controls
  );

  override ngOnInit() {
    super.ngOnInit();
    // TODO: this is required to ngFor of controls in template, must be a better way
  }

  /** Gives each item's fields their value. In a `<crispr-form>` the form has already built the items. */
  override setControlValue(values: ControlValue[]) {
    const formArray = this.control() as FormArray<FormGroup> | null;
    if (!formArray) return;
    if (isLoadedWith(formArray, values)) {
      untracked(() => this.followLoadedItems(formArray));
    } else if (values?.length > 0) {
      if (values.length === formArray.length) {
        this.itemValues.set(
          new Map(formArray.controls.map((item, i) => [item, values[i]]))
        );
        return;
      }
      formArray.clear();
      this.itemValues.set(new Map());
      values.forEach((value) => this.addGroup(value));
    }
    if (
      !(values?.length > 0) &&
      this.config().displayInitialItem &&
      !formArray.length
    ) {
      this.addGroup();
    }
  }

  /** Takes over the items the form loaded, and keeps the selection on the same item when items before it changed. */
  private followLoadedItems(formArray: FormArray<FormGroup>) {
    const previous = this.itemValues();
    const selected = this.selectedIndex();
    if (selected !== null) {
      const index = formArray.controls.indexOf([...previous.keys()][selected]);
      this.selectedIndex.set(index < 0 ? null : index);
    }
    // an item the user added has no loaded entry
    this.itemValues.set(
      new Map(
        formArray.controls.map((item) => [
          item,
          getLoadedEntry(item) ?? previous.get(item) ?? null,
        ])
      )
    );
  }

  clickDelete(index: number) {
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
    this.selectedIndex.set(index);
  }
}
