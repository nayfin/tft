import type { AutoScrollOptions } from '@interactjs/auto-scroll/plugin';
import type { AutoScrollDirective } from '../directives/auto-scroll.directive';

/**
 * The `autoScroll` to add to drag or resize options inside a `tftAutoScroll`: the container's config
 * with the element's own `autoScroll` on top. Empty without one, so the element's own value stands
 */
export function autoScrollOptions(
  dir: Pick<AutoScrollDirective, 'el' | 'autoScrollConfig'> | null | undefined,
  userOption: AutoScrollOptions | boolean | undefined
): { autoScroll?: AutoScrollOptions } {
  if (!dir) return {};
  const fromContainer = {
    ...dir.autoScrollConfig(),
    container: dir.el.nativeElement,
  };
  if (userOption === undefined) return { autoScroll: fromContainer };
  // as interactjs reads them: a boolean is `enabled`, null is off, and an object turns it on unless it says otherwise
  const own =
    typeof userOption === 'boolean' || userOption === null
      ? { enabled: !!userOption }
      : { ...userOption, enabled: userOption.enabled !== false };
  return { autoScroll: { ...fromContainer, ...own } };
}
