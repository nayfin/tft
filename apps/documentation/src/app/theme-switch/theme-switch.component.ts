import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';

export type ThemeMode = 'system' | 'light' | 'dark';

/** The localStorage key that holds the chosen mode */
export const THEME_STORAGE_KEY = 'tft-docs-theme';

/** Click order: each mode moves to the next, and the last goes back to the first */
const MODES: readonly ThemeMode[] = ['system', 'light', 'dark'];

/** The `color-scheme` set on `<html>`; `light dark` follows the OS, as the global styles do */
const COLOR_SCHEMES: Record<ThemeMode, string> = {
  system: 'light dark',
  light: 'light',
  dark: 'dark',
};

const ICONS: Record<ThemeMode, string> = {
  system: 'brightness_auto',
  light: 'light_mode',
  dark: 'dark_mode',
};

function isThemeMode(value: unknown): value is ThemeMode {
  return MODES.includes(value as ThemeMode);
}

function nextMode(mode: ThemeMode): ThemeMode {
  return MODES[(MODES.indexOf(mode) + 1) % MODES.length];
}

/**
 * Cycles the docs app's colour scheme through system, light and dark by setting `color-scheme` on `<html>`,
 * which the M3 theme's `light-dark()` colours follow. The choice is kept in localStorage.
 */
@Component({
  selector: 'tft-theme-switch',
  imports: [MatIconButton, MatIcon, MatTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      mat-icon-button
      type="button"
      [matTooltip]="label()"
      [attr.aria-label]="label()"
      (click)="cycle()"
    >
      <mat-icon>{{ icon() }}</mat-icon>
    </button>
  `,
})
export class ThemeSwitchComponent {
  private readonly document = inject(DOCUMENT);

  readonly mode = signal<ThemeMode>(this.readStoredMode());

  protected readonly icon = computed(() => ICONS[this.mode()]);
  protected readonly label = computed(
    () => `Theme: ${this.mode()} (click for ${nextMode(this.mode())})`
  );

  constructor() {
    effect(() => {
      const mode = this.mode();
      this.document.documentElement.style.colorScheme = COLOR_SCHEMES[mode];
      this.writeStoredMode(mode);
    });
  }

  cycle() {
    this.mode.update(nextMode);
  }

  /** The stored mode, or `system` when nothing valid is stored or storage can't be read */
  private readStoredMode(): ThemeMode {
    try {
      const stored =
        this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY);
      return isThemeMode(stored) ? stored : 'system';
    } catch {
      return 'system';
    }
  }

  private writeStoredMode(mode: ThemeMode) {
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Storage is unavailable (e.g. blocked site data); the choice lasts until the page is reloaded
    }
  }
}
