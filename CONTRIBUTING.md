# Contributing to Designocreate

Thanks for helping build a free, open-source 2.5D motion tool.

## Principles

1. **Offline-first & local**: Do not add CDNs, telemetry, logins, paid APIs, or required backend services. Bundle assets and fonts locally.
2. **Engine separation**: Keep `src/engine/` and `src/modules/` free of React and DOM dependencies so core math remains unit-testable with `node:test`.
3. **Extensibility**: Add new shapes, easings, effects, presets, and exporters as manifests registered through `src/modules/registry.ts`. User-imported presets must remain strictly validated JSON data (never executable JS).
4. **No fake controls**: Only merge UI controls that work end-to-end.

## Workflow

1. Fork and create a branch from `main`.
2. Make focused changes with TypeScript strictness in mind.
3. Add or update unit tests in `src/engine/*.test.ts` for any engine or schema changes.
4. Run checks before opening a pull request:
   - `npx --yes tsx --test src/engine/animation.test.ts`
   - `npx --yes tsx --test src/engine/project.test.ts`
   - `npm run lint`
   - `npm run build`
5. Bump `PROJECT_SCHEMA_VERSION` and add a migration step in `src/engine/project.ts` whenever introducing breaking project format changes.

## Code of Conduct

Keep reviews kind, constructive, and focused on clarity, accessibility, and creator ergonomics.
