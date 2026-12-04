import { FormGroup } from "@angular/forms";
import { AutocompleteOptionsCallback, OptionsType, SelectOption } from "../models";

export function callOptionsIfFunction<T extends SelectOption = SelectOption>(
  options: OptionsType<T> | AutocompleteOptionsCallback<T>,
  parentGroup?: FormGroup,
  searchString?: string
): OptionsType<T> {
  return options instanceof Function ? options(parentGroup, searchString) : options;
}
