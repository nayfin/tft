# core

This library was generated with [Nx](https://nx.dev).

## Header

`tft-header` is a Material toolbar with a menu button (`menuClicked` output), a `title` and a `subtitle`. Content placed inside it is projected at the right end of the toolbar, for example the docs app's theme switch:

```html
<tft-header subtitle="Library" (menuClicked)="sidenav.toggle()">
  <tft-theme-switch />
</tft-header>
```

## Running unit tests

Run `nx test core` to execute the unit tests.
