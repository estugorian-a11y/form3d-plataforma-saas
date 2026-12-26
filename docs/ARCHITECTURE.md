# Architecture

FORM3D lets a company turn a product into an interactive 3D configurator, manage it as a team, and put it on their own site.

## Decisions

| Area | Decision | Why |
|---|---|---|
| Scene state | One immutable, versioned JSON document per project (`features/scene/document`) validated by Zod on both sides | Undo, autosave, versions, configurations, sharing and AI proposals all become operations on the same value |
| Parametric products | Pure functions `params -> parts` (`features/scene/templates`) with no WebGL dependency | Changing a dimension rebuilds real geometry, and the logic is unit-testable in Node |
| Conditional options | Declarative `when` rules evaluated by one resolver (`features/scene/rules`) | Material = Wood exposes Oak/Walnut/Pine; legs hidden hides leg styles. No per-product UI code |
| Imports | OBJ, FBX and glTF are normalised to GLB in the browser; the server only accepts and validates GLB | One renderer path, one validator, smaller attack surface |
| Uploads | `begin -> PUT -> complete`, where the PUT target is either our own route (local driver) or a presigned URL (S3 driver) | Works around Vercel body limits without two client code paths |
| Sessions | Auth.js JWT carrying the id of a row in `Session` that is checked on every request | Works with email/password and OAuth, and every session can be revoked |
| Authorization | `server/authz` builds a context per request; every service takes that context | The client is never trusted; there is one place to audit |
| Mutations | Services in `server/services`, exposed by server actions (UI) and route handlers (editor, public API) | Same rules regardless of entry point |
| Rate limits | Fixed window counters in PostgreSQL | Correct across serverless instances without another vendor |
| External providers | Interfaces with an explicit `configured` flag: mail, storage, billing, assistant, 3D generation | An unconfigured provider is shown as such, never simulated |

## Layout

```
src/
  app/          Routes only: read params, call server code, render a feature
  components/   ui/ (design system) and brand/
  features/     scene, editor, configurator, viewer, projects, landing, ...
  server/       authz, services, auth, storage, billing, ai, generation (server-only)
  db/           Prisma client
  lib/          environment, plans, result types, brand constants
  hooks/ utils/ types/
```

## Entities

`Workspace` owns everything. `Project` holds the working scene document; `ProjectVersion` is an immutable snapshot of it.
`Model` is a library item whose files are `ModelVersion`s, so replacing a file never breaks a project pinned to an earlier one.
`Configuration` is a named variant of a project, with history in `ConfigurationVersion`.

## Phases

1. Foundation, auth, database, landing, dashboard
2. Projects, files, viewer
3. Editor, transforms, materials, dimensions, components
4. Configurations, versions, autosave, undo
5. Sharing, public viewer, embed
6. Team, permissions, analytics
7. Assistant and generation layers
8. Billing and API
9. Performance, security, tests, polish
