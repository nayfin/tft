import { Observable } from 'rxjs';
import { FormGroup } from '@angular/forms';
import { ControlType, FieldDescriptors, Info, MatFieldProperties, CrisprControlConfig } from './crispr-field.config';

export interface SelectFieldConfig extends Omit<CrisprControlConfig, 'placeholder'>,
  FieldDescriptors,
  MatFieldProperties {
  controlType: ControlType.SELECT,
  emptyOptionsMessage?: string;
  multiple?: boolean;
  enableToggleAll?: boolean;
  options: OptionsType;
}

/** The ways a config can give its options. Generic so fields with richer options (a button group's icons) keep their type. */
export type OptionsType<T extends SelectOption = SelectOption> = T[] | Observable<T[]> | OptionsCallback<T> | Promise<T[]>;

export type OptionsCallback<T extends SelectOption = SelectOption> = (group?: FormGroup) => OptionsType<T>;
export type ReactiveOptionsCallback =  (group?: FormGroup) => Observable<SelectOption[]>;
// tslint:disable-next-line: max-line-length
export type AutocompleteOptionsCallback<T extends SelectOption = SelectOption> = (group?: FormGroup, searchTerm?: string) => OptionsType<T>;
export interface SelectOption {
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public config type; narrowing breaks consumers
  value: any;
  imageUrl?: string;
  info?: Info;
}

export const DEFAULT_EMPTY_OPTIONS_MESSAGE = 'No Items';
