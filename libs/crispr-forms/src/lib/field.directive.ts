import {
  ComponentRef,
  Directive,
  effect,
  inject,
  input,
  OnInit,
  Renderer2,
  ViewContainerRef,
} from '@angular/core';
import { FormGroup } from '@angular/forms';
import {
  CrisprFieldComponentType,
  FIELD_COMPONENTS,
  isComponentKey,
  isControlComponent,
  isControlOrButtonComponent,
} from './field-component-map.const';
import { AnyFieldConfig, ControlValue } from './utils';

@Directive({
  selector: '[crisprField]',
  standalone: true,
})
export class CrisprFieldDirective implements OnInit {
  config = input.required<AnyFieldConfig>();
  group = input.required<FormGroup>();
  testIdPrefix = input<string | undefined>(undefined);
  value = input<ControlValue | ControlValue[]>();

  /** The created field component, once ngOnInit has loaded and created it. */
  private componentRef: ComponentRef<CrisprFieldComponentType> | undefined;
  component: CrisprFieldComponentType | undefined;

  container = inject(ViewContainerRef);
  renderer = inject(Renderer2);

  constructor() {
    effect(() => {
      this.updateComponentValue(this.value());
    });
    // a field outlives its index in a group list, so a later item's fields follow the prefix when one before it is deleted
    effect(() => {
      const prefix = this.testIdPrefix();
      this.componentRef?.setInput('testIdPrefix', prefix);
    });
  }

  async ngOnInit() {
    const config = this.config();
    const component =
      config.component || (await this.loadComponent(config.controlType));

    const componentRef =
      this.container.createComponent<CrisprFieldComponentType>(component);
    this.componentRef = componentRef;

    const instance = componentRef.instance;
    this.component = instance;
    componentRef.setInput('config', config);
    if (isControlOrButtonComponent(instance)) {
      componentRef.setInput('group', this.group());
    }
    componentRef.setInput('testIdPrefix', this.testIdPrefix());
    this.updateComponentValue(this.value());

    if (!config.classes) return;
    config.classes.forEach((klass) => {
      if (klass.includes(' ')) {
        throw Error(
          `Improperly formatted class. '${klass}' cannot contain spaces.`
        );
      } else {
        this.renderer.addClass(componentRef.location.nativeElement, klass);
      }
    });
  }

  updateComponentValue(value: ControlValue) {
    const { componentRef, component } = this;
    if (componentRef && component && isControlComponent(component)) {
      componentRef.setInput('value', value);
    }
  }

  /** Loads the library component for a control type. A config without a `component` needs one of the library's types. */
  private loadComponent(controlType: AnyFieldConfig['controlType']) {
    if (!isComponentKey(controlType)) {
      // calling the missing loader has always thrown here; say which control type has no component
      throw new Error(
        `No component for controlType '${controlType}'. Set the field's \`component\`.`
      );
    }
    return FIELD_COMPONENTS[controlType]();
  }
}
