# KANUNG

A website for a clothing store. It has two parts in one application:

- **Storefront** (public, `/`): customers browse products and check out with Cash on Delivery or Bank Transfer.
- **Back office** (staff only, `/admin`): inventory management, orders, bank-transfer verification, reports, and theme editing. In-store sales are at `/admin/pos`.

See [progress-log.md](progress-log.md) for the plan, decisions, and status. See [SETUP_GUIDE.md](SETUP_GUIDE.md) for a fresh laptop setup. See [DEPLOY-FREE.md](DEPLOY-FREE.md) for the free trial online (no card), or [DEPLOY.md](DEPLOY.md) for a server you control.

## Folder structure

```
KANUNG/
├── kanung-backend/      # Node.js + Express API (TypeScript), Prisma, MySQL
│   ├── prisma/          # database schema
│   ├── src/
│   │   ├── routes/          # URL paths
│   │   ├── controllers/     # request and response handling
│   │   ├── services/        # business logic (for example stock)
│   │   ├── repositories/    # all database access
│   │   ├── models/          # data models
│   │   ├── middleware/      # auth, roles, validation
│   │   └── config/          # environment and database setup
│   └── tests/
├── kanung-frontend/     # React app (Vite, TypeScript, React Router, Tailwind CSS)
│   └── src/
│       ├── pages/           # storefront, admin, point of sale
│       ├── components/
│       └── lib/             # API client
├── package.json         # npm workspaces and scripts for both apps
├── progress-log.md      # plan, decisions, and progress
├── SETUP_GUIDE.md       # fresh laptop setup (Windows)
└── README.md
```

## Requirements

- Node.js 20 or newer (LTS recommended)
- Docker Desktop, running: the local MySQL (`kanung` database) runs in a container, and so does the throwaway MySQL used by the test suite and `npm run e2e`
- MySQL Workbench (optional, to view the data)

## Running

From the repository root:

```bash
npm install            # installs both apps
npm run db:push        # applies the database migrations (see SETUP_GUIDE)
npm run seed           # sample data and the admin account from kanung-backend/.env
npm run dev            # starts the API (port 4000) and the React app (port 5173)
```

Then open:

- Storefront: http://localhost:5173
- Back office: http://localhost:5173/admin
- API health: http://localhost:4000/api/health

## Scripts (run from the root)

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the API and the React app together |
| `npm run build` | Builds both apps |
| `npm run test` | Runs the unit tests of both apps |
| `npm run lint` | Runs ESLint on both apps |
| `npm run typecheck` | Type-checks both apps |
| `npm run db:push` | Applies the Prisma migrations to the database |
| `npm run seed` | Deletes all data and fills the database with sample data and the admin account |

## Configuration

Each app has a `.env.example`. Copy it to `.env` in the same folder and fill in the values. `.env` files are never committed.

- `kanung-backend/.env.example`: database URL, port, CORS origin, JWT secret, photo storage keys, bank details.
- `kanung-frontend/.env.example`: `VITE_API_URL` (the API address).

## Database

MySQL (Task 13's move is done; MongoDB was used before that). Database access is kept in `kanung-backend/src/repositories/`, and the schema is written with Prisma.
