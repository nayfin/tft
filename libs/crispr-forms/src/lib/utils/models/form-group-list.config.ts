import { ThemePalette } from '@angular/material/core';
import {
  CrisprControlConfig,
  ControlType,
  SubGroupConfig,
} from './crispr-field.config';
import { MatButtonType } from './button.config';

// TODO: Below type would be ideal type to use for itemConfig, but there were some issues getting it to work
// export type GroupListItemConfig = Omit<SubGroupConfig, 'controlName'> & {
//   /**
//    * @deprecated controlName doesn't do anything in the itemConfig and should be removed
//    *  */
//   controlName?: string;
// }

export interface FormGroupListConfig extends CrisprControlConfig {
  controlType: ControlType.GROUP_LIST;
  itemConfig: SubGroupConfig; // TODO: should be GroupListItemConfig but having issues working it out
  itemLabelBuilder?: (index: number) => string;
  /** The number of list items that a user can delete */
  minListLength?: number;
  /** If no items are passed as an initial value, should an initial empty item be created */
  displayInitialItem?: boolean;
  addButtonColor?: ThemePalette;
  addButtonLabel?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public config type; narrowing breaks consumers
  displayItemComponent?: any; // TODO: this should be a component type
  /** 'onDemand' needs a displayItemComponent. Default 'always': today's behavior. */
  itemEditing?: 'always' | 'onDemand';
  /** Default 'Done' */
  doneButtonLabel?: string;
  /** As ButtonConfig.buttonType. Default 'raised'. 'icon' needs an addButtonIcon, else the button is raised */
  addButtonType?: MatButtonType;
  /** A Material icon name. No default */
  addButtonIcon?: string;
  /** Default 'end' */
  addButtonAlign?: 'start' | 'end';
  /**
   * @deprecated Please use addButtonLabel, addItemLabel will be removed in the next major release
   */
  addItemLabel?: string;
}
