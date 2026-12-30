import {
  Component,
  OnInit,
  ChangeDetectionStrategy,
  ElementRef,
  afterEveryRender,
  computed,
  inject,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormGroup, ReactiveFormsModule } from '@angular/forms';
import {
  MatButton,
  MatButtonAppearance,
  MatIconButton,
} from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { CrisprFieldDirective } from '../field.directive';
import { InitialControlValuePipe } from '../pipes/initial-control-value.pipe';

import {
  ControlErrorContainerDirective,
  ControlErrorsFormDirective,
} from '@tft/form-validation-handler';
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
  doneButtonLabel: 'Done',
};

/** What can take focus in a field, in the order it is rendered */
const focusable =
  'input, textarea, select, button, a[href], [tabindex], [contenteditable="true"]';

/** Marks the lists that opened an item on the last submit, so that only the first of them takes focus */
const submitClaim = 'data-crispr-submit-focus';

/** What has focus, as seen from the element's root (a shadow root, or the document) and from the document */
function activeElements(element: HTMLElement) {
  const root = element.getRootNode() as Document | ShadowRoot;
  return { inRoot: root.activeElement, inDocument: document.activeElement };
}

/** Whether the element or one around it is hidden, as the fields of a closed item are */
function isHidden(element: HTMLElement): boolean {
  for (
    let node: HTMLElement | null = element;
    node;
    node = node.parentElement
  ) {
    if (node.style.display === 'none') return true;
  }
  return false;
}

interface PendingFocus {
  item: FormGroup;
  /** The item's first field, or its row's Edit */
  target: 'field' | 'edit';
  fromSubmit: boolean;
  /** What had focus when the move was requested */
  from: ReturnType<typeof activeElements>;
}

@Component({
  selector: 'crispr-form-group-list',
  templateUrl: './form-group-list.component.html',
  styleUrls: ['./form-group-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButton,
    MatIconButton,
    MatIcon,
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

  /** The item picked for editing. By group, so it stays the same item when the items before it change. */
  protected readonly openItem = signal<FormGroup | null>(null);

  /** The index of the item picked for editing, or null when none is. */
  readonly selectedIndex = computed(() => {
    // the form array changes in place; the item values are set whenever its items do
    this.itemValues();
    const open = this.openItem();
    const index = open ? this.itemGroups()?.indexOf(open) ?? -1 : -1;
    return index < 0 ? null : index;
  });

  /** Whether items are only open when asked for. Closed items need a component to show them. */
  protected readonly onDemand = computed(
    () =>
      this.config().itemEditing === 'onDemand' &&
      !!this.config().displayItemComponent
  );

  /** The Material appearance for `addButtonType`. An 'icon' one without an icon is raised. */
  protected readonly addButtonAppearance = computed<MatButtonAppearance>(() => {
    const type = this.config().addButtonType;
    if (type === 'flat') return 'filled';
    return type === 'stroked' ? 'outlined' : 'elevated';
  });

  /** Bumped on every event of the form array, which its items' status changes reach */
  private readonly listEventCount = signal(0);

  /** Whether Done, Add and the other items' Edit are disabled. Reactive, for the template. */
  protected readonly actionsBlocked = computed(() => {
    this.listEventCount();
    this.itemValues();
    return this.isBlocked();
  });

  /** The blank item of `displayInitialItem`, until a value fills it or the user opens or closes an item */
  private initialItem: FormGroup | null = null;

  private readonly addButton = viewChild<string, ElementRef<HTMLElement>>(
    'addButton',
    { read: ElementRef }
  );
  /** Each item's fields container, in item order */
  private readonly itemContainers =
    viewChildren<ElementRef<HTMLElement>>('itemFields');
  private readonly fields = viewChildren(CrisprFieldDirective);

  /** Where focus goes once it has rendered */
  private pendingFocus: PendingFocus | null = null;

  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  private readonly formDirective = inject(ControlErrorsFormDirective, {
    optional: true,
  });

  /** The value each item's fields are loaded with. By item, as an item's index changes when one before it is deleted. */
  protected readonly itemValues = signal<ReadonlyMap<FormGroup, ControlValue>>(
    new Map()
  );

  /** The item groups of the list's form array, typed for the template bindings. */
  readonly itemGroups = computed(
    () => (this.control() as FormArray<FormGroup> | null)?.controls
  );

  constructor() {
    super();
    afterEveryRender(() => this.applyPendingFocus());
  }

  override ngOnInit() {
    super.ngOnInit();
    // TODO: this is required to ngFor of controls in template, must be a better way
    this.openInvalidItemOnSubmit();
  }

  override refreshControlState() {
    super.refreshControlState();
    this.listEventCount.update((count) => count + 1);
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
        untracked(() => this.closeFilledInitialItem());
        return;
      }
      const picked = untracked(() => this.takePickedIndex(formArray));
      formArray.clear();
      this.itemValues.set(new Map());
      values.forEach((value) => this.addGroup(value));
      this.openItem.set(formArray.controls[picked] ?? null);
    }
    if (
      !(values?.length > 0) &&
      this.config().displayInitialItem &&
      !formArray.length
    ) {
      untracked(() => {
        const item = this.addGroup();
        if (this.onDemand()) {
          this.openItem.set(item);
          this.initialItem = item;
        }
      });
    }
  }

  /** Takes over the items the form loaded, and clears the selection if the selected item is gone. */
  private followLoadedItems(formArray: FormArray<FormGroup>) {
    const previous = this.itemValues();
    const open = this.openItem();
    if (open && !formArray.controls.includes(open)) this.openItem.set(null);
    // an item the user added has no loaded entry
    this.itemValues.set(
      new Map(
        formArray.controls.map((item) => [
          item,
          getLoadedEntry(item) ?? previous.get(item) ?? null,
        ])
      )
    );
    if (this.initialItem && getLoadedEntry(this.initialItem) !== undefined) {
      this.closeFilledInitialItem();
    }
  }

  /** A value that fills the blank item makes it a loaded one, which starts closed unless the user has typed in it */
  private closeFilledInitialItem() {
    const item = this.initialItem;
    this.initialItem = null;
    if (item?.pristine && item === this.openItem()) this.openItem.set(null);
  }

  /**
   * The index of the picked item, to pick again once the items are rebuilt, or -1. The untouched blank item of
   * `displayInitialItem` is replaced by the value, not picked again.
   */
  private takePickedIndex(formArray: FormArray<FormGroup>): number {
    const open = this.openItem();
    const isBlank = open === this.initialItem && !!open?.pristine;
    this.initialItem = null;
    return open && !isBlank ? formArray.controls.indexOf(open) : -1;
  }

  /** Whether the open item keeps the user from leaving it. Read from the control, so it is current in a handler. */
  private isBlocked(): boolean {
    const open = this.openItem();
    if (!this.onDemand() || !open) return false;
    const isListed = this.itemGroups()?.includes(open) ?? false;
    return isListed && (open.invalid || open.pending);
  }

  private openInvalidItemOnSubmit() {
    // a submit from before this list rendered is replayed during `subscribe`
    let isReplay = true;
    this.formDirective?.submit$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        // the form's own submit handler has run by now, so blurred and debounced values are in the controls
        if (isReplay) return;
        const invalid =
          this.onDemand() && !this.isBlocked()
            ? this.itemGroups()?.find((item) => item.invalid)
            : undefined;
        this.host.toggleAttribute(submitClaim, !!invalid);
        if (!invalid) return;
        this.openItem.set(invalid);
        this.requestFocus(invalid, 'field', true);
      });
    isReplay = false;
  }

  private requestFocus(
    item: FormGroup,
    target: PendingFocus['target'],
    fromSubmit = false
  ) {
    const from = activeElements(this.host);
    this.pendingFocus = { item, target, fromSubmit, from };
  }

  clickDelete(index: number) {
    if (this.control()?.disabled) return;
    const isOpen = this.itemGroups()?.[index] === this.openItem();
    this.deleteGroup(index);
    if (isOpen) this.openItem.set(null);
    this.pendingFocus = null;
    this.addButton()?.nativeElement.focus();
  }

  clickAdd() {
    if (this.control()?.disabled || this.isBlocked()) return;
    this.initialItem = null;
    const item = this.addGroup();
    // in 'always' mode, with no item selected the last item, the new one, is the one open for editing
    this.openItem.set(this.onDemand() ? item : null);
    this.requestFocus(item, 'field');
  }

  clickDone() {
    if (this.isBlocked()) return;
    this.initialItem = null;
    const item = this.openItem();
    this.openItem.set(null);
    if (item) this.requestFocus(item, 'edit');
  }

  addGroup(value: ControlValue = null) {
    const formArray = this.control() as FormArray;
    const item = createControlForType(
      this.config().itemConfig,
      value
    ) as FormGroup;
    this.itemValues.update((values) => new Map(values).set(item, value));
    formArray.push(item);
    return item;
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
    if (this.isBlocked()) return;
    this.initialItem = null;
    const item = this.itemGroups()?.[index] ?? null;
    this.openItem.set(item);
    if (item) this.requestFocus(item, 'field');
  }

  private applyPendingFocus() {
    const pending = this.pendingFocus;
    if (!pending) return;
    const index = this.itemGroups()?.indexOf(pending.item) ?? -1;
    const container = this.itemContainers()[index]?.nativeElement;
    if (!container || this.hasFocusMoved(pending.from)) {
      this.pendingFocus = null;
      return;
    }
    if (pending.target === 'edit') {
      this.pendingFocus = null;
      // the closed row follows the item's hidden fields; its first button is Edit
      container.nextElementSibling
        ?.querySelector<HTMLElement>('.display-item-actions button')
        ?.focus();
      return;
    }
    // fields load lazily: wait for them all, so that a later field isn't taken for the first
    const itemFields = this.fields().filter(
      (field) => field.group() === pending.item
    );
    if (!itemFields.every((field) => field.isLoaded())) return;
    this.pendingFocus = null;
    if (pending.fromSubmit && !this.isFirstToClaimSubmit()) return;
    for (const element of Array.from(
      container.querySelectorAll<HTMLElement>(focusable)
    )) {
      if (element.getAttribute('tabindex') === '-1') continue;
      element.focus();
      // hidden and disabled elements don't take it
      const root = element.getRootNode() as Document | ShadowRoot;
      if (root.activeElement === element) return;
    }
  }

  /** Whether something else has been focused since: not nothing, and not what had focus then */
  private hasFocusMoved(from: PendingFocus['from']): boolean {
    const now = activeElements(this.host);
    const isElsewhere = (element: Element | null, before: Element | null) =>
      !!element && element !== document.body && element !== before;
    return (
      isElsewhere(now.inRoot, from.inRoot) ||
      isElsewhere(now.inDocument, from.inDocument)
    );
  }

  /** Whether this is the first list on the page, of those showing that opened an item on this submit */
  private isFirstToClaimSubmit(): boolean {
    const claimants = this.formDirective?.element.querySelectorAll<HTMLElement>(
      `[${submitClaim}]`
    );
    const first = Array.from(claimants ?? []).find((list) => !isHidden(list));
    return !first || first === this.host;
  }
}
