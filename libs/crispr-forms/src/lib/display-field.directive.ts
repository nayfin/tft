import {
  ChangeDetectorRef,
  ComponentRef,
  Directive,
  effect,
  inject,
  input,
  OnInit,
  Type,
  ViewContainerRef,
} from '@angular/core';
import { ControlValue, CrisprDisplayFieldComponent } from './utils';

// TODO(next major): replace CrisprDisplayFieldDirective with NgComponentOutlet (inputs: value, index); requires consumers to declare index as an input
@Directive({
  selector: '[crisprDisplayField]',
  standalone: true,
})
export class CrisprDisplayFieldDirective implements OnInit {
  private container = inject(ViewContainerRef);

  value = input<ControlValue | ControlValue[]>();
  component = input<Type<CrisprDisplayFieldComponent>>();
  index = input<number>();

  private componentRef: ComponentRef<CrisprDisplayFieldComponent> | undefined;

  constructor() {
    effect(() => {
      this.updateComponentValue(this.value());
    });
    // the list reuses an item's view when an item before it is deleted, so its index changes after creation
    effect(() => {
      this.updateComponentIndex(this.index());
    });
  }

  async ngOnInit() {
    const component = this.component();
    if (component) {
      const componentRef = this.container.createComponent(component);

      this.componentRef = componentRef;
      componentRef.instance.index = this.index();
      this.updateComponentValue(this.value());
    }
  }

  updateComponentValue(value: ControlValue | ControlValue[]) {
    if (!this.componentRef) return;
    this.componentRef.setInput('value', value);
  }

  private updateComponentIndex(index: number | undefined) {
    const componentRef = this.componentRef;
    if (!componentRef) return;
    componentRef.instance.index = index;
    // index is a plain property, so an OnPush component only shows the new one when marked for check. The ref's own
    // changeDetectorRef is the host view's, which does not mark the component's view; its injector gives the component's.
    componentRef.injector.get(ChangeDetectorRef).markForCheck();
  }
}
