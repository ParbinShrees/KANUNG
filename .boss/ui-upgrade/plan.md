# UI upgrade (Next step 9)

Short plan, written inline (no Boss pipeline, per the working rules). Same features, same pages, same words; only how they look and behave changes.

## Problem
- Two separate style sets: the back office uses class strings in `lib/ui.ts` (stone colours), and the shop uses `lib/shop.ts` plus theme colours.
- Every page repeats its own buttons, inputs, tables, notices and headings, so spacing and states drift from screen to screen.
- Many screens look plain (the owner's words: "now it's just so simple").

## Approach
1. **One set of tokens.** The components use the shop's CSS colour variables (`shop-bg`, `shop-panel`, `shop-line`, `shop-ink`, `shop-muted`, `shop-primary`, …).
   - The shop sets them from the live theme, as it does today.
   - The back office sets the same variables to a quiet neutral ramp (an `.admin-theme` class on its layout and sign-in pages).
   - So one component looks right in both places, and the shop keeps following the theme editor.
2. **Shared components** in `components/ui.tsx`:
   - `Button` (primary, secondary, ghost, danger; small and normal; works as a link too);
   - `Card` (optional title and actions);
   - `PageHeader` (title, description, actions);
   - `Field` with `Input`, `Select`, `Textarea` (label, hint, error, the `aria` wiring);
   - `Notice` (info, success, error);
   - `Badge` (neutral, good, wait, bad);
   - `EmptyState`;
   - `Table` (scrolls sideways on phones; header, row and number styles).
3. **Every screen** moves to the components: shop, account, checkout, order tracking, staff sign-in and forgot password, dashboard, Products, product form, Stock, POS, Orders and order page, Payments, Staff, Appearance, Email, Reports, change password.
4. **Design check:** a screenshot of each screen at desktop (1280) and phone (390) width on a throwaway copy, reviewed against the `/unslop` rules (spacing on a 4px grid, one accent, aligned columns, no wrapped badges, tables usable on phones). Fix what it finds.

## Not in this step
- Tabs, dialogs and toasts as new components. No screen needs a dialog yet, and the Orders tabs and Appearance theme tabs stay as they are, restyled.
- Dark mode.
- The English/Nepali switch (step 12 builds on these components).

## Checks
- `tsc`, lint and build stay clean, and the backend tests are untouched.
- The browser smoke test passes, so labels and button names stay the same.
- One commit per group of screens.

## Risks
- **A renamed label or button breaks the smoke test or what staff are used to.** Keep every visible word.
- **Theme colours with poor contrast in the shop.** The components only use the theme's own pairs (primary with white text, ink on bg), like today.
