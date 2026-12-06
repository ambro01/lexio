# Token values — dashboard-ui-contract (Phase 1)

The app runs with `class="dark"` on `<html>` (`src/layouts/Layout.astro`), so the `.dark` block in
`src/styles/global.css` holds the values every view sees. They reproduce the "cosmic" look that used
to live in Tailwind palette classes on `src/pages/dashboard.astro` and in the hex `bg-cosmic` utility.
Palette values are Tailwind v4's own oklch definitions; hex values were converted to oklch (sRGB → OKLab).

## `.dark` — retuned values

| Token                    | Value                              | Origin                                                                                                                           |
| ------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `--background`           | `oklch(0.166 0.026 269.371)`       | `bg-cosmic` outer stop `#0a0e1a`                                                                                                 |
| `--foreground`           | `oklch(1 0 0)`                     | `text-white` (dashboard card, l.10/16)                                                                                           |
| `--card`                 | `oklch(1 0 0 / 10%)`               | `bg-white/10` glass card (dashboard l.10)                                                                                        |
| `--card-foreground`      | `oklch(1 0 0)`                     | `text-white` on the card                                                                                                         |
| `--popover`              | `oklch(0.201 0.041 269.806)`       | `bg-cosmic` middle stop `#0f1529` (opaque, so popovers stay readable)                                                            |
| `--popover-foreground`   | `oklch(1 0 0)`                     | `text-white`                                                                                                                     |
| `--primary`              | `oklch(0.827 0.119 306.383)`       | `text-purple-300` links (dashboard l.20-35), Tailwind purple-300                                                                 |
| `--primary-foreground`   | `oklch(0.166 0.026 269.371)`       | same as `--background` — dark text readable on purple-300                                                                        |
| `--secondary`            | `oklch(1 0 0 / 10%)`               | `bg-white/10` Sign-out button (dashboard l.42)                                                                                   |
| `--secondary-foreground` | `oklch(1 0 0)`                     | `text-white`                                                                                                                     |
| `--muted`                | `oklch(1 0 0 / 5%)`                | `bg-white/5` glass feature cards (`Welcome.astro`)                                                                               |
| `--muted-foreground`     | `oklch(0.932 0.032 255.585 / 80%)` | `text-blue-100/80` body copy (dashboard l.15), Tailwind blue-100                                                                 |
| `--accent`               | `oklch(1 0 0 / 15%)`               | hover surface between `bg-white/10` and `hover:bg-white/20` (dashboard l.42), visible on the 10% card                            |
| `--accent-foreground`    | `oklch(1 0 0)`                     | `text-white`                                                                                                                     |
| `--destructive`          | `oklch(0.704 0.191 22.216)`        | unchanged shadcn dark value (Tailwind red-400), already readable on dark                                                         |
| `--success`              | `oklch(0.871 0.15 154.449)`        | `text-green-300` password-updated message (dashboard l.14), Tailwind green-300                                                   |
| `--success-foreground`   | `oklch(0.166 0.026 269.371)`       | same as `--background` — dark text on green-300                                                                                  |
| `--border`               | `oklch(1 0 0 / 10%)`               | `border-white/10` card border (dashboard l.10)                                                                                   |
| `--input`                | `oklch(1 0 0 / 20%)`               | `border-white/20` button border (dashboard l.42)                                                                                 |
| `--ring`                 | `oklch(0.827 0.119 306.383)`       | purple-300, same as `--primary`; replaces the low-contrast `oklch(0.556 0 0)` so focus is visible on `--background` and `--card` |

Not retuned: `--chart-*` and `--sidebar-*` (unused by any view; left as shipped).

## `:root` (light) — added only

| Token                  | Value                        | Origin                                    |
| ---------------------- | ---------------------------- | ----------------------------------------- |
| `--success`            | `oklch(0.527 0.154 150.069)` | Tailwind green-700, readable on white     |
| `--success-foreground` | `oklch(0.985 0 0)`           | matches `--primary-foreground` convention |

All other `:root` values stay as shipped.

## `bg-cosmic`

`linear-gradient(to bottom, var(--background), var(--popover), var(--background))` — the same
`#0a0e1a → #0f1529 → #0a0e1a` gradient, now read from tokens.

## Known side effects of activating `.dark`

- **Outline buttons in islands are dimmer.** `buttonVariants` `outline` carries `dark:bg-input/30 dark:hover:bg-input/50`;
  under `.dark` these out-rank the islands' own `bg-white/10` / `hover:bg-white/20` (`:is(.dark *)` adds specificity).
  With `--input` at white 20 %, outline buttons in `/generate` and `/collection` render at ≈6 % (hover ≈10 %) instead of
  10 % (hover 20 %). Accepted in the impl review (F3): readable, and those views are out of scope until they move to
  tokens. Retuning `--input` would also change every input border.
- **`bg-cosmic` reads `--popover`.** The gradient's middle stop is `var(--popover)`, so retuning `--popover` changes
  every page background. Add a dedicated token if the two need to diverge.
- **Dark surfaces are translucent.** `.dark` `--card`, `--secondary`, `--muted` and `--accent` carry alpha; they look
  right on `bg-cosmic`, but stacked or sticky surfaces (nested cards, sticky headers) will show what is underneath.
  `--background` and `--popover` stay solid, so dialogs and selects are unaffected.
