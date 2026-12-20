# English / Nepali switch (Next step 12)

Short plan, written inline (no Boss pipeline, per the working rules).

## What the owner gets
- "English | नेपाली" in the shop header and the back-office header, and on the staff and customer sign-in pages.
- The choice is remembered in the browser. English is the default.
- Every fixed word on screen (menus, buttons, labels, messages, empty states, checkout, order tracking, account, back office) switches.
- Text the admin types (product names, descriptions, home page headline, announcement, store name) shows exactly as typed.

## How
- **Word lists:** `kanung-frontend/src/i18n/`.
  - The English text in the code is the key, so the English list is the code itself and pages stay readable.
  - `ne.ts` maps each English text to its Nepali text.
  - Text with a number or name in it uses a placeholder: `t("{count} in stock", { count })`.
- **Hook:** `useT()` returns `t` and the current language. A small `LanguageProvider` in `main.tsx` keeps the choice in `localStorage` and sets `<html lang>`.
- **Missing words:** a word missing from `ne.ts` shows in English rather than breaking the page.
- **Check:** `npm run lint` also runs `scripts/check-nepali.mjs`, which lists every `t("…")` text that has no Nepali entry. CI fails if one is missing.
- **Numbers, prices and dates:** they keep the digits they use today (Rs 1,499; Dec 20, 2026). Only the words around them change.

## Slices (one commit each)
1. Switch, hook, word-list check; shop header and footer.
2. Shop pages: home, list, product, cart, checkout, order tracking, account pages.
3. Back office: layout, sign-in and password pages, dashboard, Products, product form, Stock, POS, Orders, order page, Payments, Staff, Appearance, Email, Reports, alerts bell.
4. Design check in Nepali at desktop and phone width (Nepali words are longer: check buttons, tables, the menu). Log entry.

## Not in this step
- Error messages that come from the server (for example "Not enough stock") stay in English. That needs error codes mapped on the screen, so it goes under Later.
- Email wording, receipts printed at the till, and Nepali digits or the Nepali calendar.
- A Nepali name and description per product (the log already lists it as a later option).

## Risks
- **Wording:** I write the Nepali myself. The owner should read it once; changing a word means editing one line in `ne.ts`.
- **The smoke test:** it runs in English, the default, so its labels still match.
