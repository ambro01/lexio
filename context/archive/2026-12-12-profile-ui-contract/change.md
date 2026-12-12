---
change_id: profile-ui-contract
title: Profile UI contract
status: archived
created: 2026-12-12
updated: 2026-12-12
archived_at: 2026-12-12T20:30:58Z
---

## Notes

UI change opened from `/10x-ui src/pages/profile.astro`.

- **View (one):** `/profile`: `src/pages/profile.astro`, `src/components/profile/ProfileForm.tsx`.
- **Token source:** `src/styles/global.css` (`:root` / `.dark`, published by `@theme inline`); components in `src/components/ui` and on-token helpers (`inputClass`, `optionClass`, `ErrorBox`, `Spinner`, `requestJson`) in `src/components/collection/shared.tsx`.
- **Contract variant:** existing design system. Extend it (rules in `AGENTS.md` "UI contract", same pattern as `add-word-ui-contract`); no new palette, no `shadcn init`.
- **Hardcoded-value scan baseline (2026-12-12):** `profile.astro` 6 hits / 3 lines, `ProfileForm.tsx` 16 hits / 9 lines; 0 role-token classes; 1 `ui/` import (`Button`, overridden by `primaryClass`).
- **Pre-audit charges (for research `## Charges`):**
  1. Missing tokens: palette classes for the card, heading gradient, back link, labels, success and error text (`profile.astro:24-29`, `ProfileForm.tsx:85,110,145,154`).
  2. Missing shared component: local copies of `inputClass`/`optionClass`, the spinner, the error box and `postProfile` (a copy of `requestJson`); `primaryClass` overrides `Button` variants, so the selects have no `--ring` focus-visible ring (`ProfileForm.tsx:18-21,27,135,137,153`).
  3. Accidental architecture: a failed profile read renders as an empty profile (`profile.astro:11-19`); saving from that state overwrites the user's real settings with nulls.
  4. Accidental architecture: no guard entry in `scripts/check-ui-literals.mjs`, no `/dev/profile-states` kitchen sink, no mention in the `AGENTS.md` UI contract.
