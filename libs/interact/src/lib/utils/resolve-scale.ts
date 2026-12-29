import type { AccountForScaleDirective } from '../directives/account-for-scale.directive';

/** The first scale that is set, in the order given, else 1 */
export function resolveScale(
  ...dirs: (AccountForScaleDirective | null | undefined)[]
): number {
  for (const dir of dirs) {
    const scale = dir?.scale();
    if (scale) return scale;
  }
  return 1;
}
