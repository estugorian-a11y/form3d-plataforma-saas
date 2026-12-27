# FORM3D

A B2B platform for turning products into interactive 3D configurators. A company creates a project, starts from a parametric product or uploads a model, sets dimensions, materials and components, saves variants, and shares the result as a link or embeds it in its own site.

**Stack:** Next.js (App Router), TypeScript, React, Tailwind CSS, Radix UI, Motion, Three.js with React Three Fiber, PostgreSQL with Prisma, Auth.js, Vitest and Playwright.

## Setup

Requires Node.js 22.12 or later and PostgreSQL 14 or later.

```bash
npm install
cp .env.example .env      # then set DATABASE_URL and AUTH_SECRET
npm run db:migrate
npm run dev
```

Open http://localhost:3000, create an account with an email address, and follow the setup. Only `DATABASE_URL` and `AUTH_SECRET` are needed. Everything else in `.env.example` is optional, and the interface states what is not connected. In development, emails are written to `storage/outbox`.

To try paid features locally, set `DEFAULT_PLAN="BUSINESS"`.

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build and server |
| `npm run lint`, `npm run typecheck` | Static checks |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Browser tests against a production build |
| `npm run db:migrate`, `npm run db:deploy` | Create a migration, apply migrations |
| `npm run templates:render` | Re-render `public/templates` (needs the dev server) |

## Architecture

```
src/
  app/         Routes. (site) is static, (auth), (app) and (viewer) each have their own root layout
  components/  Design system and brand
  features/    One folder per area: scene, editor, configurator, viewer, landing, ...
  server/      Authorization, services and providers. Never imported by the browser
  db/          Prisma client
  lib/         Environment, plans, permissions, brand
```

- **Services take an `Actor`.** `server/authz` resolves who is asking, in which workspace, with which role and plan. Every function in `server/services` receives that and checks it. Server actions, route handlers and the public API all go through the same services.
- **A project is a document.** Its scene is one JSON value, validated by Zod, edited through the functions in `features/scene/document`. Undo, autosave, versions, variants, sharing and assistant proposals are all operations on that value.
- **External services are interfaces** with an explicit "not configured" state: storage, mail, billing, assistant and 3D generation. Nothing is simulated.

Decisions and their reasons are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Renaming the product:** change `src/lib/brand.ts`, `src/app/icon.svg` and the mark in `src/components/brand/logo.tsx`. The embed script uses its own prefix (`public/embed.js`, `embedGlobal` and `embedPrefix`), which should stay stable once customers embed products.

## 3D system

| Part | Where |
|---|---|
| Document schema, operations, change descriptions | `features/scene/document` |
| Materials: categories, variants, colours | `features/scene/materials` |
| Conditional options ("sled legs are metal only") | `features/scene/rules.ts` |
| Parametric products | `features/scene/templates` |
| Renderer: geometry, textures, light, shadows, camera | `features/scene/render` |
| Editor: store with history, autosave, gizmo, shortcuts | `features/editor` |

- Lengths are **millimetres** in the document and metres in the scene. Units only affect display.
- **To add a product**, write a `TemplateDef` with parameters, material slots and a pure `build(params)` that returns components, register it in `templates/index.ts`, add its card to `features/projects/template-cards.ts` and render its image. Tests then check that its geometry is valid, rests on the floor and has the dimensions it claims.
- **Imports** (GLB, glTF, OBJ, FBX) are converted to GLB in the browser. The server accepts only GLB and inspects it before use.
- **Performance:** frames are drawn on demand, shadows are only redrawn when something moves, imported meshes get simplified versions at a distance, and Three.js is never part of a page that does not show 3D.

### Connecting a 3D generation service

Implement `GenerationProvider` from `server/generation/types.ts` (`start` and `poll`), add it to the registry in `server/generation/index.ts`, and set `GENERATION_PROVIDER`. Jobs, validation, storage and the interface already work against it. `GENERATION_PROVIDER="test"` runs the whole flow with a library product, labelled as a test.

### Assistant

With `ANTHROPIC_API_KEY`, requests go to Claude, which answers with a structured proposal. Without it, built-in rules match words to the product's options, and the panel says so. In both cases a proposal is a list of permitted edits that a person previews and applies.

## Authentication

Email and password works without setup. Each provider appears as soon as its variables are set:

| Provider | Variables | Callback |
|---|---|---|
| Google | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | `/api/auth/callback/google` |
| Apple | `AUTH_APPLE_ID`, `_TEAM_ID`, `_KEY_ID`, `_PRIVATE_KEY` | `/api/auth/callback/apple` (https only) |
| Microsoft | `AUTH_MICROSOFT_ENTRA_ID_ID`, `_SECRET`, optional `_ISSUER` | `/api/auth/callback/microsoft-entra-id` |

Apple's client secret is signed from the private key at start-up. Every sign-in creates a row in `Session`, checked on each request, so devices can be signed out remotely.

## Payments

Create two recurring prices in Stripe, set the `STRIPE_*` variables, and point a webhook at `/api/stripe/webhook` with the `customer.subscription.created`, `.updated` and `.deleted` events. A workspace's plan only ever changes through that webhook. Limits and prices are in `src/lib/plans.ts`.

## Deployment

On Vercel:

1. Import the repository and add a PostgreSQL database. Use the pooled address for `DATABASE_URL` and the direct one for `DIRECT_URL`.
2. Set `AUTH_SECRET` and `APP_URL`.
3. Set `STORAGE_DRIVER="s3"` and the `S3_*` variables. Local storage does not persist there, and the app refuses to use it. To try the app without a storage service, set `STORAGE_DRIVER="database"`: files go into PostgreSQL, up to 4 MB each, and step 4 does not apply.
4. Allow `GET` and `PUT` from `APP_URL` in the bucket's CORS rules, including the `content-type` header. Files are uploaded straight to the bucket.
5. `vercel.json` applies pending migrations before each build and runs functions in `iad1`. Choose a region close to your database.

On your own server, run `npm run build` and `npm start` behind a proxy that sets `X-Forwarded-For` itself. Rate limits rely on that header.

## Testing

```bash
npm test
```

Integration tests use real PostgreSQL, in databases named after `TEST_DATABASE_URL` (default `form3d_test` on localhost, whose role needs `CREATEDB`). To include the S3 driver, set `TEST_S3_ENDPOINT` to any compatible server.

```bash
npm run build && npm run test:e2e
```

Browser tests start the production build on port 3100 with the database in `E2E_DATABASE_URL` (default `form3d_e2e`).
