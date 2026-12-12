# KANUNG Progress Log

## Working rules

- **No AI attribution.** Do not add Claude (or any AI tool) as a co-author or contributor in commit messages, pull request descriptions, or repository metadata. Commit messages contain only the project change description.
- Commit and push only when the owner asks for it.

## Project goal

Build a website for a customer who owns a clothing store. The site has two parts in one application:

1. **Storefront (front of the site, public)**
   - Customers can browse the clothing products.
   - Customers can view product details (photos, price, sizes, colors, availability).
   - Customers can buy the products (cart and checkout).

2. **Admin / Inventory management (back of the same site, staff only)**
   - Add, edit, and remove products.
   - Track stock quantity per product, size, and color.
   - Record stock in (purchases, deliveries) and stock out (sales, damage, returns).
   - Low-stock alerts and out-of-stock status.
   - Orders management (view, update status).
   - Reports on sales and stock levels.
   - Staff login so only authorized people can access the back office.

Both parts share the same product data, so a stock change in the back office is reflected immediately on the storefront.

## Status

- [x] Git repository created and pushed to `https://github.com/ParbinShrees/KANUNG` (branch `main`).
- [x] Progress log written (this file).
- [ ] Decide the tech stack.
- [ ] Set up the project structure.
- [ ] Storefront: product listing, product detail, cart, checkout.
- [ ] Admin: staff login, product CRUD, stock tracking, stock movements.
- [ ] Admin: orders management and reports.
- [ ] Testing and deployment.
- [ ] Customer review and handover.

## Open decisions

- Tech stack (framework, database, hosting).
- Payment provider for checkout.
- Product photo storage.
- Whether stock is tracked per size and color variant (recommended) or per product only.

## Log

### 2026-12-12
- Created the GitHub repository and pushed the initial commit with `README.md`.
- Defined the project scope: a public clothing storefront and a staff-only inventory management area in the same website.
- Created this progress log to track work.
- Removed the Claude co-author trailer from the two existing commits (rewrote `main` history and force-pushed with lease). Added the "No AI attribution" working rule above.
