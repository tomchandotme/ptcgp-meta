# CLAUDE.md

## Commands

- `bun dev` / `bun run build` / `bun start`
- `bun lint` / `bun lint:fix` — oxlint
- `bun format` / `bun format:check` — oxfmt
- `bun test` / `bun typecheck`
- `bun check` — lint + typecheck + test + format:check

## Layout

Next.js App Router. `app/page.tsx` fetches Limitless meta via `utils/crawler.ts` and passes rows to `components/MetaTable/`. UI primitives live in `components/ui/` (Base UI through shadcn). Config: `.oxlintrc.json`, `.oxfmtrc.json`, `components.json`.
