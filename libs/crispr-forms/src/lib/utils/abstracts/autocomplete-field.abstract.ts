import { computed, Directive, OnInit } from '@angular/core';
import { FormControl } from '@angular/forms';
import { defer, Observable } from 'rxjs';
import {
  debounceTime,
  distinctUntilChanged,
  map,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs/operators';

import type {
  AutocompleteFieldConfig,
  AutocompleteChiplistFieldConfig,
  SelectOption,
} from '../models';
import { observablifyOptions } from '../functions';
import { CrisprControlComponent } from './crispr-control.abstract';

type AutocompleteConfigTypes =
  | AutocompleteFieldConfig
  | AutocompleteChiplistFieldConfig;

@Directive()
// eslint-disable-next-line @angular-eslint/directive-class-suffix
export class AbstractAutocompleteComponent<C>
  extends CrisprControlComponent<AutocompleteConfigTypes>
  implements OnInit
{
  // we need a separate control for the UI because of the way the material autocomplete chiplist works
  autocompleteInputControl = new FormControl('');
  // Narrows the parent's computed config type to include C-specific properties (e.g. chiplist-only fields)
  // Must re-implement the defaultConfig merge from CrisprFieldComponent because this override replaces it.
  override config = computed(() => {
    const c = this.inputConfig() as AutocompleteConfigTypes & C;
    return c && this.defaultConfig
      ? ({ ...this.defaultConfig, ...c } as AutocompleteConfigTypes & C)
      : c;
  });

  /**
   * The options filtered by the search string, using either the default filter function or one passed in through config().
   * Built on the first subscription (the template's, after the inputs are set) and shared from then on.
   */
  options$: Observable<SelectOption[]> = defer(() =>
    this.autocompleteInputControl.valueChanges.pipe(
      // this is needed to have the options panel to open on focus
      startWith(''),
      // debounceTime schedules an undefined time as 0
      debounceTime(this.config().typeDebounceTime ?? 0),
      map((searchText: string | null) =>
        typeof searchText === 'string' ? searchText.trim() : ''
      ),
      distinctUntilChanged(),
      switchMap((searchText: string) =>
        observablifyOptions(this.config().options, this.group(), searchText)
      )
    )
  ).pipe(shareReplay(1));

  override ngOnInit() {
    super.ngOnInit();

    this.group().addControl(this.config().controlName, new FormControl());
  }
}
