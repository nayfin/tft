import { computed, Directive, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
   * It ends when the field is destroyed: shareReplay keeps its source subscribed after the last subscriber leaves,
   * so without this the search control and a live `options` observable would stay subscribed.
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
      ),
      takeUntilDestroyed(this.destroyRef)
    )
  ).pipe(shareReplay(1));

  override ngOnInit() {
    super.ngOnInit();

    this.group().addControl(this.config().controlName, new FormControl());
  }
}
