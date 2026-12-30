import {
  ComponentRef,
  DestroyRef,
  Directive,
  effect,
  inject,
  InjectionToken,
  Injector,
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

/** The field that created the component a nested field is in */
const PARENT_FIELD = new InjectionToken<CrisprFieldDirective>(
  'CrisprParentField'
);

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

  /** The fields rendered inside this one, such as a sub group's */
  private readonly nestedFields = new Set<CrisprFieldDirective>();

  container = inject(ViewContainerRef);
  renderer = inject(Renderer2);

  constructor() {
    const parent = inject(PARENT_FIELD, { optional: true });
    parent?.nestedFields.add(this);
    inject(DestroyRef).onDestroy(() => parent?.nestedFields.delete(this));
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
      this.container.createComponent<CrisprFieldComponentType>(component, {
        injector: Injector.create({
          providers: [{ provide: PARENT_FIELD, useValue: this }],
          parent: this.container.injector,
        }),
      });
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

  /**
   * Whether this field and the ones inside it have been created. A nested field is known once its parent has rendered,
   * so ask after a render.
   */
  isLoaded(): boolean {
    return (
      !!this.component &&
      Array.from(this.nestedFields).every((field) => field.isLoaded())
    );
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
