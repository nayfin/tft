# crispr-forms on Signal Forms: feasibility assessment

As of 2026-12-04

## Summary

Yes, crispr-forms can run on Signal Forms, and the config model mostly survives. Signal Forms is stable in Angular v22, so the engine swap can ship with our v22 upgrade as a single breaking major release. I recommend typing the config first, then running a short spike on v22, then doing the swap.

| Question                         | Answer                                                                                                                                                                                                                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Is it possible?               | Yes. `form()` builds a form from any model signal, and we can generate its schema from our config in a loop. The real blockers are on our side: validators, `computeValue`, `disabledCallback` and the error-display library are all built on `FormGroup`, `ValidatorFn` and `NgControl`. |
| 2. Can values be strictly typed? | Yes, but Signal Forms neither forces nor provides it. A `FieldTree<TModel>` is only as typed as the `TModel` we give it, and typed Reactive Forms have existed since Angular 14. On either engine, the work is the same: type the config by the model.                                    |
| 3. Can we keep the config model? | Mostly. The `fields` array, `controlType`, sub-groups, group lists, labels, hints and options all carry over. A `Set` wouldn't help, because TypeScript can't type the members of a Set one by one. What changes is `validators` and every callback that receives a `FormGroup`.          |

Checked against `@angular/forms` 21.1.6 in `node_modules` and the crispr-forms source. Anything I haven't run in the app is marked unverified.

## Benefits

The main gain is a smaller, less fragile library. Reactive Forms has no announced deprecation as far as I know, though that's from memory and not checked against a source. So avoiding a deprecation isn't the reason to move.

**For crispr-forms itself:**

- **Reactivity without workarounds.** `formEventCount`, `controlEventCount`, and the computed values that only re-read the form when those counters change exist because `FormGroup` state isn't reactive under OnPush or zoneless change detection. Several past bugs came from that, and all of this plumbing goes away.
- **Simpler cross-field logic.** `disabledCallback` and `computeValue` become plain functions of sibling values, not Observable pipelines over a `FormGroup`. This should also remove the `afterNextRender` → `updateValueAndValidity()` workaround for computed fields, which only exists because sibling controls aren't there yet on the first render.
- **Group lists get easier.** A group list is an array in the model, with no `FormArray` add/remove bookkeeping.
- **No value syncing.** The `value` input's `patchValue(..., { emitEvent: false })` effect is replaced by a model signal that consumers bind directly.

**For consumers:**

- **Standard Schema validation.** `validateStandardSchema` accepts Zod or Valibot schemas, so a form can share the schema its API validates with.
- **Field metadata reaches the controls automatically.** `required`, `min`, `max` and `maxLength` set by rules flow straight to the controls, so the required asterisk and the validation come from one rule.
- **Built-in async validation.** `validateAsync` and `validateHttp` have `debounce`, and readonly and hidden states with reasons come built in.

Not benefits:

- **Strict typing.** We can get it on Reactive Forms (section 2).
- **Performance.** I don't expect a noticeable difference at our form sizes, but that's a guess.

With Signal Forms stable in v22, these benefits can come with the upgrade, without the risk of building on an experimental API.

## 1. Is it possible?

Yes. Nothing in the Signal Forms API stops a config-driven form. `form(model, schemaFn)` takes a writable signal of any shape and builds a `FieldTree` that mirrors it. Nested objects become nested fields, and arrays become item fields. The schema function runs once, when the form is created, which matches how crispr works today: `buildFormGroupFromConfig` runs once in `ngOnInit`. Inside that function we can loop over `config.fields` and apply rules per field (`required`, `validate`, `disabled`, `hidden`, and `applyEach` for group lists). Each field component then binds `[formField]` to its control, instead of `[formControlName]`.

Material still works, through a compatibility path. The `FormField` directive binds to three kinds of control: a native input, a custom control that implements `FormValueControl`, or a component that provides a `ControlValueAccessor`. Most of our fields wrap Material components that are still `ControlValueAccessor`s, such as `mat-select`, `mat-button-toggle-group`, `mat-radio-group` and the datepicker input. Angular labels that third route as backwards compatibility only. To keep existing code working, `FormField` also provides a fake `NgControl` that implements "a subset" of the real one. That fake `NgControl` is what `mat-form-field` error states and our `ControlErrorsDirective` (`inject(NgControl, { self: true })`) would depend on. Whether that subset is enough for them is **unverified** and is the first thing a spike should test.

With v22, the remaining risks are in our migration, not in Angular's API:

- Signal Forms became stable in v22 ([InfoQ](https://www.infoq.com/news/2026/08/angular-v22-released/)). This doc was checked against the 21.1.6 types in our `node_modules`, so API names need rechecking after the upgrade.
- v22 adds a `[formRoot]` directive for the `<form>` element. It sets `novalidate` and handles submit ([House of Angular](https://houseofangular.io/blog/stable-signal-forms-in-angular-22-what-changed/)). It might replace our hidden submit button, but that's a guess.
- InfoQ reports Angular Material support for Signal Forms but gives no detail. Whether that means native support in `mat-select` and the other controls, or the `ControlValueAccessor` route above, is **unverified**.
- Our field components already have a `value` input, and `FormValueControl` reserves `value` as a `model()`. That only matters if a field component becomes a custom control itself, which it doesn't need to. In v22, custom controls also need `dirty`, `hidden` and `pending` inputs.

For a gradual migration, v22's `SignalFormControl` places a Signal Forms field inside a Reactive `FormGroup` or `FormArray`. `compatForm()`, present in 21.1.6, does the reverse. Either one adds a third mode to support, so I'd swap in one release, or use them only as a temporary bridge.

## 2. Can form values be strictly typed?

Yes, by typing the config against the consumer's model, and the same design works on either engine. Signal Forms doesn't infer anything for us. `form()` types its `FieldTree` from the model signal, so a dynamic form gets `FieldTree<Record<string, unknown>>` unless crispr supplies a real `TModel`. We have a small head start: `CrisprControlConfig<M>` already restricts `controlName` to `keyof M`, but nothing passes `M` down from `FormConfig`.

I recommend going model-first: the consumer names the model type, and the config is checked against it. The alternative is config-first, where the value type is inferred from a `const` fields tuple. It looks attractive, but it has to resolve a 20-member union per element. That would mean slow type-checking and unreadable errors. It also can't tell a `string` input from a `'full' | 'partial'` select without extra annotations. Model-first looks like this:

```ts
interface Plant {
  name: string;
  sunExposure: 'full' | 'partial' | 'shade' | null;
  soilTypes: string[];
  indoor: boolean;
  beds: Bed[];
}

// Which field configs may edit a value of type V
type ControlFor<V> = [V] extends [boolean]
  ? CheckboxFieldConfig
  : [V] extends [readonly (infer I)[]]
  ?
      | MultiSelectFieldConfig<I>
      | MultiButtonGroupFieldConfig<I>
      | AutocompleteChiplistFieldConfig<I>
      | FormGroupListConfig<I>
  : [V] extends [Date | null]
  ? DatepickerFieldConfig
  : [V] extends [object | null]
  ? SubGroupConfig<NonNullable<V>>
  :
      | InputFieldConfig
      | SelectFieldConfig<V>
      | RadioFieldConfig<V>
      | ButtonGroupFieldConfig<V>;

// One element of `fields`: a control bound to a key of M, or a display-only field
type FieldConfigFor<M> =
  | { [K in keyof M & string]: { controlName: K } & ControlFor<M[K]> }[keyof M &
      string]
  | HeadingConfig
  | DividerConfig
  | ButtonConfig;

interface FormConfig<M = Record<string, unknown>> {
  fields: FieldConfigFor<M>[];
}
```

With this, a typo in `controlName`, a checkbox bound to a `string`, or a select option whose `value` isn't a valid `sunExposure` becomes a compile error. Typing the options this way makes `SelectOption` generic (`SelectOption<V>`), which the button group work already started with `OptionsType<T>`. Outputs and callbacks gain the type too: `submitted` emits `M`, and a `disabled` rule receives a context typed by `M`.

The default `M = Record<string, unknown>` keeps untyped configs compiling, so this can ship as a minor release on the current engine. Internally that's a `FormGroup` typed from `M`, built with a few casts.

Two things the array can't promise:

- **Exhaustiveness.** The array can't guarantee every key of `M` has a field. Signal Forms needs a complete initial model anyway, so a key without a field still has a value; it just has no UI. A compile-time "every key covered" check is possible with a helper type, but I'd skip it.
- **`null`.** crispr uses `null` for "empty" throughout, including the falsy-values fix in PR #149. Whether `[formField]` on a native `<input>` accepts a `string | null` model without complaint is **unverified**. If it doesn't, empty text fields become `''`, which is a behavior change consumers would see.

## 3. Can we keep the configuration model?

Yes for its shape. What has to change is every place where the config hands the consumer a `FormGroup` or takes a `ValidatorFn`. I'd keep `fields` an array. A `Set` gives no typing benefit, because TypeScript types a Set's members as one union, the same as an array, and it can't hold duplicate display fields, such as two dividers.

An object keyed by control name (`fields: { name: {...} }`) would remove the repeated `controlName` and could enforce exhaustiveness. But headings, dividers and buttons have no key, and it means rewriting every consumer's config. The typed array above gets the key checking without either cost.

| Config feature                                                      | On Signal Forms                                                                                                                                                                                                                                                                                                         | Breaking?                 |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `fields`, `controlType`, `component` map, lazy loading              | Unchanged. Elements become typed by the model.                                                                                                                                                                                                                                                                          | No                        |
| Labels, hints, `info`, `appearance`, `options`, `testId`, `classes` | Unchanged                                                                                                                                                                                                                                                                                                               | No                        |
| `subGroup`                                                          | A nested object in the model. `FieldTree` nests it for free.                                                                                                                                                                                                                                                            | No                        |
| `groupList` / `itemConfig`                                          | An array in the model, with `applyEach` for the item schema. Adding or removing an item is a model update, simpler than `FormArray`.                                                                                                                                                                                    | Internals only            |
| `hideDisabled`                                                      | Becomes a `hidden()` rule                                                                                                                                                                                                                                                                                               | No                        |
| Field `validators: ValidatorFn[]`                                   | Becomes schema rules. Proposal: declarative `required`, `min`, `max`, `minLength`, `maxLength` and `pattern` (inputs already carry most of these), plus a `validate(ctx)` escape hatch. A shim can call an old `ValidatorFn` with a stub `{ value }`, which works for single-value validators but not cross-field ones. | Yes                       |
| Form-level `validators`                                             | Becomes `validate` / `validateTree` on the root path                                                                                                                                                                                                                                                                    | Yes                       |
| `disabledCallback: (group) => Observable<boolean>`                  | Becomes `disabled: (ctx) => boolean`, which reads sibling values through `ctx.valueOf(path)`. Disabled values **stay in the model**, while Reactive's `form.value` leaves them out.                                                                                                                                     | Yes, and behavior changes |
| `computeValue: (group) => Observable`                               | Becomes `(ctx) => value`. Signal Forms has no derived-field rule, so crispr writes the result into the model from an effect.                                                                                                                                                                                            | Yes                       |
| `errorDictionary`                                                   | Keys become `ValidationError.kind`. The built-in kinds are camelCase (`minLength`, `maxLength`), where Reactive uses `minlength` and `maxlength`.                                                                                                                                                                       | Yes, for those keys       |
| Custom `component` fields                                           | Receive a `FieldTree` instead of `group` + `controlName`                                                                                                                                                                                                                                                                | Yes                       |

The declarative validators also help the testing package. `crispr-forms-testing` currently finds required fields with `config.validators?.includes(Validators.required)`, which relies on the function's identity. Checking `required: true` is simpler and harder to break.

## Required changes

**Library internals.** `buildFormGroupFromConfig` and `createControlForType` become two builders: one for the initial model (config defaults merged with the `value` input) and one for the schema, which walks `fields` and applies each field's rules. `CrisprFormComponent` takes or creates a model signal instead of a `FormGroup`. Its `submitted`, `valueChanges` and `statusChanges` outputs become typed signals or outputs of `M`. A lot of plumbing disappears. The `formEventCount` and `controlEventCount` counters exist only because `FormGroup` state isn't reactive in an OnPush or zoneless component. On Signal Forms, `invalidFields`, `controlValid`, `controlTouched` and `controlValue` become plain reads of `field().errors()`, `touched()` and `value()`. In the source, 37 non-spec files use Reactive types, and 35 template bindings use `formControlName` or `formGroup`, across 22 UI component folders.

**Error display.** `@tft/form-validation-handler` injects `NgControl` and reads the Reactive error map. It either relies on `FormField`'s fake `NgControl` (unverified), or it's rewritten to read `FieldState.errors()` through the `FORM_FIELD` token. The rewrite is the durable choice. The hidden `[formControlName]` anchors in autocomplete and chiplist, which exist only to drive error display, can probably go.

**Testing package and e2e.** The Playwright helpers work on the DOM, so they should mostly survive. The field-test generators change how they detect validators. Most of the 31 Jest suites build `FormGroup`s by hand and would be rewritten.

**Consumers.** It's a major release. The `form` input, `submitted` payload, `validators`, `disabledCallback`, `computeValue`, `errorDictionary` length keys and custom field components all change. Consumers also see that disabled values now stay in the submitted value.

**Suggested order:**

1. **Typed config on the current engine** (21.x minor). `FormConfig<M>`, `FieldConfigFor<M>` and generic `SelectOption<V>`, defaulting to untyped. This is useful whether or not we migrate.
2. **New config APIs alongside the old ones** (21.x minor). Declarative validators, plus `(ctx) => …` forms of `disabledCallback` and `computeValue` that work on Reactive Forms too, with the old forms deprecated. Consumers can then migrate before the break.
3. **Upgrade to v22, then a 1–2 day spike.** Put input, select, button group, datepicker, sub-group and group list on `form()` + `[formField]`. Confirm Material error states and `ControlErrorsDirective`, and test `null` in native inputs.
4. **Engine swap in crispr-forms 22.0.0** (major). It removes the deprecated APIs at the same time, so consumers take one breaking release.

Decision: crispr-forms 22.0.0 includes the engine swap, so it is the only breaking release consumers take for this migration.

## Sources

The v22 details come from third-party write-ups, not the official changelog.

- [Google Releases Angular v22 with Stable Signal Forms (InfoQ)](https://www.infoq.com/news/2026/08/angular-v22-released/)
- [Stable Signal Forms in Angular 22: What Changed (House of Angular)](https://houseofangular.io/blog/stable-signal-forms-in-angular-22-what-changed/)
