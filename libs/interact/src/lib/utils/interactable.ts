import interact from 'interactjs';
import { Interactable } from '@interactjs/types/index';

/**
 * Unregisters an element's interactable, removing its listeners.
 *
 * Every directive on an element shares one interactable, and `unset()` on an already unset one removes
 * an unrelated interactable from interactjs's list, so it must only be called while the element is set
 */
export function releaseInteractable(
  interactable: Interactable | undefined,
  element: HTMLElement
) {
  if (interactable && interact.isSet(element)) {
    interactable.unset();
  }
}
